/* MyExpenses 2.0 - Daily page: calendar, heatmap, day sheet, list view. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

var DailyState = { sel: null, mode: "calendar" };

function monthForDaily() {
  var m = A.activeMonth();
  return m === "all" ? A.monthOf(A.todayISO()) : m;
}
function rowsFor(month) { return A.monthRows(month); }
/* rent and fixed monthly costs never enter a day's number (same rule as v32) */
function isFixed(r) { return A.isFixedRow(r); }
function consumptionRows(rows) { return A.consumptionRows(rows); }

function dayMap(rows) {
  var map = {};
  MX.byDay(consumptionRows(rows)).forEach(function (d) { map[d.date] = d; });
  return map;
}

function summary(rows, month) {
  var days = MX.byDay(consumptionRows(rows));
  var iso = A.todayISO();
  var dim = MX.daysInMonth(month);
  var todayDay = A.monthOf(iso) === month ? Number(iso.slice(8, 10)) : dim;
  var elapsed = days.filter(function (d) { return Number(d.date.slice(8, 10)) <= todayDay; });
  var active = elapsed.length;
  var noSpend = Math.max(0, todayDay - active);
  var total = elapsed.reduce(function (a, d) { return a + d.net; }, 0);
  var monthTotal = MX.totals(rows).net;
  var avg = todayDay ? total / todayDay : 0;
  var avgActive = active ? total / active : 0;
  var best = elapsed.slice().sort(function (a, b) { return b.net - a.net; })[0] || null;
  var low = elapsed.filter(function (d) { return d.net > 0; }).sort(function (a, b) { return a.net - b.net; })[0] || null;
  var mid = Math.ceil(todayDay / 2);
  var firstDays = elapsed.filter(function (d) { return Number(d.date.slice(8, 10)) <= mid; });
  var secondDays = elapsed.filter(function (d) { return Number(d.date.slice(8, 10)) > mid; });
  var firstHalf = firstDays.length ? firstDays.reduce(function (a, d) { return a + d.net; }, 0) / firstDays.length : 0;
  var secondHalf = secondDays.length ? secondDays.reduce(function (a, d) { return a + d.net; }, 0) / secondDays.length : 0;
  return {
    active: active, noSpend: noSpend, total: MX.round2(total), monthTotal: monthTotal, avg: MX.round2(avg), avgActive: MX.round2(avgActive),
    best: best, low: low, days: days, todayDay: todayDay, dim: dim,
    trend: MX.round2(secondHalf - firstHalf)
  };
}

function calendarCard(month, rows) {
  var iso = A.todayISO();
  var dim = MX.daysInMonth(month);
  var first = new Date(month + "-01T00:00:00");
  var startDow = first.getDay();               /* 0 = Sunday */
  var map = dayMap(rows);
  var max = 1;
  Object.keys(map).forEach(function (k) { if (map[k].net > max) max = map[k].net; });

  var grid = el("div", { class: "cal-grid" });
  for (var i = 0; i < startDow; i++) grid.appendChild(el("div", { class: "cal-cell is-empty" }));
  var isThisMonth = A.monthOf(iso) === month;
  for (var d = 1; d <= dim; d++) {
    var date = month + "-" + String(d).padStart(2, "0");
    var rec = map[date];
    var future = date > iso;
    var ratio = rec ? Math.min(1, rec.net / max) : 0;
    var cell = el("button", {
      class: "cal-cell" + (rec && rec.net > 0 ? " has" : "") + (date === iso ? " today" : "") + (DailyState.sel === date ? " is-sel" : "") + (future ? " future" : ""),
      type: "button", "aria-label": U.fmtDayLong(date) + (rec ? ", " + U.fmtMoney(rec.net) : ", nothing"),
      style: rec && rec.net > 0 ? { background: U.tint("#45E6B0", 0.05 + ratio * 0.34), borderColor: "transparent" } : null,
      onclick: function (dt) { return function () { U.haptic(6); DailyState.sel = dt; openDay(dt, rows, month); A.render(); }; }(date)
    }, [
      el("span", { class: "d" }, String(d)),
      rec && rec.net > 0 ? el("span", { class: "v" }, U.fmtCompact(rec.net)) : (future ? null : el("span", { class: "v", style: { opacity: .35 } }, "\u2013"))
    ]);
    grid.appendChild(cell);
  }
  var dows = ["S", "M", "T", "W", "T", "F", "S"];
  var prevMonth = MX.shiftMonth(month, -1), nextMonth = MX.shiftMonth(month, 1);
  var card = el("section", { class: "card" }, [
    el("div", { class: "cal-head" }, [
      el("button", { class: "iconbtn", type: "button", "aria-label": "Previous month", onclick: function () { A.State.month = prevMonth; A.render(); } }, U.icon("chevleft", 18)),
      el("div", { class: "cal-month" }, MX.monthText(month)),
      el("button", { class: "iconbtn", type: "button", "aria-label": "Next month", onclick: function () { A.State.month = nextMonth; A.render(); } }, U.icon("chevright", 18))
    ]),
    el("div", { class: "cal-dow" }, dows.map(function (x) { return el("span", {}, x); })),
    grid,
    el("div", { class: "between", style: { marginTop: "12px" } }, [
      el("span", { class: "muted", style: { fontSize: "11px" } }, "Shade follows the day's spending. Future days stay blank."),
      isThisMonth ? el("button", { class: "textlink", type: "button", onclick: function () { DailyState.sel = iso; openDay(iso, rows, month); A.render(); } }, "Today") : null
    ])
  ]);

  /* swipe between months */
  var x0 = null, y0 = null;
  card.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  card.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    A.State.month = MX.shiftMonth(month, dx < 0 ? 1 : -1);
    U.haptic(8);
    A.render();
  });
  return card;
}

