/* MyExpenses 2.0 - shell, state, router, Home. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX;
var el = U.el;

var State = {
  tx: [], issues: [], headers: [], fetchedAt: null,
  loading: true, error: null,
  month: null,                       /* 'YYYY-MM' or 'all' */
  privacy: !!U.store.get("privacy", false),
  stale: false, budget: null, dups: U.store.get("dups", {}), grid: null,
  income: U.store.get("income", null),
  route: "/",
  scroll: {}
};
global.State = State;

/* --------------------------------------------------------------- formatting */
function money(n, opts) {
  if (State.privacy) return "\u2022\u2022\u2022\u2022";
  return U.fmtMoney(n, opts);
}
function moneyShort(n) {
  if (State.privacy) return "\u2022\u2022\u2022";
  return U.fmtMoney(n, { dec: 0 });
}
function todayISO() { return MX.today(); }
function monthOf(iso) { return iso ? iso.slice(0, 7) : null; }

/* ------------------------------------------------------------- month helpers */
function monthsWithData() {
  var seen = {};
  State.tx.forEach(function (t) { if (t.date) seen[t.date.slice(0, 7)] = true; });
  return Object.keys(seen).sort().reverse();
}
function defaultMonth() {
  var cur = monthOf(todayISO());
  var have = monthsWithData();
  if (have.indexOf(cur) >= 0) return cur;
  return have.length ? have[0] : cur;
}
function activeMonth() {
  if (!State.month) State.month = defaultMonth();
  return State.month;
}
function monthRows(month) {
  if (month === "all") return State.tx.slice();
  return State.tx.filter(function (t) { return t.date && t.date.slice(0, 7) === month; });
}
function monthLabel(month) { return month === "all" ? "All time" : MX.monthText(month); }
function isCurrentMonth(month) { return month === monthOf(todayISO()); }

/* ------------------------------------------------------------------ derived */
function monthStats(month) {
  var rows = monthRows(month);
  var totals = MX.totals(rows);
  var m = MX.moneyOut(rows);
  var cats = MX.byCategory(rows);
  var days = MX.byDay(rows);
  return { rows: rows, totals: totals, money: m, cats: cats, days: days };
}
var FIXED_CATS = ["housing", "bills & subscriptions", "bills", "subscriptions", "rent"];
function isFixedRow(r) { return FIXED_CATS.indexOf(String(r.category || "").trim().toLowerCase()) >= 0; }
function consumptionRows(rows) { return rows.filter(function (r) { return !isFixedRow(r); }); }
function fixedMonthly(rows) {
  /* rent and fixed monthly costs: the same rule the previous build used -
     Housing/Rent plus bills & subscriptions, excluded from daily consumption. */
  var fixed = rows.filter(function (r) {
    return r.counted && (r.category === "Housing" || r.category === "Bills & Subscriptions");
  });
  return { total: fixed.reduce(function (a, r) { return a + r.amount; }, 0), rows: fixed };
}
function dayTotalOn(rows, iso) {
  var t = 0;
  rows.forEach(function (r) { if (r.counted && r.date === iso) t += (r.kind === "refund" ? -r.amount : r.amount); });
  return MX.round2(t);
}
function daysLeftInMonth(iso) {
  var dim = MX.daysInMonth(iso.slice(0, 7));
  return Math.max(0, dim - Number(iso.slice(8, 10)) + 1);
}
function fixedLeftToPay(rows, iso) {
  var fixed = fixedMonthly(rows).rows.filter(function (r) { return r.date > iso; });
  return fixed.reduce(function (a, r) { return a + r.amount; }, 0);
}
/* safe to spend: income first, then a monthly budget if one is configured.
   Never counts money lent out as available, never counts a receivable as cash. */
function safeToSpend(monthArg) {
  var iso = todayISO(), cur = monthOf(iso);
  var month = monthArg && monthArg !== "all" ? monthArg : activeMonth();
  if (!month || month === "all") month = cur;
  var rows = monthRows(month);
  var m = MX.moneyOut(rows);
  var spent = m.spending;
  var savings = m.savings;
  var owed = m.payables;                 /* what he still owes */
  var isCurrent = month === cur;
  var dim = MX.daysInMonth(month);
  /* the figure always belongs to the month on screen: the days left of the
     current month, or the whole month when it is a month you are not in */
  var left = isCurrent ? daysLeftInMonth(iso) : dim;
  var fixedLeft = isCurrent ? fixedLeftToPay(rows, iso)
    : (month > cur ? fixedMonthly(rows).total : 0);
  var base = null, basis = null;
  if (isFinite(State.income) && State.income > 0) {
    base = State.income - spent - savings - fixedLeft - owed;
    basis = "income";
  } else if (isFinite(State.budget) && State.budget > 0) {
    base = State.budget - spent;
    basis = "budget";
  }
  if (base === null) return { value: null, basis: null, left: left, base: null, month: month, isCurrent: isCurrent, fixedLeft: MX.round2(fixedLeft) };
  return {
    value: MX.round2(base / Math.max(left, 1)), basis: basis, left: left,
    base: MX.round2(base), month: month, isCurrent: isCurrent,
    fixedLeft: MX.round2(fixedLeft)
  };
}

