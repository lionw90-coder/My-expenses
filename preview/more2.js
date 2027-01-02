/* MyExpenses 2.0 - More hub and its sections. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

function rowItem(icon, title, sub, onclick, opts) {
  opts = opts || {};
  return el("button", {
    class: "row", type: "button", style: { padding: "13px 0" },
    onclick: function () { if (opts.disabled) return; U.haptic(6); onclick(); }
  }, [
    el("span", { class: "row-ico", style: { background: opts.color ? U.tint(opts.color, .14) : "rgba(255,255,255,.04)", color: opts.color || "var(--text-2)" } }, U.icon(icon, 17)),
    el("span", { class: "row-main" }, [
      el("span", { class: "row-title" }, title),
      sub ? el("span", { class: "row-sub" }, sub) : null
    ]),
    opts.pill ? el("span", { class: "pill " + (opts.pillTone || "") }, opts.pill) : null,
    opts.disabled ? null : U.icon("chevright", 15)
  ]);
}
function group(title, items) {
  var card = el("section", { class: "card", style: { padding: "6px 16px 10px" } });
  if (title) card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, title));
  items.forEach(function (i) { if (i) card.appendChild(i); });
  return card;
}

/* ------------------------------------------------------------------ hub */
function hub() {
  var month = A.activeMonth();
  var m = MX.moneyOut(A.monthRows(month));
  var recv = MX.receivables(A.monthRows(month));
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  wrap.appendChild(group("Money", [
    rowItem("list", "Transactions", A.State.tx.length + " rows \u00b7 search and filters", function () { U.navigate("/transactions"); }),
    rowItem("piggy", "Savings", A.money(m.savings) + " set aside this month", function () { U.navigate("/more/savings"); }, { color: "#8B8CFF" }),
    rowItem("coins", "Receivables", recv.outstanding ? A.money(recv.outstanding) + " owed to you" : "Nothing outstanding", function () { U.navigate("/more/receivables"); }, { color: "#FFB457" }),
    rowItem("card", "Payables", m.payables ? A.money(m.payables) + " you owe" : "Nothing owed", function () { U.navigate("/more/payables"); }, { color: "#FF647C" }),
    rowItem("wallet", "Monthly income", isFinite(A.State.income) ? A.money(A.State.income) : "Not set yet", function () { A.openIncomeSheet(); }, { color: "#45E6B0" })
  ]));

  wrap.appendChild(group("Card offers", [
    rowItem("card", "CIB Platinum", "Clothes, food and supermarket offers", function () { U.navigate("/more/offers"); }, { color: "#45E6B0" })
  ]));

  wrap.appendChild(group("Planning", [
    rowItem("target", "Budgets", budgetSub(), function () { U.navigate("/more/budgets"); }, { color: "#45E6B0" }),
    rowItem("gift", "Financial goals", goalsSub(), function () { U.navigate("/more/goals"); }, { color: "#8B8CFF" }),
    rowItem("repeat", "Recurring", recurringSub(), function () { U.navigate("/more/recurring"); }, { color: "#6CC4E0" }),
    rowItem("copy", "Duplicates & currency", dupesSub(), function () { U.navigate("/more/duplicates"); }, { color: "#FFB457", pill: dupesPill(), pillTone: "warn" }),
    rowItem("tag", "Categories", "Every category and sub-category", function () { U.navigate("/analytics"); })
  ]));

  wrap.appendChild(group("App", [
    rowItem("database", "Data & sync", A.State.tx.length + " rows \u00b7 last read " + lastRead(), function () { U.navigate("/more/sync"); }),
    rowItem("lock", "Privacy", A.State.privacy ? "Amounts are hidden" : "Amounts are visible", function () { U.navigate("/more/preferences"); }),
    rowItem("settings", "Preferences", "Appearance, income, about", function () { U.navigate("/more/preferences"); })
  ]));

  wrap.appendChild(group("Also here", [
    rowItem("receipt", "December review", "The month-end review page", function () { location.href = "review.html"; }, { color: "#45E6B0" }),
    rowItem("layers", "Previous version", "The v32 app, unchanged", function () { location.href = "legacy.html"; })
  ]));

  wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "4px 0 8px" } },
    "MyExpenses 2.0 \u00b7 reads your shared Google Sheet directly. No key, no account, nothing stored on a server."));
  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;
}
function budgetSub() {
  var P = global.Plan; if (!P) return "Category limits and alerts";
  var b = P.budgets(), n = Object.keys(b.categories).length;
  if (!b.monthly && !n) return "No budget set yet";
  return (b.monthly ? A.money(b.monthly) + " a month" : "No monthly total") + (n ? " \u00b7 " + n + (n === 1 ? " category limit" : " category limits") : "");
}
function goalsSub() {
  var P = global.Plan; if (!P) return "Save toward a target";
  var g = P.goals();
  if (!g.length) return "No goals yet";
  var saved = g.reduce(function (a, x) { return a + (Number(x.saved) || 0); }, 0);
  var target = g.reduce(function (a, x) { return a + (Number(x.target) || 0); }, 0);
  return A.money(saved) + " of " + A.money(target) + " \u00b7 " + g.length + (g.length === 1 ? " goal" : " goals");
}
function recurringSub() {
  var R = global.Recurring; if (!R) return "Expected next payments";
  var s = R.summary();
  if (!s.count) return "Nothing recurring yet";
  return s.count + (s.count === 1 ? " series" : " series") + " \u00b7 " + A.money(s.monthly) + " a month";
}
function dupesSub() {
  var D = global.Dupes; if (!D) return "Duplicate rows and other currencies";
  var s = D.summary();
  var bits = [];
  if (s.pending) bits.push(s.pending + " to review");
  if (s.currency) bits.push(s.currency + " in another currency");
  if (!bits.length) return s.marked ? s.marked + " marked duplicate" : "Nothing to review";
  return bits.join(" \u00b7 ");
}
function dupesPill() {
  var D = global.Dupes; if (!D) return null;
  var s = D.summary();
  var n = s.pending + s.currency;
  return n ? String(n) : null;
}
function lastRead() {
  if (!A.State.fetchedAt) return "\u2014";
  var d = new Date(A.State.fetchedAt);
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/* --------------------------------------------------------------- savings */
function savingsPage() {
  var rows = A.State.tx.filter(function (r) { return r.kind === "savings"; });
  var month = A.activeMonth();
  var monthRows = A.monthRows(month).filter(function (r) { return r.kind === "savings"; });
  var total = rows.reduce(function (a, r) { return a + r.amount; }, 0);
  var thisMonth = monthRows.reduce(function (a, r) { return a + r.amount; }, 0);
  var byMonth = {};
  rows.forEach(function (r) { if (r.date) byMonth[r.date.slice(0, 7)] = (byMonth[r.date.slice(0, 7)] || 0) + r.amount; });
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "label" }, "Recorded savings"),
    el("div", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em", marginTop: "4px" } }, A.money(total)),
    el("div", { class: "between", style: { marginTop: "10px" } }, [
      el("span", { class: "muted", style: { fontSize: "12px" } }, "This month"),
      el("span", { class: "num", style: { fontWeight: "650" } }, A.money(thisMonth))
    ]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Savings are what you moved aside, not your bank balance. They never count as spending, and they are not assumed to equal what is in the account today.")
  ]));
  if (rows.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "History"));
    Object.keys(byMonth).sort().reverse().forEach(function (mth) {
      card.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { style: { fontSize: "12.5px" } }, MX.monthText(mth)),
        el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "650", color: "var(--savings)" } }, A.money(byMonth[mth]))
      ]));
    });
    wrap.appendChild(card);
    var list = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    list.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Rows"));
    var rowsEl = el("div", { class: "rows" });
    rows.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (r) { rowsEl.appendChild(A.txRow(r)); });
    list.appendChild(rowsEl);
    wrap.appendChild(list);
  }
  return wrap;
}

