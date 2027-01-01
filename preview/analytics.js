/* MyExpenses 2.0 - Analytics page with five sub-tabs. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

var Tab = { name: "overview" };

function monthFor() {
  var m = A.activeMonth();
  return m === "all" ? A.monthOf(A.todayISO()) : m;
}
function catTotal(cats) { return cats.reduce(function (a, c) { return a + Math.max(c.net, 0); }, 0) || 1; }

/* ------------------------------------------------------------------ overview */
function overviewTab(month) {
  var rows = A.monthRows(month);
  var totals = MX.totals(rows);
  var cats = MX.byCategory(rows).filter(function (c) { return c.net > 0; });
  var fixed = A.fixedMonthly(rows);
  var iso = A.todayISO();
  var elapsed = month === A.monthOf(iso) ? Number(iso.slice(8, 10)) : MX.daysInMonth(month);
  var consumption = MX.round2(totals.net - fixed.total);
  var fc = MX.forecast(rows, month, iso);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "Spending split"),
        el("div", { class: "card-sub" }, MX.monthText(month) + " \u00b7 " + cats.length + " categories")
      ]),
      el("span", { class: "pill" }, A.money(totals.net))
    ]),
    cats.length ? el("div", { class: "donut-wrap" }, [
      el("div", { class: "donut" }, [
        U.donut(cats.slice(0, 8).map(function (c) { return { value: c.net, color: U.catColor(c.category) }; }), { size: 128, stroke: 13 }),
        el("div", { class: "donut-center" }, [
          el("div", { class: "dc-val num" }, A.money(totals.net)),
          el("div", { class: "dc-lab" }, "spent")
        ])
      ]),
      el("div", { class: "stack", style: { gap: "6px", flex: "1", minWidth: "0" } },
        cats.slice(0, 5).map(function (c) {
          return el("div", { class: "between" }, [
            el("span", { class: "hstack", style: { gap: "6px", minWidth: "0" } }, [
              el("i", { style: { width: "7px", height: "7px", borderRadius: "2px", background: U.catColor(c.category), flex: "0 0 auto" } }),
              el("span", { style: { fontSize: "12px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, c.category)
            ]),
            el("span", { class: "num muted", style: { fontSize: "11.5px" } }, U.fmtPct(c.net / catTotal(cats)))
          ]);
        }))
    ]) : A.emptyBlock("pie", "No spending", "Nothing counted in " + MX.monthText(month) + ".")
  ]));

  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "kpis" }, [
      kpi("Spending", A.money(totals.net), totals.count + " counted rows"),
      kpi("Consumption", A.money(consumption), "rent and fixed out"),
      kpi("Average per day", A.money(elapsed ? MX.round2(totals.net / elapsed) : 0), elapsed + " days"),
      kpi("Projected month end", A.money(fc.projection), fc.incomplete ? "estimate" : "final")
    ]),
    fixed.total > 0 ? el("div", { class: "hr" }) : null,
    fixed.total > 0 ? el("div", { class: "between" }, [
      el("span", { class: "muted", style: { fontSize: "12px" } }, "Fixed monthly cost"),
      el("span", { style: { fontSize: "12.5px", fontWeight: "600" } }, A.money(fixed.total) + " \u00b7 " + fixed.rows.length + (fixed.rows.length === 1 ? " row" : " rows"))
    ]) : null,
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Rent and monthly fixed costs count in the month total and in the categories, but never in daily consumption, so they never show up as your biggest day.")
  ]));
  return wrap;
  function kpi(l, v, n) { return el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, l), el("div", { class: "k-val" }, v), el("div", { class: "k-note" }, n)]); }
}

