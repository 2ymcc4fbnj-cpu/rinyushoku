(function () {
  var KEY = "rinyushoku-v1";
  function add(tag, attrs) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    document.head.appendChild(e);
  }
  /* アプリ化に必要なタグ */
  add("link", { rel: "manifest", href: "manifest.json" });
  add("link", { rel: "apple-touch-icon", href: "icon-192.png" });
  add("meta", { name: "apple-mobile-web-app-capable", content: "yes" });
  add("meta", { name: "mobile-web-app-capable", content: "yes" });
  add("meta", { name: "apple-mobile-web-app-title", content: "離乳食" });
  add("meta", { name: "theme-color", content: "#F2603E" });

  /* 保存データの読み込み（この端末のブラウザに保存） */
  try {
    var raw = localStorage.getItem(KEY);
    if (raw && typeof S !== "undefined") {
      var d = JSON.parse(raw);
      if (d.baby) S.baby = d.baby;
      if (d.logs) S.logs = d.logs;
      if (d.tried) S.tried = d.tried;
      if (d.stock) S.stock = d.stock;
      $("setName").value = S.baby.name || "";
      $("setBirth").value = S.baby.birth || "";
      $("setStart").value = S.baby.start || "";
      $("setStage").value = S.baby.stage || "";
      renderHead(); renderChips(); renderPlate(); renderHistory();
      renderFoods(); renderStock(); renderGuide(); renderSummary();
    }
  } catch (e) {}

  /* 操作のたびに自動保存 */
  var timer;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  ["click", "change", "input"].forEach(function (ev) {
    document.addEventListener(ev, function () { clearTimeout(timer); timer = setTimeout(save, 300); }, true);
  });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") save(); });
  window.addEventListener("pagehide", save);

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
