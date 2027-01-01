/* MyExpenses 2.0 - Smart Coach.
   A local, rule-based financial coach: it reads the same rows as the rest of the
   app, recognises spending habits (English and Egyptian Arabic descriptions),
   and works out what each habit really costs over a month and a year.
   Nothing leaves the phone: no AI service, no network call beyond the sheet. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

/* --------------------------------------------------------------- preferences */
var KEY = "coach";
function prefs() {
  var p = U.store.get(KEY, null);
  if (!p) p = { feedback: {}, assumptions: {}, challenges: [], seen: null };
  if (!p.feedback) p.feedback = {};
  if (!p.assumptions) p.assumptions = {};
  if (!p.challenges) p.challenges = [];
  return p;
}
function savePrefs(p) { U.store.set(KEY, p); }

/* ------------------------------------------------------------------- habits */
/* alt: how a cheaper alternative is priced.
   unit  = a fixed cost per purchase (editable, and learned from his own rows when
           there is enough evidence), factor = share of the current cost. */
var HABITS = [
  {
    id: "breakfast", name: "Breakfast out", icon: "receipt", color: "#E8B46A",
    essentialDefault: false, practicality: 0.9,
    alt: { kind: "unit", value: 30, label: "Breakfast at home" },
    altWords: /(home|homemade|at home|من البيت|بيت|مطبخ)/i,
    match: function (r) {
      return /breakfast|فطار|فطور/i.test((r.description || "") + " " + (r.subcategory || "")) ||
        /^breakfast$/i.test(r.subcategory || "");
    },
    why: "Breakfast is bought most working days, so the lever is how often, not how much."
  },
  {
    id: "coffee", name: "Coffee & tea out", icon: "receipt", color: "#C9A227",
    essentialDefault: false, practicality: 0.95,
    alt: { kind: "unit", value: 12, label: "Coffee made at home" },
    altWords: /(home|homemade|من البيت|بيت)/i,
    match: function (r) {
      return /coffee|espresso|latte|cappuccino|نسكافيه|قهوة|كوفي|tea|شاي/i.test(r.description || "");
    },
    why: "Small, frequent, and easy to make cheaper without changing your day."
  },
  {
    id: "drinks", name: "Soft drinks & juice", icon: "receipt", color: "#6CC4E0",
    essentialDefault: false, practicality: 0.9,
    alt: { kind: "unit", value: 8, label: "Drink from home" },
    altWords: /(home|من البيت|بيت)/i,
    match: function (r) {
      return /pepsi|coke|cola|juice|water|بيبسي|كولا|عصير|مياه|مياه معدنية/i.test(r.description || "") ||
        /^drinks$/i.test(r.subcategory || "");
    },
    why: "Bought with almost every meal; the total is larger than it feels."
  },
  {
    id: "snacks", name: "Snacks & sweets", icon: "tag", color: "#F0A0A0",
    essentialDefault: false, practicality: 0.85,
    alt: { kind: "unit", value: 10, label: "Snack from home" },
    altWords: /(home|من البيت|بيت)/i,
    match: function (r) {
      return /snack|chips|chipsy|biscuit|chocolate|sweets|halawa|سناكس|شيبسي|بسكوت|شوكولاتة|حلاوة|حلويات/i.test(r.description || "") ||
        /^(snacks|sweets)$/i.test(r.subcategory || "");
    },
    why: "The classic small leak: a few pounds at a time, many times a month."
  },
  {
    id: "meals", name: "Meals out", icon: "receipt", color: "#E8B46A",
    essentialDefault: false, practicality: 0.7,
    alt: { kind: "unit", value: 60, label: "A meal made at home" },
    altWords: /(home|homemade|من البيت|بيت|مطبخ)/i,
    match: function (r) {
      return /lunch|dinner|restaurant|koshary|sandwich|burger|pizza|grill|غدا|غداء|عشا|عشاء|مطعم|كشري|ساندويتش|برجر|بيتزا/i.test(r.description || "") ||
        /^meals$/i.test(r.subcategory || "");
    },
    why: "Bigger tickets; replacing one or two a week moves the month."
  },
  {
    id: "delivery", name: "Food delivery", icon: "layers", color: "#FFB457",
    essentialDefault: false, practicality: 0.85,
    alt: { kind: "unit", value: 45, label: "Cooking instead of ordering" },
    altWords: /(home|cooked|من البيت|بيت)/i,
    match: function (r) {
      return /delivery|talabat|elmenus|uber ?eats|دليفري|توصيل|طلبات/i.test((r.description || "") + " " + (r.subcategory || ""));
    },
    why: "Delivery adds fees on top of the food; one order a week is a real line."
  },
  {
    id: "ride", name: "Ride-hailing", icon: "card", color: "#BDAEE8",
    essentialDefault: false, practicality: 0.75,
    alt: { kind: "unit", value: 25, label: "Public transport instead" },
    altWords: /(metro|bus|microbus|مترو|أتوبيس|اتوبيس|ميكروباص)/i,
    match: function (r) {
      return /uber|careem|indrive|didi|أوبر|اوبر|كريم|ديدي/i.test(r.description || "");
    },
    why: "A ride-hailing trip costs several times the same trip on public transport."
  },
  {
    id: "commute", name: "Work commute", icon: "layers", color: "#6CC4E0",
    essentialDefault: true, practicality: 0.45,
    alt: { kind: "factor", value: 0.75, label: "A monthly transport pass" },
    altWords: null,
    match: function (r) {
      return r.category === "Transport" && /work/i.test(r.subcategory || "");
    },
    why: "Getting to work is essential; the only lever is a pass or a cheaper route."
  },
  {
    id: "online", name: "Online shopping", icon: "grid", color: "#8FA6EA",
    essentialDefault: false, practicality: 0.6,
    alt: { kind: "factor", value: 0.5, label: "Half of these purchases" },
    altWords: null,
    match: function (r) {
      return /amazon|noon|shein|aliexpress|online|أمازون|نون|شي إن|علي اكسبرس/i.test((r.description || "") + " " + (r.source || ""));
    },
    why: "One-off purchases are easy to repeat without noticing."
  },
  {
    id: "subscriptions", name: "Subscriptions", icon: "card", color: "#45E6B0",
    essentialDefault: true, practicality: 0.8,
    alt: { kind: "factor", value: 0.5, label: "Drop the ones you do not use" },
    altWords: null,
    match: function (r) {
      return r.category === "Bills & Subscriptions" ||
        /netflix|spotify|subscription|اشتراك|باقة|انترنت|إنترنت|internet|mobile|موبايل/i.test(r.description || "");
    },
    why: "Subscriptions renew silently; the ones you stopped using are pure saving."
  }
];
function habitById(id) { return HABITS.filter(function (h) { return h.id === id; })[0]; }

