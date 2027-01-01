/* MyExpenses 2.0 - Transactions page: search, grouping, filters, sorting. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

var F = { q: "", cats: [], kinds: [], from: null, to: null, preset: "all", min: null, max: null, sort: "newest" };
var LIMIT = 120;

function baseRows() { return A.State.tx; }
function kindOf(r) { return r.kind; }

function applyFilters() {
  var rows = baseRows().slice();
  rows = MX.filterRows(rows, { text: F.q, categories: F.cats, from: F.from, to: F.to, min: F.min, max: F.max });
  if (F.kinds.length) rows = rows.filter(function (r) { return F.kinds.indexOf(kindOf(r)) >= 0; });
  rows.sort(function (a, b) {
    if (F.sort === "oldest") return String(a.date).localeCompare(String(b.date)) || a.row - b.row;
    if (F.sort === "highest") return b.amount - a.amount;
    if (F.sort === "lowest") return a.amount - b.amount;
    return String(b.date).localeCompare(String(a.date)) || b.row - a.row;
  });
  return rows;
}
function activeCount() {
  var n = 0;
  if (F.q) n++;
  if (F.cats.length) n++;
  if (F.kinds.length) n++;
  if (F.preset !== "all") n++;
  if (F.min !== null) n++;
  if (F.max !== null) n++;
  if (F.sort !== "newest") n++;
  return n;
}
function presetRange(preset) {
  if (preset === "all") return { from: null, to: null };
  var iso = A.todayISO();
  var m = A.monthOf(iso);
  if (preset === "thisMonth") return { from: MX.monthStart(m), to: MX.monthEnd(m) };
  if (preset === "lastMonth") { var p = MX.shiftMonth(m, -1); return { from: MX.monthStart(p), to: MX.monthEnd(p) }; }
  if (preset === "last7") return { from: MX.addDays(iso, -6), to: iso };
  if (preset === "last30") return { from: MX.addDays(iso, -29), to: iso };
  return { from: null, to: null };
}

function page() {
  var rows = applyFilters();
  var wrap = el("div", { class: "stack", style: { gap: "12px" } });
  var iso = A.todayISO();

  /* search + filters */
  var input = el("input", { type: "search", placeholder: "Search item, category, note\u2026", value: F.q, "aria-label": "Search transactions" });
  var clearBtn = el("button", { class: "clear", type: "button", "aria-label": "Clear search", style: { display: F.q ? "grid" : "none" }, onclick: function () { F.q = ""; A.render(); } }, U.icon("x", 12));
  input.addEventListener("input", function () { F.q = input.value; clearBtn.style.display = F.q ? "grid" : "none"; refreshList(); });
  var filterBtn = el("button", {
    class: "chip" + (activeCount() ? " is-on" : ""), type: "button", onclick: openFilters
  }, [U.icon("filter", 15), activeCount() ? "Filters \u00b7 " + activeCount() : "Filters"]);
  wrap.appendChild(el("div", { class: "hstack", style: { gap: "8px" } }, [
    el("div", { class: "search", style: { flex: "1" } }, [U.icon("search", 16), input, clearBtn]),
    filterBtn
  ]));

  /* quick category chips */
  var catsPresent = MX.byCategory(baseRows()).filter(function (c) { return c.net > 0; }).slice(0, 8);
  var chipRow = el("div", { class: "chips" }, [
    el("button", { class: "chip" + (!F.cats.length ? " is-on" : ""), type: "button", onclick: function () { F.cats = []; A.render(); } }, "All"),
    catsPresent.map(function (c) {
      var on = F.cats.indexOf(c.category) >= 0;
      return el("button", {
        class: "chip" + (on ? " is-on" : ""), type: "button",
        onclick: function () {
          var i = F.cats.indexOf(c.category);
          if (i >= 0) F.cats.splice(i, 1); else F.cats.push(c.category);
          U.haptic(6); A.render();
        }
      }, c.category);
    })
  ]);
  wrap.appendChild(chipRow);

  /* active chips */
  var active = activeChips();
  if (active.length) wrap.appendChild(el("div", { class: "chips" }, active.concat([
    el("button", { class: "chip is-ghost", type: "button", onclick: function () { resetFilters(); A.render(); } }, [U.icon("x", 13), "Clear all"])
  ])));

  /* results header */
  var counted = rows.filter(function (r) { return r.counted; });
  var spend = counted.reduce(function (a, r) { return a + (r.kind === "refund" ? -r.amount : r.amount); }, 0);
  var head = el("div", { class: "between", style: { padding: "2px 2px 0" } }, [
    el("span", { class: "label" }, rows.length + (rows.length === 1 ? " row" : " rows") + (activeCount() ? " matched" : "")),
    el("span", { class: "num t2", style: { fontSize: "12px", fontWeight: "600" } }, A.money(MX.round2(spend)) + " spent")
  ]);
  wrap.appendChild(head);

  var listHolder = el("div", {});
  wrap.appendChild(listHolder);
  paintList(listHolder, rows, true);

  function refreshList() {
    var r = applyFilters();
    var c = r.filter(function (x) { return x.counted; });
    var s = c.reduce(function (a, x) { return a + (x.kind === "refund" ? -x.amount : x.amount); }, 0);
    head.children[0].textContent = r.length + (r.length === 1 ? " row" : " rows") + (activeCount() ? " matched" : "");
    head.children[1].textContent = A.money(MX.round2(s)) + " spent";
    paintList(listHolder, r);
  }
  U.stagger([wrap], 0);
  return wrap;
}

