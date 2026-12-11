/* 大字版：整個網站的字放大，動畫和佈告欄共用。按鈕加上 data-big 就會有作用，選擇會記在這台裝置上。
   字都用 rem，所以只要把 html 的字級放大；11:00 論文地圖的字用像素畫，另外乘上 BigText.k()。 */
window.BigText = (() => {
  "use strict";
  const KEY = "big-text", root = document.documentElement;
  let on = false;
  try { on = localStorage.getItem(KEY) === "1"; } catch { /* 無痕模式 */ }
  function sync() {
    root.classList.toggle("big", on);
    document.querySelectorAll("[data-big]").forEach((b) => {
      b.setAttribute("aria-pressed", String(on));
      b.title = on ? "換回原本的字級" : "把字放大";
    });
  }
  function set(v) {
    on = v;
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* 無痕模式 */ }
    sync();
    window.dispatchEvent(new Event("bigtext"));
    window.dispatchEvent(new Event("resize"));
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-big]")) set(!on); });
  sync();
  return { sync, on: () => on, k: () => (on ? 1.3 : 1) };
})();
