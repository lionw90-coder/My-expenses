/* MyExpenses 2.0 - planning: category budgets and financial goals.
   Both live on the phone only (localStorage). Nothing here is written back to
   the Google Sheet, and no limit or goal ever changes a recorded amount. */
(function (global) {
"use strict";
var U = global.UI, MX = global.MX, A = global.App;
var el = U.el;

/* --------------------------------------------------------------- settings */
function budgets() {
  var s = U.store.get("budgets", null) || {};
  var cats = {};
  Object.keys(s.categories || {}).forEach(function (k) {
    var v = Number(s.categories[k]);
    if (isFinite(v) && v > 0) cats[k] = v;
  });
  return { monthly: isFinite(Number(s.monthly)) && Number(s.monthly) > 0 ? Number(s.monthly) : null, categories: cats };
}
function saveBudgets(s) {
  U.store.set("budgets", s);
  U.store.set("budget", s.monthly);
  A.State.budget = s.monthly;
}
/* keep safe-to-spend in step with the monthly budget on first paint */
(function () {
  var s = budgets();
  if (s.monthly) A.State.budget = s.monthly;
})();

function goals() {
  var g = U.store.get("goals", null);
  return Array.isArray(g) ? g : [];
}
function saveGoals(list) { U.store.set("goals", list); }

/* ---------------------------------------------------------------- helpers */
function input(value, placeholder) {
  return el("input", {
    type: "number", inputmode: "decimal", placeholder: placeholder || "",
    value: value === null || value === undefined ? "" : String(value),
    style: {
      width: "100%", height: "46px", padding: "0 14px", borderRadius: "13px",
      background: "var(--card)", border: "1px solid var(--border-2)",
      fontSize: "16px", fontVariantNumeric: "tabular-nums", color: "var(--text)"
    }
  });
}
function statePill(state) {
  if (state === "exceeded") return el("span", { class: "pill neg" }, "Over");
  if (state === "warning") return el("span", { class: "pill warn" }, "Close");
  if (state === "normal") return el("span", { class: "pill pos" }, "On track");
  return el("span", { class: "pill" }, "No limit");
}
function bar(ratio, tone) {
  var fill = el("div", { class: "bar-fill " + (tone || "ok") });
  var track = el("div", { class: "bar-track" }, fill);
  requestAnimationFrame(function () { fill.style.width = Math.min(100, Math.max(0, ratio * 100)) + "%"; });
  return track;
}
function toneFor(ratio) { return ratio >= 1 ? "over" : ratio >= 0.8 ? "warn" : "ok"; }
function monthLabel(m) { return MX.monthText(m); }
function monthsUntil(by) {
  if (!by) return null;
  var now = MX.monthOf(MX.todayISO());
  var a = now.split("-").map(Number), b = by.split("-").map(Number);
  return (b[0] - a[0]) * 12 + (b[1] - a[1]);
}

/* ================================================================ BUDGETS */
function budgetsPage() {
  var month = A.activeMonth() === "all" ? MX.monthOf(MX.todayISO()) : A.activeMonth();
  var s = budgets();
  var st = MX.budgetState(A.State.tx, { monthly: s.monthly, categories: s.categories }, month);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  /* monthly budget card */
  var card = el("section", { class: "card" });
  card.appendChild(el("div", { class: "between" }, [
    el("div", { class: "label" }, "Monthly budget"),
    el("button", { class: "textlink", type: "button", style: { paddingRight: "0" }, onclick: function () { openMonthlySheet(); } },
      s.monthly ? "Change" : "Set")
  ]));
  if (s.monthly) {
    card.appendChild(el("div", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em", marginTop: "4px" } }, A.money(s.monthly)));
    card.appendChild(el("div", { style: { marginTop: "12px" } }, bar(st.ratio || 0, toneFor(st.ratio || 0))));
    card.appendChild(el("div", { class: "between", style: { marginTop: "10px" } }, [
      el("span", { class: "muted", style: { fontSize: "12px" } }, A.money(st.spent) + " spent in " + monthLabel(month)),
      el("span", { class: "num", style: { fontSize: "12.5px", fontWeight: "650", color: st.remaining < 0 ? "var(--neg)" : "var(--pos)" } },
        st.remaining < 0 ? A.money(Math.abs(st.remaining)) + " over" : A.money(st.remaining) + " left")
    ]));
    card.appendChild(el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "Spending only. Savings, money you lent and money you owe are not counted against the budget, and refunds reduce the day they land on."));
  } else {
    card.appendChild(el("p", { class: "muted", style: { fontSize: "12.5px", marginTop: "6px", lineHeight: "1.6" } },
      "Set one number for the month and every category limit is measured against real spending. Safe to spend on Home uses it when no income is set."));
    card.appendChild(el("button", { class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center", width: "100%", marginTop: "12px" }, onclick: function () { openMonthlySheet(); } },
      [U.icon("target", 15), "Set a monthly budget"]));
  }
  wrap.appendChild(card);

  /* alerts */
  if (st.alerts && st.alerts.length) {
    var al = el("section", { class: "card", style: { padding: "12px 16px" } });
    al.appendChild(el("div", { class: "label", style: { marginBottom: "6px" } }, "Alerts"));
    st.alerts.forEach(function (a) {
      al.appendChild(el("div", { style: { display: "flex", gap: "8px", alignItems: "flex-start", padding: "6px 0" } }, [
        el("span", { style: { width: "7px", height: "7px", borderRadius: "99px", marginTop: "6px", flex: "0 0 auto", background: a.level === "exceeded" ? "var(--neg)" : "var(--recv)" } }),
        el("span", { style: { fontSize: "12.5px", lineHeight: "1.5" } }, a.text)
      ]));
    });
    wrap.appendChild(al);
  }

  /* category limits */
  var list = el("section", { class: "card", style: { padding: "6px 16px 12px" } });
  list.appendChild(el("div", { class: "between", style: { padding: "10px 0 4px" } }, [
    el("div", { class: "label" }, "Category limits"),
    el("button", { class: "textlink", type: "button", style: { paddingRight: "0" }, onclick: function () { openLimitSheet(null); } }, [U.icon("plus", 14), "Add"])
  ]));
  if (!st.categories.length) {
    list.appendChild(A.emptyBlock("target", "No category limits yet", "Add a limit to any category and it will track this month's spending against it."));
  } else {
    st.categories.forEach(function (c) {
      var color = U.catColor(c.category);
      list.appendChild(el("button", {
        class: "row", type: "button", style: { padding: "11px 0", display: "block" },
        onclick: function () { U.haptic(6); openLimitSheet(c.category); }
      }, [
        el("div", { class: "between" }, [
          el("span", { style: { display: "flex", alignItems: "center", gap: "9px" } }, [
            el("span", { class: "row-ico", style: { background: U.tint(color, .14), color: color } }, U.icon(U.catIcon(c.category), 16)),
            el("span", { class: "row-title", style: { fontSize: "13.5px" } }, c.category)
          ]),
          statePill(c.state)
        ]),
        el("div", { style: { marginTop: "9px" } }, bar(c.ratio, toneFor(c.ratio))),
        el("div", { class: "between", style: { marginTop: "7px" } }, [
          el("span", { class: "muted num", style: { fontSize: "11.5px" } }, A.money(c.used) + " of " + A.money(c.limit)),
          el("span", { class: "num", style: { fontSize: "11.5px", color: c.remaining < 0 ? "var(--neg)" : "var(--text-2)" } },
            c.remaining < 0 ? A.money(Math.abs(c.remaining)) + " over" : A.money(c.remaining) + " left")
        ])
      ]));
    });
  }
  wrap.appendChild(list);

  wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px 6px", lineHeight: "1.55" } },
    "Budgets are stored on this phone only. They are not written to the Google Sheet and they never change a recorded amount."));
  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;

  /* --------------------------------------------------------- sheets */
  function openMonthlySheet() {
    var inp = input(s.monthly, "e.g. 8000");
    var body = el("div", { class: "stack", style: { gap: "12px" } }, [
      el("p", { class: "muted", style: { fontSize: "12.5px", lineHeight: "1.6" } },
        "What you want to keep total spending under this month, in EGP. Spending only: savings, money lent and money owed sit outside it."),
      inp,
      el("button", {
        class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center" },
        onclick: function () {
          var v = Number(inp.value);
          var next = budgets();
          next.monthly = isFinite(v) && v > 0 ? v : null;
          saveBudgets(next);
          U.closeTopSheet(); U.toast(next.monthly ? "Budget saved" : "Budget cleared");
          A.render();
        }
      }, "Save"),
      s.monthly ? el("button", {
        class: "chip", type: "button", style: { height: "40px", justifyContent: "center" },
        onclick: function () {
          var next = budgets(); next.monthly = null; saveBudgets(next);
          U.closeTopSheet(); U.toast("Budget cleared"); A.render();
        }
      }, "Remove budget") : null
    ]);
    U.openSheet({ title: "Monthly budget", sub: "Spending only, " + monthLabel(month), body: body });
  }

  function openLimitSheet(category) {
    var chosen = category || null;
    var amount = input(chosen ? s.categories[chosen] : null, "e.g. 1500");
    var chipRow = el("div", { style: { display: "flex", flexWrap: "wrap", gap: "7px" } });
    var cats = MX.categories().filter(function (c) { return c.kind !== "savings" && c.kind !== "receivable" && c.kind !== "payable"; })
      .map(function (c) { return c.name; });
    cats.forEach(function (name) {
      var chip = el("button", {
        class: "chip" + (name === chosen ? " is-on" : ""), type: "button",
        onclick: function () {
          chosen = name;
          Array.prototype.slice.call(chipRow.children).forEach(function (c) { c.classList.remove("is-on"); });
          chip.classList.add("is-on");
          if (s.categories[name]) amount.value = String(s.categories[name]);
        }
      }, name);
      chipRow.appendChild(chip);
    });
    var body = el("div", { class: "stack", style: { gap: "12px" } }, [
      el("div", { class: "label" }, "Category"),
      chipRow,
      el("div", { class: "label", style: { marginTop: "4px" } }, "Monthly limit (EGP)"),
      amount,
      el("button", {
        class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center" },
        onclick: function () {
          var v = Number(amount.value);
          if (!chosen) { U.toast("Pick a category first"); return; }
          if (!isFinite(v) || v <= 0) { U.toast("Enter a limit above zero"); return; }
          var next = budgets(); next.categories[chosen] = v; saveBudgets(next);
          U.closeTopSheet(); U.toast(chosen + " limit saved"); A.render();
        }
      }, "Save limit"),
      category ? el("button", {
        class: "chip", type: "button", style: { height: "40px", justifyContent: "center" },
        onclick: function () {
          var next = budgets(); delete next.categories[category]; saveBudgets(next);
          U.closeTopSheet(); U.toast("Limit removed"); A.render();
        }
      }, "Remove limit") : null
    ]);
    U.openSheet({ title: category ? category : "Add a category limit", sub: "Measured against this month's spending", body: body });
  }
}

/* ================================================================== GOALS */
function goalsPage() {
  var list = goals();
  var month = A.activeMonth();
  var savedThisMonth = MX.moneyOut(A.monthRows(month === "all" ? MX.monthOf(MX.todayISO()) : month)).savings;
  var totalSaved = list.reduce(function (a, g) { return a + (Number(g.saved) || 0); }, 0);
  var totalTarget = list.reduce(function (a, g) { return a + (Number(g.target) || 0); }, 0);
  var wrap = el("div", { class: "stack", style: { gap: "14px" } });

  var head = el("section", { class: "card" }, [
    el("div", { class: "between" }, [
      el("div", { class: "label" }, "Saved toward goals"),
      el("button", { class: "textlink", type: "button", style: { paddingRight: "0" }, onclick: function () { openGoalSheet(null); } }, [U.icon("plus", 14), "New goal"])
    ]),
    el("div", { class: "num", style: { fontSize: "30px", fontWeight: "700", letterSpacing: "-.03em", marginTop: "4px" } }, A.money(totalSaved)),
    el("div", { class: "muted", style: { fontSize: "12px", marginTop: "4px" } },
      list.length ? "of " + A.money(totalTarget) + " across " + list.length + (list.length === 1 ? " goal" : " goals") : "No goals yet"),
    totalTarget > 0 ? el("div", { style: { marginTop: "12px" } }, bar(totalSaved / totalTarget, "ok")) : null,
    el("p", { class: "muted", style: { fontSize: "11.5px", marginTop: "10px", lineHeight: "1.55" } },
      "You recorded " + A.money(savedThisMonth) + " as savings in " + monthLabel(month === "all" ? MX.monthOf(MX.todayISO()) : month) + ". A goal tracks what you put aside toward it; it is not a bank balance.")
  ]);
  wrap.appendChild(head);

  if (!list.length) {
    var empty = el("section", { class: "card" }, [
      A.emptyBlock("gift", "No goals yet", "Name something you are saving for, set the amount and the month, and the app works out what to put aside each month."),
      el("button", { class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center", width: "100%", marginTop: "10px" }, onclick: function () { openGoalSheet(null); } },
        [U.icon("plus", 15), "Create a goal"])
    ]);
    wrap.appendChild(empty);
  } else {
    list.forEach(function (g) {
      var target = Number(g.target) || 0, saved = Number(g.saved) || 0;
      var ratio = target > 0 ? saved / target : 0;
      var left = Math.max(0, target - saved);
      var months = monthsUntil(g.by);
      var perMonth = months && months > 0 ? left / months : left;
      var done = target > 0 && saved >= target;
      var card = el("section", { class: "card" });
      card.appendChild(el("div", { class: "between" }, [
        el("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
          el("span", { class: "row-ico", style: { background: "rgba(139,140,255,.14)", color: "var(--savings)" } }, U.icon("gift", 17)),
          el("div", {}, [
            el("div", { style: { fontWeight: "650", fontSize: "14px" } }, g.name || "Goal"),
            el("div", { class: "muted", style: { fontSize: "11.5px", marginTop: "1px" } },
              g.by ? (done ? "Reached" : "by " + monthLabel(g.by)) : "no target date")
          ])
        ]),
        done ? el("span", { class: "pill pos" }, "Reached") : el("span", { class: "pill" }, Math.round(ratio * 100) + "%")
      ]));
      card.appendChild(el("div", { style: { marginTop: "12px" } }, bar(ratio, done ? "ok" : toneFor(ratio))));
      card.appendChild(el("div", { class: "between", style: { marginTop: "9px" } }, [
        el("span", { class: "num", style: { fontSize: "12px", fontWeight: "650" } }, A.money(saved) + " of " + A.money(target)),
        el("span", { class: "muted num", style: { fontSize: "11.5px" } }, done ? "nothing left to save" : A.money(left) + " to go")
      ]));
      if (!done) {
        card.appendChild(el("div", { class: "between", style: { marginTop: "10px", paddingTop: "10px", borderTop: "1px solid var(--border)" } }, [
          el("span", { class: "muted", style: { fontSize: "11.5px" } },
            months === null ? "Set a target month to get a monthly figure"
              : months <= 0 ? "Target month has arrived"
              : A.money(perMonth) + " a month for " + months + (months === 1 ? " month" : " months")),
          el("div", { style: { display: "flex", gap: "6px" } }, [
            el("button", { class: "chip", type: "button", style: { height: "30px", fontSize: "11.5px" }, onclick: function () { openAddMoney(g); } }, "Add money"),
            el("button", { class: "chip", type: "button", style: { height: "30px", fontSize: "11.5px" }, onclick: function () { openGoalSheet(g); } }, "Edit")
          ])
        ]));
      } else {
        card.appendChild(el("div", { style: { marginTop: "10px", display: "flex", gap: "6px" } }, [
          el("button", { class: "chip", type: "button", style: { height: "30px", fontSize: "11.5px" }, onclick: function () { openGoalSheet(g); } }, "Edit"),
          el("button", { class: "chip", type: "button", style: { height: "30px", fontSize: "11.5px" }, onclick: function () { openDelete(g); } }, "Delete")
        ]));
      }
      wrap.appendChild(card);
    });
  }

  wrap.appendChild(el("p", { class: "muted", style: { fontSize: "11px", textAlign: "center", padding: "0 8px 6px", lineHeight: "1.55" } },
    "Goals are stored on this phone only. Nothing is written to the sheet, and a goal never counts as spending."));
  U.stagger(Array.prototype.slice.call(wrap.children), 30);
  return wrap;

  /* --------------------------------------------------------- sheets */
  function openGoalSheet(goal) {
    var name = el("input", {
      type: "text", placeholder: "e.g. Laptop", value: goal ? goal.name || "" : "",
      style: { width: "100%", height: "46px", padding: "0 14px", borderRadius: "13px", background: "var(--card)", border: "1px solid var(--border-2)", fontSize: "16px", color: "var(--text)" }
    });
    var target = input(goal ? goal.target : null, "e.g. 20000");
    var saved = input(goal ? goal.saved : 0, "0");
    var by = el("input", {
      type: "month", value: goal && goal.by ? goal.by : "",
      style: { width: "100%", height: "46px", padding: "0 14px", borderRadius: "13px", background: "var(--card)", border: "1px solid var(--border-2)", fontSize: "15px", color: "var(--text)" }
    });
    var body = el("div", { class: "stack", style: { gap: "11px" } }, [
      el("div", { class: "label" }, "What is it for"), name,
      el("div", { class: "label" }, "Target amount (EGP)"), target,
      el("div", { class: "label" }, "Already put aside"), saved,
      el("div", { class: "label" }, "Target month"), by,
      el("button", {
        class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center", marginTop: "4px" },
        onclick: function () {
          var t = Number(target.value), sv = Number(saved.value);
          if (!name.value.trim()) { U.toast("Give the goal a name"); return; }
          if (!isFinite(t) || t <= 0) { U.toast("Enter a target above zero"); return; }
          var list2 = goals();
          var rec = {
            id: goal ? goal.id : "g" + Date.now(),
            name: name.value.trim(),
            target: t,
            saved: isFinite(sv) && sv > 0 ? sv : 0,
            by: /^\d{4}-\d{2}$/.test(by.value) ? by.value : null
          };
          if (goal) list2 = list2.map(function (x) { return x.id === goal.id ? rec : x; });
          else list2.push(rec);
          saveGoals(list2);
          U.closeTopSheet(); U.toast(goal ? "Goal updated" : "Goal created"); A.render();
        }
      }, goal ? "Save changes" : "Create goal"),
      goal ? el("button", {
        class: "chip", type: "button", style: { height: "40px", justifyContent: "center" },
        onclick: function () { U.closeTopSheet(); openDelete(goal); }
      }, "Delete goal") : null
    ]);
    U.openSheet({ title: goal ? "Edit goal" : "New goal", sub: "Stored on this phone only", body: body });
  }

  function openAddMoney(goal) {
    var amt = input(null, "e.g. 500");
    var body = el("div", { class: "stack", style: { gap: "12px" } }, [
      el("p", { class: "muted", style: { fontSize: "12.5px", lineHeight: "1.6" } },
        "Add what you have put aside for " + (goal.name || "this goal") + ". This updates the goal only - it does not add a row to the sheet."),
      amt,
      el("button", {
        class: "chip is-on", type: "button", style: { height: "42px", justifyContent: "center" },
        onclick: function () {
          var v = Number(amt.value);
          if (!isFinite(v) || v === 0) { U.toast("Enter an amount"); return; }
          var list2 = goals().map(function (g) {
            if (g.id !== goal.id) return g;
            return { id: g.id, name: g.name, target: g.target, by: g.by, saved: Math.max(0, (Number(g.saved) || 0) + v) };
          });
          saveGoals(list2);
          U.closeTopSheet(); U.toast("Goal updated"); A.render();
        }
      }, "Add to goal")
    ]);
    U.openSheet({ title: "Add to " + (goal.name || "goal"), sub: A.money(Number(goal.saved) || 0) + " of " + A.money(Number(goal.target) || 0), body: body });
  }

  function openDelete(goal) {
    var body = el("div", { class: "stack", style: { gap: "12px" } }, [
      el("p", { class: "muted", style: { fontSize: "12.5px", lineHeight: "1.6" } },
        "Delete " + (goal.name || "this goal") + "? Its progress is removed from this phone. No sheet rows are touched."),
      el("button", {
        class: "chip", type: "button", style: { height: "42px", justifyContent: "center", borderColor: "var(--neg)", color: "var(--neg)" },
        onclick: function () {
          saveGoals(goals().filter(function (g) { return g.id !== goal.id; }));
          U.closeTopSheet(); U.toast("Goal deleted"); A.render();
        }
      }, "Delete goal"),
      el("button", { class: "chip", type: "button", style: { height: "40px", justifyContent: "center" }, onclick: function () { U.closeTopSheet(); } }, "Keep it")
    ]);
    U.openSheet({ title: "Delete goal", body: body });
  }
}

/* ------------------------------------------------------------------ routes */
global.registerPage("/more/budgets", budgetsPage);
global.registerPage("/more/goals", goalsPage);
global.Plan = { budgets: budgets, goals: goals, saveBudgets: saveBudgets, saveGoals: saveGoals };
})(window);