function paintList(holder, rows, withMore) {
  U.clear(holder);
  if (!rows.length) {
    holder.appendChild(el("section", { class: "card" }, A.emptyBlock("search", F.q ? "Nothing matches \u201c" + F.q + "\u201d" : "No rows here", "Change the search or clear the filters.")));
    return;
  }
  var shown = rows.slice(0, LIMIT);
  var groups = {}, order = [];
  shown.forEach(function (r) {
    var d = r.date || "undated";
    if (!groups[d]) { groups[d] = []; order.push(d); }
    groups[d].push(r);
  });
  order.sort(function (a, b) { return F.sort === "oldest" ? a.localeCompare(b) : b.localeCompare(a); });
  var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
  order.forEach(function (d) {
    var dayRows = groups[d];
    var net = dayRows.reduce(function (a, r) { return a + (r.counted ? (r.kind === "refund" ? -r.amount : r.amount) : 0); }, 0);
    card.appendChild(el("div", { class: "row-day" }, [
      el("span", { class: "d" }, d === "undated" ? "No date" : U.fmtDayLong(d)),
      el("span", { class: "t" }, net ? A.money(MX.round2(net)) : "\u2014")
    ]));
    var rowsEl = el("div", { class: "rows" });
    dayRows.forEach(function (r) { rowsEl.appendChild(A.txRow(r, { hideDate: true })); });
    card.appendChild(rowsEl);
  });
  holder.appendChild(card);
  if (withMore && rows.length > LIMIT) {
    holder.appendChild(el("button", {
      class: "chip", type: "button", style: { width: "100%", justifyContent: "center", height: "42px", marginTop: "10px" },
      onclick: function () { LIMIT += 120; paintList(holder, rows, true); }
    }, "Show " + Math.min(120, rows.length - LIMIT) + " more of " + rows.length));
  }
}

function activeChips() {
  var out = [];
  if (F.q) out.push(chip("\u201c" + F.q + "\u201d", function () { F.q = ""; A.render(); }));
  F.cats.forEach(function (c) {
    out.push(chip(c, function () { F.cats = F.cats.filter(function (x) { return x !== c; }); A.render(); }));
  });
  F.kinds.forEach(function (k) {
    out.push(chip(kindLabel(k), function () { F.kinds = F.kinds.filter(function (x) { return x !== k; }); A.render(); }));
  });
  if (F.preset !== "all") out.push(chip(presetLabel(F.preset), function () { F.preset = "all"; F.from = null; F.to = null; A.render(); }));
  if (F.min !== null) out.push(chip("\u2265 " + F.min, function () { F.min = null; A.render(); }));
  if (F.max !== null) out.push(chip("\u2264 " + F.max, function () { F.max = null; A.render(); }));
  if (F.sort !== "newest") out.push(chip(sortLabel(F.sort), function () { F.sort = "newest"; A.render(); }));
  return out;
  function chip(label, onremove) {
    return el("button", { class: "chip is-on", type: "button", onclick: onremove }, [label, U.icon("x", 12)]);
  }
}
function kindLabel(k) {
  return ({ expense: "Expenses", refund: "Refunds", savings: "Savings", receivable: "Lent out", payable: "Owed by me" })[k] || k;
}
function presetLabel(p) {
  return ({ thisMonth: "This month", lastMonth: "Last month", last7: "Last 7 days", last30: "Last 30 days", all: "All time" })[p] || p;
}
function sortLabel(s) {
  return ({ newest: "Newest first", oldest: "Oldest first", highest: "Highest amount", lowest: "Lowest amount" })[s] || s;
}
function resetFilters() {
  F.q = ""; F.cats = []; F.kinds = []; F.from = null; F.to = null; F.preset = "all"; F.min = null; F.max = null; F.sort = "newest";
}

