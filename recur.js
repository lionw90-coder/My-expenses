/* MyExpenses 2.0 - recurring expenses and subscriptions.
   Everything here is worked out from the rows already in the sheet: nothing is
   added, nothing is written back, and nothing is guessed about a row that is
   not there. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

/* ---------------------------------------------------------------- helpers */
function norm(s) {
  return String(s || "").toLowerCase()
    .replace(/[0-9\u0660-\u0669]/g, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ").trim();
}
function median(arr) {
  if (!arr.length) return 0;
  var s = arr.slice().sort(function (a, b) { return a - b; });
  var m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function uniq(arr) {
  var seen = {}, out = [];
  arr.forEach(function (x) { if (!seen[x]) { seen[x] = 1; out.push(x); } });
  return out;
}

/* -------------------------------------------------------------- detection */
/* A series is a description+category that shows up in at least two different
   months, about a month apart (20-45 days), for a similar amount each time. */
function detect(rows, opts) {
  opts = opts || {};
  var skip = opts.skipCategories || [];
  var groups = {};
  (rows || []).forEach(function (r) {
    if (!r.counted || r.kind !== "expense" || !r.date) return;
    if (skip.indexOf(String(r.category || "")) >= 0) return;
    var key = norm(r.description) + "|" + String(r.category || "");
    if (norm(r.description).length < 3) return;
    (groups[key] = groups[key] || []).push(r);
  });
  var out = [];
  Object.keys(groups).forEach(function (key) {
    var list = groups[key].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    if (list.length < 2) return;
    var months = uniq(list.map(function (r) { return r.date.slice(0, 7); }));
    if (months.length < 2) return;
    var gaps = [];
    for (var i = 1; i < list.length; i++) gaps.push(MX.dayDiff(list[i - 1].date, list[i].date));
    var gap = median(gaps);
    if (!(gap >= 20 && gap <= 45)) return;
    var amounts = list.map(function (r) { return r.amount; });
    var amount = median(amounts);
    if (!(amount > 0)) return;
    var near = amounts.filter(function (a) { return Math.abs(a - amount) <= Math.max(amount * 0.25, 15); }).length;
    if (near / amounts.length < 0.6) return;
    var last = list[list.length - 1];
    var next = MX.addDays(last.date, Math.round(gap));
    var today = MX.today();
    var guard = 0;
    while (next < today && guard < 24) { next = MX.addDays(next, Math.round(gap)); guard++; }
    var confidence = (list.length >= 3 && gap >= 26 && gap <= 35) ? "high" : "medium";
    out.push({
      key: key,
      name: last.description || last.category || "Row",
      category: last.category, subcategory: last.subcategory,
      amount: MX.round2(amount), gap: Math.round(gap),
      last: last.date, next: next, nextRaw: MX.addDays(last.date, Math.round(gap)),
      count: list.length, months: months, confidence: confidence,
      rows: list
    });
  });
  return out.sort(function (a, b) { return String(a.next).localeCompare(String(b.next)); });
}

var FIXED_CATS = ["Housing", "Bills & Subscriptions"];
function addMonths(iso, n) {
  var y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) + n, d = Number(iso.slice(8, 10));
  var dt = new Date(Date.UTC(y, m - 1, 1));
  var dim = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  var day = Math.min(d, dim);
  var mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return dt.getUTCFullYear() + "-" + mm + "-" + String(day).padStart(2, "0");
}
function fixedSeries(rows) {
  var groups = {};
  (rows || []).forEach(function (r) {
    if (!r.counted || r.kind !== "expense" || !r.date) return;
    if (FIXED_CATS.indexOf(String(r.category || "")) < 0) return;
    var key = norm(r.description) + "|" + String(r.category || "");
    (groups[key] = groups[key] || []).push(r);
  });
  var today = MX.today();
  return Object.keys(groups).map(function (key) {
    var list = groups[key].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var last = list[list.length - 1];
    var next = addMonths(last.date, 1);
    var guard = 0;
    while (next < today && guard < 24) { next = addMonths(next, 1); guard++; }
    return {
      key: key, name: last.description || last.category || "Row",
      category: last.category, subcategory: last.subcategory,
      amount: MX.round2(last.amount), gap: 30, last: last.date,
      next: next, nextRaw: next, count: list.length,
      months: uniq(list.map(function (r) { return r.date.slice(0, 7); })),
      confidence: "fixed", rows: list
    };
  }).sort(function (a, b) { return String(a.next).localeCompare(String(b.next)); });
}

/* Things he buys over and over without a monthly rhythm - not a subscription,
   but still a pattern worth seeing. */
function repeated(rows, opts) {
  opts = opts || {};
  var since = opts.since || null;
  var groups = {};
  (rows || []).forEach(function (r) {
    if (!r.counted || r.kind !== "expense" || !r.date) return;
    if (since && r.date < since) return;
    var n = norm(r.description);
    if (n.length < 3) return;
    var key = n + "|" + String(r.category || "");
    var g = groups[key] || (groups[key] = { name: r.description, category: r.category, count: 0, total: 0, dates: [] });
    g.count++; g.total += r.amount; g.dates.push(r.date);
  });
  return Object.keys(groups).map(function (k) { return groups[k]; })
    .filter(function (g) { return g.count >= 4; })
    .sort(function (a, b) { return b.total - a.total; })
    .slice(0, 5)
    .map(function (g) {
      return { name: g.name, category: g.category, count: g.count, total: MX.round2(g.total), avg: MX.round2(g.total / g.count) };
    });
}

/* -------------------------------------------------------------------- page */
function recurringPage() {
  var rows = A.State.tx;
  var fixed = fixedSeries(rows);
  var series = detect(rows, { skipCategories: FIXED_CATS });
  var all = fixed.concat(series);
  var month = A.activeMonth();
  var thisMonth = all.filter(function (s) { return s.nextRaw.slice(0, 7) === (month === "all" ? MX.monthOf(MX.today()) : month); });
  var monthly = all.reduce(function (a, s) { return a + s.amount; }, 0);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  var head = el("section", { class: "card" }, [
    el("div", { class: "label" }, "Recurring a month"),
    el("div", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em", marginTop: "4px" } }, A.money(monthly)),
    el("div", { class: "between", style: { marginTop: "10px" } }, [
      el("span", { class: "muted", style: { fontSize: "12px" } }, all.length + (all.length === 1 ? " item" : " items") + " tracked"),
      el("span", { class: "muted", style: { fontSize: "12px" } }, thisMonth.length + " due in " + A.monthLabel(month === "all" ? MX.monthOf(MX.today()) : month))
    ]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Worked out from your own rows: the same description and category, paid in different months, about a month apart, for a similar amount. Nothing is added to the sheet and no amount here is a promise.")
  ]);
  wrap.appendChild(head);

  function seriesRow(s) {
    var color = U.catColor(s.category);
    return el("button", {
      class: "row", type: "button", style: { padding: "12px 0" },
      onclick: function () { U.haptic(6); openSeries(s); }
    }, [
      el("span", { class: "row-ico", style: { background: U.tint(color, .14), color: color } }, U.icon(U.catIcon(s.category), 17)),
      el("span", { class: "row-main" }, [
        el("span", { class: "row-title" }, s.name),
        el("span", { class: "row-sub" }, [s.category || "Uncategorized", " \u00b7 next ", U.fmtDay(s.next), s.confidence === "fixed" ? "" : " \u00b7 " + s.count + " times"].join(""))
      ]),
      el("span", { class: "row-amt num" }, A.money(s.amount))
    ]);
  }
  if (fixed.length) {
    var fcard = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    fcard.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Fixed every month"));
    fixed.forEach(function (s) { fcard.appendChild(seriesRow(s)); });
    wrap.appendChild(fcard);
  }

  if (!series.length) {
    wrap.appendChild(el("section", { class: "card" }, [
      A.emptyBlock("repeat", "No monthly series yet", "A description has to be paid in two different months, about a month apart, before the app calls it recurring. Rent and bills above are already counted as monthly.")
    ]));
  } else {
    var list = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    list.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Detected from your rows"));
    series.forEach(function (s) {
      list.appendChild(seriesRow(s));
    });
    wrap.appendChild(list);
  }

  var rep = repeated(rows, { since: MX.addDays(MX.today(), -90) });
  if (rep.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Also repeating"));
    card.appendChild(el("div", { class: "muted", style: { fontSize: "11.5px", padding: "0 0 6px", lineHeight: "1.55" } },
      "Bought four times or more in the last 90 days, without a monthly rhythm. These are habits, not bills."));
    rep.forEach(function (g) {
      card.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("div", {}, [
          el("div", { style: { fontSize: "12.5px" } }, g.name),
          el("div", { class: "muted", style: { fontSize: "11px" } }, g.count + " times \u00b7 " + A.money(g.avg) + " each")
        ]),
        el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "650" } }, A.money(g.total))
      ]));
    });
    wrap.appendChild(card);
  }

  wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px 6px", lineHeight: "1.55" } },
    "Recurring items are read-only: the app never writes a row, never moves money and never assumes a payment went through."));
  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;

  function openSeries(s) {
    var body = el("div", { class: "stack", style: { gap: "12px" } });
    body.appendChild(el("div", { class: "kpis" }, [
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Each time"), el("div", { class: "k-val" }, A.money(s.amount))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Every"), el("div", { class: "k-val" }, s.gap + " days")]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Next"), el("div", { class: "k-val" }, U.fmtDay(s.next))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Seen"), el("div", { class: "k-val" }, s.count + " times")])
    ]));
    body.appendChild(el("p", { class: "muted", style: { fontSize: "12px", lineHeight: "1.6" } },
      "Detected because it was paid in " + s.months.length + " different months for about the same amount, roughly " + s.gap + " days apart. " +
      (s.confidence === "fixed" ? "Counted as a fixed monthly cost because it is rent or a bill: it stays in the month total and out of daily consumption."
        : s.confidence === "high" ? "High confidence: at least three payments at a steady monthly gap."
        : "Medium confidence: two payments so far, so the next date can move.")));
    var list = el("div", { class: "rows" });
    s.rows.slice().reverse().forEach(function (r) { list.appendChild(A.txRow(r, { hideDate: false })); });
    body.appendChild(list);
    U.openSheet({ title: s.name, sub: (s.category || "Uncategorized") + " \u00b7 next around " + U.fmtDay(s.next), body: body });
  }
}

function recurringSummary() {
  var rows = A.State.tx;
  var all = fixedSeries(rows).concat(detect(rows, { skipCategories: FIXED_CATS }));
  return { count: all.length, monthly: MX.round2(all.reduce(function (a, s) { return a + s.amount; }, 0)) };
}

global.registerPage("/more/recurring", recurringPage);
global.Recurring = { detect: detect, fixed: fixedSeries, repeated: repeated, summary: recurringSummary, norm: norm };
})(window);