/* --------------------------------------------------------------------- load */
var loadState = { busy: false };
function cachedData() {
  var c = U.store.get("cache", null);
  if (c && c.tx && c.tx.length) return c;
  return null;
}
function load(force) {
  if (loadState.busy) return;
  loadState.busy = true;
  State.loading = true; State.error = null;
  paintShell();
  var timedOut = false;
  var timer = setTimeout(function () { timedOut = true; }, 15000);
  var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
  var stop = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
  var p = MX.fetchSheet(ctrl ? ctrl.signal : undefined, { duplicateDecisions: State.dups });
  p.then(function (res) {
    clearTimeout(timer); clearTimeout(stop);
    State.tx = res.transactions; State.issues = res.issues; State.grid = res.grid;
    State.headers = res.headers; State.fetchedAt = res.fetchedAt;
    State.loading = false; State.error = null; State.stale = false;
    loadState.busy = false;
    U.store.set("cache", { tx: res.transactions, issues: res.issues, grid: res.grid, fetchedAt: res.fetchedAt });
    if (!State.month) State.month = defaultMonth();
    render();
  }).catch(function (err) {
    clearTimeout(timer); clearTimeout(stop);
    State.loading = false; loadState.busy = false;
    State.error = timedOut ? "Google did not answer in time" : ((err && err.message) || "Could not reach Google");
    var c = cachedData();
    if (c) {
      State.tx = c.tx; State.issues = c.issues || []; State.grid = c.grid || null; State.fetchedAt = c.fetchedAt; State.stale = true;
      if (!State.month) State.month = defaultMonth();
    }
    render();
  });
}

/* ------------------------------------------------------- duplicate review */
/* The sheet is never edited: a decision here only changes what the app counts,
   and it is remembered on this phone. */
function reparseWithDecisions() {
  if (!State.grid) return false;
  var parsed = MX.parse(State.grid, { duplicateDecisions: State.dups });
  State.tx = parsed.transactions;
  State.issues = parsed.issues;
  U.store.set("cache", { tx: State.tx, issues: State.issues, grid: State.grid, fetchedAt: State.fetchedAt });
  return true;
}
function setDupDecision(id, decision) {
  if (!id) return;
  State.dups[id] = decision;
  U.store.set("dups", State.dups);
  if (!reparseWithDecisions()) { load(true); return; }
  render();
}