/* ------------------------------------------------------------------ analysis */
function consumption() {
  return A.State.tx.filter(function (r) { return r.counted && r.date; });
}
function altFor(h, p) {
  var custom = p.assumptions[h.id];
  if (custom !== undefined && custom !== null && custom !== "" && isFinite(custom)) {
    return { kind: h.alt.kind, value: Number(custom), source: "yours" };
  }
  /* learn from his own rows when the sheet has something that looks like the
     cheaper version of the same habit */
  if (h.altWords) {
    var home = consumption().filter(function (r) { return h.altWords.test(r.description || "") && !h.match(r); });
    if (home.length >= 3) {
      var avg = home.reduce(function (a, r) { return a + r.amount; }, 0) / home.length;
      return { kind: "unit", value: MX.round2(avg), source: "learned", rows: home.length };
    }
  }
  return { kind: h.alt.kind, value: h.alt.value, source: "assumption" };
}

function stats(h, p) {
  var rows = consumption().filter(h.match).sort(function (a, b) { return a.date.localeCompare(b.date); });
  if (!rows.length) return null;
  var iso = A.todayISO(), curMonth = iso.slice(0, 7);
  var byMonth = {};
  rows.forEach(function (r) {
    var m = r.date.slice(0, 7);
    byMonth[m] = (byMonth[m] || 0) + (r.kind === "refund" ? -r.amount : r.amount);
  });
  var months = Object.keys(byMonth).sort();
  var basisMonth = months[months.length - 1];

  /* one basis for every figure on the card: the latest month that has rows,
     projected forward if that month is still running */
  var basisRows = rows.filter(function (r) { return r.date.slice(0, 7) === basisMonth && r.kind !== "refund"; });
  var basisCount = basisRows.length;
  var basisSum = basisRows.reduce(function (a, r) { return a + r.amount; }, 0);
  var projected = false, scale = 1;
  if (basisMonth === curMonth) {
    var elapsed = Math.max(1, Number(iso.slice(8, 10)));
    var dim = MX.daysInMonth(curMonth);
    if (elapsed < dim) { scale = dim / elapsed; projected = true; }
  }
  var monthCount = basisCount * scale;
  var monthCost = MX.round2(basisSum * scale);
  var avg = basisCount ? MX.round2(basisSum / basisCount) : 0;
  var perWeek = MX.round2(monthCount / 4.345);
  var spanDays = Math.max(1, MX.dayDiff(rows[0].date, rows[rows.length - 1].date) + 1);
  var alt = altFor(h, p);
  var altCost = alt.kind === "factor" ? MX.round2(avg * alt.value) : alt.value;

  /* two honest levers: swap for the alternative, or buy it less often */
  var swapSaving = altCost < avg ? monthCount * (avg - altCost) : 0;
  var cutSaving = monthCost * 0.25;
  var monthlySaving = MX.round2(Math.max(swapSaving, cutSaving));
  var lever = swapSaving >= cutSaving ? "swap" : "frequency";

  var confidence = "low";
  if (basisCount >= 8 && spanDays >= 14) confidence = "high";
  else if (basisCount >= 4) confidence = "medium";

  var status = p.feedback[h.id] || "";
  var essential = status === "essential" || (h.essentialDefault && !status);
  var monthRows = consumption().filter(function (r) { return r.date.slice(0, 7) === basisMonth; });
  var monthSpend = monthRows.reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0);
  var share = monthSpend > 0 ? (byMonth[basisMonth] || 0) / monthSpend : 0;

  return {
    habit: h, rows: rows, expenses: basisRows, count: basisCount, avg: avg,
    perWeek: perWeek, monthCount: MX.round2(monthCount),
    monthCost: monthCost, projected: projected, basisMonth: basisMonth,
    alt: alt, altCost: MX.round2(altCost),
    monthlySaving: essential ? 0 : monthlySaving,
    annualSaving: essential ? 0 : MX.round2(monthlySaving * 12),
    lever: lever, confidence: confidence, essential: essential, status: status,
    share: share, spanDays: spanDays, months: months
  };
}
function allStats() {
  var p = prefs();
  return HABITS.map(function (h) { return stats(h, p); }).filter(Boolean);
}
function ranked() {
  var weight = { high: 1, medium: 0.75, low: 0.4 };
  return allStats().filter(function (s) {
    return s.monthlySaving > 0 && s.confidence !== "low" && !s.essential && s.status !== "dismissed";
  }).sort(function (a, b) {
    return (b.monthlySaving * weight[b.confidence] * b.habit.practicality) -
      (a.monthlySaving * weight[a.confidence] * a.habit.practicality);
  });
}
function pendingCount() {
  var seen = prefs().seen;
  var list = ranked();
  var fresh = list.filter(function (s) { return s.habit.id !== seen; });
  return Math.min(fresh.length, 9);
}

