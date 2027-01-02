/* MyExpenses 2.0 - UI kit: DOM helpers, icons, formatting, motion, sheets, router. */
(function (global) {
"use strict";

/* --------------------------------------------------------------- DOM helpers */
function el(tag, props, children) {
  var node = document.createElement(tag);
  if (props) {
    for (var k in props) {
      var v = props[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "style" && typeof v === "object") { for (var s in v) node.style[s] = v[s]; }
      else if (k === "html") node.innerHTML = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") node.addEventListener(k.slice(2), v);
      else if (k === "dataset") { for (var d in v) node.dataset[d] = v[d]; }
      else if (k in node && k !== "list" && typeof v !== "object") { try { node[k] = v; } catch (e) { node.setAttribute(k, v); } }
      else node.setAttribute(k, v === true ? "" : v);
    }
  }
  appendAll(node, children);
  return node;
}
function appendAll(node, children) {
  if (children === null || children === undefined) return;
  if (Array.isArray(children)) { for (var i = 0; i < children.length; i++) appendAll(node, children[i]); return; }
  if (children instanceof Node) { node.appendChild(children); return; }
  node.appendChild(document.createTextNode(String(children)));
}
function frag(children) { var f = document.createDocumentFragment(); appendAll(f, children); return f; }
function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

/* --------------------------------------------------------------------- icons */
var PATHS = {
  home: '<path d="M3 10.2 12 3l9 7.2V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
  analytics: '<path d="M21 21H4a1 1 0 0 1-1-1V3"/><path d="M7 15l4-4 3 3 6-6"/><path d="M17 8h3v3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  eye: '<path d="M2.2 12S5.5 5.5 12 5.5 21.8 12 21.8 12 18.5 18.5 12 18.5 2.2 12 2.2 12Z"/><circle cx="12" cy="12" r="3.2"/>',
  eyeoff: '<path d="M10.6 5.7A9.7 9.7 0 0 1 12 5.5c6.5 0 9.8 6.5 9.8 6.5a17 17 0 0 1-2.9 3.8M6.5 7.4A17 17 0 0 0 2.2 12S5.5 18.5 12 18.5c1.4 0 2.6-.3 3.7-.8"/><path d="M3 3l18 18"/><path d="M9.9 9.9a3.2 3.2 0 0 0 4.3 4.3"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.7-6.4"/><path d="M21 4v5h-5"/>',
  chevdown: '<path d="M6 9l6 6 6-6"/>',
  chevleft: '<path d="M15 5l-7 7 7 7"/>',
  chevright: '<path d="M9 5l7 7-7 7"/>',
  chevup: '<path d="M6 15l6-6 6 6"/>',
  arrowleft: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  wallet: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 16.5z"/><path d="M3 9h18"/><circle cx="17" cy="13.5" r="1.2"/>',
  piggy: '<path d="M19 10.5c1 .8 1.6 1.9 1.6 3.1 0 2.6-3 4.7-6.8 4.7-3.7 0-6.7-2.1-6.7-4.7 0-1 .5-2 1.3-2.8V7.2l2.6 1.4c.9-.3 1.9-.4 2.8-.4 3.8 0 5.2 1.3 5.2 2.3z"/><path d="M9 18.3V21M16 18.3V21"/><circle cx="9.5" cy="12" r=".9"/>',
  coins: '<ellipse cx="12" cy="6.5" rx="7" ry="3"/><path d="M5 6.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/><path d="M5 11.5v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M6 15h4"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  trendup: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  trenddown: '<path d="M3 7l6 6 4-4 8 8"/><path d="M21 17h-6v-6"/>',
  sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8h.01"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.2 4.2l1.5 1.5M18.3 18.3l1.5 1.5M2 12h2M20 12h2M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 8.9 19a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 5 8.9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  database: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  receipt: '<path d="M5 3.5h14v17l-2.3-1.6-2.3 1.6-2.4-1.6L9.6 20.5 7.3 18.9 5 20.5z"/><path d="M9 8h6M9 12h6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  pie: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M12 3v9h9A9 9 0 0 0 12 3z"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  tag: '<path d="M20.5 13.5l-7 7a2 2 0 0 1-2.8 0L3.5 13.3V4.5a1 1 0 0 1 1-1h8.8l7.2 7.2a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.4"/>',
  brain: '<path d="M9.5 4.5A2.8 2.8 0 0 0 6.7 7.3 2.9 2.9 0 0 0 4.6 12a2.9 2.9 0 0 0 1.2 4.4A2.7 2.7 0 0 0 9.5 19V4.5Z"/><path d="M14.5 4.5A2.8 2.8 0 0 1 17.3 7.3 2.9 2.9 0 0 1 19.4 12a2.9 2.9 0 0 1-1.2 4.4A2.7 2.7 0 0 1 14.5 19V4.5Z"/><path d="M12 4.5v15"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8.5h14V12"/><path d="M12 8v12.5"/><path d="M12 8S9.5 3.5 7.5 4.5 8 8 12 8zM12 8s2.5-4.5 4.5-3.5S16 8 12 8z"/>',
  repeat: '<path d="M17 2.6 21 6.6l-4 4"/><path d="M3.2 11.2V9.4a2.8 2.8 0 0 1 2.8-2.8H21"/><path d="M7 21.4 3 17.4l4-4"/><path d="M20.8 12.8v1.8a2.8 2.8 0 0 1-2.8 2.8H3"/>',
  copy: '<rect x="8.6" y="8.6" width="11.8" height="11.8" rx="2.4"/><path d="M15.4 5.6A2.6 2.6 0 0 0 12.8 3H6.4A2.6 2.6 0 0 0 3.8 5.6v6.4a2.6 2.6 0 0 0 2.6 2.6"/>'
};
function icon(name, size, stroke) {
  var s = size || 20, p = PATHS[name] || PATHS.info;
  var wrap = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wrap.setAttribute("viewBox", "0 0 24 24");
  wrap.setAttribute("width", s); wrap.setAttribute("height", s);
  wrap.setAttribute("fill", "none");
  wrap.setAttribute("stroke", "currentColor");
  wrap.setAttribute("stroke-width", stroke || 1.7);
  wrap.setAttribute("stroke-linecap", "round");
  wrap.setAttribute("stroke-linejoin", "round");
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = p;
  return wrap;
}

/* ---------------------------------------------------------------- formatting */
var MX = global.MX;
function fmtMoney(n, opts) {
  opts = opts || {};
  if (n === null || n === undefined || !isFinite(n)) return "\u2014";
  var dec = opts.dec === undefined ? 2 : opts.dec;
  var abs = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (n < 0 ? "-" : "") + (opts.sym === false ? "" : "EGP ") + abs;
}
function fmtCompact(n) {
  if (!isFinite(n)) return "\u2014";
  var a = Math.abs(n);
  if (a >= 1000) return (n / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(Math.round(n));
}
function fmtPct(x, dec) {
  if (x === null || x === undefined || !isFinite(x)) return "\u2014";
  return (x * 100).toFixed(dec === undefined ? 0 : dec) + "%";
}
function fmtDay(iso) {
  if (!iso) return "";
  var d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
function fmtDayLong(iso) {
  if (!iso) return "";
  var d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}
function fmtMonth(m) { return MX.monthText(m); }
function todayISO() { return MX.today(); }
function greeting() {
  var h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hour12: false }).format(new Date()));
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 22) return "Good evening";
  return "Good night";
}

