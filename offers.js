/* MyExpenses 2.0 - card offers. The list lives in offers.json, so it can be
   updated without touching this file. Read-only: nothing here touches the
   sheet, the totals or the categories. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX;
var el = U.el;

var state = { data: U.store.get("offers", null), loading: false, error: null, open: {} };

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
/* "50% off" -> 50, so the best offer is worked out from the file, not written in code. */
function pct(o) {
  var m = String(o.discount || "").match(/(\d+(?:\.\d+)?)\s*%/);
  return m ? parseFloat(m[1]) : -1;
}
function bestOf(list) {
  var best = null;
  list.forEach(function (o) {
    if (ended(o)) return;
    if (!best || pct(o) > pct(best)) best = o;
  });
  return best;
}
function pctText(o) { var p = pct(o); return p >= 0 ? Math.round(p) + "% off" : (o.discount || ""); }

/* ------------------------------------------------------------------ rows */
function offerRow(o) {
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

/* ------------------------------------------------------------- best offer */
function bestCard(best, g) {
  var line = [best.where, best.terms].filter(Boolean).join(" \u00b7 ");
  var card = el("section", {
    class: "card",
    style: {
      position: "relative",
      border: "1px solid var(--accent-line)",
      background: "linear-gradient(180deg, rgba(69,230,176,.075), rgba(69,230,176,.02))",
      boxShadow: "0 10px 30px -18px rgba(69,230,176,.55)"
    }
  }, [
    el("div", { class: "between" }, [
      el("span", { class: "pill pos", style: { letterSpacing: ".09em", fontSize: "10px" } }, "BEST OFFER"),
      el("span", { class: "muted", style: { fontSize: "10.5px", letterSpacing: ".02em" } }, "Highest discount on the card")
    ]),
    el("div", { style: { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "12px", marginTop: "14px" } }, [
      el("div", { style: { minWidth: "0" } }, [
        el("div", { style: { fontSize: "18px", fontWeight: "700", letterSpacing: "-.02em", lineHeight: "1.15" } }, best.name),
        line ? el("div", { style: { fontSize: "11.5px", color: "var(--muted)", marginTop: "4px", lineHeight: "1.45" } }, line) : null
      ]),
      el("div", {
        class: "num",
        style: { fontSize: "28px", fontWeight: "700", letterSpacing: "-.035em", lineHeight: "1", color: "var(--accent)", flex: "0 0 auto", paddingBottom: "2px" }
      }, pctText(best))
    ]),
    el("div", { class: "between", style: { marginTop: "13px", paddingTop: "10px", borderTop: "1px solid rgba(69,230,176,.18)" } }, [
      el("span", { class: "muted", style: { fontSize: "11px" } }, "Ends " + dayText(best.ends)),
      el("button", {
        class: "chip", type: "button",
        style: { height: "26px", padding: "0 10px", fontSize: "11px", background: "rgba(69,230,176,.10)", borderColor: "rgba(69,230,176,.25)", color: "var(--accent)" },
        onclick: function () {
          U.haptic(6);
          openGroup(g.id);
          var node = document.getElementById("offers-" + g.id);
          if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, ["in " + g.title])
    ])
  ]);
  return card;
}

/* ----------------------------------------------------------------- group */
function openGroup(id) {
  var node = document.getElementById("offers-" + id);
  if (!node || state.open[id]) return;
  state.open[id] = true;
  applyOpen(node, true);
}
function applyOpen(node, open) {
  var body = node.querySelector(".acc-body");
  var chev = node.querySelector(".acc-chev");
  if (body) body.style.gridTemplateRows = open ? "1fr" : "0fr";
  if (chev) chev.style.transform = open ? "rotate(180deg)" : "none";
  var head = node.querySelector(".acc-head");
  if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
}

function groupCard(g, openByDefault) {
  var color = g.color || "#45E6B0";
  /* Keep the order the file gives, but move anything that has ended to the bottom. */
  var offers = (g.offers || []).slice().sort(function (a, b) {
    return (ended(a) ? 1 : 0) - (ended(b) ? 1 : 0);
  });
  var live = offers.filter(function (o) { return !ended(o); });
  var top = bestOf(offers);
  var open = !!openByDefault;
  state.open[g.id] = open;

  var card = el("section", { class: "card", id: "offers-" + g.id, style: { padding: "2px 16px", scrollMarginTop: "12px" } });

  var chev = U.icon("chevdown", 16);
  chev.classList.add("acc-chev");
  chev.style.transition = "transform var(--t-card) var(--ease)";
  chev.style.color = "var(--muted)";
  chev.style.transform = open ? "rotate(180deg)" : "none";

  var head = el("button", {
    class: "row acc-head", type: "button",
    "aria-expanded": open ? "true" : "false",
    style: { borderTop: "none", padding: "14px 0", gap: "11px" },
    onclick: function () {
      open = !open;
      state.open[g.id] = open;
      U.haptic(6);
      applyOpen(card, open);
    }
  }, [
    el("span", {
      class: "row-ico",
      style: { width: "28px", height: "28px", borderRadius: "9px", background: U.tint(color, .14), color: color }
    }, U.icon(g.icon || "tag", 15)),
    el("span", { class: "row-main", style: { gap: "2px" } }, [
      el("span", { class: "label", style: { padding: "0" } }, g.title),
      el("span", { style: { fontSize: "11.5px", color: "var(--muted)" } },
        live.length + (live.length === 1 ? " offer" : " offers") + (top ? " \u00b7 up to " + pctText(top) : ""))
    ]),
    chev
  ]);
  card.appendChild(head);

  var inner = el("div", { style: { overflow: "hidden", minHeight: "0" } });
  if (!offers.length) {
    inner.appendChild(el("p", { class: "muted", style: { fontSize: "11.5px", padding: "0 0 12px" } }, "No offers on the CIB page for this right now."));
  } else {
    offers.forEach(function (o) { inner.appendChild(offerRow(o)); });
  }
  var body = el("div", {
    class: "acc-body",
    style: {
      display: "grid",
      gridTemplateRows: open ? "1fr" : "0fr",
      transition: "grid-template-rows var(--t-card) var(--ease)"
    }
  }, inner);
  card.appendChild(body);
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
  var all = [];
  groups.forEach(function (g) { (g.offers || []).forEach(function (o) { all.push({ o: o, g: g }); }); });
  var liveCount = all.filter(function (x) { return !ended(x.o); }).length;

  /* the best offer in the whole list, worked out from offers.json */
  var best = null;
  all.forEach(function (x) {
    if (ended(x.o)) return;
    if (!best || pct(x.o) > pct(best.o)) best = x;
  });

  var head = el("section", { class: "card" }, [
    el("div", { class: "label" }, (d.card || "Card") + " \u00b7 offers"),
    el("div", { style: { display: "flex", alignItems: "baseline", gap: "8px", marginTop: "4px" } }, [
      el("span", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em" } }, String(liveCount)),
      el("span", { class: "muted", style: { fontSize: "12.5px" } }, liveCount === 1 ? "live offer" : "live offers")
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
  if (best) wrap.appendChild(bestCard(best.o, best.g));
  wrap.appendChild(head);

  groups.forEach(function (g, i) { wrap.appendChild(groupCard(g, i === 0)); });

  if (all.length > liveCount) {
    wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px", lineHeight: "1.55" } },
      (all.length - liveCount) + (all.length - liveCount === 1 ? " offer has" : " offers have") + " ended and " +
      (all.length - liveCount === 1 ? "is" : "are") + " shown faded. Nothing here is added to your sheet."));
  } else {
    wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px", lineHeight: "1.55" } },
      "Nothing here is added to your sheet."));
  }

  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;
}

global.registerPage("/more/offers", offersPage);
})(window);
