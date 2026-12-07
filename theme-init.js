(function () {
  try {
    var saved = localStorage.getItem("terfens-theme");
    var prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    var theme = saved === "light" || saved === "dark" ? saved : (prefersLight ? "light" : "dark");
    document.documentElement.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "light" ? "#f7f4ee" : "#101311");
    }
  } catch (_) {}
})();
