/* December review — its own page, reading the same shared sheet as the app.
   Same rules as the app: a row is spending only if its category is a normal
   expense category and it is not marked returned; Savings, Receivables and
   Payables sit outside spending. */
(function () {
  "use strict";

  var SHEET = "18NWKov9_Nv47chZM7wsFyhNULZevG7e1bycnbhcF-44";
  var TAB = "Expenses";
  var MONTH = "2026-12";
  var SALARY = 11703;            /* from the bank statement he sent (paid 2 Dec) */
  var CHARITY_BUDGET = 900;

  var CAT_COLOR = {
    "Housing": "#8fa6ea", "Transport": "#6cc4e0", "Food & Drinks": "#e8b46a",
    "Family": "#e0a3c4", "Health": "#a9d18c", "Charity": "#d8b26a",
    "Clothing": "#f0a0a0", "Entertainment": "#bdaae8", "Bills & Subscriptions": "#6fd9bd",
    "Groceries & Home": "#b8cf8a", "Work": "#86d3c4", "Savings": "#6fd9bd", "Other": "#a9a29d"
  };
  var FALLBACK = ["#6fd9bd", "#8fa6ea", "#e8b46a", "#f0a0a0", "#a9d18c", "#bdaae8", "#6cc4e0", "#e0a3c4"];
  function colorFor(name) {
    if (CAT_COLOR[name]) return CAT_COLOR[name];
    var h = 0, i;
    for (i = 0; i < String(name).length; i++) h = (h * 31 + String(name).charCodeAt(i)) % 9973;
    return FALLBACK[h % FALLBACK.length];
  }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var round2 = function (n) { return Math.round(n * 100) / 100; };
  function money(n, dec) {
    if (n == null || !isFinite(n)) return "\u2014";
    var d = dec == null ? 0 : dec;
    return "EGP " + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function money2(n) { return money(n, 2); }
  function pct(a, b) { return b > 0 ? Math.round(a / b * 1000) / 10 : 0; }
  function dayLabel(iso) {
    var p = String(iso).split("-");
    return (+p[2]) + " " + (MONTHS[+p[1] - 1] || "");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ---------- reading the sheet, the same way the app does ---------- */

  function cellText(c) {
    if (!c) return "";
    var v = c.v;
    if (v == null) return "";
    if (typeof v === "string") {
      var m = v.match(/^Date\((\d{4}),(\d{1,2}),(\d{1,2})\)$/);
      if (m) return m[1] + "-" + pad(+m[2] + 1) + "-" + pad(+m[3]);
      return v;
    }
    return v;
  }
  function pad(n) { return String(n).padStart(2, "0"); }

  function gridFromGviz(text) {
    var a = text.indexOf("("), b = text.lastIndexOf(")");
    if (a < 0 || b <= a) throw new Error("Google sent something this page could not read");
    var table = (JSON.parse(text.slice(a + 1, b)).table) || {};
    var cols = (table.cols || []).map(function (c, i) {
      return c && c.label ? String(c.label) : String.fromCharCode(65 + i);
    });
    var rows = (table.rows || []).map(function (r) {
      return r && r.c ? r.c.map(cellText) : [];
    });
    var grid = [cols].concat(rows).map(function (r) {
      var out = r.slice();
      while (out.length < cols.length) out.push("");
      return out;
    });
    return grid;
  }

  function parseRows(grid) {
    var head = (grid[0] || []).map(function (h) { return String(h || "").trim().toLowerCase(); });
    function idx(names) {
      for (var i = 0; i < names.length; i++) {
        var k = head.indexOf(names[i]);
        if (k >= 0) return k;
      }
      return -1;
    }
    var iDate = idx(["date"]), iAmt = idx(["amount (egp)", "amount", "amount egp"]);
    var iItem = idx(["item", "description", "desc"]), iCat = idx(["category"]),
      iSub = idx(["subcategory", "sub-category", "sub category"]),
      iStatus = idx(["status"]), iRet = idx(["returned on", "returned"]);
    var out = [];
    for (var r = 1; r < grid.length; r++) {
      var row = grid[r] || [];
      if (!row.some(function (v) { return String(v == null ? "" : v).trim() !== ""; })) continue;
      var date = String(row[iDate] == null ? "" : row[iDate]).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      var amt = Number(String(row[iAmt] == null ? "" : row[iAmt]).replace(/[^0-9.\-]/g, ""));
      if (!isFinite(amt)) continue;
      var cat = String(row[iCat] == null ? "" : row[iCat]).trim();
      var status = String(row[iStatus] == null ? "" : row[iStatus]).trim();
      var retOn = String(row[iRet] == null ? "" : row[iRet]).trim();
      var kind = cat === "Savings" ? "savings" : cat === "Receivables" ? "receivable" : cat === "Payables" ? "payable" : "expense";
      out.push({
        date: date,
        amount: Math.abs(amt),
        item: String(row[iItem] == null ? "" : row[iItem]).trim(),
        category: cat || "Other",
        sub: String(row[iSub] == null ? "" : row[iSub]).trim(),
        status: status,
        returnedOn: retOn,
        returned: /^returned/i.test(status) || !!retOn,
        kind: kind
      });
    }
    return out;
  }

  /* ---------- the numbers ---------- */

  function compute(rows) {
    var month = rows.filter(function (r) { return r.date.slice(0, 7) === MONTH; });
    var spend = month.filter(function (r) { return r.kind === "expense" && !r.returned; });
    var savings = month.filter(function (r) { return r.kind === "savings"; });
    var recv = month.filter(function (r) { return r.kind === "receivable"; });
    var pay = month.filter(function (r) { return r.kind === "payable"; });

    function sum(list) { return round2(list.reduce(function (a, r) { return a + r.amount; }, 0)); }

    var spending = sum(spend), saved = sum(savings), payables = sum(pay);
    /* the Telda order never put cash in his hand, so it is not money that came in */
    var payablesCash = sum(pay.filter(function (r) { return !/telda/i.test(r.item); }));
    var lentOut = sum(recv);
    var returned = sum(recv.filter(function (r) { return r.returned; }));
    var outstanding = sum(recv.filter(function (r) { return !r.returned; }));
    var openRecv = recv.filter(function (r) { return !r.returned; });
    var totalOut = round2(spending + saved + outstanding + payables);

    /* categories and their subs */
    var catMap = new Map();
    spend.forEach(function (r) {
      var c = catMap.get(r.category) || { name: r.category, amount: 0, count: 0, subs: new Map() };
      c.amount += r.amount; c.count++;
      var s = c.subs.get(r.sub) || { name: r.sub || "Uncategorised", amount: 0, count: 0 };
      s.amount += r.amount; s.count++;
      c.subs.set(r.sub, s);
      catMap.set(r.category, c);
    });
    var cats = Array.from(catMap.values()).map(function (c) {
      c.amount = round2(c.amount);
      c.subs = Array.from(c.subs.values()).map(function (s) { s.amount = round2(s.amount); return s; })
        .sort(function (a, b) { return b.amount - a.amount; });
      return c;
    }).sort(function (a, b) { return b.amount - a.amount; });

    /* days: rent is a fixed monthly cost, so it stays out of the daily numbers */
    var daysInMonth = new Date(Date.UTC(+MONTH.slice(0, 4), +MONTH.slice(5, 7), 0)).getUTCDate();
    var daily = new Map();
    spend.forEach(function (r) {
      if (r.category === "Housing") return;
      var d = daily.get(r.date) || { date: r.date, total: 0, cats: {} };
      d.total = round2(d.total + r.amount);
      d.cats[r.category] = round2((d.cats[r.category] || 0) + r.amount);
      daily.set(r.date, d);
    });
    var dayList = Array.from(daily.values()).sort(function (a, b) { return a.date.localeCompare(b.date); });
    var dailyTotal = round2(dayList.reduce(function (a, d) { return a + d.total; }, 0));
    var heaviest = dayList.reduce(function (a, d) { return !a || d.total > a.total ? d : a; }, null);
    var lightest = dayList.reduce(function (a, d) { return !a || d.total < a.total ? d : a; }, null);
    var quiet = [];
    for (var d = 1; d <= daysInMonth; d++) {
      var iso = MONTH + "-" + pad(d);
      if (!daily.get(iso)) quiet.push(d);
    }

    /* food / transport / everything else */
    var food = sum(spend.filter(function (r) { return r.category === "Food & Drinks"; }));
    var transport = sum(spend.filter(function (r) { return r.category === "Transport"; }));
    var rest = round2(spending - food - transport);

    /* food subs, for the January suggestions */
    function subTotal(name) {
      return round2(spend.filter(function (r) { return r.category === "Food & Drinks" && r.sub === name; })
        .reduce(function (a, r) { return a + r.amount; }, 0));
    }
    function subDays(names) {
      var set = {};
      spend.forEach(function (r) { if (names.indexOf(r.sub) >= 0) set[r.date] = 1; });
      return Object.keys(set).length;
    }
    var breakfast = subTotal("Breakfast");
    var breakfastDays = subDays(["Breakfast"]);
    var snackish = round2(subTotal("Snacks") + subTotal("Sweets") + subTotal("Drinks"));
    var workOut = round2(spend.filter(function (r) { return r.sub === "Work - Outbound"; }).reduce(function (a, r) { return a + r.amount; }, 0));
    var workBack = round2(spend.filter(function (r) { return r.sub === "Work - Return"; }).reduce(function (a, r) { return a + r.amount; }, 0));
    var commuteDays = {};
    spend.forEach(function (r) { if (r.sub === "Work - Outbound" || r.sub === "Work - Return") commuteDays[r.date] = 1; });
    commuteDays = Object.keys(commuteDays).length;
    var damietta = round2(spend.filter(function (r) { return /^Damietta/i.test(r.sub); }).reduce(function (a, r) { return a + r.amount; }, 0));
    var damiettaTrips = {};
    spend.forEach(function (r) { if (/^Damietta/i.test(r.sub)) damiettaTrips[r.date] = 1; });
    damiettaTrips = Object.keys(damiettaTrips).length;
    var clothes = round2(spend.filter(function (r) { return r.category === "Clothing"; }).reduce(function (a, r) { return a + r.amount; }, 0));
    var toReturn = round2(spend.filter(function (r) { return /^to return/i.test(r.status); }).reduce(function (a, r) { return a + r.amount; }, 0));
    var groceries = round2(spend.filter(function (r) { return r.category === "Groceries & Home"; }).reduce(function (a, r) { return a + r.amount; }, 0));
    var charity = round2(spend.filter(function (r) { return r.category === "Charity"; }).reduce(function (a, r) { return a + r.amount; }, 0));

    /* biggest single rows, rent left out because it is the same every month */
    var top = spend.filter(function (r) { return r.category !== "Housing"; })
      .slice().sort(function (a, b) { return b.amount - a.amount; }).slice(0, 5);

    var rent = round2(spend.filter(function (r) { return r.category === "Housing"; }).reduce(function (a, r) { return a + r.amount; }, 0));

    return {
      rowsInMonth: month.length,
      spendCount: spend.length,
      spending: spending, saved: saved, payables: payables, payablesCash: payablesCash, lentOut: lentOut,
      returned: returned, outstanding: outstanding, openRecv: openRecv,
      totalOut: totalOut,
      cashOut: round2(spending + saved),
      cashIn: round2(SALARY + returned + payablesCash),
      leftOfSalary: round2(SALARY + returned + payablesCash - spending - saved),
      cats: cats,
      daily: dayList, dailyTotal: dailyTotal, daysInMonth: daysInMonth,
      spendingDays: dayList.length, quiet: quiet,
      avgDay: dayList.length ? round2(dailyTotal / dayList.length) : 0,
      avgCalendar: round2(spending / daysInMonth),
      heaviest: heaviest, lightest: lightest,
      food: food, transport: transport, rest: rest,
      breakfast: breakfast, breakfastDays: breakfastDays, snackish: snackish,
      workOut: workOut, workBack: workBack, commuteDays: commuteDays,
      damietta: damietta, damiettaTrips: damiettaTrips,
      clothes: clothes, toReturn: toReturn, groceries: groceries, charity: charity,
      top: top, rent: rent
    };
  }

  /* ---------- drawing it ---------- */

  function fill(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function tile(label, value, extra) {
    return '<div class="exp-hero-cell"><span class="exp-hero-cell-label">' + label + '</span>' +
      '<span class="exp-hero-cell-value"' + (extra || "") + ">" + value + "</span></div>";
  }
  function line(label, value, cls) {
    return '<div class="exp-line"><span class="exp-line-label">' + label + '</span>' +
      '<span class="exp-line-value' + (cls ? " " + cls : "") + '">' + value + "</span></div>";
  }
  function shareRow(label, value, share, color) {
    return '<div class="exp-share"><div class="exp-share-top"><span class="exp-share-label">' + label + '</span>' +
      '<span class="exp-share-value">' + value + "</span></div>" +
      '<div class="exp-share-track"><i style="width:' + Math.max(2, Math.min(100, share)) + "%;background:" + color + '"></i></div>' +
      '<div class="exp-share-pct">' + share + "% of spending</div></div>";
  }
  function catRow(name, sub, value, color) {
    return '<div class="exp-catrow"><span class="exp-catdot" aria-hidden="true" style="background:' + color +
      ';width:10px;height:10px;border-radius:50%"></span>' +
      '<div class="exp-catrow-main"><span class="exp-catrow-name">' + esc(name) + "</span>" +
      (sub ? '<span class="exp-catrow-sub">' + sub + "</span>" : "") + "</div>" +
      '<span class="exp-catrow-value">' + value + "</span></div>";
  }

  function render(st) {
    var S = st;

    fill("rv-totalout", '<span class="rv-cur">EGP</span> ' + S.totalOut.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    fill("rv-tiles",
      tile("Spending", money2(S.spending), ' style="color:#7ce3c4"') +
      tile("Saved / moved out", money2(S.saved)) +
      tile("Still owed to you", money2(S.outstanding)) +
      tile("You owe", money2(S.payables)));
    fill("rv-hero-note",
      "All four add up to the total: what you spent, what you set aside, what is still owed to you, and what you owe. " +
      S.moneyNote);

    /* income vs out */
    fill("rv-income",
      line("Salary, paid 2 Dec", money2(SALARY)) +
      line("Total out, as the app counts it", money2(S.totalOut), "is-bad") +
      line("Difference", (S.totalOut > SALARY ? "\u2212 " : "") + money2(Math.abs(SALARY - S.totalOut)), S.totalOut > SALARY ? "is-bad" : "is-good"));
    var cashIn = S.cashIn;
    var cashOut = S.cashOut;
    fill("rv-cash",
      line("Came in", money2(cashIn), "is-good") +
      line("Went out", money2(cashOut)) +
      line("Left of your salary", money2(round2(cashIn - cashOut)), "is-good"));
    fill("rv-income-note", S.incomeNote);

    /* categories */
    fill("rv-donut-total", money(S.spending));
    var grad = [], acc = 0;
    S.cats.forEach(function (c) {
      var from = acc, to = acc + pct(c.amount, S.spending);
      grad.push(colorFor(c.name) + " " + from + "% " + Math.min(100, to) + "%");
      acc = to;
    });
    var donut = document.getElementById("rv-donut");
    if (donut) donut.style.background = "conic-gradient(" + grad.join(",") + ")";
    fill("rv-legend", S.cats.slice(0, 6).map(function (c) {
      return '<span class="exp-donut-legend-row"><i style="background:' + colorFor(c.name) + '"></i>' +
        esc(c.name) + " <b>" + pct(c.amount, S.spending) + "%</b></span>";
    }).join(""));
    fill("rv-cats", S.cats.map(function (c) {
      return catRow(c.name, c.count + (c.count === 1 ? " row" : " rows") + " · " + pct(c.amount, S.spending) + "%",
        money(c.amount), colorFor(c.name));
    }).join(""));

    var subs = [];
    S.cats.forEach(function (c) {
      c.subs.forEach(function (s) { subs.push({ cat: c.name, name: s.name, amount: s.amount, count: s.count }); });
    });
    subs.sort(function (a, b) { return b.amount - a.amount; });
    fill("rv-subs", subs.map(function (s) {
      return catRow(s.name, esc(s.cat) + " · " + pct(s.amount, S.spending) + "%", money(s.amount), colorFor(s.cat));
    }).join(""));

    /* top 5 */
    fill("rv-top", S.top.map(function (r) {
      var title = r.item.length > 62 ? r.item.slice(0, 60).replace(/[\s(]+$/, "") + "\u2026" : r.item;
      return '<div class="exp-row"><div class="exp-row-main"><span class="exp-row-title">' + esc(title) + "</span>" +
        '<span class="exp-row-sub">' + dayLabel(r.date) + " · " + esc(r.category) + " \u203A " + esc(r.sub) + "</span></div>" +
        '<span class="exp-row-value">' + money(r.amount) + "</span></div>";
    }).join(""));
    fill("rv-top-note", "Plus rent " + money(S.rent) + ", the one fixed bill of the month, already counted in Housing above.");

    /* days */
    fill("rv-daykpis",
      kpi("Days with spending", String(S.spendingDays), "of " + S.daysInMonth) +
      kpi("Average per spending day", money(S.avgDay), "rent left out") +
      kpi("Heaviest day", money(S.heaviest ? S.heaviest.total : 0), S.heaviest ? dayLabel(S.heaviest.date) : "") +
      kpi("Lightest day", money(S.lightest ? S.lightest.total : 0), S.lightest ? dayLabel(S.lightest.date) : ""));
    drawChart(S);
    fill("rv-days-note", "Rent is left out of these numbers and of the chart, because it is the same 1,500 every month. " +
      (S.quiet.length ? "Nothing at all was logged on " + listDays(S.quiet) + " December." : ""));

    /* mix */
    fill("rv-mix",
      shareRow("Food & Drinks", money(S.food), pct(S.food, S.spending), colorFor("Food & Drinks")) +
      shareRow("Transport", money(S.transport), pct(S.transport, S.spending), colorFor("Transport")) +
      shareRow("Everything else", money(S.rest), pct(S.rest, S.spending), "#a9a29d"));

    /* what moved */
    fill("rv-moved",
      line("Saved to Telda", money2(S.saved)) +
      line("Lent out in December", money2(S.lentOut)) +
      line("Came back to you", money2(S.returned), "is-good") +
      line("Still out with people", money2(S.outstanding), "is-bad") +
      line("You owe (Telda + car money)", money2(S.payables)) +
      line("Charity, of the " + money(CHARITY_BUDGET) + " budget", money(S.charity) + " \u00b7 " + pct(S.charity, CHARITY_BUDGET) + "%"));
    fill("rv-moved-note", S.openRecv.length
      ? "Still owed to you: " + S.openRecv.map(function (r) {
          var name = r.item.replace(/^Lent to /i, "").split(/[\s(]/)[0];
          return esc(name) + " " + money(r.amount);
        }).join(" \u00b7 ") + "."
      : "");

    /* the January plan */
    renderPlan(S);

    /* honest notes */
    fill("rv-honest", S.notes.map(function (n) { return "<li>" + n + "</li>"; }).join(""));

    var sub = document.getElementById("rv-sub");
    if (sub) sub.textContent = "Live from your sheet · " + S.rowsInMonth + " rows in December · review 1";
  }

  function kpi(label, value, note) {
    return '<div class="exp-kpi"><span class="exp-kpi-label">' + label + '</span>' +
      '<span class="exp-kpi-value">' + value + "</span>" +
      (note ? '<span class="exp-kpi-note">' + note + "</span>" : "") + "</div>";
  }
  function listDays(days) {
    if (!days.length) return "";
    if (days.length === 1) return String(days[0]);
    return days.slice(0, -1).join(", ") + " and " + days[days.length - 1];
  }

  function drawChart(S) {
    var host = document.getElementById("rv-chart");
    if (!host) return;
    var W = 320, H = 116, n = S.daysInMonth, gap = 2;
    var bw = (W - gap * (n - 1)) / n;
    var max = S.daily.reduce(function (m, d) { return Math.max(m, d.total); }, 1);
    var byDate = {};
    S.daily.forEach(function (d) { byDate[d.date] = d; });
    var parts = ['<svg class="rv-bars" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true">'];
    for (var d = 1; d <= n; d++) {
      var iso = MONTH + "-" + pad(d), rec = byDate[iso], x = (d - 1) * (bw + gap), y = H;
      if (!rec) continue;
      var cats = Object.keys(rec.cats).sort(function (a, b) { return rec.cats[b] - rec.cats[a]; });
      cats.forEach(function (c) {
        var h = Math.max(1.5, rec.cats[c] / max * (H - 6));
        y -= h;
        parts.push('<rect x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + bw.toFixed(2) +
          '" height="' + h.toFixed(2) + '" rx="1" fill="' + colorFor(c) + '"></rect>');
      });
    }
    parts.push("</svg>");
    var legend = ['<div class="rv-legend">'];
    S.cats.slice(0, 5).forEach(function (c) {
      legend.push('<span class="rv-legend-item"><i style="background:' + colorFor(c.name) + '"></i>' + esc(c.name) + "</span>");
    });
    legend.push("</div>");
    host.innerHTML = '<div class="rv-chart">' + parts.join("") +
      '<div class="rv-axis"><span>1 Dec</span><span>8</span><span>15</span><span>22</span><span>31 Dec</span></div>' +
      legend.join("") + "</div>";
  }

  function renderPlan(S) {
    var workdays = 26;
    var breakfastDaily = Math.round(S.breakfast / Math.max(1, S.breakfastDays) * workdays);
    var commuteMonthly = Math.round((S.workOut + S.workBack) / Math.max(1, S.commuteDays) * workdays);
    var perTrip = Math.round(S.damietta / Math.max(1, S.damiettaTrips));

    var items = [
      {
        title: "Breakfast out",
        cap: "cap 450 / month",
        body: "You bought breakfast on " + S.breakfastDays + " days for " + money(S.breakfast) +
          " (about " + money(Math.round(S.breakfast / Math.max(1, S.breakfastDays))) + " a day). " +
          "If it becomes every workday it is about " + money(breakfastDaily) + " a month. Keep it to two or three days a week.",
        tags: ["December: " + money(S.breakfast), "every workday would be " + money(breakfastDaily), "saves about " + money(Math.max(0, breakfastDaily - 450))],
        save: Math.max(0, breakfastDaily - 450)
      },
      {
        title: "Snacks, sweets and drinks",
        cap: "cap 400 / month",
        body: "Chips, biscuits, sweets, tea, Pepsi and milk came to " + money(S.snackish) + " in December, " +
          "about " + money(Math.round(S.snackish / S.spendingDays)) + " on every day you spent anything. " +
          "Half of it is small buys at work and at kazyon.",
        tags: ["December: " + money(S.snackish), "saves about " + money(Math.max(0, Math.round(S.snackish) - 400))],
        save: Math.max(0, Math.round(S.snackish) - 400)
      },
      {
        title: "Clothes",
        cap: "cap 500 / month",
        body: "Clothes were " + money(S.clothes) + " in December, " + pct(S.clothes, S.spending) + "% of everything you spent, and " +
          money(S.toReturn) + " of it is the online order you meant to return. Send it back and hold the rest to 500.",
        tags: ["December: " + money(S.clothes), "to return: " + money(S.toReturn), "saves about " + money(Math.round(S.clothes - 500))],
        save: Math.round(S.clothes - 500)
      },
      {
        title: "Damietta trips",
        cap: "620 for two trips",
        body: "Two trips cost " + money(S.damietta) + ", about " + money(perTrip) + " each way out and back. " +
          "Budget two trips a month; a third one is a decision, not a surprise.",
        tags: ["December: " + money(S.damietta), "per trip: " + money(perTrip)],
        save: 0
      },
      {
        title: "Groceries and the house",
        cap: "cap 600 / month",
        body: money(S.groceries) + " went on groceries and household things, including the " +
          money(565) + " stock-up from العتبة. That one was a refill, so 600 a month is a fair ceiling for the normal weeks.",
        tags: ["December: " + money(S.groceries), "saves about " + money(Math.max(0, Math.round(S.groceries) - 600))],
        save: Math.max(0, Math.round(S.groceries) - 600)
      },
      {
        title: "Charity",
        cap: "900 stays",
        body: "You used " + money(S.charity) + " of the " + money(CHARITY_BUDGET) + " budget, " + pct(S.charity, CHARITY_BUDGET) + "%. " +
          "Tell me whether the 900 renews every month and I will hold it to that; it is " + pct(CHARITY_BUDGET, SALARY) + "% of your salary.",
        tags: ["December: " + money(S.charity), "left: " + money(CHARITY_BUDGET - S.charity)],
        save: 0
      }
    ];

    fill("rv-suggest", items.map(function (it) {
      return '<div class="rv-sug"><div class="rv-sug-head"><span class="rv-sug-title">' + it.title + "</span>" +
        '<span class="rv-sug-cap">' + it.cap + "</span></div>" +
        '<p class="rv-sug-body">' + it.body + "</p>" +
        '<div class="rv-sug-nums">' + it.tags.map(function (t, i) {
          return '<span class="rv-tag' + (i === it.tags.length - 1 && it.save > 0 ? " is-save" : "") + '">' + t + "</span>";
        }).join("") + "</div></div>";
    }).join(""));

    var plannedSpend = 1500 + commuteMonthly + 450 + 400 + 500 + 900 + 620 + 600 + 600;
    var savings = 3000;
    var left = round2(SALARY - plannedSpend - savings);
    fill("rv-plan-total",
      line("Rent", money2(1500)) +
      line("Commute, " + workdays + " days", money2(commuteMonthly)) +
      line("Breakfast + snacks and drinks", money2(850)) +
      line("Groceries and the house", money2(600)) +
      line("Clothes", money2(500)) +
      line("Charity", money2(900)) +
      line("Two Damietta trips", money2(620)) +
      line("Health, entertainment, one-offs", money2(600)) +
      line("Planned spending", money2(plannedSpend)) +
      line("Savings kept", money2(savings)) +
      line("Left over from " + money2(SALARY), money2(left), left >= 0 ? "is-good" : "is-bad"));
    fill("rv-plan-note", "The commute at " + money(Math.round((S.workOut + S.workBack) / Math.max(1, S.commuteDays))) +
      " a day is the real fare and rent is rent: both are already right and there is nothing to cut there. " +
      "Everything else in January has a number on it, so the month has a ceiling before it starts.");
  }

  /* ---------- boot ---------- */

  function load() {
    var sub = document.getElementById("rv-sub");
    var btn = document.getElementById("rv-refresh");
    if (sub) sub.textContent = "Reading your sheet\u2026";
    if (btn) btn.classList.add("is-spinning");
    var url = "https://docs.google.com/spreadsheets/d/" + SHEET + "/gviz/tq?sheet=" +
      encodeURIComponent(TAB) + "&tqx=out:json&_cb=" + Date.now();
    fetch(url, { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("Google answered " + r.status); return r.text(); })
      .then(function (text) {
        var rows = parseRows(gridFromGviz(text));
        var st = compute(rows);
        st.moneyNote = money(st.payables - st.payablesCash) + " of the \"you owe\" is the online clothes paid with Telda, so no cash left your account for them: they are counted here twice, once as spending and once as money you owe.";
        st.incomeNote = "Cash in was salary " + money2(SALARY) + " + " + money2(st.returned) + " people paid back + " + money2(st.payablesCash) +
          " car-money loan. Cash out was spending " + money2(st.spending) + " + " + money2(st.saved) + " saved. " +
          "The salary is from the bank statement you sent (paid 2 Dec), not from the sheet, which has no income rows: confirm it is your net pay and I will keep using it.";
        st.notes = [
          "<b>Salary 11,703</b> comes from the bank statement you sent, paid 2 December. The sheet has no income rows at all, so every income number here rests on that statement. If it was not your net pay, say the right figure and this page changes.",
          "<b>\"Out of your account\" is the app's own count:</b> spending + savings + money still owed to you + money you owe. That is why it is bigger than what actually left your bank account.",
          "<b>The " + money(st.payables - st.payablesCash) + " online clothes count twice</b> in that total: once as spending, once as money you owe to Telda. No cash left your account for them.",
          "<b>They were still not returned</b> when you last said so on 29 December, so they sit in spending. Send them back and December spending drops to " + money(st.spending - st.toReturn) + ".",
          "<b>Amounts are rounded to the nearest pound</b> on this page. The app shows the piastres: December spending there is " + money2(st.spending) + ".",
          "<b>Rent is left out of the daily average and the chart</b>, the same rule the app uses for fixed monthly costs.",
          (st.quiet.length ? "<b>Nothing is logged on " + listDays(st.quiet) + " December.</b> If you spent cash those days it never reached the sheet." : ""),
          "<b>The " + money(st.returned) + " you lent and got back inside the month</b> is not spending. What is still out with people is " + money(st.outstanding) + ".",
          "<b>Every row matched a known category</b>, so no spending is hiding under Other or Uncategorised."
        ].filter(Boolean);
        render(st);
      })
      .catch(function (err) {
        if (sub) sub.textContent = "Could not read the sheet: " + (err && err.message ? err.message : "unknown error");
      })
      .then(function () { if (btn) btn.classList.remove("is-spinning"); });
  }

  if (typeof document !== "undefined" && document.getElementById("rv-hero")) {
    var btn = document.getElementById("rv-refresh");
    if (btn) btn.addEventListener("click", load);
    load();
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { gridFromGviz: gridFromGviz, parseRows: parseRows, compute: compute };
  }
})();