/* ---------------------------------------------------------- receivables */
function receivablesPage() {
  var rows = A.State.tx.filter(function (r) { return r.kind === "receivable"; });
  var agg = MX.receivables(rows);
  var iso = A.todayISO();
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "kpis" }, [
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Outstanding"), el("div", { class: "k-val", style: { color: "var(--recv)" } }, A.money(agg.outstanding))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Returned"), el("div", { class: "k-val", style: { color: "var(--pos)" } }, A.money(agg.returned))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "People / rows"), el("div", { class: "k-val" }, String(agg.open.length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Lent in total"), el("div", { class: "k-val" }, A.money(agg.total))])
    ]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Money you lent is not spending. When it comes back it is not income either - it only closes the row.")
  ]));
  var open = agg.open.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
  card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Outstanding"));
  if (!open.length) card.appendChild(A.emptyBlock("coins", "Nothing outstanding", "Everyone has paid you back."));
  else {
    var list = el("div", { class: "rows" });
    open.forEach(function (r) {
      var days = r.date ? MX.dayDiff(r.date, iso) : null;
      list.appendChild(el("button", { class: "row", type: "button", onclick: function () { A.openTxSheet(r); } }, [
        el("span", { class: "row-ico", style: { background: "rgba(255,180,87,.14)", color: "var(--recv)" } }, U.icon("coins", 17)),
        el("span", { class: "row-main" }, [
          el("span", { class: "row-title" }, r.description || "Lent"),
          el("span", { class: "row-sub" }, [U.fmtDay(r.date), days !== null ? days + " days outstanding" : "", r.status].filter(Boolean).join(" \u00b7 "))
        ]),
        el("span", { class: "row-amt recv" }, A.money(r.amount))
      ]));
    });
    card.appendChild(list);
  }
  wrap.appendChild(card);
  if (agg.returnedRows.length) {
    var back = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    back.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Returned"));
    var l2 = el("div", { class: "rows" });
    agg.returnedRows.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (r) {
      l2.appendChild(el("button", { class: "row", type: "button", onclick: function () { A.openTxSheet(r); } }, [
        el("span", { class: "row-ico", style: { background: "rgba(69,230,176,.12)", color: "var(--pos)" } }, U.icon("check", 17)),
        el("span", { class: "row-main" }, [
          el("span", { class: "row-title" }, r.description || "Lent"),
          el("span", { class: "row-sub" }, [U.fmtDay(r.date), r.returnedOn ? "returned " + U.fmtDay(r.returnedOn) : "returned"].join(" \u00b7 "))
        ]),
        el("span", { class: "row-amt pos" }, A.money(r.amount))
      ]));
    });
    back.appendChild(l2);
    wrap.appendChild(back);
  }
  return wrap;
}