/* ------------------------------------------------------------------- shell */
var barEl, subEl, pageEl, navEl;
function render() { paintShell(); renderRoute(U.currentRoute()); }
function paintShell() {
  if (subEl) {
    var dot = subEl.querySelector(".sync-dot");
    var text = subEl.querySelector(".sync-text");
    var when = State.fetchedAt ? U.fmtDay(new Date(State.fetchedAt).toISOString().slice(0, 10)) + ", " + new Date(State.fetchedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
    dot.className = "sync-dot " + (State.loading ? "is-loading" : State.stale ? "is-stale" : State.error ? "is-err" : "is-live");
    text.textContent = State.loading
      ? "Reading your sheet\u2026"
      : State.stale
        ? "Offline \u00b7 showing the last read, " + when
        : State.error
          ? "Could not read the sheet \u00b7 tap refresh"
          : "Live from your sheet \u00b7 " + when;
  }
  if (barEl) {
    var monthBtn = barEl.querySelector(".appbar-month span");
    if (monthBtn) monthBtn.textContent = monthLabel(activeMonth());
    var priv = barEl.querySelector("[data-act='privacy']");
    if (priv) {
      priv.classList.toggle("is-on", State.privacy);
      U.clear(priv).appendChild(U.icon(State.privacy ? "eyeoff" : "eye", 19));
    }
    var ref = barEl.querySelector("[data-act='refresh']");
    if (ref) ref.classList.toggle("is-busy", State.loading);
  }
  paintNav();
}
function paintNav() {
  if (!navEl) return;
  var tabs = [["/", "Home", "home"], ["/daily", "Daily", "calendar"], ["/analytics", "Analytics", "analytics"], ["/coach", "Coach", "brain"], ["/more", "More", "more"]];
  var pending = (global.Coach && global.Coach.pendingCount) ? global.Coach.pendingCount() : 0;
  U.clear(navEl);
  tabs.forEach(function (t) {
    var on = State.route === t[0] ||
      (t[0] === "/analytics" && (State.route === "/categories" || State.route === "/stats")) ||
      (t[0] === "/coach" && State.route === "/smart-coach") ||
      (t[0] === "/more" && (State.route.indexOf("/more") === 0 || State.route === "/transactions" || State.route === "/rows"));
    var btn = el("button", {
      class: "navtab" + (on ? " is-on" : ""), type: "button",
      "aria-label": t[1], "aria-current": on ? "page" : null,
      onclick: function () { U.haptic(6); U.navigate(t[0]); }
    }, [
      el("span", { class: "nt-ico" }, [
        U.icon(t[2], 21, on ? 2 : 1.7),
        (t[0] === "/coach" && pending > 0) ? el("span", { class: "nt-badge", "aria-label": pending + " new recommendations" }, String(pending)) : null
      ]),
      el("span", { class: "nt-lab" }, t[1])
    ]);
    navEl.appendChild(btn);
  });
}
function buildShell() {
  var app = document.getElementById("app");
  U.clear(app);

  var monthBtn = el("button", { class: "appbar-month", type: "button", onclick: openMonthSheet },
    [el("span", {}, monthLabel(activeMonth())), U.icon("chevdown", 15)]);
  var privBtn = el("button", { class: "iconbtn", type: "button", "data-act": "privacy", "aria-label": "Privacy mode", onclick: togglePrivacy }, U.icon("eye", 19));
  var refBtn = el("button", { class: "iconbtn", type: "button", "data-act": "refresh", "aria-label": "Refresh", onclick: function () { U.haptic(); load(true); } }, U.icon("refresh", 19));
  barEl = el("header", { class: "appbar" }, [
    el("div", { class: "appbar-main" }, [
      el("div", { class: "appbar-greet" }, U.greeting()),
      monthBtn
    ]),
    el("div", { class: "appbar-actions" }, [privBtn, refBtn])
  ]);
  subEl = el("div", { class: "syncbar" }, [
    el("span", { class: "sync-dot is-loading" }),
    el("span", { class: "sync-text" }, "Reading your sheet\u2026")
  ]);
  pageEl = el("main", { class: "page", id: "page" });
  navEl = el("nav", { class: "bottomnav", "aria-label": "Main" });
  app.appendChild(barEl);
  app.appendChild(subEl);
  app.appendChild(pageEl);
  app.appendChild(navEl);
  paintShell();
}

function togglePrivacy() {
  State.privacy = !State.privacy;
  U.store.set("privacy", State.privacy);
  U.haptic();
  paintShell();
  render();
}
function openMonthSheet() {
  var months = monthsWithData();
  var cur = monthOf(todayISO());
  if (months.indexOf(cur) < 0) months.unshift(cur);
  var list = el("div", { class: "stack", style: { gap: "6px" } });
  months.forEach(function (m) {
    var on = activeMonth() === m;
    list.appendChild(el("button", {
      class: "row", type: "button", style: { padding: "12px 4px" },
      onclick: function () { State.month = m; U.haptic(); sheet.close(); render(); }
    }, [
      el("div", { class: "row-main" }, [
        el("div", { class: "row-title" }, MX.monthText(m)),
        el("div", { class: "row-sub" }, (m === cur ? "This month" : " ") + " \u00b7 " + monthRows(m).length + " rows")
      ]),
      on ? el("span", { class: "pill pos" }, "Shown") : U.icon("chevright", 16)
    ]));
  });
  list.appendChild(el("button", {
    class: "row", type: "button", style: { padding: "12px 4px" },
    onclick: function () { State.month = "all"; U.haptic(); sheet.close(); render(); }
  }, [
    el("div", { class: "row-main" }, [
      el("div", { class: "row-title" }, "All time"),
      el("div", { class: "row-sub" }, State.tx.length + " rows")
    ]),
    activeMonth() === "all" ? el("span", { class: "pill pos" }, "Shown") : U.icon("chevright", 16)
  ]));
  var sheet = U.openSheet({ title: "Choose a month", sub: "The sheet has " + State.tx.length + " rows", body: list });
}

/* ------------------------------------------------------------------- pages */
var pages = {};
function registerPage(path, fn) { pages[path] = fn; }
global.registerPage = registerPage;

function renderRoute(path) {
  State.route = path;
  if (!pageEl) return;
  if (path !== "/" && State.scroll["/"] !== undefined) State.scroll["/"] = window.scrollY;
  U.clear(pageEl);
  paintNav();
  var fn = pages[path] || pages["/"];
  var node;
  if (State.loading && !State.tx.length) node = skeletonPage();
  else node = fn();
  if (path.indexOf("/more/") === 0) {
    var back = el("button", { class: "textlink", type: "button", style: { paddingLeft: "0", marginBottom: "2px" }, onclick: function () { U.navigate("/more"); } }, [U.icon("arrowleft", 15), "More"]);
    var holder = el("div", { class: "stack", style: { gap: "10px" } }, [back, node]);
    node = holder;
  }
  pageEl.appendChild(node);
  if (State.scroll[path]) window.scrollTo(0, State.scroll[path]);
  else window.scrollTo(0, 0);
}
function skeletonPage() {
  return el("div", { class: "stack", style: { gap: "14px" } }, [
    el("div", { class: "sk sk-hero" }),
    el("div", { class: "qgrid" }, [el("div", { class: "sk sk-card" }), el("div", { class: "sk sk-card" }), el("div", { class: "sk sk-card" }), el("div", { class: "sk sk-card" })]),
    el("div", { class: "card" }, [
      el("div", { class: "sk sk-line", style: { width: "40%" } }),
      el("div", { class: "sk sk-line", style: { width: "90%", marginTop: "12px" } }),
      el("div", { class: "sk sk-line", style: { width: "70%", marginTop: "8px" } })
    ])
  ]);
}

/* ============================================================ HOME PAGE === */
function heroCard(month) {
  var s = monthStats(month);
  var m = s.money;
  var total = MX.round2(m.spending + m.savings + m.outstanding + m.payables);
  var last7 = lastSevenTotal();
  var prevMonth = MX.shiftMonth(month === "all" ? monthOf(todayISO()) : month, -1);
  var prev = month === "all" ? null : MX.moneyOut(monthRows(prevMonth)).spending;
  var change = prev ? (s.totals.net - prev) / prev : null;

  var valueNode = el("div", { class: "hero-value num" }, [
    el("span", { class: "hero-cur" }, "EGP"),
    el("span", { class: "hv" }, "0.00")
  ]);
  var seg = [
    { cls: "seg-spend", v: m.spending, color: "var(--accent)" },
    { cls: "seg-savings", v: m.savings, color: "var(--savings)" },
    { cls: "seg-recv", v: m.outstanding, color: "var(--recv)" },
    { cls: "seg-pay", v: m.payables, color: "var(--neg)" }
  ];
  var bar = el("div", { class: "hero-bar" }, seg.map(function (x) {
    return el("span", { class: x.cls, style: { background: x.color } });
  }));
  var legend = el("div", { class: "hero-legend" }, [
    el("span", {}, ["Spending ", el("b", {}, money(m.spending))]),
    el("span", {}, ["Saved ", el("b", {}, money(m.savings))]),
    el("span", {}, ["Owed to you ", el("b", {}, money(m.outstanding))]),
    el("span", {}, ["You owe ", el("b", {}, money(m.payables))])
  ]);

  var cells = el("div", { class: "hero-cells" }, [
    cell("Spending", m.spending, "spend", function () { openBucketSheet("Spending", monthRows(month).filter(function (r) { return r.counted; }), month); }),
    cell("Saved / moved out", m.savings, "savings", function () { openBucketSheet("Saved / moved out", monthRows(month).filter(function (r) { return r.kind === "savings"; }), month); }),
    cell("Still owed to you", m.outstanding, "recv", function () { openBucketSheet("Still owed to you", monthRows(month).filter(function (r) { return r.kind === "receivable" && !r.returned; }), month); }),
    cell("You owe", m.payables, "pay", function () { openBucketSheet("You owe", monthRows(month).filter(function (r) { return r.kind === "payable"; }), month); })
  ]);

  var card = el("section", { class: "hero" + (State.heroOpen ? " is-open" : "") }, [
    el("div", { class: "hero-top" }, [
      el("div", { class: "hero-label" }, [
        el("span", { class: "label" }, "Out of your account \u00b7 " + (month === "all" ? "all time" : MX.monthText(month)))
      ]),
      el("button", {
        class: "hero-toggle", type: "button", "aria-label": "Show the breakdown", "aria-expanded": State.heroOpen ? "true" : "false",
        onclick: function () { State.heroOpen = !State.heroOpen; U.haptic(); card.classList.toggle("is-open", State.heroOpen); }
      }, U.icon("chevdown", 18))
    ]),
    valueNode,
    el("div", { class: "hero-sub" }, [
      (change === null || !s.totals.net) ? (month === "all" ? el("span", { class: "hero-chip" }, "All time") : null)
        : el("span", { class: "hero-chip " + (change > 0 ? "up" : "down") }, [
          U.icon(change > 0 ? "trendup" : "trenddown", 13),
          (change > 0 ? "+" : "") + Math.round(change * 100) + "% spending vs " + MX.monthText(prevMonth)
        ]),
      isFinite(State.income) && State.income > 0
        ? el("span", { class: "hero-chip" }, Math.round((m.spending / State.income) * 100) + "% of income")
        : null,
      month === monthOf(todayISO()) ? el("span", { class: "hero-chip" }, daysLeftInMonth(todayISO()) + " days left") : null
    ]),
    el("div", { class: "hero-progress" }, [bar, legend]),
    el("div", { class: "hero-body" }, el("div", { class: "inner" }, [
      cells,
      el("div", { class: "hero-7d" }, [
        el("span", {}, "Last 7 days"),
        el("b", {}, money(last7))
      ]),
      el("p", { class: "hero-note" }, "All four add up to the total: what you spent, what you set aside, what is owed to you, and what you owe. Tap any tile to see the rows behind it.")
    ]))
  ]);
  requestAnimationFrame(function () {
    var hv = valueNode.querySelector(".hv");
    U.countUp(hv, total, function (v) { return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }, { key: "hero-" + month, duration: 620 });
    if (State.privacy) hv.textContent = "\u2022\u2022\u2022\u2022\u2022\u2022";
    var base = total || 1;
    bar.children[0].style.width = (m.spending / base * 100) + "%";
    bar.children[1].style.width = (m.savings / base * 100) + "%";
    bar.children[2].style.width = (m.outstanding / base * 100) + "%";
    bar.children[3].style.width = (m.payables / base * 100) + "%";
  });
  return card;

  function cell(label, value, cls, onclick) {
    return el("button", { class: "hero-cell", type: "button", onclick: function () { U.haptic(); onclick(); } }, [
      el("span", { class: "hc-label" }, [label, U.icon("chevright", 13)]),
      el("span", { class: "hc-value " + cls }, money(value))
    ]);
  }
}
function lastSevenTotal() {
  var iso = todayISO();
  var from = MX.addDays(iso, -6);
  var total = 0;
  State.tx.forEach(function (r) {
    if (r.counted && r.date >= from && r.date <= iso) total += (r.kind === "refund" ? -r.amount : r.amount);
  });
  return MX.round2(total);
}
function openBucketSheet(title, rows, month) {
  var body = el("div", {});
  if (!rows.length) {
    body.appendChild(el("div", { class: "empty" }, [el("div", { class: "e-ico" }, U.icon("receipt", 18)), el("div", { class: "e-title" }, "Nothing here"), el("div", { class: "e-sub" }, "No rows in this bucket for " + monthLabel(month) + ".")]));
  } else {
    var total = rows.reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0);
    body.appendChild(el("div", { class: "between", style: { padding: "4px 0 10px" } }, [
      el("span", { class: "label" }, rows.length + " rows"),
      el("span", { class: "num", style: { fontWeight: "700" } }, money(MX.round2(total)))
    ]));
    var list = el("div", { class: "rows" });
    rows.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (r) {
      list.appendChild(txRow(r));
    });
    body.appendChild(list);
  }
  U.openSheet({ title: title, sub: monthLabel(month), body: body });
}