/* ---------------------------------------------------------------- categories */
function categoriesTab(month) {
  var rows = A.monthRows(month);
  var cats = MX.byCategory(rows).filter(function (c) { return c.net > 0; });
  var total = catTotal(cats);
  var prev = MX.monthText(MX.shiftMonth(month, -1));
  var prevRows = A.monthRows(MX.shiftMonth(month, -1));
  var prevCats = MX.byCategory(prevRows);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  if (!cats.length) { wrap.appendChild(el("section", { class: "card" }, A.emptyBlock("tag", "No spending", "No categories to break down in " + MX.monthText(month) + "."))); return wrap; }

  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [el("div", { class: "card-title" }, "Categories"), el("div", { class: "card-sub" }, "Tap one for its sub-categories and rows")])
    ])
  ]);
  cats.forEach(function (c) {
    var color = U.catColor(c.category);
    var share = c.net / total;
    var prevCat = prevCats.filter(function (p) { return p.category === c.category; })[0];
    var change = prevCat && prevCat.net > 0 ? (c.net - prevCat.net) / prevCat.net : null;
    var fill = el("div", { class: "bar-fill", style: { background: color, width: "0" } });
    var btn = el("button", {
      class: "row", type: "button", style: { flexDirection: "column", alignItems: "stretch", gap: "7px", padding: "12px 0" },
      onclick: function () { openCategory(c, rows, month); }
    }, [
      el("div", { class: "hstack", style: { width: "100%" } }, [
        el("span", { class: "row-ico", style: { background: U.tint(color, .14), color: color } }, U.icon(U.catIcon(c.category), 17)),
        el("span", { class: "row-main" }, [
          el("span", { class: "row-title" }, c.category),
          el("span", { class: "row-sub" }, [c.count + (c.count === 1 ? " row" : " rows"), " \u00b7 avg " + A.money(MX.round2(c.net / Math.max(c.count, 1))), change === null ? "" : " \u00b7 " + (change > 0 ? "+" : "") + Math.round(change * 100) + "% vs " + prev].join(""))
        ]),
        el("span", { class: "row-amt" }, A.money(c.net))
      ]),
      el("div", { class: "bar-track" }, fill),
      el("div", { class: "between" }, [
        el("span", { class: "muted", style: { fontSize: "11px" } }, U.fmtPct(share) + " of spending"),
        change === null ? null : el("span", { class: "pill " + (change > 0 ? "neg" : "pos") }, (change > 0 ? "+" : "") + Math.round(change * 100) + "%")
      ])
    ]);
    card.appendChild(btn);
    requestAnimationFrame(function () { fill.style.width = Math.max(3, share * 100) + "%"; });
  });
  wrap.appendChild(card);
  return wrap;
}
function openCategory(c, rows, month) {
  var subs = MX.bySubcategory(rows, c.category);
  var body = el("div", { class: "stack", style: { gap: "12px" } });
  var total = subs.reduce(function (a, s) { return a + Math.max(s.net, 0); }, 0) || 1;
  subs.forEach(function (s) {
    var fill = el("div", { class: "bar-fill", style: { background: U.catColor(c.category), width: "0" } });
    body.appendChild(el("div", { class: "stack", style: { gap: "4px" } }, [
      el("div", { class: "between" }, [
        el("span", { style: { fontSize: "12.5px" } }, s.subcategory),
        el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "600" } }, A.money(s.net))
      ]),
      el("div", { class: "bar-track" }, fill)
    ]));
    requestAnimationFrame(function () { fill.style.width = Math.max(3, (Math.max(s.net, 0) / total) * 100) + "%"; });
  });
  body.appendChild(el("div", { class: "hr" }));
  var list = el("div", { class: "rows" });
  rows.filter(function (r) { return r.category === c.category && r.counted; })
    .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })
    .forEach(function (r) { list.appendChild(A.txRow(r)); });
  body.appendChild(list);
  U.openSheet({ title: c.category, sub: A.money(c.net) + " \u00b7 " + MX.monthText(month), body: body });
}

