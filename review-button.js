/* Keeps the production "Dec review" entry point on the Mizan app bar.
   The old app injected its button into .exp-appbar-actions, which does not
   exist here; Mizan's app bar is header.appbar with .appbar-actions. This
   mounts the same destination (review.html) as a labelled button so it is
   obvious on a phone, and re-mounts it if the bar is rebuilt. */
(function () {
  "use strict";
  var DONE = "data-review-btn";
  function receipt() {
    return '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M5 3.5h14v17l-2.3-1.6-2.3 1.6-2.4-1.6L9.6 20.5 7.3 18.9 5 20.5z"/>' +
      '<path d="M9 8h6M9 12h6"/></svg>';
  }
  function mount() {
    var actions = document.querySelector(".appbar .appbar-actions");
    if (!actions || actions.querySelector("[" + DONE + "]")) return;
    var a = document.createElement("a");
    a.href = "review.html";
    a.setAttribute(DONE, "1");
    a.setAttribute("aria-label", "December review");
    a.textContent = "";
    a.innerHTML = receipt() + "<span>Review</span>";
    a.style.cssText = [
      "display:inline-flex", "align-items:center", "gap:5px", "height:30px",
      "padding:0 10px", "border-radius:999px", "text-decoration:none",
      "background:rgba(69,230,176,.13)", "color:#45E6B0",
      "font-size:11.5px", "font-weight:650", "letter-spacing:.01em",
      "white-space:nowrap", "flex:0 0 auto", "margin-right:2px"
    ].join(";");
    actions.insertBefore(a, actions.firstChild);
  }
  function start() {
    mount();
    var app = document.getElementById("app");
    if (!app || !window.MutationObserver) return;
    new MutationObserver(mount).observe(app, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
