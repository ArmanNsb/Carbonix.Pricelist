/*
 * Tiny, dependency-free PDF writer.
 * Wraps one JPEG image into a single-page PDF (A4 by default).
 * The JPEG bytes are embedded as-is (DCTDecode), so nothing is re-compressed.
 */
(function (global) {
  "use strict";

  var A4 = { w: 595.276, h: 841.89 }; // points

  function asciiSafe(s) {
    return String(s).replace(/[^\x20-\x7E]/g, "").replace(/([\\()])/g, "\\$1");
  }

  function pdfDate(d) {
    var p = function (n) { return String(n).padStart(2, "0"); };
    return "D:" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
      p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  /**
   * @param {Uint8Array} jpeg  JPEG file bytes
   * @param {number} imgW      pixel width of the JPEG
   * @param {number} imgH      pixel height of the JPEG
   * @param {{pageW?:number,pageH?:number,title?:string}} [opts]
   * @returns {Blob}
   */
  function jpegToPdf(jpeg, imgW, imgH, opts) {
    opts = opts || {};
    var pageW = opts.pageW || A4.w;
    var pageH = opts.pageH || A4.h;
    var enc = new TextEncoder();
    var chunks = [];
    var offsets = [];
    var length = 0;

    function push(data) {
      var bytes = typeof data === "string" ? enc.encode(data) : data;
      chunks.push(bytes);
      length += bytes.length;
    }
    function startObj(n) { offsets[n] = length; push(n + " 0 obj\n"); }

    var W = pageW.toFixed(2), H = pageH.toFixed(2);

    push("%PDF-1.4\n");
    push(new Uint8Array([37, 226, 227, 207, 211, 10])); // binary marker

    startObj(1); push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    startObj(2); push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
    startObj(3); push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] " +
      "/Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n");

    var content = "q " + W + " 0 0 " + H + " 0 0 cm /Im0 Do Q";
    startObj(4); push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream\nendobj\n");

    startObj(5);
    push("<< /Type /XObject /Subtype /Image /Width " + imgW + " /Height " + imgH +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n");
    push(jpeg);
    push("\nendstream\nendobj\n");

    startObj(6);
    push("<< /Title (" + asciiSafe(opts.title || "Carbonix Price List") + ") /Producer (Carbonix Price List Studio) " +
      "/CreationDate (" + pdfDate(new Date()) + ") >>\nendobj\n");

    var xrefAt = length;
    var xref = "xref\n0 7\n0000000000 65535 f \n";
    for (var i = 1; i <= 6; i++) xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
    push(xref);
    push("trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n" + xrefAt + "\n%%EOF\n");

    return new Blob(chunks, { type: "application/pdf" });
  }

  global.CarbonixPDF = { jpegToPdf: jpegToPdf };
})(window);