function openFilters() {
  var body = el("div", { class: "stack", style: { gap: "16px" } });
  var draft = { cats: F.cats.slice(), kinds: F.kinds.slice(), preset: F.preset, min: F.min, max: F.max, sort: F.sort };

  body.appendChild(section("Type", el("div", { class: "chips" }, [
    ["expense", "Expenses"], ["refund", "Refunds"], ["savings", "Savings"], ["receivable", "Lent out"], ["payable", "Owed by me"]
  ].map(function (k) {
    var on = draft.kinds.indexOf(k[0]) >= 0;
    return el("button", {
      class: "chip" + (on ? " is-on" : ""), type: "button",
      onclick: function () {
        var i = draft.kinds.indexOf(k[0]);
        if (i >= 0) draft.kinds.splice(i, 1); else draft.kinds.push(k[0]);
        this.classList.toggle("is-on");
      }
    }, k[1]);
  }))));

  var allCats = MX.byCategory(baseRows()).filter(function (c) { return c.net > 0; });
  body.appendChild(section("Category", el("div", { class: "chips", style: { flexWrap: "wrap", overflow: "visible" } }, allCats.map(function (c) {
    var on = draft.cats.indexOf(c.category) >= 0;
    return el("button", {
      class: "chip" + (on ? " is-on" : ""), type: "button",
      onclick: function () {
        var i = draft.cats.indexOf(c.category);
        if (i >= 0) draft.cats.splice(i, 1); else draft.cats.push(c.category);
        this.classList.toggle("is-on");
      }
    }, c.category);
  }))));

  body.appendChild(section("Dates", el("div", { class: "chips" }, [
    ["all", "All time"], ["thisMonth", "This month"], ["lastMonth", "Last month"], ["last7", "Last 7 days"], ["last30", "Last 30 days"]
  ].map(function (p) {
    return el("button", {
      class: "chip" + (draft.preset === p[0] ? " is-on" : ""), type: "button",
      onclick: function () {
        draft.preset = p[0];
        Array.prototype.forEach.call(this.parentNode.children, function (c) { c.classList.remove("is-on"); });
        this.classList.add("is-on");
      }
    }, p[1]);
  }))));

  var minIn = el("input", { type: "number", inputmode: "decimal", placeholder: "Min", value: draft.min === null ? "" : draft.min, style: inputStyle() });
  var maxIn = el("input", { type: "number", inputmode: "decimal", placeholder: "Max", value: draft.max === null ? "" : draft.max, style: inputStyle() });
  minIn.addEventListener("input", function () { draft.min = minIn.value === "" ? null : Number(minIn.value); });
  maxIn.addEventListener("input", function () { draft.max = maxIn.value === "" ? null : Number(maxIn.value); });
  body.appendChild(section("Amount", el("div", { class: "hstack" }, [minIn, el("span", { class: "muted" }, "to"), maxIn])));

  body.appendChild(section("Sort", el("div", { class: "chips" }, ["newest", "oldest", "highest", "lowest"].map(function (s) {
    return el("button", {
      class: "chip" + (draft.sort === s ? " is-on" : ""), type: "button",
      onclick: function () {
        draft.sort = s;
        Array.prototype.forEach.call(this.parentNode.children, function (c) { c.classList.remove("is-on"); });
        this.classList.add("is-on");
      }
    }, sortLabel(s));
  }))));

  body.appendChild(el("div", { class: "hstack", style: { gap: "8px", marginTop: "4px" } }, [
    el("button", { class: "chip", type: "button", style: { flex: "1", justifyContent: "center", height: "42px" }, onclick: function () { resetFilters(); sheet.close(); A.render(); } }, "Reset"),
    el("button", {
      class: "chip is-on", type: "button", style: { flex: "2", justifyContent: "center", height: "42px" },
      onclick: function () {
        F.cats = draft.cats; F.kinds = draft.kinds; F.preset = draft.preset; F.sort = draft.sort;
        F.min = isFinite(draft.min) ? draft.min : null;
        F.max = isFinite(draft.max) ? draft.max : null;
        var r = presetRange(F.preset); F.from = r.from; F.to = r.to;
        sheet.close(); A.render();
      }
    }, "Apply filters")
  ]));

  var sheet = U.openSheet({ title: "Filters", sub: "Narrow the rows without changing the sheet", body: body });

  function section(title, content) {
    return el("div", { class: "stack", style: { gap: "8px" } }, [el("div", { class: "label" }, title), content]);
  }
  function inputStyle() {
    return { flex: "1", height: "42px", padding: "0 12px", borderRadius: "12px", background: "var(--card)", border: "1px solid var(--border-2)", fontSize: "14px", fontVariantNumeric: "tabular-nums" };
  }
}

global.registerPage("/transactions", page);
global.registerPage("/rows", page);
})(window);