function quickStats(month) {
  var iso = todayISO();
  var rows = monthRows(monthOf(iso));
  var today = dayTotalOn(rows, iso);
  var yest = dayTotalOn(rows, MX.addDays(iso, -1));
  var yesterdayCount = rows.filter(function (r) { return r.counted && r.date === MX.addDays(iso, -1); }).length;
  var todayCount = rows.filter(function (r) { return r.counted && r.date === iso; }).length;
  var safe = safeToSpend(month);
  var shown = month === "all" ? monthOf(iso) : month;
  var isCur = shown === monthOf(iso);
  var left = isCur ? daysLeftInMonth(iso) : MX.daysInMonth(shown);
  var dim = MX.daysInMonth(shown);

  return el("div", { class: "qgrid" }, [
    qcard("Today", money(today), todayCount + (todayCount === 1 ? " transaction" : " transactions"), "wallet", "var(--accent)", function () {
      global.App.openDaySheet(iso, rows);
    }),
    qcard("Yesterday", money(yest), yesterdayCount + (yesterdayCount === 1 ? " transaction" : " transactions"), "clock", "var(--info)", function () {
      global.App.openDaySheet(MX.addDays(iso, -1), rows);
    }),
    qcard("Safe to spend", safe.value === null ? "Set income" : money(safe.value), safe.value === null ? "Tap to add your income" : "per day \u00b7 " + safe.left + (safe.isCurrent ? " days left" : " days in the month"), "target", "var(--recv)", function () {
      openSafeSheet(safe);
    }),
    qcard(isCur ? "Days left" : "Days in month", String(left), (isCur ? "of " + dim + " in " : "in ") + new Date(shown + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long" }), "calendar", "var(--savings)", function () {
      U.navigate("/daily");
    })
  ]);
  function qcard(label, value, foot, ic, color, onclick) {
    var vNode = el("div", { class: "qcard-value num" }, value);
    if (typeof value === "string" && /^EGP/.test(value)) {
      var num = Number(value.replace(/[^\d.-]/g, ""));
      if (isFinite(num)) U.countUp(vNode, num, function (v) { return money(v); }, { key: label });
    }
    return el("button", { class: "qcard", type: "button", onclick: function () { U.haptic(); onclick(); } }, [
      el("div", { class: "qcard-top" }, [
        el("span", { class: "qcard-label" }, label),
        el("span", { class: "qcard-ico", style: { background: U.tint(color, .14), color: color } }, U.icon(ic, 15))
      ]),
      vNode,
      el("div", { class: "qcard-foot" }, foot)
    ]);
  }
}
function openSafeSheet(safe) {
  var body = el("div", { class: "stack", style: { gap: "12px" } });
  if (safe.value === null) {
    body.appendChild(el("p", { class: "t2", style: { fontSize: "13px", lineHeight: "1.6" } },
      "Safe to spend needs your monthly income (or a monthly budget). Add it once and this card shows what you can spend per day for the rest of the month."));
    body.appendChild(el("button", { class: "chip is-on", type: "button", style: { height: "38px" }, onclick: function () { U.closeTopSheet(); openIncomeSheet(); } }, [U.icon("plus", 15), "Add monthly income"]));
  } else {
    var iso = todayISO(), mth = safe.month || monthOf(iso), rows = monthRows(mth);
    var m = MX.moneyOut(rows);
    var fixedLeft = safe.fixedLeft || 0;
    body.appendChild(el("div", { class: "kpis" }, [
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Per day"), el("div", { class: "k-val" }, money(safe.value))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Days left"), el("div", { class: "k-val" }, String(safe.left))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, safe.basis === "income" ? "Income" : "Budget"), el("div", { class: "k-val" }, money(safe.basis === "income" ? State.income : State.budget))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Left to divide"), el("div", { class: "k-val" }, money(safe.base))])
    ]));
    body.appendChild(el("p", { class: "muted", style: { fontSize: "12px", lineHeight: "1.6" } },
      "Left to divide = " + (safe.basis === "income" ? "income" : "budget") + " \u2212 what you already spent (" + money(m.spending) + ") \u2212 savings set aside (" + money(m.savings) + ") \u2212 fixed costs still to pay (" + money(fixedLeft) + ") \u2212 what you owe (" + money(m.payables) + "). Money lent to others is not counted as available, and a receivable you have not been paid back yet is never counted as cash."));
  }
  U.openSheet({ title: "Safe to spend", sub: safe.isCurrent ? "A per-day figure for the rest of the month" : "A per-day figure across " + monthLabel(safe.month), body: body });
}
function openIncomeSheet() {
  var input = el("input", { type: "number", inputmode: "decimal", placeholder: "e.g. 11703", value: isFinite(State.income) ? String(State.income) : "", style: { width: "100%", height: "46px", padding: "0 14px", borderRadius: "13px", background: "var(--card)", border: "1px solid var(--border-2)", fontSize: "16px", fontVariantNumeric: "tabular-nums" } });
  var body = el("div", { class: "stack", style: { gap: "12px" } }, [
    el("p", { class: "muted", style: { fontSize: "12.5px", lineHeight: "1.6" } }, "Your monthly income, in EGP. It stays on this phone only - nothing is sent anywhere or written to the sheet."),
    input,
    el("button", {
      class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center" },
      onclick: function () {
        var v = Number(input.value);
        State.income = isFinite(v) && v > 0 ? v : null;
        U.store.set("income", State.income);
        U.closeTopSheet(); U.toast(State.income ? "Income saved" : "Income cleared"); render();
      }
    }, "Save")
  ]);
  U.openSheet({ title: "Monthly income", sub: "Used for safe-to-spend and the share of income spent", body: body });
}