/* --------------------------------------------------------------- payables */
function payablesPage() {
  var rows = A.State.tx.filter(function (r) { return r.kind === "payable"; });
  var total = rows.reduce(function (a, r) { return a + r.amount; }, 0);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "label" }, "Money you owe"),
    el("div", { class: "num", style: { fontSize: "28px", fontWeight: "700", letterSpacing: "-.03em", color: "var(--neg)", marginTop: "4px" } }, A.money(total)),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Owed money counts in the month total and in money out, but it is not spending - you did not buy anything with it.")
  ]));
  if (rows.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Rows"));
    var list = el("div", { class: "rows" });
    rows.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (r) {
      list.appendChild(el("button", { class: "row", type: "button", onclick: function () { A.openTxSheet(r); } }, [
        el("span", { class: "row-ico", style: { background: "rgba(255,100,124,.13)", color: "var(--neg)" } }, U.icon("card", 17)),
        el("span", { class: "row-main" }, [
          el("span", { class: "row-title" }, r.description || "Owed"),
          el("span", { class: "row-sub" }, [U.fmtDay(r.date), r.subcategory].filter(Boolean).join(" \u00b7 "))
        ]),
        el("span", { class: "row-amt pay" }, A.money(r.amount))
      ]));
    });
    card.appendChild(list);
    wrap.appendChild(card);
  }
  return wrap;
}