function summaryCard(month, rows) {
  var s = summary(rows, month);
  var kpis = el("div", { class: "kpis" }, [
    kpi("Active days", s.active + " of " + s.todayDay, s.noSpend + " with no spending"),
    kpi("Average per day", A.money(s.avg), "over " + s.todayDay + " days"),
    kpi("Average per active day", A.money(s.avgActive), s.active + " active days"),
    kpi("Consumption so far", A.money(s.total), "rent and fixed out"),
    kpi("Month so far", A.money(s.monthTotal), s.dim + " days in the month")
  ]);
  return el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "The month at a glance"),
        el("div", { class: "card-sub" }, s.best ? "Highest day " + U.fmtDay(s.best.date) + " \u00b7 " + A.money(s.best.net) : "No spending yet")
      ])
    ]),
    kpis,
    el("div", { class: "hr" }),
    el("div", { class: "between" }, [
      el("span", { class: "muted", style: { fontSize: "12px" } }, "Second half vs first half"),
      el("span", { class: "pill " + (s.trend > 0 ? "neg" : s.trend < 0 ? "pos" : "") }, s.trend === 0 ? "Even" : (s.trend > 0 ? "Rising" : "Falling") + " \u00b7 " + A.money(Math.abs(s.trend)))
    ])
  ]);
  function kpi(label, val, note) {
    return el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, label), el("div", { class: "k-val" }, val), el("div", { class: "k-note" }, note)]);
  }
}

function listView(month, rows) {
  var map = dayMap(rows);
  var dim = MX.daysInMonth(month);
  var iso = A.todayISO();
  var list = el("div", { class: "rows" });
  for (var d = dim; d >= 1; d--) {
    var date = month + "-" + String(d).padStart(2, "0");
    if (date > iso) continue;
    var rec = map[date];
    list.appendChild(el("button", {
      class: "row", type: "button",
      onclick: function (dt) { return function () { openDay(dt, rows, month); }; }(date)
    }, [
      el("span", { class: "row-ico", style: { background: "rgba(255,255,255,.04)", color: rec ? "var(--accent)" : "var(--muted)", fontSize: "11px" } }, String(d)),
      el("span", { class: "row-main" }, [
        el("span", { class: "row-title" }, U.fmtDayLong(date)),
        el("span", { class: "row-sub" }, rec ? rec.count + (rec.count === 1 ? " transaction" : " transactions") : "No spending")
      ]),
      el("span", { class: "row-amt" + (rec ? "" : " muted") }, rec ? A.money(rec.net) : "\u2014")
    ]));
  }
  return el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [el("div", { class: "card-title" }, "Every day"), el("div", { class: "card-sub" }, "Tap a day for its rows")])
    ]),
    list
  ]);
}

