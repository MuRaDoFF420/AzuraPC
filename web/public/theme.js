// Parser-blocking, same-origin bootstrap. No account or cookie is involved.
(() => {
  const root = document.documentElement;
  function restore() {
    let theme = "dark";
    try {
      if (localStorage.getItem("azurapc.theme") === "light") theme = "light";
    } catch { /* Storage may be disabled. */ }
    if (root.dataset.theme !== theme) root.dataset.theme = theme;
  }
  restore();
  window.addEventListener("storage", e => {
    if (e.key === "azurapc.theme" || e.key === null) restore();
  });
  window.addEventListener("pageshow", e => { if (e.persisted) restore(); });
})();