/* --------------------------------------------------------------- wording */
function money(n) { return A.money(n); }
function recommendation(s) {
  var h = s.habit;
  var title, body;
  if (s.lever === "swap") {
    title = h.name + ": " + money(s.monthlySaving) + " could stay with you each month";
    body = "You buy " + h.name.toLowerCase() + " about " + Math.round(s.monthCount) + " times a month at " +
      money(s.avg) + " each, which is roughly " + money(s.monthCost) + " a month. " + h.alt.label + " at " +
      money(s.altCost) + " each would come to about " + money(altMonthly(s)) + ", leaving about " +
      money(s.monthlySaving) + " a month or " + money(s.annualSaving) + " a year.";
  } else {
    var cut = Math.max(1, Math.round(s.monthCount * 0.25));
    title = h.name + ": buying it " + cut + " fewer times a month";
    body = "You buy " + h.name.toLowerCase() + " about " + Math.round(s.monthCount) + " times a month at " +
      money(s.avg) + " each, so about " + money(s.monthCost) + " a month. Buying it " + cut +
      " times less often would keep about " + money(s.monthlySaving) + " a month (" + money(s.annualSaving) + " a year) without giving it up.";
  }
  return { title: title, body: body };
}
function altMonthly(s) {
  return s.lever === "swap" ? MX.round2(s.monthCount * s.altCost) : MX.round2(s.monthCost * 0.75);
}
function methodText(s) {
  var parts = [];
  parts.push("Rows counted: " + s.count + " over " + s.spanDays + " days, in " + s.months.length + (s.months.length === 1 ? " month" : " months") + " of your sheet.");
  parts.push("Average per purchase: " + money(s.avg) + ". About " + s.perWeek + " purchases a week.");
  parts.push("Monthly cost: " + money(s.monthCost) + (s.projected ? " (this month is still running, so it is projected from " + s.count + " rows so far)" : " (what you actually spent in " + MX.monthText(s.basisMonth) + ")") + ".");
  parts.push(s.lever === "swap"
    ? "Alternative: " + s.alt.label + " at " + money(s.altCost) + " (" + (s.alt.source === "learned" ? "learned from " + s.alt.rows + " of your own rows" : s.alt.source === "yours" ? "your own figure" : "an editable assumption, not a fact") + ")."
    : "No cheaper alternative is assumed here: the saving comes from buying it 25% less often, which is an assumption about what is realistic, not a promise.");
  parts.push("Refunds are netted off. Savings, money lent out and money you owe are never counted as spending here.");
  return parts;
}
function confidenceLabel(c) { return c === "high" ? "High confidence" : c === "medium" ? "Medium confidence" : "Low confidence"; }
function evidence(s) {
  return s.expenses.slice(-3).reverse();
}