function openDay(iso, rows, month) {
  if (!iso) return;
  var dayRows = rows.filter(function (r) { return r.date === iso; });
  var counted = dayRows.filter(function (r) { return r.counted && !isFixed(r); });
  var total = counted.reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0);
  var s = summary(rows, month);
  var cats = MX.byCategory(dayRows);
  var catTotal = cats.reduce(function (a, c) { return a + Math.max(c.net, 0); }, 0) || 1;
  var body = el("div", { class: "stack", style: { gap: "12px" } });

  body.appendChild(el("div", { class: "between" }, [
    el("div", {}, [
      el("div", { class: "label" }, "Spent that day"),
      el("div", { class: "num", style: { fontSize: "26px", fontWeight: "700", letterSpacing: "-.03em" } }, A.money(MX.round2(total)))
    ]),
    el("div", { class: "right" }, [
      el("div", { class: "label" }, "vs daily average"),
      el("div", { class: "num", style: { fontSize: "13px", fontWeight: "650", color: total > s.avg ? "var(--neg)" : "var(--pos)" } },
        s.avg ? (total > s.avg ? "+" : "") + Math.round((total - s.avg) / s.avg * 100) + "%" : "\u2014")
    ])
  ]));

  if (cats.length) {
    var bars = el("div", { class: "stack", style: { gap: "8px" } });
    cats.slice(0, 6).forEach(function (c) {
      var color = U.catColor(c.category);
      var fill = el("div", { class: "bar-fill", style: { background: color, width: "0" } });
      var track = el("div", { class: "bar-track" }, fill);
      bars.appendChild(el("div", { class: "stack", style: { gap: "4px" } }, [
        el("div", { class: "between" }, [
          el("span", { style: { fontSize: "12.5px" } }, c.category),
          el("span", { class: "num muted", style: { fontSize: "12px" } }, A.money(c.net))
        ]),
        track
      ]));
      requestAnimationFrame(function () { fill.style.width = Math.max(4, (Math.max(c.net, 0) / catTotal) * 100) + "%"; });
    });
    body.appendChild(el("div", { class: "hr" }));
    body.appendChild(bars);
  }

  body.appendChild(el("div", { class: "hr" }));
  if (!dayRows.length) {
    body.appendChild(A.emptyBlock("calendar", "No spending", "Nothing logged on this day. It counts as a no-spend day."));
  } else {
    var list = el("div", { class: "rows" });
    dayRows.forEach(function (r) { list.appendChild(A.txRow(r, { hideDate: true })); });
    body.appendChild(list);
  }

  var prev = MX.addDays(iso, -1), next = MX.addDays(iso, 1);
  body.appendChild(el("div", { class: "hstack", style: { justifyContent: "space-between", marginTop: "6px" } }, [
    el("button", { class: "chip", type: "button", onclick: function () { U.closeTopSheet(); setTimeout(function () { openDay(prev, rows, month); }, 60); } }, [U.icon("chevleft", 14), U.fmtDay(prev)]),
    el("button", { class: "chip", type: "button", onclick: function () { U.closeTopSheet(); setTimeout(function () { openDay(next, rows, month); }, 60); } }, [U.fmtDay(next), U.icon("chevright", 14)])
  ]));

  U.openSheet({ title: U.fmtDayLong(iso), sub: dayRows.length + (dayRows.length === 1 ? " row" : " rows"), body: body });
}
A.openDaySheet = openDay;

/* ------------------------------------------------------------------- page */
function page() {
  var month = monthForDaily();
  var rows = rowsFor(month);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  wrap.appendChild(el("div", { class: "seg" }, [
    segBtn("Calendar", "calendar"), segBtn("List", "list")
  ]));
  wrap.appendChild(summaryCard(month, rows));
  if (DailyState.mode === "calendar") wrap.appendChild(calendarCard(month, rows));
  else wrap.appendChild(listView(month, rows));
  wrap.appendChild(spendingCard(month, rows));
  var cards = wrap.querySelectorAll(".card,.seg");
  U.stagger(Array.prototype.slice.call(cards), 28);
  return wrap;

  function segBtn(label, mode) {
    return el("button", { type: "button", class: DailyState.mode === mode ? "is-on" : "", onclick: function () { DailyState.mode = mode; U.haptic(6); A.render(); } }, label);
  }
}

function spendingCard(month, rows) {
  var days = MX.byDay(rows);
  var map = {};
  days.forEach(function (d) { map[d.date] = d; });
  var dim = MX.daysInMonth(month);
  var cats = MX.byCategory(rows).filter(function (c) { return c.net > 0; }).slice(0, 6);
  var values = cats.map(function (c) { return { color: U.catColor(c.category), values: [] }; });
  for (var d = 1; d <= dim; d++) {
    var date = month + "-" + String(d).padStart(2, "0");
    var dayRows = rows.filter(function (r) { return r.counted && r.date === date; });
    cats.forEach(function (c, i) {
      var v = dayRows.filter(function (r) { return r.category === c.category; }).reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0);
      values[i].values.push(Math.max(v, 0));
    });
  }
  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "Spending per day"),
        el("div", { class: "card-sub" }, MX.monthText(month) + " \u00b7 rent and fixed costs stay out of these columns")
      ])
    ])
  ]);
  if (!cats.length) { card.appendChild(A.emptyBlock("analytics", "No spending", "Nothing to draw for " + MX.monthText(month) + ".")); return card; }
  card.appendChild(U.stackedBars(values, Array.from({ length: dim }, function (_, i) { return String(i + 1); }), { height: 54 }));
  card.appendChild(el("div", { class: "chart-legend" }, cats.map(function (c) {
    return el("span", {}, [el("i", { style: { background: U.catColor(c.category) } }), c.category]);
  })));
  return card;
}

global.registerPage("/daily", page);
global.DailyPage = { render: page };
})(window);