/* -------------------------------------------------------------------- trends */
function trendsTab(month) {
  var rows = A.monthRows(month);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  var iso = A.todayISO();
  var cum = MX.cumulative(rows, month, iso);
  var maxCum = cum.length ? cum[cum.length - 1].cumulative : 0;

  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "Spending through the month"),
        el("div", { class: "card-sub" }, "Day by day, cumulative \u00b7 " + A.money(maxCum))
      ])
    ]),
    cum.length > 1 ? U.lineChart(cum.map(function (d) { return d.cumulative; }), { height: 60, color: "#45E6B0" }) : A.emptyBlock("analytics", "Not enough days", "Nothing to draw yet."),
    el("div", { class: "between", style: { marginTop: "6px" } }, [
      el("span", { class: "muted", style: { fontSize: "11px" } }, "Day 1"),
      el("span", { class: "muted", style: { fontSize: "11px" } }, "Day " + cum.length)
    ])
  ]));

  /* monthly bars, last 6 months that have data */
  var months = MX.byMonth(A.State.tx, 6);
  if (months.length) {
    var vals = months.map(function (m) { return Math.max(m.net, 0); });
    var max = Math.max.apply(null, vals.concat([1]));
    wrap.appendChild(el("section", { class: "card" }, [
      el("div", { class: "card-head" }, [
        el("div", { class: "grow" }, [el("div", { class: "card-title" }, "Month by month"), el("div", { class: "card-sub" }, months.length + " months in the sheet")])
      ]),
      el("div", { class: "stack", style: { gap: "9px" } }, months.map(function (m) {
        var fill = el("div", { class: "bar-fill", style: { background: m.month === month ? "#45E6B0" : "#2E6F5D", width: "0" } });
        var row = el("div", { class: "stack", style: { gap: "4px" } }, [
          el("div", { class: "between" }, [
            el("span", { style: { fontSize: "12.5px", fontWeight: m.month === month ? "650" : "500" } }, MX.monthText(m.month)),
            el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "600" } }, A.money(m.net))
          ]),
          el("div", { class: "bar-track" }, fill)
        ]);
        requestAnimationFrame(function () { fill.style.width = Math.max(2, (Math.max(m.net, 0) / max) * 100) + "%"; });
        return row;
      }))
    ]));
  }

  /* day of week profile */
  var dow = [0, 0, 0, 0, 0, 0, 0], dowCount = [0, 0, 0, 0, 0, 0, 0];
  rows.forEach(function (r) {
    if (!r.counted || !r.date) return;
    var wd = new Date(r.date + "T00:00:00").getDay();
    dow[wd] += r.amount;
    dowCount[wd]++;
  });
  var dowMax = Math.max.apply(null, dow.concat([1]));
  var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var best = dow.indexOf(Math.max.apply(null, dow));
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [el("div", { class: "card-title" }, "By weekday"), el("div", { class: "card-sub" }, "Heaviest day: " + names[best] + " \u00b7 " + A.money(dow[best]))])
    ]),
    el("div", { class: "stack", style: { gap: "8px" } }, names.map(function (n, i) {
      var fill = el("div", { class: "bar-fill", style: { background: "#6CC4E0", width: "0" } });
      var row = el("div", { class: "hstack" }, [
        el("span", { class: "muted", style: { fontSize: "11.5px", width: "30px" } }, n),
        el("div", { class: "bar-track", style: { flex: "1" } }, fill),
        el("span", { class: "num", style: { fontSize: "11px", width: "58px", textAlign: "right", color: "var(--text-2)" } }, A.money(dow[i]))
      ]);
      requestAnimationFrame(function () { fill.style.width = Math.max(2, (dow[i] / dowMax) * 100) + "%"; });
      return row;
    }))
  ]));
  return wrap;
}

