/* MyExpenses 2.0 - duplicate review and currency check.
   The sheet keeps every row it has; this page only decides which look-alike
   rows the app counts, and shows rows that are not in EGP so they are never
   silently treated as if they were. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

function codes(r) {
  return (r.flags || []).map(function (f) { return f.code; });
}
function has(r, code) { return codes(r).indexOf(code) >= 0; }

function pending() { return A.State.tx.filter(function (r) { return has(r, "possible_duplicate"); }); }
function marked() { return A.State.tx.filter(function (r) { return has(r, "duplicate_confirmed"); }); }
function currency() { return A.State.tx.filter(function (r) { return has(r, "invalid_currency"); }); }

/* the row it looks like: same date, amount, description and category, counted */
function twinOf(row) {
  return A.State.tx.filter(function (r) {
    return r !== row && r.counted && r.date === row.date && r.amount === row.amount &&
      String(r.description || "") === String(row.description || "") &&
      String(r.category || "") === String(row.category || "");
  })[0] || null;
}

function dupesPage() {
  var p = pending(), m = marked(), cur = currency();
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });
  var excluded = m.reduce(function (a, r) { return a + r.amount; }, 0);

  wrap.appendChild(el("section", { class: "card" }, [
    el("div", { class: "kpis" }, [
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "To review"), el("div", { class: "k-val" }, String(p.length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Marked duplicate"), el("div", { class: "k-val" }, String(m.length))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Not counted"), el("div", { class: "k-val" }, A.money(excluded))]),
      el("div", { class: "kpi" }, [el("div", { class: "k-lab" }, "Other currency"), el("div", { class: "k-val" }, String(cur.length))])
    ]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "12px", lineHeight: "1.55" } },
      "A row is a possible duplicate when it has the same date, amount, description and category as an earlier row. Nothing is deleted from the sheet: the decision here only changes what the app counts.")
  ]));

  if (!p.length) {
    wrap.appendChild(el("section", { class: "card" }, [
      A.emptyBlock("check", "Nothing to review", "No two rows share a date, amount, description and category right now.")
    ]));
  } else {
    p.forEach(function (r) {
      var twin = twinOf(r);
      var card = el("section", { class: "card" });
      card.appendChild(el("div", { class: "between" }, [
        el("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          el("span", { class: "row-ico", style: { background: U.tint(U.catColor(r.category), .14), color: U.catColor(r.category) } }, U.icon(U.catIcon(r.category), 17)),
          el("div", {}, [
            el("div", { style: { fontWeight: "650", fontSize: "13.5px" } }, r.description || r.category || "Row"),
            el("div", { class: "muted", style: { fontSize: "11.5px", marginTop: "1px" } },
              [U.fmtDay(r.date), r.category || "Uncategorized", "row " + r.row].join(" \u00b7 "))
          ])
        ]),
        el("span", { class: "num", style: { fontSize: "13px", fontWeight: "650" } }, A.money(r.amount))
      ]));
      card.appendChild(el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
        twin ? "Looks the same as the row on " + U.fmtDay(twin.date) + " (row " + twin.row + "). Both are counted right now."
             : "It matches an earlier row that is already excluded, so this one is counted."));
      card.appendChild(el("div", { style: { display: "flex", gap: "8px", marginTop: "10px" } }, [
        el("button", { class: "chip", type: "button", style: { height: "32px", fontSize: "11.5px" }, onclick: function () { decide(r, "duplicate"); } }, "It's a duplicate"),
        el("button", { class: "chip is-on", type: "button", style: { height: "32px", fontSize: "11.5px" }, onclick: function () { decide(r, "keep"); } }, "Keep both")
      ]));
      wrap.appendChild(card);
    });
  }

  if (m.length) {
    var card = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    card.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Marked duplicate"));
    m.forEach(function (r) {
      card.appendChild(el("div", { class: "between", style: { padding: "10px 0", borderTop: "1px solid var(--border)", gap: "10px" } }, [
        el("div", {}, [
          el("div", { style: { fontSize: "12.5px" } }, r.description || r.category || "Row"),
          el("div", { class: "muted", style: { fontSize: "11px" } }, [U.fmtDay(r.date), "row " + r.row, "not counted"].join(" \u00b7 "))
        ]),
        el("button", { class: "chip", type: "button", style: { height: "30px", fontSize: "11px" }, onclick: function () { decide(r, "keep"); } }, "Count it again")
      ]));
    });
    wrap.appendChild(card);
  }

  if (cur.length) {
    var cCard = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
    cCard.appendChild(el("div", { class: "label", style: { padding: "10px 0 4px" } }, "Rows not in EGP"));
    cCard.appendChild(el("div", { class: "muted", style: { fontSize: "11.5px", padding: "0 0 6px", lineHeight: "1.55" } },
      "These rows carry another currency. The app shows the number as it is in the sheet and does not convert it, so a rate is never invented."));
    cur.forEach(function (r) {
      cCard.appendChild(el("div", { class: "between", style: { padding: "9px 0", borderTop: "1px solid var(--border)" } }, [
        el("div", {}, [
          el("div", { style: { fontSize: "12.5px" } }, r.description || r.category || "Row"),
          el("div", { class: "muted", style: { fontSize: "11px" } }, [U.fmtDay(r.date), r.currency || "\u2014", "row " + r.row].join(" \u00b7 "))
        ]),
        el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "650" } }, A.money(r.amount))
      ]));
    });
    wrap.appendChild(cCard);
  }

  wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px 6px", lineHeight: "1.55" } },
    "Your decision is stored on this phone only. The Google Sheet is never edited, and a row you exclude is still there the next time the app reads it."));
  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;

  function decide(row, decision) {
    U.haptic(8);
    A.setDupDecision(row.id, decision);
    U.toast(decision === "duplicate" ? "Not counted" : "Kept");
    A.render();
  }
}

function dupesSummary() {
  return { pending: pending().length, marked: marked().length, currency: currency().length };
}

global.registerPage("/more/duplicates", dupesPage);
global.Dupes = { summary: dupesSummary, pending: pending, marked: marked, currency: currency };
})(window);