/* ------------------------------------------------------------- challenges */
function challengeFor(s) {
  var start = A.todayISO();
  var end = MX.addDays(start, 6);
  var weekBaseline = MX.round2(s.avg * s.perWeek);
  var target = MX.round2(weekBaseline * 0.75);
  return {
    id: s.habit.id + "-" + start, habit: s.habit.id, title: "Buy " + s.habit.name.toLowerCase() + " 25% less this week",
    start: start, end: end, baseline: weekBaseline, target: target
  };
}
function challengeProgress(c) {
  var h = habitById(c.habit);
  var rows = consumption().filter(function (r) {
    return h.match(r) && r.date >= c.start && r.date <= c.end && r.date <= A.todayISO();
  });
  var spent = MX.round2(rows.reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0));
  var pct = c.target > 0 ? Math.min(1, spent / c.target) : 0;
  var saved = MX.round2(Math.max(0, c.baseline - spent));
  var done = A.todayISO() > c.end;
  return { spent: spent, pct: pct, saved: saved, done: done, rows: rows.length, success: done && spent <= c.target };
}

/* ------------------------------------------------------------- hidden leaks */
function leaks() {
  var small = allStats().filter(function (s) {
    return s.avg > 0 && s.avg <= 45 && s.count >= 6;
  }).sort(function (a, b) { return b.monthCost - a.monthCost; });
  return small;
}
function spikes() {
  var days = MX.byDay(consumption());
  if (days.length < 6) return null;
  var avg = days.reduce(function (a, d) { return a + d.net; }, 0) / days.length;
  var worst = days.slice().sort(function (a, b) { return b.net - a.net; })[0];
  if (!worst || worst.net < avg * 2.2) return null;
  return { day: worst, avg: MX.round2(avg) };
}

/* ---------------------------------------------------------------- engine API */
function sections() {
  return [
    { id: "foryou", label: "For You" },
    { id: "saving", label: "Savings" },
    { id: "whatif", label: "What If" },
    { id: "challenges", label: "Challenges" },
    { id: "progress", label: "Progress" }
  ];
}

/* ------------------------------------------------------------------- cards */
function recCard(s, opts) {
  opts = opts || {};
  var h = s.habit;
  var txt = recommendation(s);
  var open = false;
  var details = el("div", { class: "coach-details", style: { display: "none" } });
  var card = el("section", { class: "card coach-card" }, [
    el("div", { class: "card-head" }, [
      el("span", { class: "row-ico", style: { background: U.tint(h.color, .14), color: h.color } }, U.icon(h.icon, 17)),
      el("div", { class: "grow" }, [
        el("div", { class: "card-title", style: { fontSize: "14px", lineHeight: "1.35" } }, txt.title),
        el("div", { class: "card-sub" }, [confidenceLabel(s.confidence), U.fmtPct(s.share) + " of your spending"].join(" \u00b7 "))
      ])
    ]),
    el("p", { class: "coach-body" }, txt.body),
    el("div", { class: "coach-figures" }, [
      figure("Now", money(s.monthCost), "var(--text)"),
      figure(s.lever === "swap" ? "Alternative" : "25% less often", money(altMonthly(s)), "var(--info)"),
      figure("Monthly saving", money(s.monthlySaving), "var(--pos)"),
      figure("Yearly", money(s.annualSaving), "var(--pos)")
    ]),
    el("div", { class: "coach-actions" }, [
      el("button", { class: "chip", type: "button", onclick: function () { open = !open; details.style.display = open ? "block" : "none"; this.classList.toggle("is-on", open); } }, "Show details"),
      el("button", { class: "chip", type: "button", onclick: function () { openSim(s); } }, "Simulate"),
      el("button", { class: "chip", type: "button", onclick: function () { startChallenge(s); } }, "Accept challenge"),
      el("button", { class: "chip", type: "button", onclick: function () { feedback(s.habit.id, "later"); A.render(); U.toast("Moved to later"); } }, "Later"),
      el("button", { class: "chip", type: "button", onclick: function () { feedback(s.habit.id, "dismissed"); A.render(); U.toast("Noted - I will stop suggesting this"); } }, "Not interested"),
      el("button", { class: "chip", type: "button", onclick: function () { feedback(s.habit.id, "essential"); A.render(); U.toast("Marked as essential"); } }, "This is essential")
    ])
  ]);
  details.appendChild(el("div", { class: "hr" }));
  details.appendChild(el("div", { class: "label" }, "How this is worked out"));
  methodText(s).forEach(function (line) {
    details.appendChild(el("p", { class: "coach-method" }, line));
  });
  if (evidence(s).length) {
    details.appendChild(el("div", { class: "label", style: { marginTop: "10px" } }, "Last rows behind it"));
    var list = el("div", { class: "rows" });
    evidence(s).forEach(function (r) { list.appendChild(A.txRow(r)); });
    details.appendChild(list);
  }
  details.appendChild(el("button", {
    class: "textlink", type: "button", style: { paddingLeft: "0", marginTop: "6px" },
    onclick: function () { openAssumption(s); }
  }, "Change the alternative cost"));
  card.appendChild(details);
  return card;

  function figure(label, value, color) {
    return el("div", { class: "coach-fig" }, [
      el("div", { class: "cf-lab" }, label),
      el("div", { class: "cf-val num", style: { color: color } }, value)
    ]);
  }
}
function feedback(id, kind) {
  var p = prefs();
  if (p.feedback[id] === kind) delete p.feedback[id];
  else p.feedback[id] = kind;
  savePrefs(p);
  U.haptic();
}
function startChallenge(s) {
  var p = prefs();
  var c = challengeFor(s);
  if (!p.challenges.some(function (x) { return x.id === c.id; })) {
    p.challenges.push(c);
    savePrefs(p);
    U.toast("Challenge started \u00b7 " + c.title);
  } else {
    U.toast("That challenge is already running");
  }
  A.render();
}
function openAssumption(s) {
  var h = s.habit;
  var input = el("input", { type: "number", inputmode: "decimal", value: s.alt.source === "assumption" ? String(h.alt.value) : String(s.altCost), style: { width: "100%", height: "46px", padding: "0 14px", borderRadius: "13px", background: "var(--card)", border: "1px solid var(--border-2)", fontSize: "16px", fontVariantNumeric: "tabular-nums" } });
  var body = el("div", { class: "stack", style: { gap: "12px" } }, [
    el("p", { class: "muted", style: { fontSize: "12.5px", lineHeight: "1.6" } },
      h.alt.kind === "unit"
        ? "What would the cheaper version cost you each time? Right now I use " + money(s.altCost) + " (" + (s.alt.source === "learned" ? "learned from your own rows" : s.alt.source === "yours" ? "your figure" : "my assumption") + ")."
        : "What share of the current cost would the alternative be? Right now I use " + Math.round(h.alt.value * 100) + "%."),
    input,
    el("button", {
      class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center" },
      onclick: function () {
        var v = Number(input.value);
        var p = prefs();
        if (isFinite(v) && v >= 0) p.assumptions[h.id] = v;
        else delete p.assumptions[h.id];
        savePrefs(p);
        U.closeTopSheet(); A.render();
      }
    }, "Save")
  ]);
  U.openSheet({ title: h.alt.label, sub: "Only used to work out the saving", body: body });
}