/* ---------------------------------------------------------------- comparison */
function comparisonTab(month) {
  var iso = A.todayISO();
  var cur = month;
  var prev = MX.shiftMonth(cur, -1);
  var a = A.monthRows(cur), b = A.monthRows(prev);
  var cmp = MX.compareMonths(A.State.tx, prev, cur, iso);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  var ta = MX.totals(a), tb = MX.totals(b);
  var ma = MX.moneyOut(a), mb = MX.moneyOut(b);
  var rowsCmp = [
    ["Total expenses", ta.net, tb.net],
    ["Money out of the account", MX.round2(ma.spending + ma.savings + ma.outstanding + ma.payables), MX.round2(mb.spending + mb.savings + mb.outstanding + mb.payables)],
    ["Savings", ma.savings, mb.savings],
    ["Receivables outstanding", ma.outstanding, mb.outstanding],
    ["Payables", ma.payables, mb.payables],
    ["Average per day", A.monthRows(cur).length ? MX.round2(ta.net / (cur === A.monthOf(iso) ? Number(iso.slice(8, 10)) : MX.daysInMonth(cur))) : 0,
      b.length ? MX.round2(tb.net / MX.daysInMonth(prev)) : 0]
  ];
  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, MX.monthText(prev) + " \u2192 " + MX.monthText(cur)),
        el("div", { class: "card-sub" }, b.length ? "Same elapsed days where the month is still running" : "No rows in " + MX.monthText(prev))
      ])
    ])
  ]);
  rowsCmp.forEach(function (r) {
    var change = r[2] > 0 ? (r[1] - r[2]) / r[2] : null;
    card.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
      el("span", { style: { fontSize: "12.5px" } }, r[0]),
      el("span", { class: "hstack", style: { gap: "8px" } }, [
        el("span", { class: "num muted", style: { fontSize: "11.5px" } }, A.money(r[2])),
        el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "650" } }, A.money(r[1])),
        change === null ? null : el("span", { class: "pill " + (change > 0 ? "neg" : "pos") }, (change > 0 ? "+" : "") + Math.round(change * 100) + "%")
      ])
    ]));
  });
  wrap.appendChild(card);

  var catCmp = MX.categoryCompare(A.State.tx, prev, cur, 99).filter(function (c) { return c.a || c.b; }).slice(0, 8);
  if (catCmp.length) {
    var cc = el("section", { class: "card" }, [
      el("div", { class: "card-head" }, [el("div", { class: "grow" }, [el("div", { class: "card-title" }, "By category"), el("div", { class: "card-sub" }, "Biggest movements first")])])
    ]);
    catCmp.forEach(function (c) {
      var color = U.catColor(c.category);
      cc.appendChild(el("div", { class: "between", style: { padding: "8px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { class: "hstack", style: { gap: "7px" } }, [
          el("i", { style: { width: "7px", height: "7px", borderRadius: "2px", background: color } }),
          el("span", { style: { fontSize: "12.5px" } }, c.category)
        ]),
        el("span", { class: "hstack", style: { gap: "8px" } }, [
          el("span", { class: "num muted", style: { fontSize: "11.5px" } }, A.money(c.a)),
          el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "600" } }, A.money(c.b)),
          c.change === null ? null : el("span", { class: "pill " + (c.change > 0 ? "neg" : "pos") }, (c.change > 0 ? "+" : "") + Math.round(c.change * 100) + "%")
        ])
      ]));
    });
    wrap.appendChild(cc);
  }
  return wrap;
}

