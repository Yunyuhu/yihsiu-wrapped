/* 路由：#home 首頁、#story 回顧動畫、#board 佈告欄。 */
(() => {
  const $ = (id) => document.getElementById(id);
  const views = ["gate", "home", "story", "board"];
  let ready = false;

  function showOnly(name) {
    for (const v of views) $(v).hidden = v !== name;
    document.body.style.overflow = name === "story" ? "hidden" : "";
  }

  /* 網址：#home、#story（或 #story-321 直接跳到某一頁）、#board（或 #board-net 直接打開論文議題網） */
  function route() {
    if (!ready) return;
    const raw = (location.hash || "#home").slice(1);
    const [name, sub] = raw.split("-");
    const view = ["story", "board"].includes(name) ? name : "home";
    if (view !== "story") Story.stop();
    if (view !== "home" && window.Room) Room.stop();
    showOnly(view);
    if (view === "story") Story.start(Yixiu.data, sub);
    else Music.pause();
    if (view === "board") {
      Board.show(Yixiu.data);
      if (sub === "net") setTimeout(() => Board.openNetwork(), 50);
    }
    if (view === "home" && window.Room) Room.start(Yixiu.data);
    window.scrollTo(0, 0);
  }

  /* 背景音樂：主曲一路播，最後一頁換成結尾曲。瀏覽器規定要使用者點過才能出聲。 */
  const Music = (() => {
    const audio = $("bgm");
    const btn = $("story-music");
    let tracks = null;
    let on = true;
    let want = "main";
    function setup(music) {
      if (!music) return;
      tracks = music.tracks;
      btn.hidden = false;
      btn.addEventListener("click", () => {
        on = !on;
        btn.classList.toggle("off", !on);
        btn.setAttribute("aria-label", on ? "關掉音樂" : "打開音樂");
        on ? play(want) : audio.pause();
      });
    }
    function play(which = "main") {
      want = which;
      if (!tracks || !on) return;
      const src = new URL(tracks[which], location.href).href;
      if (audio.src === src && !audio.paused) return;
      const swap = () => {
        if (audio.src !== src) audio.src = src;
        audio.volume = 0;
        audio.play().then(() => gsap.to(audio, { volume: .6, duration: 1.2 })).catch(() => { /* 還沒互動過就先不播 */ });
      };
      if (!audio.paused && audio.src) gsap.to(audio, { volume: 0, duration: .8, onComplete: swap });
      else swap();
    }
    function pause() { gsap.killTweensOf(audio); audio.pause(); }
    function resume() { play(want); }
    return { setup, play, pause, resume };
  })();

  window.addEventListener("story:slide", (e) => Music.play(e.detail.last ? "ending" : "main"));
  // 第一次點畫面時，如果音樂還沒開始（瀏覽器擋住了），補播一次
  document.addEventListener("click", () => { if (!$("story").hidden && $("bgm").paused) Music.resume(); }, true);

  function boot() {
    ready = true;
    const D = Yixiu.data;
    $("home-lede").textContent =
      `從 2017 年回到政大，到 2026 年最後一個學期。${D.stats.people} 位學生寫了 ${D.stats.chars.toLocaleString("zh-TW")} 字給老師，` +
      `加上 ${D.stats.photos} 張合照和公開紀錄，整理成這份回顧。`;
    Music.setup(D.music);
    // 首頁的「開始回顧」：先播互動片頭，再進簡報
    $("home").querySelector('a[href="#story"]').addEventListener("click", (e) => {
      if (window.Room && Room.canIntro()) { e.preventDefault(); Room.playIntro(() => { location.hash = "#story"; }); }
    });
    $("intro-prompt").addEventListener("click", () => window.Room && Room.tap && Room.tap());
    $("intro-skip").addEventListener("click", () => window.Room && Room.skipIntro());
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("home").classList.contains("intro") && window.Room) Room.skipIntro(); });
    route();
  }

  async function main() {
    window.addEventListener("hashchange", route);
    let ok;
    try {
      ok = await Yixiu.init();
    } catch (err) {
      showOnly("gate");
      $("gate-form").querySelector("button").disabled = true;
      $("gate-msg").textContent = err.message;
      return;
    }
    if (ok) { boot(); return; }
    showOnly("gate");
    $("gate-pw").focus();
    $("gate-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.submitter || $("gate-form").querySelector("button");
      btn.disabled = true;
      $("gate-msg").textContent = "打開中…";
      const pass = await Yixiu.unlock($("gate-pw").value);
      btn.disabled = false;
      if (pass) { $("gate-msg").textContent = ""; boot(); }
      else { $("gate-msg").textContent = "密語不對，再試一次。問問 LINE 群組裡的同學吧。"; $("gate-pw").select(); }
    });
  }

  main();
})();