/* ---------------------------------------------------------------- simulator */
function openSim(s) {
  var h = s.habit;
  var freq = Math.max(1, Math.round(s.perWeek * 10) / 10);
  var cost = s.avg;
  var alt = s.alt.kind === "factor" ? MX.round2(s.avg * s.alt.value) : s.altCost;
  var body = el("div", { class: "stack", style: { gap: "14px" } });
  var out = el("div", { class: "coach-figures" });
  var bodyEl = el("div", { class: "stack", style: { gap: "14px" } }, [out]);
  var freqIn = slider("Purchases per week", freq, 0, 14, 0.5);
  var costIn = slider("Cost per purchase", cost, 0, 500, 1);
  var altIn = slider("Alternative cost each", alt, 0, 500, 1);
  body.appendChild(freqIn.node);
  body.appendChild(costIn.node);
  body.appendChild(altIn.node);
  body.appendChild(el("div", { class: "chips" }, [
    preset("-10%", function () { freqIn.set(Math.max(0, freq * 0.9)); }),
    preset("-25%", function () { freqIn.set(Math.max(0, freq * 0.75)); }),
    preset("-50%", function () { freqIn.set(Math.max(0, freq * 0.5)); }),
    preset("Replace", function () { freqIn.set(freq); altIn.set(Math.round(alt)); }),
    preset("Stop", function () { freqIn.set(0); })
  ]));
  body.appendChild(bodyEl);
  body.appendChild(el("button", { class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center" }, onclick: function () { U.closeTopSheet(); } }, "Done"));
  paint();
  freqIn.on(paint); costIn.on(paint); altIn.on(paint);
  U.openSheet({ title: "What if: " + h.name, sub: "Move the sliders - nothing is saved or sent", body: body });

  function paint() {
    var f = Number(freqIn.value()), c = Number(costIn.value()), a = Number(altIn.value());
    var cur = MX.round2(f * 4.345 * c);
    var next = MX.round2(f * 4.345 * Math.min(a, c));
    var save = MX.round2(Math.max(0, cur - next));
    U.clear(out);
    [
      ["Now / month", money(cur), "var(--text)"],
      ["After / month", money(next), "var(--info)"],
      ["Saves / month", money(save), "var(--pos)"],
      ["Saves / year", money(MX.round2(save * 12)), "var(--pos)"],
      ["After 3 months", money(MX.round2(save * 3)), "var(--text-2)"],
      ["After 6 months", money(MX.round2(save * 6)), "var(--text-2)"]
    ].forEach(function (row) {
      out.appendChild(el("div", { class: "coach-fig" }, [
        el("div", { class: "cf-lab" }, row[0]),
        el("div", { class: "cf-val num", style: { color: row[2] } }, row[1])
      ]));
    });
    if (isFinite(A.State.income) && A.State.income > 0) {
      out.appendChild(el("div", { class: "coach-fig" }, [
        el("div", { class: "cf-lab" }, "Share of income"),
        el("div", { class: "cf-val num" }, U.fmtPct(save / A.State.income) + " a month")
      ]));
    }
  }
  function preset(label, fn) { return el("button", { class: "chip", type: "button", onclick: fn }, label); }
  function slider(label, value, min, max, step) {
    var input = el("input", { type: "range", min: min, max: max, step: step, value: value, style: { width: "100%", accentColor: "#45E6B0" } });
    var val = el("span", { class: "num", style: { fontWeight: "650" } }, String(value));
    var node = el("div", { class: "stack", style: { gap: "6px" } }, [
      el("div", { class: "between" }, [el("span", { class: "label" }, label), val]),
      input
    ]);
    input.addEventListener("input", function () { val.textContent = input.value; if (api.onchange) api.onchange(); });
    var api = { node: node, value: function () { return input.value; }, set: function (v) { input.value = v; val.textContent = v; if (api.onchange) api.onchange(); }, on: function (fn) { api.onchange = fn; } };
    return api;
  }
}

/* ------------------------------------------------------------------- pages */
var Section = { name: "foryou" };

function forYou() {
  var list = ranked();
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  if (!list.length) {
    wrap.appendChild(el("section", { class: "card" }, A.emptyBlock("sparkles", "Nothing to coach yet",
      "Recommendations appear once there are a few weeks of rows in a habit I can measure.")));
    return wrap;
  }
  list.slice(0, 4).forEach(function (s) { wrap.appendChild(recCard(s)); });
  return wrap;
}
function savingSection() {
  var list = ranked();
  var essential = allStats().filter(function (s) { return s.essential; });
  var monthTotal = MX.round2(list.reduce(function (a, s) { return a + s.monthlySaving; }, 0));
  var yearTotal = MX.round2(monthTotal * 12);
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "label" }, "If every suggestion below landed"),
    el("div", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em", color: "var(--pos)", marginTop: "4px" } }, money(monthTotal) + " / month"),
    el("div", { class: "muted", style: { fontSize: "12.5px", marginTop: "2px" } }, money(yearTotal) + " over a year \u00b7 an estimate, not money already saved"),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Each habit is counted once. Where two suggestions touch the same rows, only the larger one is counted, so these figures are not double-counted.")
  ]));
  list.slice(0, 5).forEach(function (s) { wrap.appendChild(recCard(s)); });

  var leakList = leaks();
  if (leakList.length) {
    var card = el("section", { class: "card" }, [
      el("div", { class: "card-head" }, [el("div", { class: "grow" }, [el("div", { class: "card-title" }, "Small leaks"), el("div", { class: "card-sub" }, "Cheap per purchase, expensive per month")])])
    ]);
    leakList.forEach(function (s) {
      card.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { style: { fontSize: "12.5px" } }, s.habit.name),
        el("span", { class: "hstack", style: { gap: "8px" } }, [
          el("span", { class: "num muted", style: { fontSize: "11.5px" } }, money(s.avg) + " \u00d7 " + s.count),
          el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "650" } }, money(s.monthCost))
        ])
      ]));
    });
    wrap.appendChild(card);
  }
  if (essential.length) {
    var ess = el("section", { class: "card" }, [
      el("div", { class: "card-head" }, [el("div", { class: "grow" }, [el("div", { class: "card-title" }, "Treated as essential"), el("div", { class: "card-sub" }, "No saving is claimed on these")])])
    ]);
    essential.forEach(function (s) {
      ess.appendChild(el("div", { class: "between", style: { padding: "8px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { style: { fontSize: "12.5px" } }, s.habit.name),
        el("span", { class: "hstack", style: { gap: "8px" } }, [
          el("span", { class: "num muted", style: { fontSize: "11.5px" } }, money(s.monthCost)),
          el("button", {
            class: "chip", type: "button", style: { height: "26px", fontSize: "10.5px" },
            onclick: function () { feedback(s.habit.id, "essential"); A.render(); }
          }, s.status === "essential" ? "Unmark" : "Marked")
        ])
      ]));
    });
    wrap.appendChild(ess);
  }
  return wrap;
}
function whatIfSection() {
  var list = ranked().length ? ranked() : allStats();
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  if (!list.length) { wrap.appendChild(el("section", { class: "card" }, A.emptyBlock("target", "Nothing to simulate", "Once habits show up I can model them here."))); return wrap; }
  var card = el("section", { class: "card" }, [
    el("div", { class: "card-head" }, [el("div", { class: "grow" }, [el("div", { class: "card-title" }, "Try a change before you make it"), el("div", { class: "card-sub" }, "Pick a habit and move the numbers")])])
  ]);
  list.slice(0, 6).forEach(function (s) {
    card.appendChild(el("button", { class: "row", type: "button", onclick: function () { openSim(s); } }, [
      el("span", { class: "row-ico", style: { background: U.tint(s.habit.color, .14), color: s.habit.color } }, U.icon(s.habit.icon, 17)),
      el("span", { class: "row-main" }, [
        el("span", { class: "row-title" }, s.habit.name),
        el("span", { class: "row-sub" }, money(s.avg) + " \u00d7 " + Math.round(s.monthCount) + " a month \u00b7 " + money(s.monthCost))
      ]),
      U.icon("chevright", 15)
    ]));
  });
  wrap.appendChild(card);
  return wrap;
}
function challengesSection() {
  var p = prefs();
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  var active = p.challenges.filter(function (c) { return c.end >= A.todayISO(); });
  var past = p.challenges.filter(function (c) { return c.end < A.todayISO(); });
  if (!p.challenges.length) {
    var list = ranked();
    wrap.appendChild(el("section", { class: "card" }, A.emptyBlock("target", "No challenge running",
      list.length ? "Start one from a recommendation and I will measure it against your real rows." : "Challenges appear once habits do.")));
  }
  active.forEach(function (c) {
    var pr = challengeProgress(c);
    var fill = el("div", { class: "bar-fill " + (pr.pct > 1 ? "over" : "ok"), style: { width: "0" } });
    var card = el("section", { class: "card" }, [
      el("div", { class: "card-head" }, [
        el("div", { class: "grow" }, [el("div", { class: "card-title" }, c.title), el("div", { class: "card-sub" }, U.fmtDay(c.start) + " \u2192 " + U.fmtDay(c.end) + " \u00b7 target " + money(c.target))])
      ]),
      el("div", { class: "bar-track" }, fill),
      el("div", { class: "between", style: { marginTop: "8px" } }, [
        el("span", { class: "muted", style: { fontSize: "11.5px" } }, money(pr.spent) + " spent of " + money(c.baseline) + " baseline"),
        el("span", { class: "pill " + (pr.pct <= 1 ? "pos" : "neg") }, pr.pct <= 1 ? "On track" : "Over target")
      ])
    ]);
    requestAnimationFrame(function () { fill.style.width = Math.min(100, pr.pct * 100) + "%"; });
    wrap.appendChild(card);
  });
  if (past.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Finished"));
    past.forEach(function (c) {
      var pr = challengeProgress(c);
      card.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { style: { fontSize: "12.5px" } }, c.title),
        el("span", { class: "pill " + (pr.success ? "pos" : "") }, pr.success ? "Kept \u00b7 " + money(pr.saved) : money(pr.spent) + " spent")
      ]));
    });
    wrap.appendChild(card);
  }
  var suggestions = ranked().slice(0, 3);
  if (suggestions.length) {
    var sug = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    sug.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Ready to start"));
    suggestions.forEach(function (s) {
      var c = challengeFor(s);
      sug.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { style: { fontSize: "12.5px", flex: "1" } }, c.title),
        el("button", { class: "chip", type: "button", style: { height: "28px", fontSize: "11px" }, onclick: function () { startChallenge(s); } }, "Start")
      ]));
    });
    wrap.appendChild(sug);
  }
  return wrap;
}
function progressSection() {
  var p = prefs();
  var list = allStats();
  var improving = [], worsening = [];
  list.forEach(function (s) {
    if (s.months.length < 2) return;
    var m = s.months;
    var cur = s.monthCost, prev = 0;
    /* previous month total for the same habit */
    var prevMonth = MX.shiftMonth(m[m.length - 1], -1);
    var rows = s.rows.filter(function (r) { return r.date.slice(0, 7) === prevMonth; });
    prev = rows.reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0);
    if (prev <= 0) return;
    var d = (cur - prev) / prev;
    if (d <= -0.1) improving.push({ s: s, d: d, prev: prev, cur: cur });
    else if (d >= 0.1) worsening.push({ s: s, d: d, prev: prev, cur: cur });
  });
  var done = p.challenges.filter(function (c) { return c.end < A.todayISO(); });
  var kept = done.filter(function (c) { return challengeProgress(c).success; });
  var savedEst = MX.round2(kept.reduce(function (a, c) { return a + challengeProgress(c).saved; }, 0));
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "kpis" }, [
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Challenges kept"), el("div", { class: "k-val" }, String(kept.length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Measured saving"), el("div", { class: "k-val", style: { color: "var(--pos)" } }, money(savedEst))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Dismissed"), el("div", { class: "k-val" }, String(Object.keys(p.feedback).filter(function (k) { return p.feedback[k] === "dismissed"; }).length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Marked essential"), el("div", { class: "k-val" }, String(Object.keys(p.feedback).filter(function (k) { return p.feedback[k] === "essential"; }).length))])
    ]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Measured saving only counts challenges that finished inside their target, worked out from the rows in that week. It is not projected forward.")
  ]));
  if (improving.length || worsening.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Habits moving"));
    improving.concat(worsening).forEach(function (x) {
      var better = x.d < 0;
      card.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("span", { style: { fontSize: "12.5px" } }, x.s.habit.name),
        el("span", { class: "hstack", style: { gap: "8px" } }, [
          el("span", { class: "num muted", style: { fontSize: "11.5px" } }, money(x.prev) + " \u2192 " + money(x.cur)),
          el("span", { class: "pill " + (better ? "pos" : "neg") }, (better ? "" : "+") + Math.round(x.d * 100) + "%")
        ])
      ]));
    });
    wrap.appendChild(card);
  }
  var sp = spikes();
  if (sp) {
    wrap.appendChild(el("section", { class: "card" }, [
      el("div", { class: "card-head" }, [el("div", { class: "grow" }, [el("div", { class: "card-title" }, "One day stood out"), el("div", { class: "card-sub" }, U.fmtDayLong(sp.day.date))])]),
      el("p", { class: "coach-body" }, "You spent " + money(sp.day.net) + " that day, about " + Math.round(sp.day.net / sp.avg) + " times your average day of " + money(sp.avg) + ". Worth a look at what it was.")
    ]));
  }
  return wrap;
}