/* ------------------------------------------------------------------- motion */
var REDUCED = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
function haptic(ms) {
  if (REDUCED) return;
  try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {}
}
var counters = new WeakMap();
function countUp(node, to, format, opts) {
  opts = opts || {};
  var key = opts.key || "";
  var prevState = counters.get(node);
  var from = prevState && prevState.key === key ? prevState.value : (opts.from === undefined ? 0 : opts.from);
  counters.set(node, { value: to, key: key });
  if (REDUCED || !isFinite(to)) { node.textContent = format(to); return; }
  var start = performance.now(), dur = opts.duration || 520;
  if (Math.abs(to - from) < 0.005) { node.textContent = format(to); return; }
  var last = null;
  function step(t) {
    var p = Math.min(1, (t - start) / dur);
    var e = 1 - Math.pow(1 - p, 3);
    var v = from + (to - from) * e;
    last = format(v);
    node.textContent = last;
    if (p < 1) requestAnimationFrame(step);
    else node.textContent = format(to);
  }
  requestAnimationFrame(step);
}
function stagger(nodes, base) {
  if (REDUCED) return;
  nodes.forEach(function (n, i) {
    n.style.animationDelay = (i * (base || 26)) + "ms";
  });
}

/* ------------------------------------------------------------------ storage */
var store = {
  get: function (k, dflt) {
    try { var v = localStorage.getItem("mx2." + k); return v === null ? dflt : JSON.parse(v); } catch (e) { return dflt; }
  },
  set: function (k, v) {
    try { localStorage.setItem("mx2." + k, JSON.stringify(v)); } catch (e) {}
  }
};

