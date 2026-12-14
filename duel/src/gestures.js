["gesturestart", "gesturechange", "gestureend"].forEach(function (e) {
  document.addEventListener(e, function (x) {
    x.preventDefault();
  });
});
document.addEventListener(
  "touchmove",
  function (x) {
    if (x.touches.length > 1) x.preventDefault();
  },
  { passive: false },
);
document.addEventListener(
  "wheel",
  function (x) {
    if (x.ctrlKey) x.preventDefault();
  },
  { passive: false },
);
