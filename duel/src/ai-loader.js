(function () {
  var w = null;
  globalThis.__aiWorker = function () {
    if (w) return w;
    try {
      var t = document.getElementById("aiw").textContent;
      w = new Worker(
        URL.createObjectURL(new Blob([t], { type: "text/javascript" })),
      );
    } catch (e) {
      w = null;
    }
    return w;
  };
})();