/* ------------------------------------------------------------------ insights */
function insights(month) {
  var iso = A.todayISO();
  var rows = A.monthRows(month);
  var totals = MX.totals(rows);
  var prevMonth = MX.shiftMonth(month, -1);
  var prevRows = A.monthRows(prevMonth);
  var prevTotals = MX.totals(prevRows);
  var cats = MX.byCategory(rows);
  var out = [];
  if (prevTotals.net > 0 && totals.net > 0) {
    var ch = (totals.net - prevTotals.net) / prevTotals.net;
    out.push({
      icon: ch > 0 ? "trendup" : "trenddown", tone: ch > 0 ? "neg" : "pos",
      title: Math.abs(Math.round(ch * 100)) + "% " + (ch > 0 ? "more" : "less") + " than " + MX.monthText(prevMonth),
      sub: A.money(totals.net) + " vs " + A.money(prevTotals.net)
    });
  }
  if (cats.length) {
    var total = catTotal(cats);
    out.push({
      icon: "tag", tone: "", title: cats[0].category + " is " + U.fmtPct(cats[0].net / total) + " of your spending",
      sub: A.money(cats[0].net) + " across " + cats[0].count + " rows"
    });
    if (prevRows.length) {
      var prevCats = MX.byCategory(prevRows);
      var riser = null;
      cats.forEach(function (c) {
        var p = prevCats.filter(function (x) { return x.category === c.category; })[0];
        if (!p || p.net <= 0) return;
        var d = (c.net - p.net) / p.net;
        if (d > 0.2 && (!riser || d > riser.d)) riser = { c: c, p: p, d: d };
      });
      if (riser) out.push({
        icon: "trendup", tone: "neg", title: riser.c.category + " up " + Math.round(riser.d * 100) + "%",
        sub: A.money(riser.c.net) + " vs " + A.money(riser.p.net) + " in " + MX.monthText(prevMonth)
      });
    }
  }
  var days = MX.byDay(A.consumptionRows(rows));
  if (days.length) {
    var best = days.slice().sort(function (a, b) { return b.net - a.net; })[0];
    out.push({ icon: "calendar", tone: "", title: "Highest day: " + U.fmtDay(best.date), sub: A.money(best.net) + " over " + best.count + (best.count === 1 ? " row" : " rows") });
    /* no-spend streak up to today */
    var iso2 = iso, streak = 0, cur = iso2;
    var map = {};
    days.forEach(function (d) { map[d.date] = d; });
    while (cur >= month + "-01" && !map[cur] && streak < 31) { streak++; cur = MX.addDays(cur, -1); }
    if (streak >= 2) out.push({ icon: "sparkles", tone: "pos", title: streak + " no-spend days in a row", sub: "Through " + U.fmtDay(iso2) });
  }
  var fc = MX.forecast(rows, month, iso);
  if (fc.incomplete && fc.soFar > 0) {
    out.push({ icon: "analytics", tone: "info", title: "On pace for " + A.money(fc.projection), sub: "At " + A.money(fc.rate) + " a day, " + fc.remaining + " days left (estimate)" });
  }
  var m = MX.moneyOut(rows);
  if (isFinite(A.State.income) && A.State.income > 0 && totals.net > 0) {
    out.push({ icon: "wallet", tone: "", title: Math.round((totals.net / A.State.income) * 100) + "% of income spent", sub: "Income " + A.money(A.State.income) });
  }
  if (m.savings > 0) out.push({ icon: "piggy", tone: "pos", title: "Set aside " + A.money(m.savings), sub: "Savings never count as spending" });
  if (m.outstanding > 0) out.push({ icon: "coins", tone: "warn", title: A.money(m.outstanding) + " still owed to you", sub: "Not counted as income when it comes back" });
  return out;
}
function insightsTab(month) {
  var list = insights(month);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  if (!list.length) { wrap.appendChild(el("section", { class: "card" }, A.emptyBlock("sparkles", "Nothing to say yet", "Insights appear once there is spending to compare."))); return wrap; }
  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [el("div", { class: "grow" }, [el("div", { class: "card-title" }, "What the numbers say"), el("div", { class: "card-sub" }, "Worked out on this phone from your own rows")])])
  ]);
  list.forEach(function (it) {
    card.appendChild(el("div", { class: "hstack", style: { padding: "11px 0", borderTop: "1px solid var(--border)", gap: "11px" } }, [
      el("span", { class: "qcard-ico", style: { background: it.tone === "neg" ? "var(--neg-dim)" : it.tone === "pos" ? "var(--accent-dim)" : it.tone === "warn" ? "rgba(255,180,87,.13)" : "rgba(96,165,250,.12)", color: it.tone === "neg" ? "var(--neg)" : it.tone === "pos" ? "var(--pos)" : it.tone === "warn" ? "var(--recv)" : "var(--info)" } }, U.icon(it.icon, 15)),
      el("span", { class: "row-main" }, [
        el("span", { class: "row-title" }, it.title),
        el("span", { class: "row-sub" }, it.sub)
      ])
    ]));
  });
  wrap.appendChild(card);
  return wrap;
}

/* --------------------------------------------------------------------- page */
function page() {
  var month = monthFor();
  var tabs = [["overview", "Overview"], ["categories", "Categories"], ["trends", "Trends"], ["comparison", "Compare"], ["insights", "Insights"]];
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  wrap.appendChild(el("div", { class: "seg" }, tabs.map(function (t) {
    return el("button", {
      type: "button", class: Tab.name === t[0] ? "is-on" : "",
      onclick: function () { Tab.name = t[0]; U.haptic(6); A.render(); }
    }, t[1]);
  })));
  var body;
  if (Tab.name === "categories") body = categoriesTab(month);
  else if (Tab.name === "trends") body = trendsTab(month);
  else if (Tab.name === "comparison") body = comparisonTab(month);
  else if (Tab.name === "insights") body = insightsTab(month);
  else body = overviewTab(month);
  wrap.appendChild(body);
  U.stagger(Array.prototype.slice.call(wrap.querySelectorAll(".card,.seg")), 26);
  return wrap;
}
global.registerPage("/analytics", page);
global.registerPage("/stats", page);
global.registerPage("/categories", page);
})(window);