function page() {
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  wrap.appendChild(el("div", { class: "seg" }, sections().map(function (s) {
    return el("button", {
      type: "button", class: Section.name === s.id ? "is-on" : "",
      onclick: function () { Section.name = s.id; U.haptic(6); markSeen(); A.render(); }
    }, s.label);
  })));
  var body = el("div", { class: "coach-section enter" });
  if (Section.name === "saving") body.appendChild(savingSection());
  else if (Section.name === "whatif") body.appendChild(whatIfSection());
  else if (Section.name === "challenges") body.appendChild(challengesSection());
  else if (Section.name === "progress") body.appendChild(progressSection());
  else body.appendChild(forYou());
  wrap.appendChild(body);
  return wrap;
}
function markSeen() {
  var list = ranked();
  if (!list.length) return;
  var p = prefs();
  p.seen = list[0].habit.id;
  savePrefs(p);
}

/* Home card: the two highest-priority recommendations, nothing more. */
function homeCard() {
  var list = ranked();
  if (!list.length) return null;
  var card = el("section", { class: "card coach-home" }, [
    el("div", { class: "card-head" }, [
      el("span", { class: "row-ico", style: { background: "rgba(69,230,176,.14)", color: "var(--accent)" } }, U.icon("brain", 17)),
      el("div", { class: "grow" }, [
        el("div", { class: "card-title" }, "Recommended for you"),
        el("div", { class: "card-sub" }, "From your own rows \u00b7 " + list.length + " suggestion" + (list.length === 1 ? "" : "s"))
      ]),
      el("button", { class: "textlink", type: "button", onclick: function () { U.navigate("/coach"); } }, ["View all", U.icon("chevright", 13)])
    ])
  ]);
  list.slice(0, 2).forEach(function (s) {
    var txt = recommendation(s);
    card.appendChild(el("button", {
      class: "row", type: "button", style: { alignItems: "flex-start", padding: "11px 0" },
      onclick: function () { U.navigate("/coach"); }
    }, [
      el("span", { class: "row-ico", style: { background: U.tint(s.habit.color, .14), color: s.habit.color } }, U.icon(s.habit.icon, 16)),
      el("span", { class: "row-main" }, [
        el("span", { class: "row-title", style: { whiteSpace: "normal", lineHeight: "1.35" } }, txt.title),
        el("span", { class: "row-sub" }, confidenceLabel(s.confidence) + " \u00b7 " + money(s.annualSaving) + " a year")
      ]),
      el("span", { class: "row-amt pos" }, "+" + money(s.monthlySaving))
    ]));
  });
  return card;
}

global.Coach = {
  page: page, homeCard: homeCard, pendingCount: pendingCount, ranked: ranked,
  stats: allStats, prefs: prefs, habits: HABITS, recommendation: recommendation,
  section: function () { return Section.name; }
};
global.registerPage("/coach", page);
global.registerPage("/smart-coach", page);
})(window);
