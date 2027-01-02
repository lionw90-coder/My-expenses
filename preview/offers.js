/* MyExpenses 2.0 - card offers. The list lives in offers.json, so it can be
   updated without touching this file. Read-only: nothing here touches the
   sheet, the totals or the categories. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX;
var el = U.el;

var state = { data: U.store.get("offers", null), loading: false, error: null };

function load() {
  if (state.loading) return;
  state.loading = true;
  fetch("offers.json?v=" + Date.now(), { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("offers.json answered " + r.status); return r.json(); })
    .then(function (d) {
      state.data = d; state.error = null; state.loading = false;
      U.store.set("offers", d);
      U.render();
    })
    .catch(function (e) {
      state.loading = false;
      state.error = (e && e.message) || "Could not read offers.json";
      U.render();
    });
}

function ended(o) { return !!o.ends && o.ends < MX.today(); }
function dayText(iso) { return iso ? MX.dateText(iso, { format: "dd MMM yyyy" }) : ""; }

/* ------------------------------------------------------------------ rows */
function offerRow(o, color) {
  var over = ended(o);
  var line = [o.where, o.terms].filter(Boolean).join(" \u00b7 ");
  return el("div", {
    class: "row",
    style: { alignItems: "flex-start", opacity: over ? ".45" : "1", padding: "12px 0" }
  }, [
    el("span", { class: "row-main", style: { gap: "3px" } }, [
      el("span", { style: { display: "flex", alignItems: "center", gap: "7px" } }, [
        el("span", { class: "row-title", style: { whiteSpace: "normal" } }, o.name),
        over ? el("span", { class: "pill" }, "Ended") : null
      ]),
      line ? el("span", { style: { fontSize: "11.5px", color: "var(--muted)", lineHeight: "1.45" } }, line) : null,
      o.ends ? el("span", { style: { fontSize: "10.5px", color: "var(--muted)", letterSpacing: ".01em", marginTop: "1px" } },
        (over ? "Ended " : "Ends ") + dayText(o.ends)) : null
    ]),
    el("span", {
      class: "row-amt",
      style: { fontSize: "14px", fontWeight: "700", color: over ? "var(--muted)" : "var(--accent)", paddingTop: "1px" }
    }, o.discount)
  ]);
}

function groupCard(g) {
  var color = g.color || "#45E6B0";
  /* Keep the order the file gives, but move anything that has ended to the bottom. */
  var offers = (g.offers || []).slice().sort(function (a, b) {
    return (ended(a) ? 1 : 0) - (ended(b) ? 1 : 0);
  });
  var live = offers.filter(function (o) { return !ended(o); }).length;
  var card = el("section", { class: "card", style: { padding: "6px 16px 10px" } });
  card.appendChild(el("div", { class: "between", style: { padding: "12px 0 2px" } }, [
    el("div", { style: { display: "flex", alignItems: "center", gap: "9px" } }, [
      el("span", {
        class: "row-ico",
        style: { width: "28px", height: "28px", borderRadius: "9px", background: U.tint(color, .14), color: color }
      }, U.icon(g.icon || "tag", 15)),
      el("span", { class: "label", style: { padding: "0" } }, g.title)
    ]),
    el("span", { class: "muted", style: { fontSize: "11px" } }, live + (live === 1 ? " offer" : " offers"))
  ]));
  if (!offers.length) {
    card.appendChild(el("p", { class: "muted", style: { fontSize: "11.5px", padding: "4px 0 8px" } }, "No offers on the CIB page for this right now."));
    return card;
  }
  offers.forEach(function (o) { card.appendChild(offerRow(o, color)); });
  return card;
}

/* ------------------------------------------------------------------ page */
function offersPage() {
  if (!state.data && !state.loading) load();
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  if (!state.data) {
    if (state.error) {
      wrap.appendChild(el("section", { class: "card" }, [
        el("div", { class: "label" }, "Card offers"),
        el("p", { class: "muted", style: { fontSize: "12.5px", marginTop: "8px", lineHeight: "1.55" } },
          "The offers file did not load. " + state.error + "."),
        el("button", {
          class: "chip", type: "button", style: { marginTop: "12px" },
          onclick: function () { state.error = null; load(); }
        }, [U.icon("refresh", 15), "Try again"])
      ]));
    } else {
      wrap.appendChild(el("section", { class: "card" }, [
        el("div", { class: "sk sk-line", style: { width: "38%" } }),
        el("div", { class: "sk sk-line", style: { width: "62%", height: "26px", marginTop: "12px" } }),
        el("div", { class: "sk sk-line", style: { width: "84%", marginTop: "14px" } }),
        el("div", { class: "sk sk-line", style: { width: "70%", marginTop: "8px" } })
      ]));
    }
    return wrap;
  }

  var d = state.data;
  var groups = d.groups || [];
  var live = 0, total = 0;
  groups.forEach(function (g) {
    (g.offers || []).forEach(function (o) { total++; if (!ended(o)) live++; });
  });

  var head = el("section", { class: "card" }, [
    el("div", { class: "label" }, (d.card || "Card") + " \u00b7 offers"),
    el("div", { style: { display: "flex", alignItems: "baseline", gap: "8px", marginTop: "4px" } }, [
      el("span", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em" } }, String(live)),
      el("span", { class: "muted", style: { fontSize: "12.5px" } }, live === 1 ? "live offer" : "live offers")
    ]),
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "8px", lineHeight: "1.5" } },
      "Read from the CIB offers page" + (d.updated ? " on " + dayText(d.updated) : "") + ". The bank sets the terms; the app only lists them.")
  ]);
  if (d.notes && d.notes.length) {
    var notes = el("div", { style: { marginTop: "12px", paddingTop: "10px", borderTop: "1px solid var(--border)" } });
    d.notes.forEach(function (n) {
      notes.appendChild(el("p", { class: "muted", style: { fontSize: "11.5px", lineHeight: "1.5", margin: "0 0 3px" } }, n));
    });
    head.appendChild(notes);
  }
  wrap.appendChild(head);

  groups.forEach(function (g) { wrap.appendChild(groupCard(g)); });

  if (total > live) {
    wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px", lineHeight: "1.55" } },
      (total - live) + (total - live === 1 ? " offer has" : " offers have") + " ended and " + (total - live === 1 ? "is" : "are") + " shown faded. Nothing here is added to your sheet."));
  } else {
    wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px", lineHeight: "1.55" } },
      "Nothing here is added to your sheet."));
  }

  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;
}

global.registerPage("/more/offers", offersPage);
})(window);