function txRow(r, opts) {
  opts = opts || {};
  var color = U.catColor(r.category);
  var amount = (r.kind === "refund" ? -r.amount : r.amount);
  var cls = r.kind === "savings" ? "savings" : r.kind === "receivable" ? "recv" : r.kind === "payable" ? "pay" : r.kind === "refund" ? "pos" : "";
  var sign = r.kind === "refund" ? "+" : r.kind === "savings" ? "" : "";
  var row = el("button", {
    class: "row", type: "button",
    onclick: function () { U.haptic(6); openTxSheet(r); }
  }, [
    el("span", { class: "row-ico", style: { background: U.tint(color, .14), color: color } }, U.icon(U.catIcon(r.category), 17)),
    el("span", { class: "row-main" }, [
      el("span", { class: "row-title" }, r.description || r.category || "Row"),
      el("span", { class: "row-sub" }, [r.category || "Uncategorized", r.subcategory ? " \u00b7 " + r.subcategory : "", opts.hideDate ? "" : " \u00b7 " + U.fmtDay(r.date)].join(""))
    ]),
    el("span", { class: "row-amt " + cls + (r.returned ? " muted" : "") }, (sign || "") + money(amount))
  ]);
  return row;
}
function openTxSheet(r) {
  var color = U.catColor(r.category);
  var body = el("div", { class: "stack", style: { gap: "10px" } });
  body.appendChild(el("div", { class: "between" }, [
    el("div", { class: "hstack" }, [
      el("span", { class: "row-ico", style: { background: U.tint(color, .14), color: color } }, U.icon(U.catIcon(r.category), 18)),
      el("div", {}, [el("div", { style: { fontWeight: "650" } }, r.description || "Row"), el("div", { class: "muted", style: { fontSize: "12px" } }, [r.category, r.subcategory].filter(Boolean).join(" \u00b7 "))])
    ]),
    el("div", { class: "num", style: { fontSize: "18px", fontWeight: "700" } }, money(r.kind === "refund" ? -r.amount : r.amount))
  ]));
  var facts = [
    ["Date", U.fmtDayLong(r.date)],
    ["Type", ({ expense: "Expense", refund: "Refund", savings: "Savings", receivable: "Money lent out", payable: "Money you owe" })[r.kind] || r.kind],
    ["Status", r.returned ? "Returned" + (r.returnedOn ? " \u00b7 " + U.fmtDay(r.returnedOn) : "") : (r.status || "Recorded")],
    ["Counted in spending", r.counted ? "Yes" : "No"],
    ["Sheet row", "#" + r.row],
    ["Row id", r.id]
  ];
  if (r.payment) facts.push(["Payment", r.payment]);
  if (r.notes) facts.push(["Notes", r.notes]);
  if (r.source) facts.push(["Source", r.source]);
  body.appendChild(el("div", { class: "hr" }));
  facts.forEach(function (f) {
    body.appendChild(el("div", { class: "between", style: { padding: "5px 0" } }, [
      el("span", { class: "muted", style: { fontSize: "12.5px" } }, f[0]),
      el("span", { style: { fontSize: "12.5px", fontWeight: "600", textAlign: "right", maxWidth: "62%" } }, f[1])
    ]));
  });
  U.openSheet({ title: "Transaction", sub: U.fmtDayLong(r.date), body: body });
}