/* ------------------------------------------------------------- category look */
var CAT_COLOR = {
  "Housing": "#8FA6EA", "Transport": "#6CC4E0", "Food & Drinks": "#E8B46A",
  "Family": "#E0A3C4", "Health": "#A9D18C", "Sadaqah": "#D8B26A",
  "Clothing": "#F0A0A0", "Entertainment": "#BDAEE8", "Bills & Subscriptions": "#45E6B0",
  "Groceries & Home": "#B8CF8A", "Work": "#86D3C4", "Savings": "#8B8CFF",
  "Receivables": "#FFB457", "Payables": "#FF647C", "Other": "#94A3B8"
};
var CAT_ICON = {
  "Food & Drinks": "receipt", "Transport": "layers", "Housing": "home", "Family": "gift",
  "Clothing": "tag", "Health": "target", "Entertainment": "sparkles",
  "Bills & Subscriptions": "card", "Groceries & Home": "grid", "Sadaqah": "gift",
  "Work": "card", "Savings": "piggy", "Receivables": "coins", "Payables": "coins", "Other": "tag"
};
var FALLBACK = ["#6FD9BD", "#8FA6EA", "#E8B46A", "#F0A0A0", "#A9D18C", "#BDAEE8", "#6CC4E0", "#E0A3C4"];
function catColor(cat) {
  if (CAT_COLOR[cat]) return CAT_COLOR[cat];
  var t = 0, s = String(cat || "Other");
  for (var i = 0; i < s.length; i++) t = (t * 31 + s.charCodeAt(i)) % 9973;
  return FALLBACK[t % FALLBACK.length];
}
function catIcon(cat) { return CAT_ICON[cat] || "tag"; }
function tint(hex, alpha) {
  var h = hex.replace("#", "");
  var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
}

/* ------------------------------------------------------------------- sheets */
var sheetStack = [];
function openSheet(opts) {
  var backdrop = el("div", { class: "backdrop" });
  var handle = el("div", { class: "sheet-handle" }, el("i"));
  var body = el("div", { class: "sheet-body" }, opts.body);
  var sheet = el("div", { class: "sheet", role: "dialog", "aria-modal": "true" }, [
    handle,
    el("div", { class: "sheet-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "sheet-title" }, opts.title || ""),
        opts.sub ? el("div", { class: "sheet-sub" }, opts.sub) : null
      ]),
      el("button", { class: "sheet-close", "aria-label": "Close", onclick: function () { close(); } }, icon("x", 16))
    ]),
    body
  ]);
  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
  requestAnimationFrame(function () { backdrop.classList.add("is-on"); sheet.classList.add("is-on"); });
  var closed = false;
  function close() {
    if (closed) return; closed = true;
    backdrop.classList.remove("is-on"); sheet.classList.remove("is-on");
    setTimeout(function () {
      if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }, 340);
    sheetStack = sheetStack.filter(function (s) { return s !== close; });
    if (opts.onClose) opts.onClose();
  }
  sheetStack.push(close);
  backdrop.addEventListener("click", close);

  /* drag to dismiss */
  var startY = 0, dy = 0, dragging = false;
  handle.addEventListener("touchstart", function (e) { dragging = true; startY = e.touches[0].clientY; dy = 0; sheet.style.transition = "none"; }, { passive: true });
  handle.addEventListener("touchmove", function (e) {
    if (!dragging) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    sheet.style.transform = "translateY(" + dy + "px)";
  }, { passive: true });
  handle.addEventListener("touchend", function () {
    if (!dragging) return; dragging = false; sheet.style.transition = "";
    if (dy > 90) { sheet.style.transform = ""; close(); }
    else sheet.style.transform = "";
  });
  return { close: close, sheet: sheet, body: body };
}
function closeTopSheet() { if (sheetStack.length) { sheetStack[sheetStack.length - 1](); return true; } return false; }
function toast(msg) {
  var t = el("div", { class: "toast" }, msg);
  document.body.appendChild(t);
  requestAnimationFrame(function () { t.classList.add("is-on"); });
  setTimeout(function () { t.classList.remove("is-on"); setTimeout(function () { t.remove(); }, 300); }, 1900);
}

