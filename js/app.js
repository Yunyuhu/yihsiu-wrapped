/* 啟動與路由：網站只有兩個模式。
   1. 動畫「813 的一天」：#home、#day、#day-<場景>（舊的 #story… 連結也會帶到這裡）
   2. 佈告欄：#board、#board-net（照片、留言、年表、論文議題網都在這裡）
   加密版本要先輸入通關密語，解密成功後才建立內容。 */
(() => {
  const $ = (id) => document.getElementById(id);
  let ready = false;

  function showOnly(name) { ['gate', 'day', 'board'].forEach((view) => { if ($(view)) $(view).hidden = view !== name; }); }

  function route() {
    if (!ready) return;
    const hash = (location.hash || '#home').slice(1);
    const board = hash === 'board' || hash.startsWith('board-')
      || ['years', 'memories', 'letters', 'next', 'album-home'].includes(hash);   // 舊版相簿的連結改到佈告欄
    if ($('modal') && $('modal').open) $('modal').close();
    if (board) {
      Day.hide();
      showOnly('board');
      document.body.classList.add('view-board');
      Board.show(Yixiu.data);
      if (hash === 'board-net') requestAnimationFrame(() => Board.openNetwork());
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    document.body.classList.remove('view-board');
    showOnly('day');
    const slug = hash.startsWith('day-') ? hash.slice(4) : 'morning';
    Day.show(Yixiu.data, slug);
  }

  function boot() { ready = true; route(); }

  async function main() {
    window.addEventListener('hashchange', route);
    let unlocked;
    try { unlocked = await Yixiu.init(); }
    catch (error) {
      showOnly('gate'); $('gate-form').querySelector('button').disabled = true; $('gate-msg').textContent = error.message; return;
    }
    if (unlocked) { boot(); return; }
    showOnly('gate'); $('gate-pw').focus();
    $('gate-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = event.submitter || $('gate-form').querySelector('button');
      button.disabled = true; $('gate-msg').textContent = '正在打開回憶…';
      const success = await Yixiu.unlock($('gate-pw').value);
      button.disabled = false;
      if (success) { $('gate-pw').value = ''; $('gate-msg').textContent = ''; boot(); }
      else { $('gate-msg').textContent = '密語不對，請確認後再試一次。'; $('gate-pw').select(); }
    });
  }
  main();
})();