/* -------------------------------------------------------------- data & sync */
function syncPage() {
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "kpis" }, [
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Rows read"), el("div", { class: "k-val" }, String(A.State.tx.length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Last read"), el("div", { class: "k-val" }, lastRead())]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Months"), el("div", { class: "k-val" }, String(A.monthsWithData().length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Sheet issues"), el("div", { class: "k-val" }, String(A.State.issues.length))])
    ]),
    el("div", { class: "hr" }),
    el("button", { class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center", width: "100%" }, onclick: function () { A.load(true); } }, [U.icon("refresh", 15), "Read the sheet again"]),
    el("a", { class: "chip", href: "https://docs.google.com/spreadsheets/d/" + MX.SHEET_ID + "/edit", target: "_blank", rel: "noopener", style: { height: "42px", justifyContent: "center", width: "100%", marginTop: "8px" } }, [U.icon("database", 15), "Open the Google Sheet"]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "12px", lineHeight: "1.55" } },
      "The app reads the tab \u201c" + MX.SHEET_NAME + "\u201d through the sheet's shared link. Nothing is written back, and nothing is stored on a server.")
  ]));
  if (A.State.issues.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Rows the app could not read cleanly"));
    A.State.issues.slice(0, 20).forEach(function (i) {
      card.appendChild(el("div", { style: { padding: "8px 0", borderTop: "1px solid var(--border)", fontSize: "12px" } }, i.message || String(i)));
    });
    wrap.appendChild(card);
  }
  return wrap;
}

/* -------------------------------------------------------------- preferences */
function preferencesPage() {
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  var privSwitch = el("button", {
    class: "chip" + (A.State.privacy ? " is-on" : ""), type: "button",
    onclick: function () { togglePrivacy(); }
  }, [U.icon(A.State.privacy ? "eyeoff" : "eye", 15), A.State.privacy ? "Amounts hidden" : "Amounts visible"]);
  var incomeBtn = el("button", { class: "chip", type: "button", onclick: function () { A.openIncomeSheet(); } }, [U.icon("wallet", 15), isFinite(A.State.income) ? A.money(A.State.income) : "Set income"]);
  wrap.appendChild(group("", [
    el("div", { class: "stack", style: { gap: "8px", padding: "10px 0" } }, [
      el("div", { class: "label" }, "Privacy mode"),
      el("div", { class: "muted", style: { fontSize: "12px" } }, "Hides every amount behind dots, for when someone is looking over your shoulder."),
      privSwitch
    ]),
    el("div", { class: "stack", style: { gap: "8px", padding: "10px 0", borderTop: "1px solid var(--border)" } }, [
      el("div", { class: "label" }, "Monthly income"),
      el("div", { class: "muted", style: { fontSize: "12px" } }, "Stored on this phone only. Used for safe-to-spend and the share of income spent."),
      incomeBtn
    ])
  ]));
  wrap.appendChild(group("About", [
    el("div", { style: { padding: "12px 0", fontSize: "12.5px", lineHeight: "1.6" } }, [
      el("div", { style: { fontWeight: "650" } }, "MyExpenses 2.0"),
      el("div", { class: "muted", style: { fontSize: "12px", marginTop: "2px" } }, "Home, Daily, Analytics, Transactions, Smart Coach, budgets and goals rebuilt. Recurring-expense detection and the duplicate review come next."),
      el("a", { class: "textlink", href: "legacy.html", style: { paddingLeft: "0", marginTop: "6px" } }, "Open the previous version (v32)")
    ])
  ]));
  return wrap;

  function togglePrivacy() {
    A.State.privacy = !A.State.privacy;
    U.store.set("privacy", A.State.privacy);
    U.haptic();
    U.clear(wrap);
    var fresh = preferencesPage();
    Array.prototype.slice.call(fresh.children).forEach(function (c) { wrap.appendChild(c); });
    A.paintShell && A.paintShell();
  }
}

/* ------------------------------------------------------------------ routes */
global.registerPage("/more", hub);
global.registerPage("/more/savings", savingsPage);
global.registerPage("/more/receivables", receivablesPage);
global.registerPage("/more/payables", payablesPage);
global.registerPage("/more/sync", syncPage);
global.registerPage("/more/preferences", preferencesPage);
})(window);