/* -------------------------------------------------------------- chart parts */
function svgEl(tag, attrs) {
  var n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (var k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
  return n;
}
/* stacked bars: series = [{key,color,values:[]}], labels = x labels */
function stackedBars(series, labels, opts) {
  opts = opts || {};
  var W = 100, H = opts.height || 46, n = labels.length;
  var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", class: "chart", role: "img" });
  var max = 1;
  for (var i = 0; i < n; i++) {
    var tot = 0;
    for (var s = 0; s < series.length; s++) tot += (series[s].values[i] || 0);
    if (tot > max) max = tot;
  }
  var slot = W / Math.max(n, 1), bw = Math.max(slot * 0.62, 0.8);
  /* baseline */
  svg.appendChild(svgEl("line", { x1: 0, y1: H - 4, x2: W, y2: H - 4, class: "grid-line" }));
  for (var d = 0; d < n; d++) {
    var y = H - 4;
    for (var si = 0; si < series.length; si++) {
      var v = series[si].values[d] || 0;
      if (v <= 0) continue;
      var h = (v / max) * (H - 8);
      y -= h;
      var r = svgEl("rect", {
        x: (d * slot + (slot - bw) / 2).toFixed(2), y: y.toFixed(2),
        width: bw.toFixed(2), height: Math.max(h, 0.35).toFixed(2),
        fill: series[si].color, rx: 0.6, class: "bar", "data-day": d
      });
      if (!REDUCED) {
        r.style.transformOrigin = "50% 100%";
        r.style.animation = "grow 520ms cubic-bezier(.16,1,.3,1) both";
        r.style.animationDelay = Math.min(d * 8, 260) + "ms";
      }
      svg.appendChild(r);
    }
  }
  return svg;
}
/* line + area chart */
function lineChart(values, opts) {
  opts = opts || {};
  var W = 100, H = opts.height || 46, n = values.length;
  var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none", class: "chart", role: "img" });
  if (n < 2) return svg;
  var max = Math.max.apply(null, values.concat([opts.ref || 0, 1]));
  var pts = values.map(function (v, i) {
    return [(i / (n - 1)) * W, H - 4 - (v / max) * (H - 8)];
  });
  svg.appendChild(svgEl("line", { x1: 0, y1: H - 4, x2: W, y2: H - 4, class: "grid-line" }));
  var area = "0," + (H - 4) + " " + pts.map(function (p) { return p[0].toFixed(2) + "," + p[1].toFixed(2); }).join(" ") + " " + W + "," + (H - 4);
  svg.appendChild(svgEl("polygon", { points: area, fill: tint(opts.color || "#45E6B0", 0.12) }));
  var poly = svgEl("polyline", {
    points: pts.map(function (p) { return p[0].toFixed(2) + "," + p[1].toFixed(2); }).join(" "),
    fill: "none", stroke: opts.color || "#45E6B0", "stroke-width": 1.4,
    "stroke-linejoin": "round", "stroke-linecap": "round"
  });
  if (!REDUCED) {
    poly.style.strokeDasharray = "300";
    poly.style.strokeDashoffset = "300";
    poly.style.animation = "draw 700ms cubic-bezier(.16,1,.3,1) forwards";
  }
  svg.appendChild(poly);
  if (opts.ref) {
    var y = H - 4 - (opts.ref / max) * (H - 8);
    svg.appendChild(svgEl("line", { x1: 0, y1: y, x2: W, y2: y, stroke: "#FFB457", "stroke-width": .7, "stroke-dasharray": "2 2", opacity: .8 }));
  }
  return svg;
}
function donut(segments, opts) {
  opts = opts || {};
  var size = opts.size || 132, stroke = opts.stroke || 13, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  var svg = svgEl("svg", { viewBox: "0 0 " + size + " " + size, width: size, height: size });
  svg.appendChild(svgEl("circle", { cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: "rgba(255,255,255,.06)", "stroke-width": stroke }));
  var total = segments.reduce(function (a, s) { return a + Math.max(s.value, 0); }, 0) || 1;
  var offset = 0;
  segments.forEach(function (s, i) {
    var len = (Math.max(s.value, 0) / total) * c;
    var ring = svgEl("circle", {
      cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: s.color,
      "stroke-width": stroke, "stroke-linecap": "butt",
      "stroke-dasharray": "0 " + c, "stroke-dashoffset": -offset
    });
    ring.style.transitionDelay = (i * 45) + "ms";
    svg.appendChild(ring);
    requestAnimationFrame(function () { ring.setAttribute("stroke-dasharray", len.toFixed(2) + " " + (c - len).toFixed(2)); });
    offset += len;
  });
  return svg;
}
function progressRing(pct, opts) {
  opts = opts || {};
  var size = opts.size || 64, stroke = opts.stroke || 7, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  var p = Math.max(0, Math.min(1, pct || 0));
  var wrap = el("div", { class: "ring", style: { width: size + "px", height: size + "px" } });
  var svg = svgEl("svg", { viewBox: "0 0 " + size + " " + size, width: size, height: size });
  svg.appendChild(svgEl("circle", { cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: "rgba(255,255,255,.08)", "stroke-width": stroke }));
  var arc = svgEl("circle", {
    cx: size / 2, cy: size / 2, r: r, fill: "none", stroke: opts.color || "#45E6B0",
    "stroke-width": stroke, "stroke-linecap": "round", "stroke-dasharray": "0 " + c
  });
  svg.appendChild(arc);
  wrap.appendChild(svg);
  requestAnimationFrame(function () { arc.setAttribute("stroke-dasharray", (p * c).toFixed(2) + " " + c.toFixed(2)); });
  if (opts.center) wrap.appendChild(opts.center);
  return wrap;
}

/* ------------------------------------------------------------------ router */
var routes = {};
function register(path, fn) { routes[path] = fn; }
function currentRoute() {
  var h = (location.hash || "").replace(/^#/, "");
  return h && h.charAt(0) === "/" ? h : "/";
}
function navigate(path, opts) {
  var target = "#" + path;
  if (location.hash === target) { render(); return; }
  location.hash = path;
}
var renderFn = null;
function setRenderer(fn) { renderFn = fn; }
function render() { if (renderFn) renderFn(currentRoute()); }

global.UI = {
  el: el, frag: frag, clear: clear, icon: icon,
  fmtMoney: fmtMoney, fmtCompact: fmtCompact, fmtPct: fmtPct,
  fmtDay: fmtDay, fmtDayLong: fmtDayLong, fmtMonth: fmtMonth, todayISO: todayISO, greeting: greeting,
  countUp: countUp, stagger: stagger, haptic: haptic, REDUCED: REDUCED,
  store: store, catColor: catColor, catIcon: catIcon, tint: tint,
  openSheet: openSheet, closeTopSheet: closeTopSheet, toast: toast,
  stackedBars: stackedBars, lineChart: lineChart, donut: donut, progressRing: progressRing,
  svgEl: svgEl, routes: routes, register: register, navigate: navigate,
  setRenderer: setRenderer, render: render, currentRoute: currentRoute
};
})(window);
