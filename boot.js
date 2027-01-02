/* MyExpenses 2.0 - boot: routing, back handling, cached first paint, pull to refresh. */
(function (global) {
"use strict";
var U = global.UI, A = global.App;

U.setRenderer(function (path) {
  A.renderRoute(path);
});

window.addEventListener("hashchange", function () {
  U.closeTopSheet();
  A.renderRoute(U.currentRoute());
});

/* Android hardware back: close a sheet first, then step up a level. */
window.addEventListener("popstate", function () {
  if (U.closeTopSheet()) { history.pushState({ mx: 1 }, ""); return; }
  /* A hash change fires popstate too, so this must render the route it landed
     on rather than redirecting: redirecting here made every /more/... page
     bounce straight back to /more. Back now returns to the previous hash,
     which is what the browser already has in its history. */
  A.renderRoute(U.currentRoute());
});
history.pushState({ mx: 1 }, "");

A.buildShell();

/* paint the last data that loaded straight away, then refresh behind it */
var cached = U.store.get("cache", null);
if (cached && cached.tx && cached.tx.length) {
  A.State.tx = cached.tx;
  A.State.issues = cached.issues || [];
  A.State.grid = cached.grid || null;
  A.State.fetchedAt = cached.fetchedAt;
  A.State.loading = false;
  A.render();
}
A.load();

/* ------------------------------------------------------------ pull to refresh */
var pull = null, startY = 0, armed = false, pulling = false;
function topOf() {
  return window.scrollY || document.documentElement.scrollTop || 0;
}
function ensurePull() {
  if (!pull) {
    pull = document.createElement("div");
    pull.className = "pull";
    pull.innerHTML = '<span class="pull-ico"></span><span class="pull-txt">Pull to refresh</span>';
    document.body.appendChild(pull);
  }
  return pull;
}
document.addEventListener("touchstart", function (e) {
  if (e.touches.length !== 1) return;
  armed = topOf() <= 0;
  startY = e.touches[0].clientY;
  pulling = false;
}, { passive: true });
document.addEventListener("touchmove", function (e) {
  if (!armed || e.touches.length !== 1) return;
  var dy = e.touches[0].clientY - startY;
  if (dy > 26 && topOf() <= 2) {
    pulling = true;
    var p = ensurePull();
    p.querySelector(".pull-txt").textContent = dy > 90 ? "Release to refresh" : "Pull to refresh";
    p.classList.add("is-on");
    p.style.transform = "translate(-50%," + Math.min(30, dy - 26) + "px)";
  }
}, { passive: true });
document.addEventListener("touchend", function () {
  if (!pull) return;
  if (pulling && /Release/.test(pull.querySelector(".pull-txt").textContent)) {
    pull.classList.add("is-busy");
    pull.querySelector(".pull-txt").textContent = "Reading your sheet\u2026";
    U.haptic(10);
    A.load(true);
    var stop = setInterval(function () {
      if (!A.State.loading) {
        clearInterval(stop);
        pull.classList.remove("is-on", "is-busy");
        pull.style.transform = "";
        U.toast(A.State.error ? "Could not refresh" : "Up to date");
      }
    }, 250);
  } else {
    pull.classList.remove("is-on");
    pull.style.transform = "";
  }
  pulling = false;
}, { passive: true });

/* keep the greeting honest if the app is left open across midnight */
setInterval(function () {
  var g = document.querySelector(".appbar-greet");
  if (g) g.textContent = U.greeting();
}, 60000);
})(window);
