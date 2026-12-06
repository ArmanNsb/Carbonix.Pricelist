/*
 * Carbonix · Price List (internal tool)
 * Renders the price-list poster on a canvas and exports it as PNG / PDF.
 * No build step, no dependencies — works on any static host.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------
   * Poster configuration
   * Taken directly from the original PSD (7.psd): each price is
   * right-aligned at x and sits on baseline y, in pixels of the
   * 2480 × 3508 (A4 @ 300 dpi) artboard.
   * ------------------------------------------------------------------ */
  var POSTER = {
    width: 2480,
    height: 3508,
    background: "assets/poster-bg.jpg",
    fontSize: 54.27,
    fontFamily: "Montserrat",
    fontWeight: 400,
    color: "#ffffff"
  };

  var DEVICES = [
    { id: 1, title: "۱ خروجی", note: "مینی", x: 1709.7, y: 946.42 },
    { id: 2, title: "۲ خروجی", x: 1709.7, y: 1238.42 },
    { id: 3, title: "۳ خروجی", x: 1709.7, y: 1541.42 },
    { id: 4, title: "۴ خروجی", x: 740.2, y: 946.42 },
    { id: 5, title: "۵ خروجی", x: 740.2, y: 1238.42 },
    { id: 6, title: "۶ خروجی", x: 740.2, y: 1541.42 }
  ];

  var M = 1000000;
  var DEFAULT_VALUES   = [289, 457, 569, 653, 729, 793].map(function (v) { return v * M; });
  var DEFAULT_BASELINE = [263, 428, 536, 622, 692, 756].map(function (v) { return v * M; });
  var MAX_VALUE = 999999999999;
  var STORE_KEY = "carbonix.priceStudio.v1";

  var QUALITY = {
    hq:   { scale: 1,   jpeg: 0.92, hint: "۳۰۰ DPI · برای چاپ" },
    lite: { scale: 0.5, jpeg: 0.86, hint: "حجم کم · برای پیام‌رسان" }
  };

  /* ------------------------------------------------------------------
   * Helpers
   * ------------------------------------------------------------------ */
  var $ = function (sel) { return document.querySelector(sel); };
  var FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  function toFa(str) { return String(str).replace(/\d/g, function (d) { return FA_DIGITS[d]; }); }

  // Persian / Arabic-Indic digits -> ASCII, digits only
  function onlyDigits(str) {
    return String(str)
      .replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 0x06F0; })
      .replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 0x0660; })
      .replace(/\D/g, "");
  }
  function group(digits) { return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function formatNumber(n) { return group(String(Math.round(n))); }

  function isValid(v) { return typeof v === "number" && isFinite(v) && v > 0 && v <= MAX_VALUE; }
  function validArray(a) { return Array.isArray(a) && a.length === DEVICES.length; }

  function jalaliStamp(date) {
    try {
      var parts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
        year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(date || new Date());
      var get = function (t) { var p = parts.find(function (x) { return x.type === t; }); return p ? onlyDigits(p.value) : ""; };
      if (get("year") && get("month") && get("day")) return get("year") + "-" + get("month") + "-" + get("day");
    } catch (e) { /* fall through */ }
    return new Date().toISOString().slice(0, 10);
  }
  function fileBase() { return "Carbonix-PriceList-" + jalaliStamp(); }

  function humanDate(iso) {
    try {
      var d = new Date(iso);
      var day = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long" }).format(d);
      var time = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
      return day + "، ساعت " + time;
    } catch (e) { return ""; }
  }

  function canvasToBlob(c, type, quality) {
    return new Promise(function (resolve, reject) {
      try { c.toBlob(function (b) { b ? resolve(b) : reject(new Error("toBlob failed")); }, type, quality); }
      catch (err) { reject(err); }
    });
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  var toastTimer;
  function toast(msg, ms) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, ms || 2400);
  }

  /* ------------------------------------------------------------------
   * State (persisted in localStorage)
   * ------------------------------------------------------------------ */
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  }
  var saved = load();
  var state = {
    unit: saved.unit === "full" ? "full" : "m",
    quality: saved.quality === "lite" ? "lite" : "hq",
    values: validArray(saved.values) ? saved.values.map(function (v) { return isValid(v) ? v : null; }) : DEFAULT_VALUES.slice(),
    baseline: validArray(saved.baseline) ? saved.baseline : DEFAULT_BASELINE.slice(),
    exportedAt: saved.exportedAt || null
  };
  function allValid() { return state.values.every(isValid); }
  function allRoundMillions() { return state.values.every(function (v) { return v == null || v % M === 0; }); }
  if (state.unit === "m" && !allRoundMillions()) state.unit = "full";

  var savedEl = $("#saved"), savedTimer;
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        unit: state.unit, quality: state.quality, values: state.values,
        baseline: state.baseline, exportedAt: state.exportedAt
      }));
      savedEl.classList.add("is-on");
      savedEl.lastChild.textContent = "ذخیره شد";
      clearTimeout(savedTimer);
      savedTimer = setTimeout(function () {
        savedEl.classList.remove("is-on");
        savedEl.lastChild.textContent = "ذخیره خودکار";
      }, 1600);
    } catch (e) { /* private mode — ignore */ }
  }

  /* ------------------------------------------------------------------
   * Poster rendering
   * ------------------------------------------------------------------ */
  var bg = null;

  function drawPoster(ctx, scale, opts) {
    opts = opts || {};
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (bg) ctx.drawImage(bg, 0, 0, ctx.canvas.width, ctx.canvas.height);

    // text is drawn in artboard units through a transform, so it stays crisp at any size
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.font = POSTER.fontWeight + " " + POSTER.fontSize + "px " + POSTER.fontFamily;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    if ("direction" in ctx) ctx.direction = "ltr";
    ctx.fillStyle = POSTER.color;

    DEVICES.forEach(function (d, i) {
      var v = state.values[i];
      if (isValid(v)) {
        ctx.globalAlpha = 1;
        ctx.fillText(formatNumber(v), d.x, d.y);
      } else if (!opts.export) {
        ctx.globalAlpha = 0.25;
        ctx.fillText("—", d.x, d.y);
      }
    });
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function renderCanvas(scale) {
    var c = document.createElement("canvas");
    c.width = Math.round(POSTER.width * scale);
    c.height = Math.round(POSTER.height * scale);
    drawPoster(c.getContext("2d"), scale, { export: true });
    return c;
  }

  // On-screen preview is rendered at its displayed size × devicePixelRatio,
  // which looks sharper than letting the browser shrink a 2480px canvas.
  var preview = $("#poster");
  var pctx = preview.getContext("2d");
  var frame = $("#frame");
  var queued = false;

  function sizePreview() {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var w = Math.min(POSTER.width, Math.round(frame.clientWidth * dpr));
    if (!w) return false;
    var h = Math.round(w * POSTER.height / POSTER.width);
    if (preview.width !== w || preview.height !== h) { preview.width = w; preview.height = h; }
    return true;
  }
  function render() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      if (sizePreview()) drawPoster(pctx, preview.width / POSTER.width);
    });
  }
  if ("ResizeObserver" in window) new ResizeObserver(render).observe(frame);
  else window.addEventListener("resize", render);

  /* ------------------------------------------------------------------
   * Price rows
   * ------------------------------------------------------------------ */
  var form = $("#prices");
  var rows = [];

  DEVICES.forEach(function (d, i) {
    var id = "price-" + d.id;
    var el = document.createElement("div");
    el.className = "row";
    el.innerHTML =
      '<label class="row-label" for="' + id + '">' +
        '<span class="row-title">' + d.title + "</span>" +
        (d.note ? '<span class="row-note">' + d.note + "</span>" : "") +
      "</label>" +
      '<div class="row-input">' +
        '<input id="' + id + '" type="text" inputmode="numeric" enterkeyhint="next" spellcheck="false" aria-describedby="' + id + '-meta">' +
        '<span class="suffix"></span><span class="mirror" aria-hidden="true"></span>' +
      "</div>" +
      '<div class="row-meta" id="' + id + '-meta"></div>';

    var input = el.querySelector("input");
    el.addEventListener("click", function (e) {
      if (e.target !== input && !e.target.closest("label")) input.focus();
    });
    input.addEventListener("input", function () { onInput(i); });
    input.addEventListener("focus", function () { spots[i] && spots[i].classList.add("is-active"); });
    input.addEventListener("blur", function () { spots[i] && spots[i].classList.remove("is-active"); });
    input.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      rows[i + 1] ? rows[i + 1].input.focus() : input.blur();
    });

    form.appendChild(el);
    rows.push({ el: el, input: input, suffix: el.querySelector(".suffix"), mirror: el.querySelector(".mirror"), meta: el.querySelector(".row-meta") });
  });

  function displayValue(v) {
    if (!isValid(v)) return "";
    return state.unit === "m" ? group(String(Math.round(v / M))) : formatNumber(v);
  }

  // size the input to its text so ",000,000" sits right after the digits
  function fitInput(r) {
    if (state.unit !== "m") { r.input.style.width = "100%"; return; }
    r.mirror.textContent = r.input.value || r.input.placeholder;
    r.input.style.width = Math.ceil(r.mirror.getBoundingClientRect().width) + 1 + "px";
  }

  function paintRow(i) {
    var r = rows[i], v = state.values[i], b = state.baseline[i];
    r.suffix.textContent = state.unit === "m" ? ",000,000" : "";
    r.input.placeholder = state.unit === "m" ? "000" : "000,000,000";
    r.input.setAttribute("aria-invalid", isValid(v) ? "false" : "true");
    fitInput(r);

    if (!isValid(v)) {
      r.meta.innerHTML = r.touched ? '<span class="err">قیمت را وارد کنید</span>' : "";
      return;
    }
    if (!isValid(b) || v === b) {
      r.meta.innerHTML = isValid(b) ? '<span class="delta zero">بدون تغییر</span>' : "";
      return;
    }
    var pct = Math.round((v - b) / b * 1000) / 10;
    var cls = pct > 0 ? "delta" : "delta down";
    var sign = pct > 0 ? "+" : "−";
    r.meta.innerHTML =
      '<span class="prev" title="قیمت قبلی">' + formatNumber(b) + "</span>" +
      '<span class="' + cls + '">' + sign + Math.abs(pct).toFixed(1) + "%</span>";
  }

  function onInput(i) {
    var r = rows[i], input = r.input;
    var caret = input.selectionStart == null ? input.value.length : input.selectionStart;
    var before = onlyDigits(input.value.slice(0, caret)).length;

    var digits = onlyDigits(input.value).replace(/^0+(?=\d)/, "").slice(0, state.unit === "m" ? 6 : 12);
    var formatted = group(digits);
    input.value = formatted;

    // restore caret after the same number of digits
    var pos = 0, seen = 0;
    while (pos < formatted.length && seen < before) { if (/\d/.test(formatted[pos])) seen++; pos++; }
    try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }

    var n = digits ? parseInt(digits, 10) * (state.unit === "m" ? M : 1) : NaN;
    state.values[i] = isValid(n) ? n : null;
    r.touched = true;

    paintRow(i);
    updateDock();
    render();
    shareCache = null;
    save();
  }

  function syncRows() {
    rows.forEach(function (r, i) { r.input.value = displayValue(state.values[i]); paintRow(i); });
  }

  /* ------------------------------------------------------------------
   * Preview highlight spots
   * ------------------------------------------------------------------ */
  var spots = DEVICES.map(function (d) {
    var s = document.createElement("span");
    s.className = "spot";
    var w = 380, h = 74;
    s.style.left = ((d.x - w + 14) / POSTER.width * 100) + "%";
    s.style.top = ((d.y - 56) / POSTER.height * 100) + "%";
    s.style.width = (w / POSTER.width * 100) + "%";
    s.style.height = (h / POSTER.height * 100) + "%";
    $("#spots").appendChild(s);
    return s;
  });

  /* ------------------------------------------------------------------
   * Segmented controls
   * ------------------------------------------------------------------ */
  function segmented(name, value, onChange) {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('.seg[data-group="' + name + '"] button'));
    function paint(v) {
      buttons.forEach(function (b) {
        var on = b.dataset.value === v;
        b.setAttribute("aria-checked", on ? "true" : "false");
        b.tabIndex = on ? 0 : -1;
      });
    }
    buttons.forEach(function (b, idx) {
      b.addEventListener("click", function () { if (onChange(b.dataset.value) !== false) paint(b.dataset.value); });
      b.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        var next = buttons[(idx + 1) % buttons.length]; next.focus(); next.click();
      });
    });
    paint(value);
  }

  segmented("unit", state.unit, function (v) {
    if (v === state.unit) return;
    if (v === "m" && !allRoundMillions()) { toast("بعضی قیمت‌ها رُند میلیون نیستند.", 3000); return false; }
    state.unit = v; syncRows(); save();
  });
  segmented("quality", state.quality, function (v) {
    state.quality = v; shareCache = null; paintQuality(); save();
  });

  function paintQuality() { $("#qualityHint").textContent = QUALITY[state.quality].hint; }
  function paintLastExport() {
    $("#lastExport").textContent = state.exportedAt
      ? "آخرین خروجی: " + humanDate(state.exportedAt)
      : "قیمت هر دستگاه را وارد کنید و خروجی بگیرید.";
  }

  /* ------------------------------------------------------------------
   * Export
   * ------------------------------------------------------------------ */
  var pdfBtn = $("#pdfBtn"), pngBtn = $("#pngBtn"), shareBtn = $("#shareBtn"), note = $("#exportNote");
  var busy = false, shareCache = null;

  function updateDock() {
    var ok = allValid() && !!bg;
    pdfBtn.disabled = pngBtn.disabled = shareBtn.disabled = !ok;
    if (!bg) { note.textContent = ""; note.className = "dock-note"; return; }
    var missing = state.values.filter(function (v) { return !isValid(v); }).length;
    if (missing) {
      note.textContent = "قیمت " + toFa(missing) + " دستگاه خالی است";
      note.className = "dock-note warn";
    } else {
      note.textContent = fileBase();
      note.className = "dock-note";
    }
  }

  function markExported() {
    state.baseline = state.values.slice();
    state.exportedAt = new Date().toISOString();
    save();
    syncRows();
    paintLastExport();
  }

  function fail(err) {
    console.error(err);
    if (err && err.name === "SecurityError") toast("برای خروجی، سایت را از طریق سرور باز کنید (نه با دابل‌کلیک).", 4500);
    else toast("ساخت فایل ناموفق بود. دوباره تلاش کنید.");
  }

  async function run(btn, job) {
    if (busy || btn.disabled) return;
    busy = true; btn.classList.add("is-busy");
    try { await job(); } catch (err) { fail(err); }
    finally { btn.classList.remove("is-busy"); busy = false; }
  }

  function makePng() { return canvasToBlob(renderCanvas(QUALITY[state.quality].scale), "image/png"); }

  async function makePdf() {
    var q = QUALITY[state.quality];
    var c = renderCanvas(q.scale);
    var jpg = await canvasToBlob(c, "image/jpeg", q.jpeg);
    var bytes = new Uint8Array(await jpg.arrayBuffer());
    return window.CarbonixPDF.jpegToPdf(bytes, c.width, c.height, { title: "Carbonix Price List " + jalaliStamp() });
  }

  pdfBtn.addEventListener("click", function () {
    run(pdfBtn, async function () { download(await makePdf(), fileBase() + ".pdf"); markExported(); toast("PDF دانلود شد"); });
  });
  pngBtn.addEventListener("click", function () {
    run(pngBtn, async function () { download(await makePng(), fileBase() + ".png"); markExported(); toast("PNG دانلود شد"); });
  });

  // Native share sheet on phones (WhatsApp, Telegram, …)
  try {
    var probe = new File([new Blob(["x"], { type: "image/png" })], "p.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [probe] })) shareBtn.hidden = false;
  } catch (e) { /* unsupported */ }

  shareBtn.addEventListener("click", function () {
    run(shareBtn, async function () {
      if (!shareCache) shareCache = new File([await makePng()], fileBase() + ".png", { type: "image/png" });
      try {
        await navigator.share({ files: [shareCache], title: "لیست قیمت کربونیکس" });
        markExported();
      } catch (err) {
        if (err && err.name === "AbortError") return;
        // Safari drops the user gesture while the file is being built — the file is ready now
        if (err && err.name === "NotAllowedError") { toast("فایل آماده شد؛ دوباره بزنید."); return; }
        throw err;
      }
    });
  });

  /* ------------------------------------------------------------------
   * Lightbox
   * ------------------------------------------------------------------ */
  var lightbox = $("#lightbox"), lbImg = $("#lbImg"), lbUrl = null;
  async function openLightbox() {
    if (!bg) return;
    try {
      var blob = await canvasToBlob((function () {
        var c = renderCanvas(0.5);
        drawPoster(c.getContext("2d"), 0.5); // include “—” placeholders
        return c;
      })(), "image/jpeg", 0.9);
      if (lbUrl) URL.revokeObjectURL(lbUrl);
      lbUrl = URL.createObjectURL(blob);
      lbImg.src = lbUrl;
      lbImg.classList.remove("is-big");
      if (typeof lightbox.showModal === "function") lightbox.showModal(); else window.open(lbUrl, "_blank");
    } catch (err) { fail(err); }
  }
  $("#zoomBtn").addEventListener("click", openLightbox);
  frame.addEventListener("click", openLightbox);
  $("#lbClose").addEventListener("click", function () { lightbox.close(); });
  lbImg.addEventListener("click", function () { lbImg.classList.toggle("is-big"); });
  lightbox.addEventListener("click", function (e) { if (e.target === lightbox || e.target.classList.contains("lb-scroll")) lightbox.close(); });
  lightbox.addEventListener("close", function () { if (lbUrl) { URL.revokeObjectURL(lbUrl); lbUrl = null; } });

  /* ------------------------------------------------------------------
   * Boot
   * ------------------------------------------------------------------ */
  syncRows();
  paintQuality();
  paintLastExport();
  updateDock();
  render();

  var fontSpec = POSTER.fontWeight + " " + POSTER.fontSize + "px " + POSTER.fontFamily;
  var fontsReady = document.fonts && document.fonts.load
    ? Promise.all([
        document.fonts.load(fontSpec, "0123456789,"),
        document.fonts.load("500 20px Montserrat", "0123456789,")
      ]).catch(function () {})
    : Promise.resolve();

  var bgReady = new Promise(function (resolve, reject) {
    var img = new Image();
    img.decoding = "async";
    img.onload = function () { resolve(img); };
    img.onerror = reject;
    img.src = POSTER.background;
  });

  Promise.all([fontsReady, bgReady]).then(function (res) {
    bg = res[1];
    frame.classList.remove("is-loading");
    rows.forEach(fitInput);
    render();
    updateDock();
  }).catch(function (err) {
    console.error(err);
    toast("بارگذاری تصویر پوستر ناموفق بود.", 4000);
  });
})();