/* recent transactions */
function recentCard(month) {
  var rows = monthRows(month).filter(function (r) { return r.counted || r.kind !== "expense"; });
  rows.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || b.row - a.row; });
  var top = rows.slice(0, 5);
  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "Recent transactions"),
        el("div", { class: "card-sub" }, top.length ? "Latest " + top.length + " in " + monthLabel(month) : "Nothing in this month")
      ]),
      el("button", { class: "textlink", type: "button", onclick: function () { U.navigate("/transactions"); } }, ["View all", U.icon("chevright", 13)])
    ])
  ]);
  if (!top.length) {
    card.appendChild(emptyBlock("receipt", "No rows yet", month === monthOf(todayISO()) ? "Nothing logged in this month so far." : "This month has no rows."));
  } else {
    var list = el("div", { class: "rows" });
    top.forEach(function (r) { list.appendChild(txRow(r)); });
    card.appendChild(list);
  }
  return card;
}
function emptyBlock(ic, title, sub) {
  return el("div", { class: "empty" }, [
    el("div", { class: "e-ico" }, U.icon(ic, 18)),
    el("div", { class: "e-title" }, title),
    el("div", { class: "e-sub" }, sub)
  ]);
}

/* category card */
function categoryCard(month) {
  var s = monthStats(month);
  var cats = s.cats.filter(function (c) { return c.net > 0; }).slice(0, 5);
  var total = s.cats.reduce(function (a, c) { return a + Math.max(c.net, 0); }, 0);
  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "Where it went"),
        el("div", { class: "card-sub" }, cats.length ? total ? U.fmtPct(cats[0].net / total) + " of spending is " + cats[0].category : "" : "No spending in this range")
      ]),
      el("button", { class: "textlink", type: "button", onclick: function () { U.navigate("/analytics"); } }, ["Analytics", U.icon("chevright", 13)])
    ])
  ]);
  if (!cats.length) { card.appendChild(emptyBlock("pie", "No spending", "Nothing counted in " + monthLabel(month) + ".")); return card; }
  var wrap = el("div", { class: "donut-wrap" }, [
    el("div", { class: "donut" }, [
      U.donut(cats.map(function (c) { return { value: c.net, color: U.catColor(c.category) }; }), { size: 118, stroke: 12 }),
      el("div", { class: "donut-center" }, [
        el("div", { class: "dc-val num" }, money(s.totals.net)),
        el("div", { class: "dc-lab" }, "spent")
      ])
    ]),
    el("div", { class: "stack", style: { gap: "7px", flex: "1", minWidth: "0" } },
      cats.map(function (c) {
        return el("button", {
          class: "between", type: "button", style: { width: "100%", textAlign: "left" },
          onclick: function () { U.navigate("/analytics"); }
        }, [
          el("span", { class: "hstack", style: { gap: "7px", minWidth: "0" } }, [
            el("i", { style: { width: "7px", height: "7px", borderRadius: "2px", background: U.catColor(c.category), flex: "0 0 auto" } }),
            el("span", { style: { fontSize: "12.5px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, c.category)
          ]),
          el("span", { class: "num muted", style: { fontSize: "12px", fontWeight: "600" } }, U.fmtPct(c.net / total))
        ]);
      })
    )
  ]);
  card.appendChild(wrap);
  return card;
}

/* --------------------------------------------------------------- home page */
registerPage("/", function () {
  var month = activeMonth();
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  var iso = todayISO();
  if (month === monthOf(iso) && !monthRows(month).length && monthsWithData().length) {
    var latest = monthsWithData()[0];
    wrap.appendChild(el("button", {
      class: "card tight", type: "button", style: { textAlign: "left", borderColor: "var(--accent-line)" },
      onclick: function () { State.month = latest; render(); }
    }, el("div", { class: "between" }, [
      el("div", {}, [
        el("div", { style: { fontSize: "13px", fontWeight: "650" } }, "Nothing logged in " + MX.monthText(month) + " yet"),
        el("div", { class: "muted", style: { fontSize: "11.5px", marginTop: "2px" } }, "The sheet starts in " + MX.monthText(latest))
      ]),
      el("span", { class: "textlink" }, [MX.monthText(latest), U.icon("chevright", 13)])
    ])));
  }
  if (State.error) {
    wrap.appendChild(el("div", { class: "card", style: { borderColor: "var(--neg)" } }, [
      el("div", { style: { fontWeight: "650", marginBottom: "4px" } }, "Could not read the sheet"),
      el("div", { class: "muted", style: { fontSize: "12.5px" } }, State.error + (State.stale ? ". You are seeing the last data that loaded." : ".") + " Pull down or tap refresh."),
      el("button", { class: "chip is-on", type: "button", style: { marginTop: "10px" }, onclick: function () { load(true); } }, "Try again")
    ]));
  }
  wrap.appendChild(heroCard(month));
  wrap.appendChild(quickStats(month));
  if (global.Coach && global.Coach.homeCard) {
    var coachCard = global.Coach.homeCard();
    if (coachCard) wrap.appendChild(coachCard);
  }
  wrap.appendChild(recentCard(month));
  wrap.appendChild(categoryCard(month));
  var cards = wrap.querySelectorAll(".hero,.qcard,.card");
  U.stagger(Array.prototype.slice.call(cards), 30);
  return wrap;
});

global.App = {
  State: State, load: load, render: function () { render(); }, buildShell: buildShell,
  renderRoute: renderRoute, money: money, moneyShort: moneyShort,
  monthRows: monthRows, monthStats: monthStats, activeMonth: activeMonth,
  monthLabel: monthLabel, todayISO: todayISO, monthOf: monthOf,
  txRow: txRow, openTxSheet: openTxSheet, emptyBlock: emptyBlock,
  fixedMonthly: fixedMonthly, dayTotalOn: dayTotalOn, daysLeftInMonth: daysLeftInMonth,
  isFixedRow: isFixedRow, consumptionRows: consumptionRows,
  safeToSpend: safeToSpend, setDupDecision: setDupDecision, reparseWithDecisions: reparseWithDecisions,
  openIncomeSheet: openIncomeSheet, openDaySheet: null,
  paintShell: paintShell, openMonthSheet: openMonthSheet,
  monthsWithData: monthsWithData, isCurrentMonth: isCurrentMonth
};
})(window);
