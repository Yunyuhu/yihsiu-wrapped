/* 「813 的一天」：宜秀老師在政大的一天，每一段都在一個畫面裡自動播放，也可以動手玩。
   07:00 學校門口（3D）→ 09:00 書桌打開筆電（3D）→ 11:00 同一台筆電上的論文地圖 → 12:30 稱號與成就
   → 14:00 常出沒的地點（躲貓貓，找回歌單）→ 16:30 拍立得吐照片 → 18:00 大家的話像花瓣飄下來（3D）
   → 22:00 夜裡的研究大樓、煙火與片尾名單（3D）。
   段和段之間用 punch()：和場景同色的紙淡進來、大數字彈出來，換場景藏在紙後面；3D 換鏡頭用 dissolve()（溶接）。 */
window.Day = (() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = () => matchMedia("(pointer: coarse)").matches;
  /* 播放速度：慢速／常速／快速，選擇記在這台裝置上。BASE 是「常速」的動畫速度，1 是原速，越小越慢 */
  const BASE = .8, RATES = { slow: [.7, "慢速"], normal: [1, "常速"], fast: [1.4, "快速"] };
  let rateKey = "normal";
  try { const k = localStorage.getItem("day-rate"); if (RATES[k]) rateKey = k; } catch { /* 無痕 */ }
  let rate = RATES[rateKey][0], PACE = BASE * rate;
  if (window.gsap) { gsap.ticker.lagSmoothing(80, 33); gsap.globalTimeline.timeScale(PACE); }
  /* 一段字要停多久才讀得完（動畫時間的秒數，會再跟著播放速度變）。字越多停越久 */
  const readFor = (text, max = 5) => Math.min(max, .9 + String(text || "").length * .1);
  let D = null;
  let ui = null;
  let active = false;
  let current = -1;
  let busy = false;

  const SCENES = [
    { slug: "gate", time: "07:00", label: "學校門口", icon: "gate" },
    { slug: "desk", time: "09:00", label: "教書", icon: "laptop" },
    { slug: "vr", time: "11:00", label: "指導論文", icon: "laptop" },
    { slug: "trophies", time: "12:30", label: "成績和稱號", icon: "gate" },
    { slug: "places", time: "14:00", label: "常出沒的地點", icon: "pin" },
    { slug: "photos", time: "16:30", label: "合照", icon: "photo" },
    { slug: "meeting", time: "18:00", label: "大家的話", icon: "chair" },
    { slug: "end", time: "22:00", label: "晚安", icon: "moon" },
  ];
  const ICONS = {
    paper: '<path d="M7 3h8l4 4v14H7z"/><path d="M10 11h6M10 15h6"/>',
    plane: '<path d="M3 12 21 4l-6 17-3-7z"/><path d="m12 14 9-10"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1"/><path d="M3 19h18"/>',
    chair: '<path d="M7 3v18M17 3v18M7 12h10M7 4h10"/>',
    cup: '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11h2a2 2 0 0 1 0 4h-2M9 3v3M12 3v3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>',
    lamp: '<path d="M8 3h8l3 7H5z"/><path d="M12 10v8M8 21h8"/>',
    gate: '<path d="M6 21V7l3-3 3 3v14M14 21v-8h6v8M3 21h18"/>',
    vr: '<rect x="3" y="8" width="18" height="9" rx="3"/><circle cx="8.5" cy="12.5" r="2"/><circle cx="15.5" cy="12.5" r="2"/>',
    photo: '<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>',
    pin: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;

  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const msgOf = (name) => (D.messages || []).find((m) => m.name === name);
  const goldenLines = () => (D.copy.golden_quotes || []).filter((q) => msgOf(q.name)).map((q) => q.text);

  /* 彩蛋：一路收集，右上角記著找到幾顆 */
  const EGG_IDS = ["password", "clock", "tissue", "intuitive", "question", "places", "achievements", "meeting", "coffee", "ktv", "woodwork", "confetti", "books"];
  let found = new Set();
  try { found = new Set(JSON.parse(localStorage.getItem("day-eggs") || "[]").filter((x) => EGG_IDS.includes(x))); } catch { /* 無痕模式 */ }
  function egg(id, title, html, ms = 6500) {
    const fresh = !found.has(id);
    found.add(id);
    try { localStorage.setItem("day-eggs", JSON.stringify([...found])); } catch { /* 無痕模式 */ }
    updateEggs(fresh);
    Sfx.play(fresh ? "chime" : "pop");
    note(`<b>彩蛋 ${found.size}／${EGG_IDS.length}・${title}</b>${html}`, ms);
  }
  function updateEggs(pop) {
    const el = $("day-eggs");
    if (!el) return;
    el.textContent = `彩蛋 ${found.size}／${EGG_IDS.length}`;
    if (pop && !reducedMotion()) {
      el.classList.add("pop");
      setTimeout(() => el.classList.remove("pop"), 1200);
      gsap.fromTo(el, { scale: 1.6 }, { scale: 1, duration: .8, ease: "elastic.out(1.2, .4)", clearProps: "transform" });
    }
  }

  /* ---------- 自己逛／自動播放 ---------- */
  const SEG = `<div class="day-seg" role="group" aria-label="怎麼看">
          <button type="button" data-m="explore" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0 0V8.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.7a6 6 0 0 1-4.6-2.2L4.4 15a1.6 1.6 0 0 1 2.4-2.1L9 14.8z"/></svg>自己逛</button>
          <button type="button" data-m="auto" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M8 5.5v13l10.5-6.5z"/></svg>自動播放</button>
        </div>`;
  function syncMode() {
    $("day").dataset.mode = auto ? "auto" : "explore";
    document.querySelectorAll("#day [data-m]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.m === "auto") === auto)));
  }
  function setMode(v) {
    if (v === auto) return;
    auto = v;
    try { localStorage.setItem("day-mode", auto ? "auto" : "explore"); } catch { /* 無痕 */ }
    syncMode();
    if (!started) return;
    note(auto ? "<b>自動播放</b>會自己一段一段播下去。" : "<b>自己逛</b>看夠了，點一下空白處就往下走。", 3600);
    if (auto) autoNext(3500); else clearTimeout(autoTimer);
  }

  /* ---------- 播放速度 ---------- */
  const SPD = `<div class="day-seg day-spd" role="group" aria-label="播放速度"><span class="spd-l">速度</span>${Object.keys(RATES).map((k) => `<button type="button" data-rate="${k}" aria-pressed="false">${RATES[k][1]}</button>`).join("")}</div>`;
  const NEXT_RATE = { normal: "slow", slow: "fast", fast: "normal" };
  function syncRate() {
    document.querySelectorAll("#day [data-rate]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rate === rateKey)));
    const b = $("day-rate"), t = RATES[rateKey][1], nx = RATES[NEXT_RATE[rateKey]][1];
    if (!b) return;
    b.querySelector("span").textContent = t;
    b.classList.toggle("on", rateKey !== "normal");
    b.setAttribute("aria-label", `播放速度：${t}。按一下換成${nx}`);
    b.title = `播放速度：${t}，按一下換成${nx}`;
  }
  function setRate(k) {
    if (!RATES[k] || k === rateKey) return;
    const old = rate;
    rateKey = k;
    rate = RATES[k][0];
    PACE = BASE * rate;
    gsap.globalTimeline.timeScale(PACE);
    try { localStorage.setItem("day-rate", k); } catch { /* 無痕 */ }
    syncRate();
    if (autoTimer) { const left = Math.max(300, autoAt - performance.now()) * old / rate; runAuto(left); }   // 倒數到一半，剩下的時間跟著變
    if (started) note({ slow: "<b>慢速</b>字會停久一點，慢慢看。", normal: "<b>常速</b>回到一般的速度。", fast: "<b>快速</b>動畫會快一點。" }[k], 2400);
  }

  /* ---------- 點空白處繼續 ---------- */
  const NOT_BLANK = "a, button, input, select, textarea, label, [role=button], [role=dialog], .day-top, .day-note, .day-poster, .punch, .cal-pop, .mt-read, .pz-view, .kg-screen, .kg-panel, .sh-book, .sh-quote, .en-scene";
  let readyTimer = 0;
  /* 這一段的開場演完了，可以往下走 */
  function ready() {
    clearTimeout(readyTimer);
    $("day").classList.add("can-go");
    // 「上一站」第一次出現時探出頭一下，讓人知道這裡可以回去（等這一段演完，才不會疊到大數字）
    const pb = $("day-prev");
    if (!prevPeeked && pb && !pb.hidden && !auto && !reducedMotion()) { prevPeeked = true; pb.classList.add("peek"); setTimeout(() => pb.classList.remove("peek"), 2600); }
  }
  function notReady(ms) { $("day").classList.remove("can-go"); clearTimeout(readyTimer); if (started) readyTimer = setTimeout(ready, ms / rate); }
  function bindBlank(root) {
    let down = null;
    root.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; }, true);
    root.addEventListener("click", (e) => {
      if (!started || busy || !root.classList.contains("can-go") || current >= SCENES.length - 1) return;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;   // 拖拉不算
      const t = e.target;
      if (t.closest(NOT_BLANK)) return;
      if (t.closest(".sh-stage") && !document.querySelector(".sh-book.all")) return;   // 躲貓貓還在抓，沒點到不算
      if (t.tagName === "CANVAS" && World.hit()) return;
      ripple(e.clientX, e.clientY);
      next();
    });
  }

  /* ---------- 外框：行程表、字卡、提示 ---------- */
  function buildUI() {
    const root = $("day");
    root.innerHTML = `
      <svg width="0" height="0" class="day-defs" aria-hidden="true"><defs>
        <filter id="crayon" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="3" xChannelSelector="R" yChannelSelector="G" result="d"/>
          <feTurbulence type="fractalNoise" baseFrequency="1.7" numOctaves="1" seed="9" result="g"/>
          <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.3" result="mask"/>
          <feComposite in="d" in2="mask" operator="in"/>
        </filter>
        <filter id="felt" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="5" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="d"/>
          <feColorMatrix in="n" type="saturate" values="0" result="g"/>
          <feComponentTransfer in="g" result="g2"><feFuncR type="linear" slope=".35" intercept=".75"/><feFuncG type="linear" slope=".35" intercept=".75"/><feFuncB type="linear" slope=".35" intercept=".75"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
          <feComposite in="g2" in2="d" operator="in" result="t"/>
          <feBlend in="d" in2="t" mode="multiply"/>
        </filter>
      </defs></svg>
      <div class="day-nightbg" id="day-nightbg" style="opacity:0"></div>
      <div class="day-3d" id="day-3d"></div>
      <div class="day-2d" id="day-2d"></div>
      <div class="day-labels" id="day-labels"></div>
      <p class="day-bubble" id="day-bubble" hidden></p>
      <div class="day-note" id="day-note" hidden></div>
      <header class="day-top">
        <a class="day-brand" href="#day-morning" aria-label="從頭開始">813</a>
        <ol class="day-plan" id="day-plan" aria-label="今天的行程"></ol>
        <div class="day-progress" aria-hidden="true"><i id="day-progress"></i></div>
        <button class="day-sound" id="day-music" type="button" aria-pressed="false" aria-label="開啟聲音"></button>
        <button class="day-rate" id="day-rate" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.2 17a8.5 8.5 0 1 1 15.6 0M12 14l4-5"/></svg><span></span></button>
        <button class="day-big" type="button" data-big aria-pressed="false">大字</button>
        ${SEG}
        <span class="day-eggs" id="day-eggs" aria-live="polite"></span>
        <a class="day-exit" href="#board">佈告欄</a>
      </header>
      <div class="day-card" id="day-card" aria-live="polite"></div>
      <footer class="day-bottom">
        <p class="day-hint" id="day-hint"></p>
        <button class="day-go" id="day-go" type="button">點空白處繼續<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg></button>
      </footer>
      <button class="day-prev" id="day-prev" type="button" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg><span class="day-prev-l" id="day-prev-l"></span></button>
      <div class="day-fx" id="day-fx"></div>`;
    const plan = $("day-plan");
    SCENES.forEach((s, i) => {
      const li = h("li", { class: "day-stop", "data-i": i });
      const b = h("button", { type: "button", "aria-label": `${s.time} ${s.label}（${s.part}）` });
      b.innerHTML = `${icon(s.icon)}<span class="t">${s.time}</span><span class="l">${s.label}</span>`;
      b.addEventListener("click", () => { if (!busy && !SCENES[i].todo && i !== current) go(i, { jump: true }); });
      li.append(b);
      plan.append(li);
    });
    $("day-go").addEventListener("click", () => { if (!busy) next(); });
    $("day-prev").addEventListener("click", () => prev());
    $("day-music").addEventListener("click", () => Music.toggle());
    root.addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (b) setMode(b.dataset.m === "auto"); });
    root.addEventListener("click", (e) => { const b = e.target.closest("[data-rate]"); if (b) setRate(b.dataset.rate); });
    $("day-rate").addEventListener("click", () => setRate(NEXT_RATE[rateKey]));
    syncMode();
    syncRate();
    BigText.sync();
    bindBlank(root);
    // 有人在動手玩，就晚一點再換下一段
    $("day").addEventListener("pointerdown", () => { if (autoTimer) autoNext(Math.max(6000, autoMs)); });
    setTimeout(() => updateEggs(false));
    document.addEventListener("keydown", onKey);
    return { root };
  }

  let prevPeeked = false;
  function setPlan() {
    const pb = $("day-prev"), ps = SCENES[current - 1];
    if (pb) {
      pb.hidden = !ps;
      if (ps) {
        $("day-prev-l").textContent = `上一站・${ps.time} ${ps.label}`;
        pb.setAttribute("aria-label", `回上一站：${ps.time} ${ps.label}`);
      }
    }
    const pg = $("day-progress");
    if (pg) gsap.to(pg, { width: `${((current + 1) / SCENES.length) * 100}%`, duration: .6, ease: "power2.out" });
    document.querySelectorAll(".day-stop").forEach((li, i) => {
      li.classList.toggle("now", i === current);
      li.classList.toggle("done", i < current);
      li.classList.toggle("todo", !!SCENES[i].todo);
    });
  }
  /* 左上角：現在幾點 */
  function card(scene) {
    const el = $("day-card");
    el.textContent = scene.time;
    if (reducedMotion()) return;
    gsap.fromTo(el, { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: .4, ease: "power2.out", overwrite: true });
  }
  const hint = (text) => { $("day-hint").textContent = text; };
  /* 段和段之間的過渡，全部用同一套：一層和場景同色的紙淡進來 → 數字彈出來、從 0 數上去 → 螢光筆畫過
     → 數字往上飄一點、和紙一起淡掉。只動 transform 和 opacity，才會順。
     cover：畫面被紙蓋滿的那一刻（換場景藏在這裡）；reveal：紙開始淡掉的那一刻。 */
  const PUNCH = {
    gate: () => ({ k: "清晨 5 點起床", n: 7, unit: "點就到學校" }),
    desk: () => ({ k: `${D.copy.facts.semesters} 個學期，開了`, n: D.copy.facts.course_records, unit: "門課" }),
    vr: () => ({ k: "指導了", n: D.stats.theses_total, unit: "篇碩士論文" }),
    places: () => ({ k: "下午兩點", word: "老師在哪裡？" }),
    photos: () => ({ k: "一起拍了", n: (D.photos || []).length, unit: "張合照" }),
    meeting: () => ({ k: "想對您說的話，來自", n: D.stats.people, unit: "位學生" }),
  };
  let punchTL = null;
  function clearPunch() {
    if (punchTL) { punchTL.kill(); punchTL = null; }
    document.querySelectorAll(".punch").forEach((x) => { gsap.killTweensOf(x.querySelectorAll("*")); x.remove(); });
  }
  function punch(name, { cover, reveal } = {}) {
    clearPunch();
    if (reducedMotion()) { if (cover) cover(); if (reveal) reveal(); return; }
    const o = PUNCH[name]();
    const el = h("div", { class: `punch on-${name}`, "aria-hidden": "true" });
    el.innerHTML = `<i class="pu-bg"></i><div class="pu-in"><p class="pu-k">${o.k}</p><p class="pu-n${o.word ? " w" : ""}"><i class="pu-hl"></i>${o.word ? `<b>${o.word}</b>` : `<b>${String(o.n).replace(/\d/g, "0")}</b><span>${o.unit}</span>`}</p></div>`;
    $("day").append(el);
    const bg = el.querySelector(".pu-bg"), inn = el.querySelector(".pu-in"), num = el.querySelector("b"), hl = el.querySelector(".pu-hl"), c = { v: 0 };
    gsap.set([inn.querySelector(".pu-k"), inn.querySelector(".pu-n")], { opacity: 0 });
    gsap.set(hl, { scaleX: 0 });
    const tl = punchTL = gsap.timeline();
    tl.fromTo(bg, { opacity: 0 }, { opacity: 1, duration: .3, ease: "power1.inOut" }, 0)
      .call(() => { Sfx.play("paper"); if (cover) cover(); }, null, .31)
      .fromTo(inn.querySelector(".pu-k"), { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: .45, ease: "power3.out" }, .4)
      .fromTo(inn.querySelector(".pu-n"), { y: 46, scale: .8, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .55, ease: "back.out(1.9)" }, .46);
    if (!o.word) tl.to(c, { v: o.n, duration: .75, ease: "power2.out", onUpdate: () => { num.textContent = Math.round(c.v).toLocaleString("zh-TW"); } }, .5);
    tl.to(hl, { scaleX: 1, duration: .4, ease: "power2.inOut" }, o.word ? .75 : 1.1)
      .call(() => Sfx.play("pop"), null, o.word ? .8 : 1.15)
      .call(() => {
        // 往上飄一點淡掉
        gsap.to(inn, { y: -36, scale: .95, opacity: 0, duration: .4, ease: "power2.in" });
        gsap.to(bg, { opacity: 0, duration: .55, delay: .08, ease: "power1.inOut" });
        gsap.delayedCall(.68, () => el.remove());
        el.style.pointerEvents = "none";
        punchTL = null;
        if (reveal) reveal();
      }, null, o.word ? 2.1 : 2.55);
    el.addEventListener("pointerdown", () => tl.timeScale(2.5));   // 點一下快轉
  }
  /* 用大數字換到下一段 */
  function punchTo(name, opts = {}) {
    busy = true;
    punch(name, { ...opts, cover: () => go(current + 1, { from: "punch" }) });
  }

  function note(html, ms = 3600) {
    const el = $("day-note");
    el.innerHTML = html;
    el.hidden = false;
    el.scrollTop = 0;
    $("day").classList.add("noting");
    gsap.fromTo(el, { autoAlpha: 0, y: -14, scale: .96 }, { autoAlpha: 1, y: 0, scale: 1, duration: .35, ease: "back.out(2)" });
    clearTimeout(note.t);
    note.t = setTimeout(() => gsap.to(el, { autoAlpha: 0, duration: .25, onComplete: clearNote }), Math.max(ms, 1400 + el.textContent.length * 130) / rate);
  }

  function clearNote() {
    const el = $("day-note");
    clearTimeout(note.t);
    if (!el || el.hidden) return;
    gsap.killTweensOf(el);
    el.hidden = true;
    $("day").classList.remove("noting");
  }

  function onKey(e) {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    const s = SCENES[current];
    if (!s) return;
    if (s.slug === "desk") World.key(e);
    else if (s.slug === "photos") Photos.key(e);
    if (e.type === "keydown" && e.key === "Enter" && !e.target.closest("a, button, input")) { e.preventDefault(); if (!busy) next(); }
    // 方向鍵換站；在 3D 房間裡方向鍵是走路，改用 PageUp／PageDown
    const walk = ["gate", "desk", "meeting"].includes(s.slug);
    if (e.type === "keydown" && !e.target.closest("input, textarea")) {
      if (e.key === "PageUp" || (!walk && e.key === "ArrowLeft")) { e.preventDefault(); prev(); }
      if (e.key === "PageDown" || (!walk && e.key === "ArrowRight")) { e.preventDefault(); if (!busy) next(); }
    }
  }
  document.addEventListener("keyup", (e) => {
    if (!active) return;
    const s = SCENES[current];
    if (s && s.slug === "desk") World.key(e);
  });

  /* ---------- 自動播放：每一段播完，等一下就換下一段 ---------- */
  let auto = false;   // 預設自己逛
  try { auto = localStorage.getItem("day-mode") === "auto"; } catch { /* 無痕 */ }
  let autoTimer = 0, autoMs = 0, autoAt = 0;
  function autoNext(ms) {
    autoMs = ms;
    runAuto((ms > 400 ? ms * 1.4 : ms) / rate);
  }
  function runAuto(ms) {
    clearTimeout(autoTimer);
    autoTimer = 0;
    if (!auto || current >= SCENES.length - 1) return;
    autoAt = performance.now() + ms;
    autoTimer = setTimeout(() => {
      autoTimer = 0;
      if (!active) return;
      if (busy || document.querySelector(".mt-read")) { autoNext(4000); return; }
      next();
    }, ms);
  }

  /* ---------- 換場景 ---------- */
  function next() {
    const s = SCENES[current];
    if (!s) return;
    clearTimeout(autoTimer);
    autoTimer = 0;
    notReady(13000);
    if (s.slug === "gate") World.toDesk();
    else if (s.slug === "desk") World.dive();
    else if (s.slug === "vr") VR.out();
    else if (s.slug === "trophies") Trophies.out();
    else if (s.slug === "meeting") World.toNight();
    else if (s.slug === "photos") Photos.out();
    else if (s.slug === "places") Places.out();
  }
  function prev() {
    if (busy || current <= 0 || document.querySelector(".day-poster")) return;
    go(current - 1, { jump: true, back: true });
  }
  /* 底色不要硬切：把上一段的底色留著慢慢淡掉 */
  function fadeBg() {
    const day = $("day");
    if (reducedMotion() || current < 0 || !day.dataset.scene) return;
    const cs = getComputedStyle(day);
    const el = h("div", { class: "day-oldbg", "aria-hidden": "true" }), nb = $("day-nightbg");
    el.style.background = nb && +nb.style.opacity > .4 ? getComputedStyle(nb).background : cs.background;
    day.prepend(el);
    gsap.to(el, { autoAlpha: 0, duration: .9, ease: "power1.inOut", onComplete: () => el.remove() });
  }
  function go(i, opts = {}) {
    clearTimeout(autoTimer);
    autoTimer = 0;
    const leaving = SCENES[current];
    if (leaving) leave(leaving);
    current = i;
    if (opts.from !== "punch") clearPunch();
    fadeBg();
    clearNote();          // 上一站的彩蛋和小卡片，不要帶到下一站
    const s = SCENES[i];
    setPlan();
    card(s);
    notReady(opts.back || reducedMotion() ? 1500 : s.slug === "desk" ? 26000 : 14000);
    $("day").dataset.scene = s.slug;
    if (history.replaceState && location.hash !== `#day-${s.slug}`) history.replaceState(null, "", `#day-${s.slug}`);
    $("day-fx").querySelectorAll(".fx-paper, .fx-dialog").forEach((el) => { if (!gsap.isTweening(el)) el.remove(); });
    if (["gate", "desk", "meeting"].includes(s.slug)) World.enter(opts);
    else if (s.slug === "end") { World.enter(opts); Ending.enter(opts); }
    else if (s.slug === "vr") { World.enter(opts); VR.enter(opts); }
    else if (s.slug === "trophies") Trophies.enter(opts);
    else if (s.slug === "photos") Photos.enter(opts);
    else if (s.slug === "places") Places.enter(opts);
    else Soon.enter(s);
    Music.sync();
  }
  function leave(s) {
    if (["gate", "desk", "meeting"].includes(s.slug)) World.pause();
    if (s.slug === "vr") { VR.leave(); World.pause(); }
    if (s.slug === "trophies") Trophies.leave();
    if (s.slug === "photos") Photos.leave();
    if (s.slug === "places") Places.leave();
    if (s.slug === "end") { Ending.leave(); World.pause(); }
  }

  /* =====================================================================
     07:00 研究室（3D）：老師公仔可以走、跳；點物件，老師會先走過去。14:00 開會也在這裡
     ===================================================================== */
  const KG_PAL = ["#c8573c", "#c99419", "#5f8d4e", "#3f6ea8", "#a4527f", "#2f8a84", "#b8732e", "#6c5fb3", "#c44d63", "#6f7f2c", "#2b5f7f", "#8a4f3a", "#56636c"];
  const World = (() => {
    let T, renderer, scene, camera, raycaster, clock, fig, room;
    let ok = null, running = false, raf = 0;
    const keys = new Set();
    const hot = [];                 // 可以點的物件
    const colliders = [];           // [x1, z1, x2, z2] 或 { cx, cz, r }
    const me = { x: -2.35, z: 1.6, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI / 2, target: null, arrive: null, speed: 0, air: false };
    const cam = { az: .62, pol: 1.0, dist: 12, tx: 0, ty: .6, tz: -.2, px: 0, py: 0 };
    let slow = .016, slowN = 0, quality = 1, tickN = 0;
    let imacG = null, chairRest = null;
    let floorMesh, planeMesh, stack, topSheet, hovered = null, labelsBuilt = false, intro = null, chase = null, outsideWorld = null;
    let keyLight, hemiLight, fillLight, roomLamp, winView, officeChair, cupsGroup, doorG, calG, mailG, peachG, setClock = () => {}, mode = "morning";

    function supported() {
      if (!window.THREE || !window.TeacherFigure) return false;
      try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
    }

    /* 圓角方塊：玩具感的關鍵。同尺寸共用幾何。 */
    const geoCache = new Map();
    function rboxGeo(w, hh, d, r = .04) {
      const key = `${w.toFixed(3)},${hh.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`;
      if (geoCache.has(key)) return geoCache.get(key);
      r = Math.max(.003, Math.min(r, w / 2 - .001, hh / 2 - .001, d / 2 - .001));
      const b = r * .55, sw = w - 2 * b, sh = hh - 2 * b, c = Math.max(.0005, Math.min(r * .45, sw / 2 - .0005, sh / 2 - .0005));
      const s = new T.Shape();
      const x0 = -sw / 2, y0 = -sh / 2;
      s.moveTo(x0 + c, y0);
      s.lineTo(x0 + sw - c, y0); s.quadraticCurveTo(x0 + sw, y0, x0 + sw, y0 + c);
      s.lineTo(x0 + sw, y0 + sh - c); s.quadraticCurveTo(x0 + sw, y0 + sh, x0 + sw - c, y0 + sh);
      s.lineTo(x0 + c, y0 + sh); s.quadraticCurveTo(x0, y0 + sh, x0, y0 + sh - c);
      s.lineTo(x0, y0 + c); s.quadraticCurveTo(x0, y0, x0 + c, y0);
      const depth = Math.max(.001, d - 2 * b);
      const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
      g.translate(0, 0, -depth / 2);
      g.computeVertexNormals();
      geoCache.set(key, g);
      return g;
    }
    const mats = new Map();
    function mat(color, extra = {}) {
      const key = color + JSON.stringify(extra);
      if (!extra.map && mats.has(key)) return mats.get(key);
      const m = new T.MeshStandardMaterial({ color, roughness: .72, metalness: 0, ...extra });
      m.color.convertSRGBToLinear();
      if (!extra.map) mats.set(key, m);
      return m;
    }
    function put(parent, geo, material, x = 0, y = 0, z = 0, shadow = true) {
      const m = new T.Mesh(geo, material);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    const rb = (p, w, hh, d, color, x, y, z, r, extra) => put(p, rboxGeo(w, hh, d, r == null ? Math.min(.05, w * .2, hh * .2, d * .2) : r), mat(color, extra), x, y, z);
    const cy = (p, rt, rbm, hh, color, x, y, z, seg = 28, extra) => put(p, new T.CylinderGeometry(rt, rbm, hh, seg), mat(color, extra), x, y, z);
    function tex(w, hh, draw) {
      const c = document.createElement("canvas");
      c.width = w; c.height = hh;
      draw(c.getContext("2d"), w, hh);
      const t = new T.CanvasTexture(c);
      t.encoding = T.sRGBEncoding;
      t.anisotropy = 4;
      return t;
    }
    function face(parent, w, hh, texture, x, y, z, ry = 0) {
      const m = new T.Mesh(new T.PlaneGeometry(w, hh), new T.MeshBasicMaterial({ map: texture, toneMapped: false }));
      m.position.set(x, y, z);
      m.rotation.y = ry;
      parent.add(m);
      return m;
    }
    function hotspot(group, info) {
      group.traverse((o) => { if (o.isMesh) o.userData.hot = group; });
      group.userData.info = info;
      group.userData.base = group.scale.clone();   // 有些東西本來就不是 1 倍（筆電是 .2），放大縮小都要乘上它
      hot.push(group);
      return group;
    }

    const COL = {
      cream: 0xf3efe6, wall: 0xf1ebdf, wall2: 0xe6dccb, plinth: 0xe9c0aa, plinth2: 0xd9a68c, wood: 0xc9996a, woodL: 0xdcb48a, woodD: 0x8f6340,
      navy: 0x22324a, clay: 0xad4f36, mustard: 0xf1ce59, sage: 0xa9bb9c, sageD: 0x6f8a6a, blue: 0x325bcc, ink: 0x303c33, steel: 0xb8bec2, black: 0x2a2a30, white: 0xfbfaf6,
    };

    function buildRoom() {
      room = new T.Group();
      scene.add(room);
      // 底座：像一個放在桌上的立體模型
      rb(room, 6.5, .5, 5.7, COL.plinth, 0, -.32, 0, .12);
      rb(room, 6.62, .08, 5.82, COL.plinth2, 0, -.6, 0, .04);
      // 地板：灰米色的塑膠地磚，帶一點石紋（照 813 實景）
      const floorTex = tex(512, 512, (ctx, w, hh) => {
        let sd = 11;
        const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
        for (let i = 0; i < 4; i++) { ctx.fillStyle = ["#b9ad9c", "#b2a695", "#b5a998", "#b8ac9b"][i]; ctx.fillRect((i % 2) * 256, (i >> 1) * 256, 256, 256); }
        for (let i = 0; i < 460; i++) { ctx.fillStyle = r() > .5 ? "rgba(245,236,222,.2)" : "rgba(96,82,68,.13)"; ctx.beginPath(); ctx.ellipse(r() * w, r() * hh, 3 + r() * 17, 1 + r() * 4, r() * 3.1, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = "rgba(84,72,60,.5)"; ctx.lineWidth = 3;
        for (const k of [0, 256, 512]) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, hh); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(w, k); ctx.stroke(); }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(.82, .82);   // 圓角方塊的貼圖座標就是實際尺寸，一格地磚約 .6
      floorMesh = put(room, rboxGeo(6.1, .12, 5.3, .04), new T.MeshStandardMaterial({ map: floorTex, roughness: .7 }), 0, -.06, 0, false);
      // 牆：奶油色的板子，一片一片有接縫；踢腳板是黑的（後牆有窗洞，不擋陽光）
      const wallM = mat(0xefe4c9);
      const backPieces = [[-3.05, .6, -1.6, 2.8], [1.98, 3.05, -1.6, 2.8], [.6, 1.98, -1.6, .95], [.6, 1.98, 2.5, 2.8]];
      for (const [x1, x2, y1, y2] of backPieces) {
        const yy1 = Math.max(0, y1);
        const m = put(room, rboxGeo(x2 - x1, y2 - yy1, .14, .03), wallM, (x1 + x2) / 2, (yy1 + y2) / 2, -2.67, false);
        m.receiveShadow = true;
      }
      put(room, rboxGeo(.14, 2.8, 5.3, .03), mat(0xe8dbbd), -3.12, 1.4, 0, true);
      for (const x of [-2.05, -1.0, .05]) rb(room, .014, 2.7, .012, 0xcdbf9f, x, 1.42, -2.597, .003);
      for (const z of [-1.9, -.95, 0, .98]) rb(room, .012, 2.7, .014, 0xcdbf9f, -3.047, 1.42, z, .003);
      rb(room, 6.1, .12, .05, 0x2f2d30, 0, .06, -2.58, .02);
      rb(room, .05, .12, 3.6, 0x2f2d30, -3.03, .06, -.8, .02);
      // 窗框：左窄右寬兩片，紙飛機從右邊那片飛進來
      for (const [w, hh, x, y] of [[1.46, .07, 1.29, .95], [1.46, .07, 1.29, 2.5], [.07, 1.6, .6, 1.725], [.07, 1.6, 1.98, 1.725], [.04, 1.55, .93, 1.725]]) rb(room, w, hh, .16, COL.white, x, y, -2.66, .02);
      rb(room, 1.6, .06, .3, COL.white, 1.29, .92, -2.55, .02);
      // 綠色百葉窗，拉到一半
      const slats = new T.InstancedMesh(new T.BoxGeometry(1.34, .006, .052), mat(0x7fa9a0), 17), sm4 = new T.Matrix4(), sq = new T.Quaternion().setFromEuler(new T.Euler(.62, 0, 0));
      for (let i = 0; i < 17; i++) slats.setMatrixAt(i, sm4.compose(new T.Vector3(1.29, 2.42 - i * .04, -2.545), sq, new T.Vector3(1, 1, 1)));
      room.add(slats);
      rb(room, 1.4, .06, .07, 0x6d968e, 1.29, 2.46, -2.545, .015);
      rb(room, 1.36, .03, .05, 0x6d968e, 1.29, 1.745, -2.545, .01);
      for (const x of [.85, 1.73]) rb(room, .006, .7, .006, 0xdfe6df, x, 2.1, -2.51, .001);
      rb(room, .008, .95, .008, 0xe9e4d6, 1.9, 1.95, -2.5, .002);
      // 窗台上的陶盆
      cy(room, .075, .055, .08, 0x6e4a3a, 1.66, .99, -2.52, 20);
      cy(room, .07, .05, .075, 0x8a6b4d, 1.86, .988, -2.5, 20);
      // 窗外：遠方的天空與政大校園
      const outside = new T.Group();
      outside.position.set(0, 0, -2.7);
      room.add(outside);
      const sky = tex(1024, 512, (ctx, w, hh) => {
        const g = ctx.createLinearGradient(0, 0, 0, hh);
        g.addColorStop(0, "#9fc4e8"); g.addColorStop(.7, "#f6dcc3"); g.addColorStop(1, "#f3e6d4");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "rgba(255,255,255,.75)";
        for (const [x, y, s] of [[180, 120, 1], [620, 80, 1.4], [860, 170, .8]]) { ctx.beginPath(); ctx.ellipse(x, y, 70 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = "#e8dccb"; ctx.fillRect(330, 190, 300, 330);
        ctx.fillStyle = "#c98f6c";
        for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) ctx.fillRect(348 + c * 35, 210 + r * 34, 20, 18);
        ctx.fillStyle = "#b3c7a0"; ctx.fillRect(0, 430, w, 82);
        ctx.fillStyle = "#8aa57c";
        for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(40 + i * 90, 430, 40 + (i % 3) * 8, Math.PI, 0); ctx.fill(); }
      });
      face(outside, 14, 7, sky, 1.2, 2.2, -3.4);
      outside.visible = false;          // 平常只從窗戶看得到風景；紙飛機飛出去時才打開整個校園
      outsideWorld = outside;
      const view = tex(512, 560, (ctx, w, hh) => {
        const g = ctx.createLinearGradient(0, 0, 0, hh);
        g.addColorStop(0, "#9fc4e8"); g.addColorStop(.75, "#f6dcc3"); g.addColorStop(1, "#f3e6d4");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.beginPath(); ctx.ellipse(110, 330, 70, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e8dccb"; ctx.fillRect(280, 300, 180, 260);
        ctx.fillStyle = "#c98f6c";
        for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) ctx.fillRect(294 + c * 33, 316 + r * 30, 18, 15);
        ctx.fillStyle = "#8aa57c";
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(20 + i * 90, 560, 52, Math.PI, 0); ctx.fill(); }
      });
      winView = face(room, 1.42, 1.6, view, 1.29, 1.725, -2.74);
      roomLamp = new T.PointLight(0xffd39a, 0, 9, 1.4);   // 天黑之後房間裡的暖燈
      roomLamp.position.set(-.2, 2.3, -.4);
      room.add(roomLamp);
      // 窗外地面＋幾棟方塊建築，紙飛機會飛過
      put(outside, new T.PlaneGeometry(30, 18), mat(0xb3c7a0), 1, -.7, -9, false).rotation.x = -Math.PI / 2;
      const gateOut = buildGate(outside, 1.4, -8.2, .42);
      gateOut.g.position.y = -.7;
      for (const [x, z, w, hh, c] of [[-3.2, -6.5, 1.6, 2.6, 0xe8dccb], [5.6, -9, 2.2, 3.6, 0xefe2cf], [6.5, -13, 2, 4.4, 0xe8dccb]]) {
        rb(outside, w, hh, w, c, x, hh / 2 - .7, z, .08);
        for (let i = 0; i < 2; i++) rb(outside, .5, .5, .5, COL.sage, x - w / 2 - .4 + i * (w + .8), -.45, z + w / 2, .2);
      }

      // 辦公椅底下的透明墊
      const matt = rb(room, 1.7, .008, 1.35, 0xb4ab9d, .72, .006, -1.15, .003, { transparent: true, opacity: .45 });
      matt.castShadow = false;
      // 書桌：白色桌面，左邊是五層的白色抽屜櫃
      const W1 = 0xf3f0e8, W2 = 0xe3dfd4, desk = new T.Group();
      rb(desk, 2.3, .06, .86, W1, .5, .765, -2.12, .02);
      for (const [x, z] of [[1.58, -1.75], [1.58, -2.48]]) rb(desk, .06, .74, .06, W2, x, .37, z, .02);
      rb(desk, .46, .72, .74, W2, -.38, .37, -2.12, .02);
      for (let i = 0; i < 5; i++) { rb(desk, .42, .122, .02, W1, -.38, .09 + i * .138, -1.745, .008); rb(desk, .1, .012, .012, 0xb9b4a8, -.38, .135 + i * .138, -1.732, .003); }
      // L 的另一段：放 iMac 的白桌子，中間隔著老師和來談的人
      rb(desk, .72, .06, 1.3, W1, 1.52, .765, -1.07, .02);
      for (const [x, z] of [[1.22, -.48], [1.82, -.48]]) rb(desk, .06, .74, .06, W2, x, .37, z, .02);
      room.add(desk);
      colliders.push([-.75, -2.7, 1.7, -1.62]);
      colliders.push([1.14, -1.75, 1.9, -.4]);
      // iMac：螢幕對著老師，來談的人看到的是銀色的背面
      const imac = imacG = new T.Group();
      imac.position.set(1.52, .795, -1.22);
      imac.rotation.y = -Math.PI / 2;
      rb(imac, .7, .46, .028, 0xc3c7cc, 0, .37, 0, .012, { metalness: .5, roughness: .35 });
      rb(imac, .67, .35, .006, 0x16171b, 0, .415, .016, .004);
      const arm2 = rb(imac, .15, .3, .014, 0xb4b8bd, 0, .14, -.075, .005, { metalness: .5, roughness: .35 });
      arm2.rotation.x = .32;
      rb(imac, .2, .012, .19, 0xbfc3c8, 0, .006, -.04, .005, { metalness: .5, roughness: .35 });
      room.add(imac);
      rb(room, .1, .014, .34, 0xf4f2ec, 1.27, .802, -1.2, .006);       // 鍵盤
      cy(room, .04, .045, .03, 0xf4f2ec, 1.28, .81, -.93, 20);          // 軌跡球
      put(room, new T.SphereGeometry(.018, 12, 8), mat(0x3f6ea8), 1.28, .828, -.93);
      // 印表機
      rb(room, .36, .58, .42, 0xa9abad, -.84, .29, -2.34, .02);
      for (const y of [.2, .4]) rb(room, .3, .008, .01, 0x85888b, -.84, y, -2.125, .003);
      rb(room, .38, .17, .4, 0x8e9194, -.84, .67, -2.35, .03);
      rb(room, .36, .05, .36, 0x4d5054, -.84, .775, -2.36, .02);
      rb(room, .24, .012, .14, 0xf7f4ec, -.84, .7, -2.12, .003);
      // 桌上的筆筒、文件和淡藍色的書；桌下的黑色垃圾桶
      cy(room, .035, .032, .09, 0x3a3f46, -.37, .845, -2.44, 16);
      for (const [dx, dz, c, rz] of [[-.01, .01, 0x2f5fb0, .12], [.012, -.008, 0xc9462f, -.14], [0, .014, 0x26282c, .04]]) rb(room, .009, .15, .009, c, -.37 + dx, .92, -2.44 + dz, .003).rotation.z = rz;
      for (const [x, z, ry] of [[1.42, -.62, .1], [1.44, -.6, -.12]]) rb(room, .21, .003, .3, 0xfffdf8, x, .797 + (ry > 0 ? 0 : .003), z, .001).rotation.y = ry;
      rb(room, .16, .028, .22, 0xa9d3dc, 1.72, .81, -.5, .005).rotation.y = -.2;
      rb(room, .1, .004, .05, 0xf6efe0, 1.72, .827, -.52, .001).rotation.y = -.2;
      cy(room, .12, .09, .27, 0x2b2c30, .0, .135, -1.92, 20);
      // 很像真的筆電（09:00 老師會打開它，點它就鑽進去）
      laptopReal = buildRealLaptop();
      laptopReal.g.position.set(.75, .8, -2.12);
      laptopReal.g.scale.setScalar(.2);
      room.add(hotspot(laptopReal.g, { label: "筆電", stand: [.8, -1.42], act: () => dive() }));
      // 一疊 321（主要的行動）
      stack = new T.Group();
      stack.position.set(-.05, .8, -2.0);
      for (let i = 0; i < 7; i++) {
        const s = rb(stack, .42, .012, .56, i % 2 ? 0xfffdf6 : 0xf6f1e4, (i % 3 - 1) * .012, .008 + i * .014, (i % 2) * .01, .004);
        s.rotation.y = (i % 3 - 1) * .05;
      }
      const sheetTex = tex(420, 560, (ctx, w, hh) => {
        ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "#ad4f36"; ctx.font = `700 120px "LXGW WenKai TC", serif`; ctx.fillText("321", 40, 150);
        ctx.fillStyle = "#303c33"; ctx.font = `700 40px "LXGW WenKai TC", serif`;
        ctx.fillText("3 個重點", 40, 240); ctx.fillText("2 個心得", 40, 310); ctx.fillText("1 個問題", 40, 380);
        ctx.fillStyle = "rgba(48,60,51,.35)"; for (let i = 0; i < 3; i++) ctx.fillRect(40, 430 + i * 34, 320 - i * 50, 8);
      });
      topSheet = new T.Mesh(new T.PlaneGeometry(.42, .56), new T.MeshStandardMaterial({ map: sheetTex, roughness: .9, side: T.DoubleSide }));
      topSheet.rotation.x = -Math.PI / 2;
      topSheet.position.set(0, .11, 0);
      stack.add(topSheet);
      const ring = new T.Mesh(new T.RingGeometry(.4, .46, 48), new T.MeshBasicMaterial({ color: 0xf1ce59, transparent: true, opacity: .8, toneMapped: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = .02;
      stack.add(ring);
      stack.userData.ring = ring;
      room.add(stack);
      // 茶與咖啡
      const cups = new T.Group();
      cupsGroup = cups;
      cups.position.set(.27, .8, -2.42);
      cy(cups, .08, .07, .15, 0xf6f3ec, 0, .075, 0, 24);
      cy(cups, .07, .07, .005, 0x6b4a2d, 0, .148, 0, 24);
      cy(cups, .07, .06, .12, COL.clay, -.2, .06, 0, 24);
      cy(cups, .06, .06, .005, 0x8a5a36, -.2, .118, 0, 24);
      const steam = [];
      for (let i = 0; i < 3; i++) {
        const p = new T.Mesh(new T.SphereGeometry(.03, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 }));
        cups.add(p);
        steam.push({ m: p, off: i / 3 });
      }
      cups.userData.steam = steam;
      room.add(hotspot(cups, { label: "茶與咖啡", stand: [1.3, -1.35], act: cupsAct }));
      // 大白板下面的白色長桌：檯燈（白色燈罩、木頭關節）和奶油色的電話
      rb(room, 1.88, .05, .56, W1, -2.0, .745, -2.3, .02);
      for (const [x, z] of [[-2.86, -2.08], [-1.12, -2.08], [-1.12, -2.52]]) rb(room, .05, .72, .05, W2, x, .36, z, .015);
      colliders.push([-3, -2.7, -1.04, -2.0]);
      const lamp = new T.Group();
      lamp.position.set(-1.55, .77, -2.42);
      cy(lamp, .1, .11, .025, 0xf4f1ea, 0, .012, 0);
      rb(lamp, .022, .5, .022, 0xf4f1ea, 0, .26, 0, .008);
      const arm = rb(lamp, .022, .3, .022, 0xf4f1ea, -.1, .58, 0, .008);
      arm.rotation.z = 1.0;
      cy(lamp, .032, .032, .06, 0xc08a55, -.22, .66, 0, 16);
      cy(lamp, .055, .085, .13, 0xf7f4ee, -.22, .57, 0, 24);
      room.add(lamp);
      rb(room, .2, .05, .17, 0xe9dcb8, -1.2, .795, -2.26, .02).rotation.y = -.25;
      rb(room, .2, .04, .05, 0xe2d3aa, -1.2, .835, -2.29, .018).rotation.y = -.25;
      // 時鐘：白底黑字，掛在玻璃白板上面
      const clockCanvas = document.createElement("canvas");
      clockCanvas.width = clockCanvas.height = 256;
      const clockTex = new T.CanvasTexture(clockCanvas);
      clockTex.encoding = T.sRGBEncoding;
      setClock = (hr, mn) => {
        const ctx = clockCanvas.getContext("2d");
        ctx.clearRect(0, 0, 256, 256);
        ctx.fillStyle = "#fffefa"; ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#b9bcbd"; ctx.lineWidth = 12; ctx.stroke();
        ctx.fillStyle = "#26282c"; ctx.font = `700 34px "Bricolage Grotesque", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; ctx.fillText(String(i), 128 + Math.sin(a) * 88, 130 - Math.cos(a) * 88); }
        const hand = (a, len, wd, c) => { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); ctx.stroke(); };
        hand((((hr % 12) + mn / 60) / 12) * Math.PI * 2, 46, 12, "#26282c");
        hand((mn / 60) * Math.PI * 2, 68, 8, "#26282c");
        clockTex.needsUpdate = true;
      };
      setClock(8, 0);
      const clockG = new T.Group();
      clockG.position.set(-3.02, 2.4, -.72);
      clockG.rotation.y = Math.PI / 2;
      cy(clockG, .25, .25, .05, 0xc2c5c6, 0, 0, 0, 32).rotation.x = Math.PI / 2;
      face(clockG, .48, .48, clockTex, 0, 0, .03).material.transparent = true;
      room.add(hotspot(clockG, { label: "時鐘", stand: [-2.2, -.7], act: clockAct }));
      // 行事曆：09:00 老師進門先看一眼
      const cal = new T.Group();
      cal.position.set(-3.03, 1.5, .62);
      cal.rotation.y = Math.PI / 2;
      rb(cal, .56, .74, .03, COL.white, 0, 0, 0, .02);
      const calTex = tex(280, 370, (ctx, w, hh) => {
        ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "#ad4f36"; ctx.fillRect(0, 0, w, 70);
        ctx.fillStyle = "#fffdf6"; ctx.font = `700 34px "Noto Sans TC", sans-serif`; ctx.textAlign = "center"; ctx.fillText("行事曆", w / 2, 47);
        ctx.fillStyle = "#22324a"; ctx.font = `700 26px "Bricolage Grotesque", sans-serif`; ctx.fillText("2017 — 2026", w / 2, 108);
        ctx.fillStyle = "#c9c4b5";
        for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) ctx.fillRect(22 + c * 35, 130 + r * 44, 28, 34);
        ctx.fillStyle = "#f1ce59"; ctx.fillRect(22 + 3 * 35, 130 + 2 * 44, 28, 34);
      });
      face(cal, .52, .7, calTex, 0, 0, .02);
      for (const x of [-.18, .18]) cy(cal, .015, .015, .06, COL.steel, x, .37, .02, 8);
      room.add(hotspot(cal, { label: "行事曆", stand: [-2.35, .62], act: () => calendarShow(false) }));
      calG = cal;
      // 左牆的薄荷綠玻璃白板：橘色筆寫今天的行程，邊邊是學生留的話
      const OFC = (D.copy && D.copy.office) || {};   // 白板上的字放在加密的資料裡，不寫在程式碼
      const board = new T.Group();
      board.position.set(-3.03, 1.55, -.8);
      board.rotation.y = Math.PI / 2;
      rb(board, 2.1, 1.12, .03, 0xcfe3da, 0, 0, 0, .012, { roughness: .25 });
      const planTex = tex(1100, 580, (ctx, w, hh) => {
        const g = ctx.createLinearGradient(0, 0, w, hh);
        g.addColorStop(0, "#e2f0ea"); g.addColorStop(.5, "#d7e9e1"); g.addColorStop(1, "#cde2d8");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.moveTo(620, 0); ctx.lineTo(760, 0); ctx.lineTo(520, hh); ctx.lineTo(380, hh); ctx.fill();
        ctx.fillStyle = "#d4622c"; ctx.font = `700 52px "LXGW WenKai TC", serif`; ctx.fillText("今天的行程", 400, 82);
        ctx.strokeStyle = "#d4622c"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(398, 98); ctx.quadraticCurveTo(520, 106, 664, 96); ctx.stroke();
        ctx.font = `700 38px "LXGW WenKai TC", serif`;
        SCENES.slice(1).forEach((x, i) => { const y = 160 + i * 58; ctx.fillText(x.time, 400, y); ctx.fillText(x.label, 540, y); });
        // 學生直著寫的話
        const col = (str, x, y, c, size = 27) => { ctx.fillStyle = c; ctx.font = `700 ${size}px "LXGW WenKai TC", serif`; [...str].forEach((ch, i) => ctx.fillText(ch, x, y + i * (size + 3))); };
        const PEN = { blue: "#2f6fb0", ink: "#2b2d33", red: "#d4512f" };
        (OFC.glass || []).forEach(([str, c], i) => col(str, 58 + i * 58, 74, PEN[c] || PEN.ink, 24));
        ctx.fillStyle = PEN.ink; ctx.font = `700 28px "LXGW WenKai TC", serif`; (OFC.glass_last || "").match(/.{1,5}/gu)?.forEach((str, i) => ctx.fillText(str, 48, 426 + i * 36));
        ctx.fillStyle = "#4b5056"; for (const [x, y] of [[22, 22], [w - 22, 22], [22, hh - 22], [w - 22, hh - 22]]) { ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); }
      });
      face(board, 2.08, 1.1, planTex, 0, 0, .018);
      rb(board, 1.3, .03, .08, 0xb8bcbe, 0, -.58, .04, .01);
      rb(board, .16, .05, .06, 0x8b8f92, -.52, -.545, .05, .015);
      for (const [x, c] of [[-.2, 0xe06a2b], [.12, 0x2f5fb0], [.3, 0x2f8a5a]]) rb(board, .13, .018, .018, c, x, -.555, .05, .006);
      room.add(hotspot(board, { label: "玻璃白板", stand: [-2.2, -.75], text: OFC.glass_note || "" }));
      // 電燈開關
      rb(room, .02, .075, .12, 0xc9a262, -3.04, 1.2, 1.02, .006);

      // 玻璃白板下面的三個白色矮架：學生的碩士論文、期刊
      const cart = new T.Group();
      const books3 = [];
      let sd2 = 7;
      const rn = () => { sd2 = (sd2 * 16807) % 2147483647; return sd2 / 2147483647; };
      const SP = [[0x3c5a46, 0x8a4a6a, 0xe8e0d0, 0x2f3f66, 0xd8d2c4, 0x5a5560], [0xe9e6dd, 0xdedacf, 0xd2cec4, 0xe3dfd5], [0x1f2126, 0x24385e, 0x1c2a4a, 0x8d2230, 0xe6ddc6, 0xb8cbd6, 0xd9d0b4, 0x2a2d34]];
      for (let k = 0; k < 3; k++) {
        const z0 = -1.6 + k * .7;
        for (const y of [.1, .42, .72]) rb(cart, .32, .02, .66, W1, -2.84, y, z0, .006);
        for (const x of [-2.99, -2.69]) for (const z of [-.32, .32]) rb(cart, .024, .92, .024, W1, x, .46, z0 + z, .008);
        for (const x of [-2.69]) rb(cart, .02, .02, .66, W1, x, .9, z0, .006);
        let z = z0 - .29;
        while (z < z0 + .27) {
          const th = .022 + rn() * .02, bh = .25 + rn() * .05;
          const b = rb(cart, .2, bh, th, SP[k][Math.floor(rn() * SP[k].length)], -2.84, .735 + bh / 2, z + th / 2, .005);
          b.userData.y = b.position.y;
          books3.push(b);
          z += th + .004;
        }
        rb(cart, .24, .13, .4, k === 1 ? 0x33363b : 0x23252a, -2.85, .5, z0 - .08, .02);
        rb(cart, .24, .05 + k * .02, .46, 0xf3efe6, -2.84, .15 + k * .01, z0 + .02, .008);
      }
      rb(cart, .22, .02, .3, 0xe9a7a4, -2.84, 1.045, -.24, .004).rotation.y = .06;   // 躺在最上面的粉紅色論文
      rb(cart, .22, .018, .3, 0x24385e, -2.84, 1.026, -.23, .004).rotation.y = -.05;
      cart.userData.books = books3;
      room.add(hotspot(cart, { label: "學生的論文", stand: [-2.2, -.9], act: cartAct }));
      colliders.push([-3.05, -2.0, -2.62, .2]);

      // 後牆的大白板：紅筆畫的實驗設計，右邊一排磁鐵
      const wb = new T.Group();
      wb.position.set(-2.0, 1.66, -2.58);
      rb(wb, 1.96, 1.2, .04, 0xc9cccd, 0, 0, 0, .015);
      const OW = OFC.white || {};
      const wbTex = tex(1160, 700, (ctx, w, hh) => {
        const g = ctx.createLinearGradient(0, 0, w, hh);
        g.addColorStop(0, "#fbfbf9"); g.addColorStop(1, "#eceeee");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
        ctx.strokeStyle = ctx.fillStyle = "#c8323c"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round";
        const ln = (...p) => { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); };
        const box = (x, y, ww, h2) => ln([x, y], [x + ww + 3, y + 3], [x + ww, y + h2], [x - 2, y + h2 - 2], [x, y]);
        const say = (str, x, y, size = 34) => { ctx.font = `700 ${size}px "LXGW WenKai TC", serif`; ctx.fillText(str, x, y); };
        const wig = (x, y, len) => { ctx.beginPath(); ctx.moveTo(x, y); for (let i = 0; i < len; i += 14) ctx.quadraticCurveTo(x + i + 5, y - 13 + (i % 3) * 5, x + i + 14, y); ctx.stroke(); };
        box(96, 46, 250, 58); say(OW.title || "", 112, 88, 32);
        box(250, 150, 420, 210); ln([390, 150], [392, 360]); ln([530, 150], [528, 360]); ln([110, 256], [670, 254]);
        wig(280, 138, 80); wig(420, 138, 80); wig(560, 138, 70); wig(110, 210, 110); wig(110, 320, 110);
        say("DV：", 250, 452, 44); ctx.lineWidth = 4;
        [...(OW.list || []), "4)"].forEach((str, i) => { const y = 440 + i * 56; say(str, 370, y); if (str === "4)") wig(420, y - 8, 190); });
        for (let i = 0; i < 3; i++) { const y = 110 + i * 150; say(`phase ${i + 1}`, 700, y + 50, 32); box(820, y, 200, 78); wig(846, y + 48, 140); if (i < 2) { ln([920, y + 84], [920, y + 140]); ln([908, y + 126], [920, y + 142], [932, y + 126]); } }
        // 「到此一遊」
        const v = (str, x, y, c) => { ctx.fillStyle = c; ctx.font = `700 22px "LXGW WenKai TC", serif`; [...str].forEach((ch, i) => ctx.fillText(ch, x, y + i * 25)); };
        v("到此一遊", 50, 420, "#2b3a67"); v("到此一遊", 92, 440, "#2f8a5a"); v("到此一遊", 134, 416, "#2f8a5a"); v("到此一遊", 176, 436, "#2b3a67");
      });
      face(wb, 1.9, 1.14, wbTex, 0, 0, .023);
      for (const [x, y, c] of [[.81, .34, 0x2b3f86], [.88, .12, 0xf1c53a], [.83, .1, 0x2f8a5a], [.87, .06, 0xc9462f], [.84, .02, 0x2b3f86], [.8, -.12, 0xc9462f], [.88, -.2, 0x4aa3a0], [.87, -.32, 0x4aa3a0], [.8, -.36, 0x2f8a5a]]) cy(wb, .018, .018, .016, c, x, y, .03, 14).rotation.x = Math.PI / 2;
      rb(wb, .02, .24, .02, 0xc8323c, .925, .38, .034, .005);
      for (const x of [.865, .895]) rb(wb, .02, .24, .02, 0x2b3f86, x, .38, .034, .005);
      rb(wb, .4, .03, .07, 0xb8bcbe, .2, -.62, .04, .01);
      room.add(hotspot(wb, { label: "白板", stand: [-1.9, -1.6], act: () => { const Q = (D.copy.eggs || {}).question; if (Q) egg("question", "白板角落的問題", Q); } }));

      // 書桌上方的兩層層架：獎座、紅蘋果、石盤、照片
      const sh2 = new T.Group();
      sh2.position.set(-.18, 0, -2.49);
      rb(sh2, 1.24, .028, .2, 0xe9dcc4, 0, 2.0, 0, .008);
      rb(sh2, 1.24, .028, .2, W1, 0, 1.5, 0, .008);
      for (const x of [-.48, .5]) for (const y of [1.93, 1.43]) rb(sh2, .02, .11, .15, 0xdedbd2, x, y, -.01, .005);
      for (const x of [-.45, -.33]) {                                                      // 兩座方尖碑形的水晶獎座，橘色底座
        const G = { transparent: true, opacity: .72, roughness: .15 };
        for (const [r1, r2, hh, y, c] of [[.032, .05, .2, 1.648, 0xe3e6e2], [0, .032, .045, 1.77, 0xe3e6e2], [.033, .042, .1, 1.61, 0xe8cfa6]]) cy(sh2, r1, r2, hh, c, x, y, 0, 4, G).rotation.y = Math.PI / 4;
        rb(sh2, .078, .034, .07, 0xdc7f22, x, 1.531, 0, .004);
      }
      put(sh2, new T.SphereGeometry(.05, 18, 14), mat(0xd31f3c), -.2, 1.562, .03);          // 紅球
      cy(sh2, .016, .016, .006, 0x7a5aa8, -.2, 1.611, .03, 14);
      const relief = tex(256, 256, (ctx, w, hh) => {                                       // 灰色的浮雕圓盤
        ctx.fillStyle = "#7d8080"; ctx.fillRect(0, 0, w, hh);
        let k = 9; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
        for (let i = 0; i < 150; i++) { ctx.strokeStyle = i % 2 ? "rgba(40,44,46,.4)" : "rgba(214,218,216,.4)"; ctx.lineWidth = 2 + r() * 3; ctx.strokeRect(r() * w, r() * hh, 6 + r() * 34, 5 + r() * 22); }
        for (const q of [30, 62]) { ctx.strokeStyle = "rgba(40,44,46,.45)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(128, 128, q, 0, Math.PI * 2); ctx.stroke(); }
      });
      cy(sh2, .145, .145, .025, 0x7f8283, 0, 1.682, -.03, 32).rotation.x = Math.PI / 2 - .1;
      const dface = new T.Mesh(new T.CircleGeometry(.14, 32), new T.MeshStandardMaterial({ map: relief, roughness: .8 }));
      dface.position.set(0, 1.684, -.016); dface.rotation.x = -.1; sh2.add(dface);
      rb(sh2, .19, .03, .06, 0xb9d3da, 0, 1.529, -.01, .004, { transparent: true, opacity: .8 });
      for (const [x, y, c, c2, rz] of [[.21, 1.67, 0x4b4644, 0xb8b2aa, -.05], [.33, 1.665, 0xe0a02c, 0x33251f, -.1]]) {   // 小夾子上的卡片
        rb(sh2, .004, .1, .004, 0x8a8f92, x, 1.56, .01, .001);
        rb(sh2, .03, .024, .03, x < .3 ? 0xd8d23c : 0xcfc8a8, x, 1.526, .01, .003);
        const cd = rb(sh2, .096, .135, .004, c, x, y, .012, .001); cd.rotation.z = rz;
        rb(sh2, .046, .06, .003, c2, x, y - .012, .016, .001).rotation.z = rz;
      }
      rb(sh2, .19, .18, .014, 0x2f6b2b, .49, 1.604, -.01, .003).rotation.z = -.03;          // 綠底黃圓的小畫
      for (const [x, y] of [[.5, 1.66], [.462, 1.553]]) cy(sh2, .036, .036, .003, 0xc4d63a, x, y, -.001, 24).rotation.x = Math.PI / 2;
      // 掛杯架：木頭柱子，掛著兩個白色馬克杯
      cy(room, .06, .065, .015, 0xa9713f, -.56, .803, -2.42, 20);
      cy(room, .011, .011, .4, 0xa9713f, -.56, 1.0, -2.42, 10);
      for (const [y, ry] of [[1.16, 0], [1.0, .5]]) rb(room, .17, .012, .012, 0xa9713f, -.56, y, -2.42, .004).rotation.y = ry;
      for (const [x, z] of [[-.625, -2.41], [-.495, -2.41]]) { const mg = cy(room, .036, .032, .08, 0xf7f5ef, x, 1.1, z, 20); mg.rotation.x = Math.PI / 2 - .35; }
      room.add(hotspot(sh2, { label: "層架", stand: [-.1, -1.5], text: "兩座獎座、一顆紅球、一面浮雕圓盤和幾張卡片，都擺在老師的書桌上方。" }));

      // 窗戶右邊的頂天書櫃：上下是奶油色門片，中間開放、塞滿書，邊條是木頭色
      const shelf = new T.Group(), CR = 0xf0eadc, TR = 0xb07a4a;
      shelf.position.set(2.53, 0, -2.42);
      rb(shelf, 1.02, .86, .36, CR, 0, .43, 0, .015);
      rb(shelf, 1.02, .9, .36, CR, 0, 2.33, 0, .015);
      rb(shelf, 1.02, 1.04, .03, 0xe2dac8, 0, 1.38, -.16, .01);
      for (const x of [-.5, .5]) rb(shelf, .025, 1.04, .36, CR, x, 1.38, 0, .006);
      rb(shelf, .025, 1.0, .33, CR, .16, 1.38, 0, .006);
      for (const y of [.875, 1.88]) rb(shelf, 1.04, .03, .38, TR, 0, y, 0, .008);
      rb(shelf, .98, .025, .32, CR, 0, 1.38, 0, .006);
      for (const x of [-.17, .17]) { rb(shelf, .006, .8, .006, 0xcabfa8, x, .43, .182, .002); rb(shelf, .006, .86, .006, 0xcabfa8, x, 2.33, .182, .002); }
      for (const x of [-.22, -.12, .22]) { rb(shelf, .014, .1, .02, TR, x, .7, .19, .005); rb(shelf, .014, .1, .02, TR, x, 2.02, .19, .005); }
      const colors = [0x22324a, 0xf2efe6, 0xad4f36, 0xe2b13c, 0x5d7d60, 0x2f5fa0, 0xe9e4d8, 0x1f2126, 0xc9462f, 0x8fb0b8];
      let seed = 5;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      shelf.userData.books = [];
      for (const [y, x0, x1] of [[.89, -.48, .14], [.89, .18, .48], [1.395, -.48, .14], [1.395, .18, .48]]) {
        let x = x0 + .01;
        while (x < x1 - .05) {
          const bw = .026 + rnd() * .03, bh = .27 + rnd() * .13;
          const book = rb(shelf, bw, bh, .22, colors[Math.floor(rnd() * colors.length)], x + bw / 2, y + .01 + bh / 2, .02, .006);
          book.userData.y = book.position.y;
          shelf.userData.books.push(book);
          if (rnd() > .92) { book.rotation.z = .16; x += .03; }
          x += bw + .004;
        }
      }
      room.add(hotspot(shelf, { label: "書架", stand: [2.3, -1.7], act: booksAct }));
      colliders.push([2.0, -2.7, 3.05, -2.22]);
      // 老師的黑色網背辦公椅，有頭枕
      const office = new T.Group();
      officeChair = office;
      office.position.set(.75, 0, -1.3);
      office.rotation.y = Math.PI - .2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const leg = rb(office, .36, .045, .06, 0x3a3842, Math.cos(a) * .17, .07, Math.sin(a) * .17, .02);
        leg.rotation.y = -a;
        put(office, new T.SphereGeometry(.045, 10, 8), mat(0x16151a), Math.cos(a) * .34, .045, Math.sin(a) * .34);
      }
      cy(office, .035, .035, .34, COL.steel, 0, .26, 0, 16);
      rb(office, .56, .1, .52, COL.black, 0, .48, 0, .05);
      const back = new T.Group();
      back.position.set(0, .92, -.27);
      back.rotation.x = .1;
      office.add(back);
      rb(back, .5, .66, .025, 0x55555c, 0, 0, 0, .01);                                    // 網布
      for (const x of [-.25, .25]) rb(back, .035, .7, .05, COL.black, x, 0, 0, .015);
      for (const y of [-.34, .34]) rb(back, .53, .04, .05, COL.black, 0, y, 0, .015);
      chairRest = new T.Group();                                                           // 頭枕（老師坐下時收起來，不然會穿進頭裡）
      back.add(chairRest);
      rb(chairRest, .04, .2, .03, COL.black, 0, .43, -.03, .01);
      rb(chairRest, .32, .13, .06, COL.black, 0, .54, -.02, .03);
      for (const x of [-.3, .3]) { rb(office, .035, .18, .035, 0x3a3842, x, .6, 0, .01); rb(office, .07, .04, .3, COL.black, x, .7, 0, .015); }
      room.add(office);
      colliders.push({ cx: .75, cz: -1.3, r: .36 });
      // 來談的人坐的鐵椅：米白色、可以折起來，常坐的那張綁了椅墊
      const folding = (x, z, ry, cushion) => {
        const c = new T.Group();
        c.position.set(x, 0, z);
        c.rotation.y = ry;
        const M = 0xdad6cc, D2 = 0xb9b4a8;
        for (const xx of [-.2, .2]) {
          const f = rb(c, .028, .98, .028, M, xx, .46, .0, .01); f.rotation.x = -.34;
          const r = rb(c, .028, .56, .028, D2, xx * .92, .25, -.02, .01); r.rotation.x = .52;
        }
        rb(c, .4, .024, .026, D2, 0, .07, .17, .008);
        rb(c, .4, .03, .38, M, 0, .47, .03, .012);
        const b = rb(c, .43, .2, .026, M, 0, .84, -.19, .012); b.rotation.x = -.2;
        if (cushion) rb(c, .4, .05, .38, 0xe6d8ba, 0, .51, .03, .022);
        else for (let i = 0; i < 12; i++) cy(c, .012, .012, .004, D2, -.12 + (i % 4) * .08, .487, -.06 + Math.floor(i / 4) * .08, 8);
        return c;
      };
      const steel = folding(2.42, -1.05, -Math.PI / 2, true);
      room.add(folding(2.3, .12, -Math.PI / 2 - .5, false));
      colliders.push({ cx: 2.3, cz: .12, r: .3 });
      room.add(hotspot(steel, { label: "鐵椅", stand: [1.45, -.55], text: "這張可以收起來的鐵椅。很多人都在這裡坐過、哭過。",
        meet: () => { const M = (D.copy.eggs || {}).meeting; if (M && msgOf(M.name)) egg("meeting", "開完會", `「${M.text}」— ${M.name}`); } }));
      colliders.push({ cx: 2.38, cz: -1.1, r: .34 });
      // 衛生紙（衛生紙補給站）
      const tissue = new T.Group();
      tissue.position.set(1.66, .8, -.8);
      tissue.rotation.y = 1.2;
      rb(tissue, .28, .08, .15, COL.white, 0, .04, 0, .025);
      rb(tissue, .24, .012, .12, 0xf2dc3a, 0, .082, 0, .005);
      rb(tissue, .05, .014, .05, 0x3a7a3e, -.07, .086, .01, .004);
      const sheet = rb(tissue, .09, .09, .005, 0xffffff, 0, .14, 0, .002);
      sheet.rotation.z = .2;
      room.add(hotspot(tissue, { label: "衛生紙", stand: [1.45, -1.3], act: tissueAct }));
      // 盆栽
      const pot = new T.Group();
      pot.position.set(2.55, 0, 1.95);
      cy(pot, .2, .16, .36, COL.clay, 0, .18, 0);
      for (let i = 0; i < 7; i++) {
        const leaf = put(pot, new T.SphereGeometry(.16, 12, 8), mat(COL.sageD), Math.cos(i) * .14, .55 + (i % 3) * .12, Math.sin(i) * .14);
        leaf.scale.set(.5, 1.3, .35);
        leaf.rotation.set(Math.sin(i) * .6, i, Math.cos(i) * .6);
      }
      room.add(hotspot(pot, { label: "盆栽", stand: [2.0, 1.4], act: plantAct }));
      colliders.push({ cx: 2.55, cz: 1.95, r: .3 });
      // 門外：一小段走廊、813 的信箱、一棵小桃樹。來談的人越多，桃樹開得越滿，房間裡的盆栽也越多
      rb(room, 2.0, .5, 3.3, COL.plinth, -4.3, -.32, 2.45, .12);
      rb(room, 2.1, .08, 3.42, COL.plinth2, -4.3, -.6, 2.45, .04);
      const hall = tex(256, 256, (ctx, w, hh) => {
        ctx.fillStyle = "#d9d4ca"; ctx.fillRect(0, 0, w, hh);
        ctx.strokeStyle = "#c4beb2"; ctx.lineWidth = 3;
        for (let k = 0; k <= w; k += 64) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, hh); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(w, k); ctx.stroke(); }
      });
      hall.wrapS = hall.wrapT = T.RepeatWrapping;
      hall.repeat.set(2, 3);
      put(room, rboxGeo(1.92, .12, 3.2, .03), new T.MeshStandardMaterial({ map: hall, roughness: .8 }), -4.3, -.06, 2.45, false).receiveShadow = true;
      const mbox = new T.Group();
      mbox.position.set(-3.72, 0, 3.45);
      cy(mbox, .035, .035, .72, 0x5a4636, 0, .36, 0, 10);
      rb(mbox, .48, .05, .36, COL.woodD, 0, .72, 0, .02);
      rb(mbox, .48, .09, .03, COL.wood, 0, .78, .17, .01);
      rb(mbox, .48, .3, .03, COL.wood, 0, .87, -.17, .01);
      rb(mbox, .03, .2, .36, COL.wood, -.24, .82, 0, .01);
      rb(mbox, .03, .2, .36, COL.wood, .24, .82, 0, .01);
      const plate = tex(256, 96, (ctx, w, hh) => {
        ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "#22324a"; ctx.font = `700 46px "Noto Sans TC", sans-serif`; ctx.textAlign = "center"; ctx.fillText("813 信箱", w / 2, 64);
      });
      face(mbox, .34, .13, plate, 0, .93, -.153);
      const pile = new T.Group();
      mbox.add(pile);
      mbox.userData.pile = pile;
      room.add(hotspot(mbox, { label: "門外的信箱", stand: [-2.6, 2.2], act: () => mailAct() }));
      mailG = mbox;
      const peach = new T.Group();
      peach.position.set(-4.62, 0, 2.95);
      cy(peach, .3, .26, .3, COL.clay, 0, .15, 0);
      const tree = new T.Group();
      tree.position.y = .3;
      peach.add(tree);
      cy(tree, .045, .07, 1.0, 0x7a5236, 0, .5, 0, 8);
      for (const [rz, rx, len] of [[.6, .1, .45], [-.55, -.2, .4], [.1, .7, .35]]) {
        const br = cy(tree, .022, .03, len, 0x7a5236, 0, .8 + len / 2 * .6, 0, 6);
        br.rotation.set(rx, 0, rz);
      }
      const crown = [[0, 1.2, 0, .36], [.26, 1.05, .08, .26], [-.24, 1.08, -.06, .27], [.04, 1.0, -.25, .24]];
      for (const [x, y, z, r] of crown) put(tree, new T.SphereGeometry(r, 14, 10), mat(0x7fa86b), x, y, z);
      const bloom = new T.Group();
      tree.add(bloom);
      peach.userData = { tree, bloom, crown };
      room.add(hotspot(peach, { label: "門外的桃樹", stand: [-2.6, 2.2], act: () => treeAct() }));
      peachG = peach;
      // 門與門牌
      const doorPivot = new T.Group();
      doorG = doorPivot;
      doorPivot.position.set(-3.04, 0, 2.075);
      const door = new T.Group();
      door.position.set(0, 0, -.475);
      doorPivot.add(door);
      rb(door, .06, 2.1, .95, 0xf7f5f0, 0, 1.05, 0, .02);
      cy(door, .03, .03, .06, 0xb4b7ba, .05, 1.0, -.38, 16).rotation.z = Math.PI / 2;
      rb(door, .02, .022, .13, 0xb4b7ba, .085, 1.0, -.33, .008);
      // 門牌：橢圓的 0813，下面是名牌
      const plateTex = tex(300, 380, (ctx, w, hh) => {
        ctx.clearRect(0, 0, w, hh);
        ctx.fillStyle = "#dfe5e8"; ctx.beginPath(); ctx.ellipse(150, 62, 88, 46, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#4b5157"; ctx.font = `700 58px "Bricolage Grotesque", sans-serif`; ctx.textAlign = "center"; ctx.fillText("0813", 150, 82);
        ctx.fillStyle = "#33373b"; ctx.fillRect(30, 134, 240, 236);
        ctx.fillStyle = "#f4f6f3"; ctx.fillRect(38, 142, 224, 220);
        ctx.fillStyle = "#3f7a5a"; ctx.font = `700 38px "Noto Sans TC", sans-serif`; ctx.fillText("傳播學院", 150, 192); ctx.fillText("陳 宜 秀", 150, 242);
        ctx.fillStyle = "#c8323c"; ctx.fillRect(196, 262, 56, 34); ctx.fillStyle = "#c9cfcc"; ctx.fillRect(48, 268, 136, 10); ctx.fillRect(48, 286, 110, 10);
      });
      face(door, .4, .5, plateTex, .034, 1.55, 0, Math.PI / 2).material.transparent = true;
      for (const [w2, h2, y, z] of [[.05, 2.2, 1.1, .5], [.05, 2.2, 1.1, -.5]]) rb(room, .16, h2, w2, 0x8f9294, -3.06, y, 1.6 + z, .01);
      rb(room, .16, .06, 1.05, 0x8f9294, -3.06, 2.18, 1.6, .01);
      room.add(hotspot(doorPivot, { label: "門", stand: [-2.3, 1.2], act: doorAct }));
      // 窗戶照進來的光斑
      const patch = tex(256, 256, (ctx, w, hh) => {
        const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
        g.addColorStop(0, "rgba(255,236,190,.55)"); g.addColorStop(1, "rgba(255,236,190,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
      });
      const sun = new T.Mesh(new T.PlaneGeometry(2.4, 1.6), new T.MeshBasicMaterial({ map: patch, transparent: true, depthWrite: false, toneMapped: false }));
      sun.rotation.x = -Math.PI / 2;
      sun.rotation.z = .35;
      sun.position.set(1.0, .015, -.9);
      room.add(sun);
    }

    /* ---------- 政大正門：紅褐色石碑（校徽＋金色直書「國立政治大學」）與紅磚警衛亭 ---------- */
    function vText(chars, color, w = 96, hh = 768) {
      return tex(w, hh, (ctx) => {
        ctx.clearRect(0, 0, w, hh);
        ctx.fillStyle = color;
        ctx.font = `900 ${Math.floor(hh / chars.length * .78)}px "Noto Serif TC", "Noto Sans TC", serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        [...chars].forEach((ch, i) => ctx.fillText(ch, w / 2, (i + .5) * (hh / chars.length)));
      });
    }
    function buildGate(parent, x, z, s = 1) {
      const g = new T.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(s);
      parent.add(g);
      // 石碑
      const ob = new T.Group();
      ob.position.set(0, 0, 0);
      g.add(ob);
      rb(ob, 1.9, 1.2, 1.5, 0x642323, 0, .6, 0, .08);
      const shaft = put(ob, new T.CylinderGeometry(.42, .62, 7.4, 4, 1), mat(0x7b2d2d), 0, 4.8, 0);
      shaft.rotation.y = Math.PI / 4;
      const emblem = new T.Mesh(new T.CircleGeometry(.3, 32), new T.MeshBasicMaterial({ toneMapped: false, map: tex(128, 128, (ctx) => {
        ctx.fillStyle = "#fbfaf6"; ctx.beginPath(); ctx.arc(64, 64, 62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1f4f9a"; ctx.beginPath(); ctx.arc(64, 64, 54, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fbfaf6";
        for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16, 13, 0, Math.PI * 2); ctx.fill(); }
      }) }));
      emblem.position.set(0, 7.1, .41);
      ob.add(emblem);
      const gold = new T.Mesh(new T.PlaneGeometry(.42, 3.4), new T.MeshBasicMaterial({ map: vText("國立政治大學", "#e8c35a"), transparent: true, toneMapped: false }));
      gold.position.set(0, 4.6, .43);
      ob.add(gold);
      // 警衛亭
      const brick = tex(256, 128, (ctx, w, hh) => {
        ctx.fillStyle = "#c35a3e"; ctx.fillRect(0, 0, w, hh);
        ctx.strokeStyle = "rgba(90,30,20,.45)"; ctx.lineWidth = 2;
        for (let y = 0; y < hh; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); for (let xx = (y / 12) % 2 ? 0 : 12; xx < w; xx += 24) { ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx, y + 12); ctx.stroke(); } }
        ctx.fillStyle = "#3f4954"; for (const xx of [20, 70, 160, 210]) ctx.fillRect(xx, 30, 28, 30);
      });
      put(g, new T.BoxGeometry(5, 2.2, 3.2), new T.MeshStandardMaterial({ map: brick, roughness: .85 }), 6.6, 1.1, .2);
      rb(g, 6.8, .45, 4.6, 0xa9a59d, 6.6, 2.42, .2, .1);
      return { g, ob };
    }

    /* 07:00 的校園：馬路、正門、研究大樓（8 樓有一扇亮著的 813），老師開車進來 */
    let campus = null, car = null;
    const CAMPUS_X = 200;
    function buildCampus() {
      const g = new T.Group();
      g.position.set(CAMPUS_X, 0, 0);
      scene.add(g);
      rb(g, 70, .3, 60, 0x9cc28a, 0, -.15, -8, .1);
      rb(g, 70, .32, 3, 0xe9e2d3, 0, -.13, 8, .05);
      rb(g, 70, .36, .3, 0xd0392b, 0, -.1, 9.6, .05);
      rb(g, 70, .3, 8, 0x6b6b72, 0, -.14, 13.8, .05);
      // 馬路對面：人行道和草地，鏡頭拉遠時底下才不會空
      rb(g, 70, .32, 2.4, 0xe9e2d3, 0, -.13, 19, .05);
      rb(g, 160, .3, 90, 0x8fb97c, 0, -.16, 65, .1);
      // 人行道外側一排矮樹叢、幾盞路燈：前景有層次，又矮到不會擋住車子
      for (let x = -30; x < 32; x += 7.5) {
        rb(g, 5.6, .55, .9, 0x5f9a4f, x, .27, 21.2, .2);
        put(g, new T.SphereGeometry(.5, 10, 8), mat(0x6fae5c), x - 1.6, .55, 21.2);
        put(g, new T.SphereGeometry(.42, 10, 8), mat(0x6fae5c), x + 1.4, .52, 21.1);
      }
      for (const x of [-18, -3, 12, 27]) {
        cy(g, .06, .07, 3.2, 0x3f4954, x, 1.6, 19.9, 8);
        rb(g, .5, .12, .22, 0x3f4954, x + .2, 3.2, 19.9, .04);
        rb(g, .3, .05, .16, 0xffe9a8, x + .3, 3.13, 19.9, .02);
      }
      for (let i = -30; i < 30; i += 4) rb(g, 2, .02, .18, 0xf3efe6, i, .02, 13.8, .01);
      rb(g, 3, .31, 6, 0x6b6b72, 5.8, -.13, 6.2, .05);   // 進校門的車道
      // 研究大樓：九層白色外牆、直式招牌，8 樓那扇窗就是 813
      const facade = tex(1024, 96, (ctx, w, hh) => {
        ctx.fillStyle = "#f4f2ed"; ctx.fillRect(0, 0, w, hh);
        ctx.strokeStyle = "#dcd8d0"; ctx.lineWidth = 1;
        for (let xx = 0; xx < w; xx += 12) { ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, hh); ctx.stroke(); }
        for (let i = 0; i < 8; i++) {
          const xx = 40 + i * 124;
          ctx.fillStyle = i % 3 === 1 ? "#d7a27e" : "#3f4954";
          ctx.fillRect(xx, 22, i % 3 === 1 ? 70 : 54, 52);
          ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(xx + 4, 26, 8, 44);
        }
      });
      const plain = mat(0xf4f2ed);
      const tower = [];
      for (let i = 0; i < 9; i++) {
        const mats = [plain, plain, plain, plain, new T.MeshStandardMaterial({ map: facade, roughness: .8 }), plain];
        tower.push(put(g, new T.BoxGeometry(12, 1.06, 6), mats, -2, .53 + i * 1.08, -7, false));
      }
      rb(g, 12.4, .22, 6.4, 0xc9c4ba, -2, 9.8, -7, .06);
      rb(g, 7, 1.4, 4.2, 0xece9e2, -1.4, 10.6, -7.4, .1);
      const sign = new T.Mesh(new T.PlaneGeometry(.9, 3.8), new T.MeshBasicMaterial({ map: vText("研究大樓", "#33363c", 128, 512), transparent: true, toneMapped: false }));
      sign.position.set(4.02, 7.4, -5.2);
      sign.rotation.y = Math.PI / 2;
      g.add(sign);
      rb(g, 3, 9, 5, 0xddd2c2, 5.5, 4.5, -8.4, .1);
      // 813 那扇窗：暖黃色、會亮
      // 外牆貼圖：每層 12 單位寬對應 1024px，窗戶在 x=40+124i、y=22~74px；813 是 8 樓左邊數來第 4 扇
      const W813 = { x: -8 + (412 + 27) * 12 / 1024, y: .53 + 7 * 1.08 + .53 - (48 / 96) * 1.06, w: 54 * 12 / 1024, h: 52 / 96 * 1.06 };
      const wins = new T.Group(), winMat = new T.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false }), list = [];
      for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) {
        const wide = c % 3 === 1 ? 70 : 54;
        const m = new T.Mesh(new T.PlaneGeometry(wide * 12 / 1024, 52 / 96 * 1.06), winMat);
        m.position.set(-8 + (40 + c * 124 + wide / 2) * 12 / 1024, 1.06 + r * 1.08 - (48 / 96) * 1.06, -3.97);
        wins.add(m);
        if (r === 7 && c === 3) { m.material = new T.MeshBasicMaterial({ color: 0xfff0b4, toneMapped: false }); wins.userData.lamp = m; } else list.push(m);
      }
      wins.visible = false;
      g.add(wins);
      g.userData.wins = { group: wins, list, lamp: wins.userData.lamp };
      g.userData.tower = tower;
      g.userData.w813 = W813;
      g.userData.gate = buildGate(g, 2.6, 2.2, 1).g;
      // 樹
      for (const [x, z, s] of [[-7, 1.5, 1.5], [-3.5, 2.5, 1.2], [13.5, 0, 1.4], [-9.5, -2, 1.3], [16, 4, 1.1], [-13, 4, 1.2]]) {
        const tr = new T.Group();
        tr.position.set(x, 0, z);
        cy(tr, .18 * s, .22 * s, 1.6 * s, 0x8a5a2b, 0, .8 * s, 0, 10);
        put(tr, new T.SphereGeometry(1.1 * s, 14, 10), mat(0x5f9a4f), 0, 2.1 * s, 0);
        put(tr, new T.SphereGeometry(.8 * s, 14, 10), mat(0x4f8a45), .6 * s, 2.6 * s, .2 * s);
        g.add(tr);
      }
      // 老師的車
      car = new T.Group();
      rb(car, 1.9, .45, .95, 0xf4f1ea, 0, .42, 0, .14);
      rb(car, 1.05, .42, .86, 0x9fb7d9, -.1, .82, 0, .14);
      rb(car, .2, .1, .2, 0xffe08a, .93, .45, .3, .04);
      rb(car, .2, .1, .2, 0xffe08a, .93, .45, -.3, .04);
      for (const [x, z] of [[.6, .48], [-.6, .48], [.6, -.48], [-.6, -.48]]) {
        const w = cy(car, .2, .2, .16, 0x26242b, x, .2, z, 16);
        w.rotation.x = Math.PI / 2;
      }
      g.add(car);
      // 綿綿細雨：一條一條斜斜的短線
      const N = 900;
      const rainGeo = new T.BufferGeometry();
      rainGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(N * 6), 3));
      const rain = new T.LineSegments(rainGeo, new T.LineBasicMaterial({ color: 0xe6ecf2, transparent: true, opacity: .6, depthWrite: false, fog: false }));
      rain.frustumCulled = false;
      rain.userData.drops = Array.from({ length: N }, () => ({ x: -34 + Math.random() * 68, y: Math.random() * 18, z: -12 + Math.random() * 44, v: 9 + Math.random() * 5 }));
      g.add(rain);
      g.userData.rain = rain;
      g.visible = false;
      return g;
    }
    function updateRain(dt) {
      const r = campus && campus.userData.rain;
      if (!r || !r.visible || !campus.visible) return;
      const a = r.geometry.attributes.position.array, drops = r.userData.drops;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y -= d.v * dt; d.x += 1.4 * dt;
        if (d.y < 0) { d.y = 14 + Math.random() * 4; d.x = -34 + Math.random() * 68; }
        const j = i * 6;
        a[j] = d.x; a[j + 1] = d.y; a[j + 2] = d.z;
        a[j + 3] = d.x - .08; a[j + 4] = d.y + .6; a[j + 5] = d.z;
      }
      r.geometry.attributes.position.needsUpdate = true;
    }
    /* 天氣：1 是細雨、天色矇矓，0 是晴朗 */
    let tmpColor = null;
    function applyWeather(w) {
      tmpColor = tmpColor || new T.Color();
      const r = campus && campus.userData.rain;
      if (r) { r.visible = w > .02; r.material.opacity = .65 * w; }
      keyLight.intensity = 1.15 - .8 * w;
      keyLight.color.setHex(0xffe9c8).lerp(tmpColor.setHex(0xa9b5c3), w);
      hemiLight.intensity = .78 - .18 * w;
      hemiLight.color.setHex(0xfff8ec).lerp(tmpColor.setHex(0xc2cad3), w);
      const d = gate.d || 60;
      if (w > .01) { scene.fog.near = d * (.35 + (1 - w) * 2.5); scene.fog.far = d * (1.6 + (1 - w) * 4); }
      else { scene.fog.near = 1e4; scene.fog.far = 1e5; }
      $("day").style.setProperty("--wx", w.toFixed(3));
    }

    function honk(e) {
      Sfx.play("honk");
      const tag = h("span", { class: "day-honk" }, "叭叭！");
      tag.style.left = `${e.clientX}px`; tag.style.top = `${e.clientY}px`;
      $("day").append(tag);
      gsap.fromTo(tag, { y: 0, autoAlpha: 1, scale: .6 }, { y: -50, scale: 1.2, autoAlpha: 0, duration: .9, ease: "power2.out", onComplete: () => tag.remove() });
      gsap.fromTo(car.scale, { x: 1.15, y: .85, z: 1.15 }, { x: 1, y: 1, z: 1, duration: .5, ease: "elastic.out(1.2, .4)" });
    }
    /* ---------- 房間裡的東西，點了都有反應 ---------- */
    let clockHits = 0;
    function clockAct(g) {
      clockHits += 1;
      gsap.fromTo(g.rotation, { z: 0 }, { z: -Math.PI * 2, duration: .6, ease: "power2.inOut" });
      if (clockHits >= 3) {
        clockHits = 0;
        setClock(5, 0);
        egg("clock", "清晨 5 點", "老師通常清晨 5 點就起床，7 點就開車到學校了。");
        setTimeout(() => setClock(mode === "meeting" ? 18 : 9, 0), 3500);
      } else note(`<b>時鐘</b>${clockHits === 1 ? "再點兩下試試看。" : "再一下。"}`, 1600);
    }
    function tissueAct(g) {
      for (let i = 0; i < 4; i++) {
        const s = rb(g, .09, .09, .004, 0xffffff, 0, .14, 0, .002);
        gsap.timeline({ onComplete: () => g.remove(s) })
          .to(s.position, { x: (Math.random() - .5) * .8, y: .8 + Math.random() * .4, z: (Math.random() - .5) * .6, duration: .5, ease: "power2.out" })
          .to(s.rotation, { x: Math.random() * 6, z: Math.random() * 6, duration: 1.4 }, 0)
          .to(s.position, { y: -.7, duration: .9, ease: "power1.in" });
      }
      const a = (D.copy.achievements || []).find((x) => x.title === "衛生紙補給站" && msgOf(x.name));
      if (a) egg("tissue", "隱藏成就：衛生紙補給站", `「${a.text}」— ${a.name}`);
    }
    function booksAct(g) {
      const books = g.userData.books || [];
      books.forEach((b, i) => { if (Math.random() < .45) gsap.fromTo(b.position, { y: b.userData.y }, { y: b.userData.y + .12 + Math.random() * .1, duration: .18, yoyo: true, repeat: 1, delay: i * .004, ease: "power2.out" }); });
      const R = D.copy.readings || {};
      const list = (R.items || []).filter((x) => x && x.title);
      const html = list.length
        ? `<ol class="note-list">${list.map((x) => `<li><b>${x.title}</b>${x.author ? `・${x.author}` : ""}${x.note ? `<small>${x.note}</small>` : ""}</li>`).join("")}</ol>`
        : "書架上那一排，是 321 每週要讀的書。書單還在整理，之後會放上來。";
      egg("books", R.title || "321 必讀書單", html, 9000);
    }
    function cartAct(g) {
      g.userData.books.forEach((b, i) => { if (Math.random() < .5) gsap.fromTo(b.position, { y: b.userData.y }, { y: b.userData.y + .08 + Math.random() * .08, duration: .18, yoyo: true, repeat: 1, delay: i * .005, ease: "power2.out" }); });
      note("<b>學生的論文</b>學生的碩士論文，就排在玻璃白板下面。");
    }
    function plantAct(g) {
      g.children.forEach((c, i) => { if (i > 0) gsap.fromTo(c.rotation, { z: c.rotation.z }, { z: c.rotation.z + .5, duration: .15, yoyo: true, repeat: 3, delay: i * .02 }); });
    }
    function doorAct(g) {
      gsap.timeline().to(g.rotation, { y: -1.3, duration: .4, ease: "power2.out" }).to(g.rotation, { y: 0, duration: .5, delay: .6, ease: "bounce.out" });
    }
    function cupsAct(g) {
      for (const s of g.userData.steam || []) gsap.fromTo(s.m.scale, { x: 3, y: 3, z: 3 }, { x: 1, y: 1, z: 1, duration: 1 });
      const p = (D.copy.places || []).find((x) => /813/.test(x.place) && msgOf(x.name));
      note(p ? `<b>813 的茶</b>「${p.text}」— ${p.name}` : "<b>茶與咖啡</b>先泡一杯放著。16:30 再好好喝。", 4200);
    }
    let typed = "";
    function typedDigit(k) {
      typed = (typed + k).slice(-3);
      const P = (D.copy.eggs || {}).password;
      if (typed === "813" && P && msgOf(P.name)) egg("password", "研究室的密碼", `「${P.text}」— ${P.name}`);
    }

    /* ---------- 07:00 學校門口：老師開車穿過正門，停好車 ---------- */
    let gateTL = null, parked = false;
    function gateStart() {
      if (!campus) campus = buildCampus();
      campus.visible = true;
      room.visible = false;
      parked = false;
      hint("點車子，按一下喇叭");
      const C = (x, y, z) => v3().set(CAMPUS_X + x, y, z);
      car.position.set(-21, 0, 13.8);
      car.rotation.y = 0;
      const f = Math.max(1, Math.min(2, 1.45 / camera.aspect));
      // 直式手機：鏡頭往上抬一點，馬路落在畫面下方三分之一，不會留一大片空草地
      const camPos = C(-7, 6, 14 + 36 * f), look = C(-1, 3.6 + (f - 1) * 3.2, 0);
      camera.position.copy(camPos);
      chase = () => { camera.position.copy(camPos); camera.lookAt(look); };
      gate.cam = camPos; gate.look = look; gate.d = camPos.distanceTo(look);
      // 出門時綿綿細雨、天色矇矓；離學校越近，天越晴
      const sky = { w: reducedMotion() ? 0 : 1 };
      applyWeather(sky.w);
      gateTL = gsap.timeline({ paused: !started, onComplete: () => { parked = true; later(.1, () => punch("gate", { reveal: () => { ready(); autoNext(1200); } })); } })
        .call(() => { if (sky.w > 0) Sfx.play("rain"); }, null, 0)
        .to(sky, { w: 0, duration: 2.8, ease: "sine.inOut", onUpdate: () => applyWeather(sky.w) }, .5)
        .to(car.position, { x: 5.8, duration: 2.8, ease: "power1.inOut" }, .2)
        .to(camPos, { x: CAMPUS_X - 1, duration: 3.1, ease: "sine.inOut" }, .2)
        .to(look, { x: CAMPUS_X + 1.5, duration: 3.1, ease: "sine.inOut" }, .2)
        .to(car.rotation, { y: Math.PI / 2, duration: .4, ease: "power1.inOut" }, 2.9)
        .to(car.position, { z: 3.2, duration: .8, ease: "power1.in" }, 3.1)
        .to(car.position, { x: 1.5, z: -2.6, duration: .7, ease: "power1.out" }, 3.9)
        .to(car.rotation, { y: Math.PI * .75, duration: .7 }, 3.9);
    }
    const gate = { cam: null, look: null };
    function gateClick(e) {
      raycaster.setFromCamera(ndc(e), camera);
      if (raycaster.intersectObject(car, true).length) { honk(e); return true; }
      if (raycaster.intersectObject(campus.userData.gate, true).length) {
        gsap.fromTo(campus.userData.gate.scale, { y: .92 }, { y: 1, duration: .6, ease: "elastic.out(1.2, .4)" });
        note("<b>政大正門</b>紅褐色的石碑上，金色直書「國立政治大學」。", 3000);
        return true;
      }
      return false;
    }
    /* 一架紙飛機從遠方飛過來，繞到研究大樓前面，飛向 8 樓的 813；鏡頭跟在後面，溶接到房間裡繼續飛 */
    let trail = null;
    function toDesk() {
      if (busy) return;
      busy = true;
      if (gateTL) { gateTL.kill(); gateTL = null; }
      clearDesk();
      clearPunch();
      if (reducedMotion()) { go(current + 1, { from: "gate" }); return; }
      const C = (x, y, z) => v3().set(CAMPUS_X + x, y, z), w8 = campus.userData.w813;
      const cam0 = camera.position.clone(), look0 = gate.look.clone();
      const n = Math.min(1, camera.aspect / 1.5), X = (a, b) => b + (a - b) * n;   // 直式手機：往中間收，才看得到
      const curve = new T.CatmullRomCurve3([C(X(-27, -12), 19, -52), C(X(-19, -10), 15.4, -16), C(X(-12, -7), 12.4, 6), C(X(-4.5, -3.5), 9.8, 12), C(w8.x + .2, w8.y + .5, 6), C(w8.x, w8.y, -3.6)], false, "centripetal");
      // 飛過的地方留下一串小點
      if (!trail) {
        trail = new T.InstancedMesh(new T.SphereGeometry(.13, 8, 6), new T.MeshBasicMaterial({ color: 0xad4f36, toneMapped: false }), 30);
        trail.frustumCulled = false;
        scene.add(trail);
      }
      const m4 = new T.Matrix4();
      for (let i = 0; i < 30; i++) { const p = curve.getPointAt(i / 40), z = 1.7 - i / 30; trail.setMatrixAt(i, m4.makeScale(z, z, z).setPosition(p)); }
      trail.instanceMatrix.needsUpdate = true;
      trail.count = 0;
      trail.visible = true;
      planeMesh.visible = true;
      Sfx.play("whoosh");
      const o = { u: 0 }, sm = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
      const lk = v3(), bk = v3(), win = C(w8.x, w8.y, -4);
      chase = () => {
        const u = o.u, p = curve.getPointAt(u), a = curve.getPointAt(Math.min(1, u + .02));
        planeMesh.position.copy(p);
        if (u < .975) planeMesh.lookAt(a);
        planeMesh.rotateZ(1.05 * (1 - sm(u * 1.25)) + Math.sin(u * 15) * .22 * (1 - u));   // 遠的時候側身，看得到整片機翼
        planeMesh.scale.setScalar(11 + (.5 - 11) * sm(u * 1.12));
        trail.count = Math.max(0, Math.min(30, Math.floor(u * 40) - 2));
        trail.visible = u < .72;
        // 前半段鏡頭留在原地、大樓一直在畫面裡，只跟著飛機微微轉頭；後半段才跟在飛機後面飛向窗戶
        const k = sm((u - .42) / .58), w = sm((u - .3) / .55);
        if (u < .975) bk.copy(p).sub(a).normalize();
        camera.position.lerpVectors(cam0, lk.copy(p).addScaledVector(bk, 7 - 5.1 * k).add(v3().set(0, .8 - .6 * k, 0)), k);
        lk.copy(look0).lerp(win, w).lerp(p, .34 * sm(u / .3) * (1 - w) + w * Math.max(k, .25));
        camera.lookAt(lk);
      };
      q(gsap.to(o, { u: 1, duration: 4, ease: "sine.inOut", onComplete: () => { dissolve(.8); trail.visible = false; go(current + 1, { from: "gate" }); } }));
    }

    /* ---------- 09:00 書桌：老師坐下來，打開電腦 ---------- */
    let deskTL = null, camTween = null, deskQ = [];
    const q = (tw) => { deskQ.push(tw); return tw; };
    const later = (sec, fn) => q(gsap.delayedCall(sec, fn));
    function clearDesk() {
      if (deskTL) { deskTL.kill(); deskTL = null; }
      if (camTween) { camTween.kill(); camTween = null; }
      deskQ.forEach((t) => t.kill());
      deskQ = [];
      intro = null;
      me.target = null; me.arrive = null;
      document.querySelectorAll(".cal-pop").forEach((x) => x.remove());
    }
    /* 溶接：把現在這一格留在最上面慢慢淡掉，底下已經是新鏡頭 */
    function dissolve(dur = .6) {
      if (!renderer || reducedMotion()) return;
      const src = renderer.domElement, keep = document.createElement("canvas");
      renderer.render(scene, camera);
      keep.width = Math.round(src.width * .7); keep.height = Math.round(src.height * .7);   // 只留不到一秒，不用原尺寸
      keep.getContext("2d").drawImage(src, 0, 0, keep.width, keep.height);
      keep.className = "still";
      $("day-3d").append(keep);
      gsap.to(keep, { opacity: 0, duration: dur, ease: "power1.inOut", onComplete: () => keep.remove() });
    }
    function isoPos() {
      const az = cam.az, pol = cam.pol;
      return v3().set(cam.tx + cam.dist * Math.sin(pol) * Math.sin(az), cam.ty + cam.dist * Math.cos(pol), cam.tz + cam.dist * Math.sin(pol) * Math.cos(az));
    }
    /* 換鏡頭：從現在的位置滑到某個位置、看著某個點 */
    function moveCam(toPos, toLook, dur, done) {
      const from = camera.position.clone();
      const look = camera.getWorldDirection(v3()).multiplyScalar(4).add(camera.position);
      const o = { k: 0 };
      chase = () => {
        const k = o.k * o.k * (3 - 2 * o.k);
        camera.position.lerpVectors(from, toPos, k);
        camera.lookAt(look.clone().lerp(toLook, k));
      };
      if (camTween) camTween.kill();
      camTween = gsap.to(o, { k: 1, duration: dur, ease: "none", onComplete: () => { camTween = null; if (done) done(); } });
      return camTween;
    }
    function deskStart() {
      if (campus) campus.visible = false;
      room.visible = true;
      fig.root.visible = false;
      lights("morning");
      setClock(9, 0);
      officeChair.rotation.y = Math.PI;
      cam.ty = .6;
      stack.userData.ring.visible = false;
      laptopReal.lid.rotation.x = LID_CLOSED;
      laptopReal.screen.material.opacity = 0;
      doorG.rotation.y = 0;
      Object.assign(me, { x: -2.45, z: 1.6, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI / 2, target: null, arrive: null, air: false, sit: false });
      fig.legs.forEach((l) => { l.rotation.x = 0; });
      cam.tx = 0; cam.tz = -.2;
      cam.ox = 0; cam.oz = 0; cam.k = 1;
      resetGrowth();
      hint("點點看：行事曆、書架、時鐘、筆電");
      if (reducedMotion()) { fig.root.visible = true; sitDown(); autoNext(2500); return; }
      planeIn();
    }
    /* 紙飛機從窗外飛進來，停在書桌上 */
    function planeIn() {
      if (outsideWorld) outsideWorld.visible = true;
      planeMesh.visible = true;
      planeMesh.scale.setScalar(1);
      Sfx.play("whoosh");
      const curve = new T.CatmullRomCurve3([v3().set(1.33, 1.56, -5), v3().set(1.31, 1.54, -3.8), v3().set(1.29, 1.5, -2.67), v3().set(.85, 1.2, -2.15), v3().set(.2, .86, -1.95)]);   // 接著校門口那一段：已經在窗外了
      const o = { u: 0 };
      chase = () => {
        const u = Math.min(1, o.u);
        const p = curve.getPointAt(u), ahead = curve.getPointAt(Math.min(1, u + .02));
        planeMesh.position.copy(p);
        planeMesh.scale.setScalar(.5 + .5 * Math.min(1, u * 2));
        if (u < .995) planeMesh.lookAt(ahead);
        planeMesh.rotateZ(Math.sin(u * 12) * .2 * (1 - u));
        const back = p.clone().sub(ahead).normalize().multiplyScalar(1.7).add(p).add(v3().set(0, .35, 0));
        camera.position.copy(back);
        camera.lookAt(p);
      };
      deskTL = gsap.timeline()
        .to(o, { u: 1, duration: 2.2, ease: "power1.inOut" })
        .call(() => {
          planeMesh.rotation.set(0, .6, 0);
          // 大數字跳出來；蓋住的時候，老師已經走到行事曆前面
          punch("desk", {
            cover: () => {
              if (mode !== "desk") return;
              if (outsideWorld) outsideWorld.visible = false;
              fig.root.visible = true;
              Object.assign(me, { x: -2.3, z: 1.25, vx: 0, vz: 0, face: -Math.PI / 2 });
              fig.root.rotation.y = me.face;
              calShot();
            },
            reveal: () => { if (mode === "desk") calendarShow(true); },
          });
        });
    }
    /* 從房間右側遠遠拍：老師站在行事曆左邊看著它，右邊留給清單（鏡頭視角窄，太近會被老師的頭塞滿） */
    function calShot() {
      const at = v3().set(2.5, 1.75, 1.3), look = v3().set(-3.03, 1.4, 0);
      chase = () => { camera.position.copy(at); camera.lookAt(look); };
    }
    /* 行事曆：從 106 上翻到 115 上（19 個學期），再列出開過的課 */
    function calendarShow(flow) {
      const F = D.copy.facts;
      const years = [];
      for (let y = 106; years.length < (F.semesters || 19); y++) { years.push(`${y} 上`); if (years.length < (F.semesters || 19)) years.push(`${y} 下`); }
      const top = (F.top_courses || []).slice(0, 5);
      const max = Math.max(...top.map((c) => c[1]), 1);
      document.querySelectorAll(".cal-pop").forEach((x) => x.remove());
      const pop = h("div", { class: "cal-pop", role: "dialog", "aria-label": "行事曆" });
      pop.innerHTML = `<div class="cal-card"><div class="cal-head">行事曆</div>
        <div class="cal-page"><span class="cal-sem" id="cal-sem">${years[0]}</span><span class="cal-n" id="cal-n">第 1 學期</span></div>
        <div class="cal-list" id="cal-list"><p class="cal-total">${F.semesters} 個學期・${F.course_records} 門次的課</p>
          ${top.map(([n, c]) => `<div class="cal-row"${/人機互動/.test(n) ? ' id="cal-hci" role="button" tabindex="0"' : ""}><span>${n}</span><i style="--w:${(c / max) * 100}%"></i><b>${c}</b></div>`).join("")}</div></div>`;
      $("day").append(pop);
      // 彩蛋：人機互動的課，第一件事就是不能說「很直覺」
      const hci = $("cal-hci"), E = (D.copy.eggs || {}).intuitive;
      if (hci && E && msgOf(E.name)) {
        const hit = (e) => { e.stopPropagation(); egg("intuitive", "人機互動第一課", `「${E.text}」— ${E.name}`); };
        hci.addEventListener("click", hit);
        hci.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hit(e); } });
      }
      let closed = false;
      const done = () => {
        if (closed) return;
        closed = true;
        gsap.to(pop, { autoAlpha: 0, scale: .96, duration: .4, onComplete: () => pop.remove() });
        if (!flow || mode !== "desk") return;
        moveCam(isoPos(), v3().set(cam.tx, cam.ty, cam.tz), .8, () => {
          chase = null;
          if (!auto) ready();
        });
        if (!auto) return;
        // 自動播放：鏡頭往後退的同時，老師快步走到桌邊坐下、打開電腦
        let sat = false;
        const sitOnce = () => { if (sat || mode !== "desk") return; sat = true; intro = null; sitDown(); };
        later(.25, () => { intro = { x: .75, z: -.66, fast: true, done: sitOnce }; });
        later(3, sitOnce);
      };
      pop.addEventListener("click", () => { if (!flow || !auto) done(); });
      if (reducedMotion()) { gsap.set("#cal-list", { autoAlpha: 1 }); if (flow) later(4, done); return; }
      if (flow && !chase) calShot();
      const o = { i: 0 };
      q(gsap.timeline({ onComplete: () => { if (flow) later(auto ? 2.8 : 5.5, done); } })
        .fromTo(".cal-card", { y: 30, autoAlpha: 0, rotateX: -20 }, { y: 0, autoAlpha: 1, rotateX: 0, duration: .4, ease: "back.out(1.6)" }, flow ? .2 : 0)
        .to(o, { i: years.length - 1, duration: auto ? 1.7 : 2.4, ease: "power1.in", onUpdate: () => {
          const k = Math.round(o.i);
          const sem = $("cal-sem");
          if (sem && sem.textContent !== years[k]) {
            sem.textContent = years[k];
            $("cal-n").textContent = `第 ${k + 1} 學期`;
            gsap.fromTo(".cal-page", { rotateX: 70 }, { rotateX: 0, duration: .12 });
            Sfx.play("paper", 90);
          }
        } })
        .fromTo("#cal-list", { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: .25 })
        .fromTo(".cal-row", { x: -24, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: .35, stagger: .09, ease: "back.out(2)", onStart: () => Sfx.play("pop") }, "<")
        .fromTo(".cal-row i", { width: 0 }, { width: (i, el) => el.style.getPropertyValue("--w"), duration: .45, stagger: .09, ease: "back.out(1.6)" }, "<.1"));
    }
    /* 走到桌邊坐下，接著鏡頭溶接到老師的視角、打開電腦（自動播放才會走到這裡） */
    function sitDown() {
      const turn = fig.root.rotation.y + Math.atan2(Math.sin(Math.PI - fig.root.rotation.y), Math.cos(Math.PI - fig.root.rotation.y));
      Object.assign(me, { x: .75, vx: 0, vz: 0, face: fig.root.rotation.y, sit: true });
      chairRest.visible = false;
      if (reducedMotion()) { Object.assign(me, { z: -1.3, y: .03, face: Math.PI }); laptopReal.lid.rotation.x = LID_OPEN; laptopReal.screen.material.opacity = 1; return; }
      q(gsap.to(me, { z: -1.3, y: .03, face: turn, duration: .45, ease: "power2.out" }));
      q(gsap.to(cam, { k: .74, ty: .8, duration: 1.1, ease: "power2.inOut" }));
      later(.85, dive);
    }
    /* 老師的眼睛看到的筆電：掀開、亮起來，直接接 11:00 */
    function dive() {
      if (busy || mode !== "desk") return;
      clearDesk();
      clearPunch();
      busy = true;
      setHover(null);
      $("day-bubble").hidden = true;
      if (reducedMotion()) { go(current + 1, { from: "dive" }); return; }
      dissolve(.6);
      povOn();
      laptopReal.lid.rotation.x = LID_CLOSED;
      laptopReal.screen.material.opacity = 0;
      deskTL = gsap.timeline()
        .to(laptopReal.lid.rotation, { x: LID_OPEN, duration: 1, ease: "power2.inOut" }, .4)
        .to(laptopReal.screen.material, { opacity: 1, duration: .45 }, 1.15)
        .call(() => { deskTL = null; go(current + 1, { from: "dive" }); }, null, 1.65);
    }

    /* 鏡頭正對螢幕（和螢幕平行），所以螢幕在畫面上是正正的長方形，網頁可以剛好貼上去；
       鍵盤在下面，有一點俯視。laptopFrame() 算出鏡頭要站哪裡、螢幕落在畫面的哪一塊。 */
    const POV = { on: false, pos: null, look: null, frames: 0 };
    function laptopFrame() {
      if (!renderer || !laptopReal) return null;
      const host = $("day-3d"), W = host.clientWidth, H = host.clientHeight;
      if (!W || !H) return null;
      const tall = W < 760 && H > W, low = !tall && H < 560;
      const head = $("day-card").offsetTop + 34;   // 左上角時間佔掉的高度
      const box = tall ? { l: 6, r: W - 6, t: head + 12, b: H * .56 }
        : low ? { l: 16, r: W * .56, t: head + 4, b: H + 20 }
          : { l: 24, r: W - 24, t: Math.max(84, head - 14), b: H + 14 };
      const fov = tall ? 11 : 16, F = H / 2 / Math.tan(fov * Math.PI / 360);
      const { g, lid, screen } = laptopReal, keep = lid.rotation.x;
      lid.rotation.x = LID_OPEN;
      g.updateWorldMatrix(true, true);
      const P = (o, x, y, z) => o.localToWorld(v3().set(x, y, z));
      const body = [P(lid, -1.5, 0, 0), P(lid, 1.5, 0, 0), P(lid, -1.5, 2.02, 0), P(lid, 1.5, 2.02, 0), P(g, 0, .11, 1.02)];
      if (!tall) body.push(P(g, -1.5, .11, 1.02), P(g, 1.5, .11, 1.02));
      const c = P(screen, 0, 0, 0), sc = [P(screen, -1.37, .855, 0), P(screen, 1.37, -.855, 0)];
      const deck = P(g, 0, .11, .1);
      lid.rotation.x = keep;
      g.updateWorldMatrix(true, true);
      const n = v3().set(0, Math.sin(-LID_OPEN), Math.cos(LID_OPEN)), u = v3().set(0, Math.cos(LID_OPEN), -Math.sin(-LID_OPEN));
      let d = 3, ox = 0, oy = 0;
      const pr = (p) => { const v = p.clone().sub(c), z = Math.max(.2, d - v.dot(n)); return { x: W / 2 + (v.x - ox) * F / z, y: H / 2 - (v.dot(u) - oy) * F / z }; };
      for (let k = 0; k < 24; k++) {
        const a = body.map(pr);
        const x0 = Math.min(...a.map((p) => p.x)), x1 = Math.max(...a.map((p) => p.x)), y0 = Math.min(...a.map((p) => p.y)), y1 = Math.max(...a.map((p) => p.y));
        const f = Math.max((x1 - x0) / (box.r - box.l), (y1 - y0) / (box.b - box.t));
        d = Math.max(1, d * (1 + (f - 1) * .8));
        ox += ((x0 + x1) / 2 - (box.l + box.r) / 2) * d / F;
        // 上緣對齊，剩下的空間留在下面
        oy += (tall ? box.t - y0 : ((box.t + box.b) / 2 - (y0 + y1) / 2)) * d / F;
      }
      const A = pr(sc[0]), B = pr(sc[1]);
      const pos = c.clone().addScaledVector(n, d).addScaledVector(u, oy);
      pos.x += ox;
      return { pos, look: pos.clone().sub(n), fov, tall, low, W, H, x: A.x, y: A.y, w: B.x - A.x, h: B.y - A.y, deck: pr(deck).y };
    }
    function povAim() {
      const f = laptopFrame();
      if (!f) return null;
      POV.pos = f.pos; POV.look = f.look; POV.frames = 0;
      if (camera.fov !== f.fov) { camera.fov = f.fov; camera.updateProjectionMatrix(); }
      return f;
    }
    function povOn() {
      POV.on = true;
      setHover(null);
      fig.root.visible = false;
      officeChair.visible = false;
      planeMesh.visible = false;
      if (outsideWorld) outsideWorld.visible = false;
      laptopReal.g.visible = true;
      gsap.killTweensOf(laptopReal.g.scale);
      laptopReal.g.scale.copy(laptopReal.g.userData.base);
      stack.userData.ring.visible = false;
      povAim();
      chase = () => { camera.position.copy(POV.pos); camera.lookAt(POV.look); };
    }
    function povOff() {
      if (!POV.on) return;
      POV.on = false;
      officeChair.visible = true;
      if (camera.fov !== 28) { camera.fov = 28; camera.updateProjectionMatrix(); }
    }
    /* 11:00：同一台筆電，畫面不動，只有螢幕裡的論文地圖在動 */
    function laptopStart() {
      if (campus) campus.visible = false;
      room.visible = true;
      lights("morning");
      setClock(11, 0);
      povOn();
      laptopReal.lid.rotation.x = LID_OPEN;
      laptopReal.screen.material.opacity = 1;
      chase();
    }

    /* 很像真的筆電：鋁殼、鍵盤、觸控板，螢幕顯示這十年開過的課 */
    const LID_OPEN = -.3, LID_CLOSED = Math.PI / 2 - .02;
    let laptopReal = null, envTex = null;
    function rboxFine(w, hh, d, rr) {
      rr = Math.max(.003, Math.min(rr, w / 2 - .001, hh / 2 - .001, d / 2 - .001));
      const b = rr * .55, sw = w - 2 * b, sh = hh - 2 * b, c = Math.max(.0005, Math.min(rr * .45, sw / 2 - .0005, sh / 2 - .0005));
      const s = new T.Shape(), x0 = -sw / 2, y0 = -sh / 2;
      s.moveTo(x0 + c, y0); s.lineTo(x0 + sw - c, y0); s.quadraticCurveTo(x0 + sw, y0, x0 + sw, y0 + c);
      s.lineTo(x0 + sw, y0 + sh - c); s.quadraticCurveTo(x0 + sw, y0 + sh, x0 + sw - c, y0 + sh);
      s.lineTo(x0 + c, y0 + sh); s.quadraticCurveTo(x0, y0 + sh, x0, y0 + sh - c);
      s.lineTo(x0, y0 + c); s.quadraticCurveTo(x0, y0, x0 + c, y0);
      const depth = Math.max(.001, d - 2 * b);
      const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 6 });
      g.translate(0, 0, -depth / 2);
      g.computeVertexNormals();
      return g;
    }
    function studioEnv() {
      const pm = new T.PMREMGenerator(renderer);
      const envScene = new T.Scene();
      const ec = document.createElement("canvas");
      ec.width = 512; ec.height = 256;
      const ex = ec.getContext("2d");
      const eg = ex.createLinearGradient(0, 0, 0, 256);
      eg.addColorStop(0, "#ffffff"); eg.addColorStop(.45, "#e7e2d8"); eg.addColorStop(1, "#5e5850");
      ex.fillStyle = eg; ex.fillRect(0, 0, 512, 256);
      ex.fillStyle = "#ffffff"; ex.fillRect(60, 40, 110, 60); ex.fillRect(330, 56, 130, 44);
      const et = new T.CanvasTexture(ec);
      et.encoding = T.sRGBEncoding;
      envScene.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.MeshBasicMaterial({ map: et, side: T.BackSide })));
      const tx = pm.fromScene(envScene, .02).texture;
      pm.dispose();
      return tx;
    }
    function thesesTexture() {
      return tex(1096, 684, (x, w, hh) => {
        x.fillStyle = "#fffdf7"; x.fillRect(0, 0, w, hh);
        x.fillStyle = "#f1ece1"; x.fillRect(0, 0, w, 43);
        x.fillStyle = "#d8d1c3";
        for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(24 + i * 22, 21, 7, 0, Math.PI * 2); x.fill(); }
      });
    }
    function buildRealLaptop() {
      envTex = envTex || studioEnv();
      const M = (o) => { const m = new T.MeshStandardMaterial({ envMap: envTex, envMapIntensity: 1, ...o }); m.color.convertSRGBToLinear(); return m; };
      const g = new T.Group();
      const alu = M({ color: 0xc9ccd1, metalness: .92, roughness: .3 });
      const aluDark = M({ color: 0xb4b8be, metalness: .9, roughness: .24 });
      const keyM = M({ color: 0x1b1c20, metalness: .1, roughness: .55 });
      const glass = M({ color: 0x0b0c0f, metalness: .2, roughness: .08 });
      const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
      add(rboxFine(3.0, .11, 2.05, .07), alu, 0, .055, 0);
      add(rboxFine(2.66, .012, 1.0, .03), M({ color: 0x2a2c31, metalness: .3, roughness: .6 }), 0, .112, -.32);
      const keys = new T.InstancedMesh(new T.BoxGeometry(.16, .026, .155), keyM, 78);
      const m4 = new T.Matrix4();
      let n = 0;
      for (let rI = 0; rI < 6; rI++) for (let cI = 0; cI < 13; cI++) {
        const wide = rI === 5 && cI >= 4 && cI <= 8;
        if (wide && cI !== 6) m4.makeScale(0, 0, 0);
        else m4.compose(new T.Vector3(-1.2 + cI * .2, .125, -.76 + rI * .175), new T.Quaternion(), new T.Vector3(wide ? 5.8 : 1, 1, 1));
        keys.setMatrixAt(n++, m4);
      }
      g.add(keys);
      add(rboxFine(1.15, .008, .7, .04), aluDark, 0, .112, .57);
      const lid = new T.Group();
      lid.position.set(0, .12, -1.02);
      g.add(lid);
      const back = new T.Mesh(rboxFine(3.0, 2.02, .06, .07), alu);
      back.position.set(0, 1.01, -.01);
      back.castShadow = true;
      lid.add(back);
      const front = new T.Mesh(new T.PlaneGeometry(2.9, 1.94), glass);
      front.position.set(0, 1.01, .021);
      lid.add(front);
      const screen = new T.Mesh(new T.PlaneGeometry(2.74, 1.71), new T.MeshBasicMaterial({ map: thesesTexture(), toneMapped: false, transparent: true }));
      screen.position.set(0, 1.04, .023);
      lid.add(screen);
      lid.rotation.x = LID_OPEN;
      return { g, lid, screen };
    }

    function paperPlane() {
      const g = new T.BufferGeometry();
      const v = [0, 0, .45, -.3, .07, -.32, 0, 0, -.32, 0, 0, .45, 0, 0, -.32, .3, .07, -.32, 0, 0, .45, 0, 0, -.32, 0, -.1, -.32];
      g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xfffdf6, roughness: .8, side: T.DoubleSide }));
      m.add(new T.LineSegments(new T.EdgesGeometry(g), new T.LineBasicMaterial({ color: 0x22324a, transparent: true, opacity: .9 })));
      m.castShadow = true;
      return m;
    }

    function init() {
      if (ok !== null) return ok;
      ok = supported();
      if (!ok) return false;
      try {
        T = window.THREE;
        if (/[?&]debug\b/.test(location.search)) Object.assign(window, { __dayHot: hot, __dayAct: activate });
        if (/[?&]debug\b/.test(location.search)) window.__dayLook = (p, q) => { const a = v3().set(...p), b = v3().set(...q); chase = () => { camera.position.copy(a); camera.lookAt(b); }; };
        if (/[?&]debug\b/.test(location.search)) window.__dayDebug = () => ({ me: { ...me }, cam: camera && camera.position.toArray().map((v) => +v.toFixed(2)), mode, chase: !!chase, intro: !!intro });
        const host = $("day-3d");
        renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
        quality = Math.min(devicePixelRatio || 1, 1.5);
        renderer.setPixelRatio(quality);
        renderer.outputEncoding = T.sRGBEncoding;
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = T.PCFSoftShadowMap;
        renderer.setClearColor(0x000000, 0);
        host.append(renderer.domElement);
        scene = new T.Scene();
        // 霧一直掛著（平常放得很遠看不到），07:00 下雨時拉近；避免開關霧時整個場景重新編譯而卡一下
        scene.fog = new T.Fog(0xc9d0d6, 1e4, 1e5);
        camera = new T.PerspectiveCamera(28, 1, .1, 120);
        hemiLight = new T.HemisphereLight(0xfff8ec, 0xc9a98a, .75);
        scene.add(hemiLight);
        const key = new T.DirectionalLight(0xffe9c8, 1.15);
        keyLight = key;
        key.position.set(4.5, 7, -4);
        key.castShadow = true;
        key.shadow.mapSize.set(1536, 1536);
        Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 });
        key.shadow.bias = -.0006;
        key.shadow.radius = 4;
        scene.add(key);
        const fill = fillLight = new T.DirectionalLight(0xdce8ef, .35);
        fill.position.set(-4, 4, 6);
        scene.add(fill);
        raycaster = new T.Raycaster();
        clock = new T.Clock();
        buildRoom();
        fig = TeacherFigure.build(T);
        fig.root.scale.setScalar(.5);
        room.add(fig.root);
        planeMesh = paperPlane();
        planeMesh.visible = false;
        scene.add(planeMesh);
        buildLabels();
        bind();
        new ResizeObserver(() => resize()).observe(host);
        resize();
        return true;
      } catch (err) {
        console.warn("813 研究室載入失敗", err);
        ok = false;
        return false;
      }
    }

    function resize() {
      if (!renderer) return;
      const host = $("day-3d");
      const w = host.clientWidth, hh = host.clientHeight;
      if (!w || !hh) return;
      renderer.setSize(w, hh, false);
      camera.aspect = w / hh;
      cam.dist = 14 * Math.max(1, Math.min(2.7, 1.55 / camera.aspect));
      camera.updateProjectionMatrix();
      if (POV.on) povAim();
    }

    function buildLabels() {
      const layer = $("day-labels");
      for (const g of hot) {
        const b = h("button", { type: "button", class: `day-label${g.userData.info.main ? " main" : ""}` }, g.userData.info.label);
        b.addEventListener("click", () => activate(g));
        b.addEventListener("pointerenter", () => setHover(g));
        b.addEventListener("pointerleave", () => setHover(null));
        layer.append(b);
        g.userData.el = b;
      }
      labelsBuilt = true;
    }

    function ndc(e) {
      const r = renderer.domElement.getBoundingClientRect();
      return new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    }
    function pickHot(e) {
      raycaster.setFromCamera(ndc(e), camera);
      const hit = raycaster.intersectObjects(hot.filter((g) => g.visible), true)[0];
      return hit ? hit.object.userData.hot : null;
    }
    function pickFig(e) {
      raycaster.setFromCamera(ndc(e), camera);
      return raycaster.intersectObject(fig.root, true).length > 0;
    }
    function pickFloor(e) {
      raycaster.setFromCamera(ndc(e), camera);
      const p = new T.Vector3();
      return raycaster.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p) ? p : null;
    }
    /* 點到東西就做事、回傳 true；點到空白回傳 false（交給 bindBlank 往下走） */
    let lastHit = false;
    function hitAt(e) {
      if (busy) return true;
      if (mode === "gate") return !!gateClick(e);
      if (chase && mode === "desk") return true;
      const t = pickHot(e);
      if (pickFig(e)) {
        ripple(e.clientX, e.clientY);
        if (mode === "meeting") {
          wave();
          const lines = goldenLines();
          if (lines.length) note(`<b>老師說</b>「${lines[poke.i++ % lines.length]}」`, 3200);
        } else poke();
        return true;
      }
      if (t) { ripple(e.clientX, e.clientY); activate(t); return true; }
      return false;
    }
    function bind() {
      const el = renderer.domElement;
      let down = null;
      el.addEventListener("pointermove", (e) => {
        cam.px = (e.clientX / innerWidth - .5) * 2;
        cam.py = (e.clientY / innerHeight - .5) * 2;
        setHover(busy || chase || mode === "vr" ? null : pickHot(e));
      });
      el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
      el.addEventListener("pointerup", (e) => {
        if (!down) return;
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8;
        down = null;
        if (moved) return;
        lastHit = hitAt(e);
      });
      el.addEventListener("pointerleave", () => setHover(null));
    }

    const scaled = (g, x, y = x, z = x) => { const b = g.userData.base; return { x: b.x * x, y: b.y * y, z: b.z * z }; };
    const bounce = (g) => gsap.fromTo(g.scale, scaled(g, 1.15, .9, 1.15), { ...scaled(g, 1), duration: .6, ease: "elastic.out(1.2, .4)" });
    function setHover(g) {
      if (hovered === g) return;
      if (hovered) { gsap.to(hovered.scale, { ...scaled(hovered, 1), duration: .25 }); hovered.userData.el.classList.remove("hot"); }
      hovered = g;
      renderer.domElement.style.cursor = g ? "pointer" : "";
      if (g) { gsap.to(g.scale, { ...scaled(g, 1.06), duration: .25, ease: "back.out(3)" }); g.userData.el.classList.add("hot"); }
    }

    /* 走到某一點；到了再做事 */
    function walkTo(x, z, arrive) {
      me.target = clampPos(x, z);
      me.arrive = arrive || null;
    }
    function clampPos(x, z) {
      return { x: Math.max(-2.75, Math.min(2.8, x)), z: Math.max(-2.4, Math.min(2.45, z)) };
    }
    function activate(g) {
      if (busy) return;
      const info = g.userData.info;
      if (mode !== "morning") {
        bounce(g);
        if (info.meet) info.meet();
        else if (info.act) info.act(g);
        else if (info.text) note(`<b>${info.label}</b>${info.text}`);
        return;
      }
      walkTo(info.stand[0], info.stand[1], () => {
        const p = new T.Vector3();
        g.getWorldPosition(p);
        me.face = Math.atan2(p.x - me.x, p.z - me.z);
        bounce(g);
        if (info.act) info.act(g);
        else note(`<b>${info.label}</b>${info.text}`);
      });
    }
    function poke() {
      jump();
      const lines = goldenLines();
      if (lines.length) say(`「${lines[poke.i++ % lines.length]}」`);
      wave();
    }
    poke.i = 0;
    function wave() {
      const a = fig.arms[1];
      fig.arms.waving = true;
      gsap.timeline({ onComplete: () => { fig.arms.waving = false; } })
        .to(a.shoulder.rotation, { x: -2.6, z: .5, duration: .25, ease: "power2.out" })
        .to(a.elbow.rotation, { z: .5, duration: .18, yoyo: true, repeat: 3 }, .25)
        .to(a.shoulder.rotation, { x: 0, z: .12, duration: .3, ease: "power2.inOut" });
    }
    function jump() {
      if (me.air) return;
      me.air = true;
      me.vy = 4.2;
      gsap.fromTo(fig.body.scale, { x: 1.18, y: .78, z: 1.18 }, { x: 1, y: 1, z: 1, duration: .35, ease: "back.out(3)" });
    }
    let sayTimer = 0;
    /* 用獨立的 scale 屬性，才不會動到泡泡的位置（transform） */
    function popBubble(b) {
      updateLabels();
      if (!reducedMotion() && b.animate) b.animate([{ opacity: 0, scale: .85 }, { opacity: 1, scale: 1 }], { duration: 320, easing: "cubic-bezier(.2, 1.4, .4, 1)" });
    }
    function say(text, ms = 3000) {
      const b = $("day-bubble");
      b.textContent = text;
      b.hidden = false;
      popBubble(b);
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => { b.hidden = true; }, Math.max(ms, 900 + text.length * 150) / rate);
    }

    function key(e) {
      const map = { ArrowUp: "u", w: "u", W: "u", ArrowDown: "d", s: "d", S: "d", ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r" };
      if (e.target.closest && e.target.closest("input, textarea")) return;
      if (e.type === "keydown" && e.key === " ") { e.preventDefault(); if (!busy && mode === "desk" && !chase && !intro && !me.sit) jump(); return; }
      if (e.type === "keydown" && /^[0-9]$/.test(e.key)) { typedDigit(e.key); return; }
      if (mode !== "desk" || chase) return;
      const k = map[e.key];
      if (!k) return;
      e.preventDefault();
      if (e.type === "keydown") { keys.add(k); me.target = null; me.arrive = null; } else keys.delete(k);
    }

    function collide(x, z) {
      for (const c of colliders) {
        if (Array.isArray(c)) {
          const [x1, z1, x2, z2] = c;
          const r = .26;
          if (x > x1 - r && x < x2 + r && z > z1 - r && z < z2 + r) {
            const dx1 = x - (x1 - r), dx2 = (x2 + r) - x, dz1 = z - (z1 - r), dz2 = (z2 + r) - z;
            const m = Math.min(dx1, dx2, dz1, dz2);
            if (m === dx1) x = x1 - r; else if (m === dx2) x = x2 + r; else if (m === dz1) z = z1 - r; else z = z2 + r;
          }
        } else {
          const dx = x - c.cx, dz = z - c.cz, d = Math.hypot(dx, dz), r = c.r + .24;
          if (d < r && d > 0) { x = c.cx + dx / d * r; z = c.cz + dz / d * r; }
        }
      }
      return clampPos(x, z);
    }

    function step(t, dt) {
      if (me.sit) { sitPose(t); return; }
      // 輸入 → 速度
      let ix = 0, iz = 0;
      if (intro) {
        const dx = intro.x - me.x, dz = intro.z - me.z, d = Math.hypot(dx, dz);
        if (d > .05) { ix = dx / d; iz = dz / d; } else { const cb = intro.done; intro = null; me.vx = 0; me.vz = 0; cb(); if (me.sit) { sitPose(t); return; } }
      } else if (keys.size && !busy) {
        const fx = -Math.sin(cam.az), fz = -Math.cos(cam.az), rx = Math.cos(cam.az), rz = -Math.sin(cam.az);
        if (keys.has("u")) { ix += fx; iz += fz; }
        if (keys.has("d")) { ix -= fx; iz -= fz; }
        if (keys.has("r")) { ix += rx; iz += rz; }
        if (keys.has("l")) { ix -= rx; iz -= rz; }
        const n = Math.hypot(ix, iz) || 1; ix /= n; iz /= n;
      } else if (me.target) {
        const dx = me.target.x - me.x, dz = me.target.z - me.z, d = Math.hypot(dx, dz);
        if (d > .08) { ix = dx / d; iz = dz / d; if (d < .4) { ix *= d / .4; iz *= d / .4; } }
        else { me.target = null; const cb = me.arrive; me.arrive = null; if (cb) cb(); }
      }
      const max = intro && intro.fast ? 2.8 : 2.1, acc = 12;
      me.vx += (ix * max - me.vx) * Math.min(1, acc * dt);
      me.vz += (iz * max - me.vz) * Math.min(1, acc * dt);
      const p = collide(me.x + me.vx * dt, me.z + me.vz * dt);
      me.x = p.x; me.z = p.z;
      me.speed = Math.hypot(me.vx, me.vz);
      if (me.speed > .15) me.face = Math.atan2(me.vx, me.vz);
      // 跳
      if (me.air) {
        me.vy -= 11 * dt;
        me.y += me.vy * dt;
        if (me.y <= 0) {
          me.y = 0; me.vy = 0; me.air = false;
          gsap.fromTo(fig.body.scale, { x: 1.2, y: .75, z: 1.2 }, { x: 1, y: 1, z: 1, duration: .45, ease: "elastic.out(1.2, .4)" });
        }
      }
      fig.root.position.set(me.x, me.y, me.z);
      let df = me.face - fig.root.rotation.y;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      fig.root.rotation.y += df * Math.min(1, 10 * dt);
      fig.update(t, dt, me.speed, me.air);
      if (mode === "meeting") fig.head.rotation.x = me.speed < .2 ? -.2 + Math.sin(t * .9) * .05 : 0;
      // 頭跟著游標轉一點
      if (me.speed < .2) fig.head.rotation.y += ((cam.px * .5) - fig.head.rotation.y) * .05;
    }

    function updateCamera(dt) {
      if (chase) return;
      const tx = me.x * .35 + (cam.ox || 0), tz = me.z * .3 - .2 + (cam.oz || 0);
      cam.tx += (tx - cam.tx) * Math.min(1, 3 * dt);
      cam.tz += (tz - cam.tz) * Math.min(1, 3 * dt);
      const az = cam.az + cam.px * .05, pol = cam.pol + cam.py * .03;
      const dist = cam.dist * (cam.k || 1);
      camera.position.set(cam.tx + dist * Math.sin(pol) * Math.sin(az), cam.ty + dist * Math.cos(pol), cam.tz + dist * Math.sin(pol) * Math.cos(az));
      camera.lookAt(cam.tx, cam.ty, cam.tz);
    }

    const v3 = () => new T.Vector3();
    function project(obj, dy = 0) {
      const p = v3();
      if (obj.isVector3) p.copy(obj); else obj.getWorldPosition(p);
      p.y += dy;
      p.project(camera);
      const host = $("day-3d");
      return { x: (p.x * .5 + .5) * host.clientWidth, y: (-p.y * .5 + .5) * host.clientHeight, z: p.z };
    }
    function updateLabels() {
      if (!labelsBuilt) return;
      for (const g of hot) {
        const info = g.userData.info;
        const el = g.userData.el;
        const near = Math.hypot(info.stand[0] - me.x, info.stand[1] - me.z) < 1.25;
        const show = !busy && !intro && (mode === "morning" ? (info.main || near || hovered === g) : hovered === g);
        el.classList.toggle("show", show);
        if (!show) continue;
        const box = new T.Box3().setFromObject(g);
        const top = v3().set((box.min.x + box.max.x) / 2, box.max.y + .18, (box.min.z + box.max.z) / 2);
        const p = project(top);
        el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      }
      const b = $("day-bubble");
      // 對話框不要超出畫面：左右各留 12px
      const fit = (x) => { const half = b.offsetWidth / 2, W = $("day-3d").clientWidth; return Math.max(half + 12, Math.min(W - half - 12, x)); };
      if (!b.hidden) {
        const p = project(v3().set(me.x, me.y + 1.85, me.z));
        b.style.transform = `translate(${fit(p.x)}px, ${p.y}px) translate(-50%, -100%)`;
      }
    }

    function loop() {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      const raw = clock.getDelta(), dt = Math.min(.05, raw);
      const t = clock.elapsedTime;
      if (raw < .2) {
        slow = slow * .95 + raw * .05;
        if (slow > .026 && ++slowN > 40 && quality > .75) { quality -= .25; slowN = 0; slow = .016; renderer.setPixelRatio(quality); resize(); }
        else if (slow < .022) slowN = 0;
      }
      // 陰影不用每一格都重算
      renderer.shadowMap.autoUpdate = false;
      if (++tickN % (mode === "meeting" || mode === "end" ? 5 : 2) === 0) renderer.shadowMap.needsUpdate = true;
      if (mode === "vr") {
        if (POV.frames++ < 20) { chase(); renderer.render(scene, camera); }
        return;
      }
      step(t, dt);
      updateCamera(dt);
      // 小動畫：321 的光圈、茶的熱氣、拉胚機
      const ring = stack.userData.ring;
      if (ring) { const k = (t * .8) % 1; ring.scale.setScalar(.9 + k * .4); ring.material.opacity = .8 * (1 - k); }
      for (const g of hot) {
        if (g.userData.steam) for (const s of g.userData.steam) {
          const k = (t * .35 + s.off) % 1;
          s.m.position.set(Math.sin(k * 6 + s.off * 9) * .03, .2 + k * .35, 0);
          s.m.material.opacity = .5 * (1 - k);
          s.m.scale.setScalar(.6 + k);
        }
        if (g.userData.spin) {
          g.userData.boost = Math.max(0, (g.userData.boost || 0) - dt * 4);
          g.userData.spin.rotation.y += dt * (1.4 + g.userData.boost);
        }
      }
      if (chase) chase(dt);
      updateRain(dt);
      renderer.render(scene, camera);
      updateLabels();
    }

    let warmed = false;
    function warm() {
      warmed = true;
      try {
        if (!campus) campus = buildCampus();
        const hid = [], cull = [], maps = new Set();
        scene.traverse((o) => {
          if (!o.visible) { hid.push(o); o.visible = true; }
          if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; }
          for (const m of [].concat(o.material || [])) if (m.map) maps.add(m.map);
        });
        if (renderer.initTexture) maps.forEach((t) => renderer.initTexture(t));
        camera.position.set(6, 8, 10);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
        hid.forEach((o) => { o.visible = false; });
        cull.forEach((o) => { o.frustumCulled = true; });
      } catch (err) { console.warn("預先準備 3D 失敗，不影響播放", err); }
    }
    function enter(opts = {}) {
      $("day-2d").replaceChildren();
      $("day").classList.add("is-3d");
      if (!init()) { if (!["vr", "end"].includes(SCENES[current].slug)) fallback(); return; }
      if (!warmed) warm();
      mode = SCENES[current].slug;
      setHover(null);
      povOff();
      cam.ty = .6;
      officeChair.visible = chairRest.visible = true;
      laptopReal.g.visible = imacG.visible = mode !== "meeting";   // 18:00 桌上不放電腦，專心聊天
      busy = false;
      running = true;
      chase = null;
      $("day-labels").hidden = false;
      if (outsideWorld) outsideWorld.visible = false;
      planeMesh.visible = false;
      $("day-3d").style.opacity = "1";
      cancelAnimationFrame(raf);
      clock.getDelta();
      intro = null;
      if (campus && campus.userData.wins) campus.userData.wins.group.visible = false;
      if (mode !== "end") dayLight();
      if (mode === "meeting") { if (campus) campus.visible = false; room.visible = true; fig.root.visible = true; planeMesh.visible = false; meetingStart(opts); }
      else if (mode === "end") { nightStart(opts); $("day-labels").hidden = true; }
      else if (mode === "gate") gateStart();
      else if (mode === "vr") { laptopStart(); $("day-labels").hidden = true; }
      else deskStart();
      loop();
    }
    function lights(kind) {
      if (scene && scene.fog) { scene.fog.near = 1e4; scene.fog.far = 1e5; }
      if (campus && campus.userData.rain) campus.userData.rain.visible = false;
      if (kind === "afternoon") {
        keyLight.color.setHex(0xffc58a); keyLight.intensity = 1.25; keyLight.position.set(6, 3.4, -1.5);
        hemiLight.color.setHex(0xffe6cc); hemiLight.intensity = .62;
      } else {
        keyLight.color.setHex(0xffe9c8); keyLight.intensity = 1.15; keyLight.position.set(4.5, 7, -4);
        hemiLight.color.setHex(0xfff8ec); hemiLight.intensity = .75;
      }
    }
    /* ---------- 18:00 大家的話：一句一句像花瓣往下飄，下面寫是誰說的；天色從黃昏變成夜晚 ---------- */
    const meet = { list: [], envs: [], sprouts: [], timer: 0, left: [], grown: 0, done: false };
    const dusk = { v: 0 };
    /* v：0 黃昏 → 1 夜晚 */
    function applyNight(v) {
      tmpColor = tmpColor || new T.Color();
      keyLight.color.setHex(0xffb473).lerp(tmpColor.setHex(0x8fa6e8), v);
      keyLight.intensity = 1.2 - 1.05 * v;
      keyLight.position.set(6, 3.4, -1.5);
      hemiLight.color.setHex(0xffe6cc).lerp(tmpColor.setHex(0x6272b8), v);
      hemiLight.groundColor.setHex(0xc9a98a).lerp(tmpColor.setHex(0x2a3470), v);
      hemiLight.intensity = .64 - .38 * v;
      fillLight.intensity = .35 - .3 * v;
      roomLamp.intensity = v * 1.1;
      winView.material.color.setHex(0xffc998).lerp(tmpColor.setHex(0x1c2957), v);
      $("day-nightbg").style.opacity = v.toFixed(3);
      $("day").classList.toggle("is-night", v > .36);
    }
    function dayLight() {
      roomLamp.intensity = 0;
      fillLight.intensity = .35;
      hemiLight.groundColor.setHex(0xc9a98a);
      winView.material.color.setHex(0xffffff);
      $("day-nightbg").style.opacity = "0";
      $("day").classList.remove("is-night");
    }
    function meetingStart(opts = {}) {
      const wait = opts.from === "punch" ? 1.1 : .3;
      lights("afternoon");
      setClock(18, 0);
      stack.userData.ring.visible = false;
      topSheet.visible = false;
      officeChair.rotation.y = Math.PI - .5;
      // 老師站在房間中間，抬頭看著大家的話飄下來
      Object.assign(me, { x: .1, z: .55, vx: 0, vz: 0, y: 0, vy: 0, face: cam.az, target: null, arrive: null, air: false, sit: false });
      fig.root.rotation.y = cam.az;
      intro = null;
      cam.ox = -1.2; cam.oz = .5; cam.k = 1.14;   // 往左、拉遠一點：門外的桃樹也在畫面裡
      cam.tx = -1.1; cam.tz = .1;
      dusk.v = 0;
      applyNight(0);
      hint("");
      later(wait + 3, ready);
      resetGrowth();
      Object.assign(meet, { list: (D.messages || []).filter((m) => m.quote || m.body), grown: 0, done: false });
      const layer = h("div", { class: "vo-layer", id: "vo-layer", "aria-label": "大家的話" });
      $("day-2d").append(layer);
      for (let i = 0; i < (innerWidth < 700 ? 6 : 10); i++) {
        const pet = h("i", { class: "vo-petal", "aria-hidden": "true" });
        pet.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;--t:${(9 + Math.random() * 8).toFixed(1)}s;--d:${(-Math.random() * 16).toFixed(1)}s;--x:${(40 + Math.random() * 90).toFixed(0)}px;--z:${(.6 + Math.random() * .8).toFixed(2)}`;
        layer.append(pet);
      }
      meet.left = shuffle(meet.list.map((_, i) => i));
      if (reducedMotion()) { stillWords(layer); applyNight(.6); autoNext(14000); return; }
      q(gsap.to(dusk, { v: 1, duration: 23, delay: wait + 3, ease: "sine.inOut", onUpdate: () => applyNight(dusk.v) }));
      later(wait, () => { wave(); rainWords(layer); });
    }
    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    }
    function wordCard(i) {
      const m = meet.list[i];
      const el = h("button", { type: "button", class: `vo-word c${i % 4}`, "aria-label": `${m.name}：${m.quote || ""}，點開讀整封信` },
        h("span", { class: "in" }, h("q", {}, m.quote || m.body.slice(0, 32)), h("cite", {}, m.name)));
      el.addEventListener("click", () => readLetter(i));
      return el;
    }
    /* 分成幾條直的跑道往下飄，同一條跑道保持距離，所以不會疊在一起 */
    function rainWords(layer) {
      const now = () => gsap.globalTimeline.time(), t0 = now();   // 用動畫的時間，中途改播放速度也不會疊在一起
      let W = 0, H = 0, lanes = 0, lw = 0, speed = 0, air = 0, nextAt = [], order = [];
      const plan = () => {
        W = layer.clientWidth; H = layer.clientHeight;
        lanes = W >= (BigText.on() ? 1280 : 1100) ? 4 : W >= 760 ? 3 : BigText.on() ? 1 : 2;
        lw = W / lanes; speed = Math.max(64, H / (W < 700 ? 7.4 : 9.6)); air = W < 700 ? 22 : 84;
        const t = now() - t0;
        nextAt = Array.from({ length: lanes }, (_, k) => t + k * .42);
        order = shuffle(nextAt.map((_, k) => k));
        // 視窗變窄：還在飄的那幾張拉回畫面裡
        layer.querySelectorAll(".vo-word").forEach((el) => { el.style.left = `${Math.max(6, Math.min(parseFloat(el.style.left) || 0, W - el.offsetWidth - 8))}px`; });
      };
      plan();
      let pool = meet.left.slice(), last = -1;
      const drop = () => {
        if (mode !== "meeting" || !layer.isConnected) return;
        if (layer.clientWidth !== W || layer.clientHeight !== H) plan();
        if (!pool.length) {
          if (!meet.done) { meet.done = true; autoNext(4600); }
          if (auto) return;
          pool = shuffle(meet.list.map((_, i) => i));   // 自己逛：一直飄下去
        }
        const t = now() - t0;
        if (!document.querySelector(".mt-read")) {
          const k = order.find((x) => nextAt[x] <= t && x !== last) ?? (lanes < 3 ? order.find((x) => nextAt[x] <= t) : undefined);
          if (k !== undefined) {
            last = k;
            order = order.filter((x) => x !== k).concat(k);
            const el = wordCard(pool.pop());
            layer.append(el);
            const w = el.offsetWidth, hh = el.offsetHeight, free = Math.max(0, lw - w - 12);
            el.style.left = `${(k * lw + 6 + Math.random() * free).toFixed(0)}px`;
            el.style.setProperty("--sw", `${(3 + Math.random() * 2).toFixed(1)}s`);
            nextAt[k] = t + (hh + air + Math.random() * 40) / speed;
            const tw = gsap.fromTo(el, { y: -hh * .4 }, { y: H - hh * .5, duration: (H - hh * .1) / speed, ease: "none", onComplete: () => el.remove(),
              onUpdate() { const k = this.progress(); el.style.opacity = Math.max(0, Math.min(1, k * 11, (1 - k) * 8)).toFixed(2); } });
            el.addEventListener("pointerenter", () => tw.timeScale(.15));
            el.addEventListener("pointerleave", () => tw.timeScale(1));
            meet.grown += 1;
            if (meet.grown % 6 === 1 && meet.grown < 44) later(.8, () => grow(1 + Math.floor(meet.grown / 6)));
          }
        }
        later(.12, drop);
      };
      drop();
    }
    function stillWords(layer) {
      layer.classList.add("still");
      meet.left.slice(0, 9).forEach((i) => layer.append(wordCard(i)));
    }
    /* 天黑了：鏡頭飛向窗戶，穿出去就是夜裡的研究大樓 */
    function toNight() {
      if (busy) return;
      busy = true;
      document.querySelectorAll(".mt-read").forEach((x) => x.remove());
      if (!ok || reducedMotion()) { go(current + 1); return; }
      gsap.to("#vo-layer", { autoAlpha: 0, duration: .5 });
      gsap.to("#day-card", { autoAlpha: 0, duration: .4 });
      const n = { v: dusk.v };
      gsap.killTweensOf(dusk);
      q(gsap.to(n, { v: 1, duration: .7, onUpdate: () => applyNight(n.v) }));
      moveCam(v3().set(1.29, 1.55, -1.5), v3().set(1.29, 1.5, -3.6), 1.6, () => { dissolve(1.1); go(current + 1, { from: "window" }); });
    }
    function mailAct() {
      if (mode === "meeting" && meet.list.length) { readLetter(Math.floor(Math.random() * meet.list.length)); return; }
      note("<b>813 信箱</b>18:00，大家的話會飄到這裡來。", 3200);
    }
    function treeAct() {
      const B = peachG.userData.bloom;
      gsap.fromTo(peachG.userData.tree.rotation, { z: 0 }, { z: .06, duration: .12, yoyo: true, repeat: 5 });
      B.children.forEach((b, i) => gsap.fromTo(b.position, { y: b.position.y }, { y: b.position.y + .05, duration: .2, yoyo: true, repeat: 1, delay: i * .01 }));
      note("<b>門外的桃樹</b>教學像種樹：學生的話越多，這棵樹開得越滿。", 3600);
    }
    /* 越來越茂密：門外的桃樹長高、開花；房間裡一盆一盆冒出來 */
    const SPROUT_AT = [[2.92, -1.85], [-1.6, 2.56], [2.95, .95], [.45, 2.6], [-2.86, .62], [1.55, 2.6], [-.6, 2.6], [2.95, -.25]];
    function grow(k) {
      if (!peachG) return;
      const P = peachG.userData;
      const sc = Math.min(1.45, .55 + k * .18);
      gsap.to(P.tree.scale, { x: sc, y: sc, z: sc, duration: 1, ease: "elastic.out(1, .5)" });
      for (let j = 0; j < 6; j++) {
        const c = P.crown[Math.floor(Math.random() * P.crown.length)];
        const u = Math.random() * Math.PI * 2, v = Math.random() * Math.PI * .6;
        const b = put(P.bloom, new T.SphereGeometry(.05, 8, 6), mat([0xf6b3c6, 0xfbe1e8, 0xf8cdb6, 0xffffff][j % 4]),
          c[0] + Math.cos(u) * Math.sin(v) * c[3], c[1] + Math.cos(v) * c[3] * .9, c[2] + Math.sin(u) * Math.sin(v) * c[3]);
        if (!reducedMotion()) gsap.from(b.scale, { x: 0, y: 0, z: 0, duration: .5, delay: j * .06, ease: "back.out(3)" });
      }
      for (let j = 0; j < 2; j++) sprout(meet.sprouts.length);
      Sfx.play("grow", 300);
    }
    function sprout(i) {
      const at = SPROUT_AT[i];
      if (!at) return;
      const g = new T.Group();
      g.position.set(at[0], 0, at[1]);
      cy(g, .16, .12, .28, [COL.clay, 0xd9a68c, 0xc7b8a3][i % 3], 0, .14, 0);
      const tall = i % 2 ? 1.25 : .9;
      for (let q = 0; q < 6; q++) {
        const leaf = put(g, new T.SphereGeometry(.13, 10, 8), mat(q % 2 ? COL.sageD : 0x7fa86b), Math.cos(q * 1.7) * .1, .38 + (q % 3) * .13 * tall, Math.sin(q * 1.7) * .1);
        leaf.scale.set(.55, 1.3 * tall, .4);
        leaf.rotation.set(Math.sin(q) * .5, q, Math.cos(q) * .5);
      }
      if (i % 2 === 0) for (let q = 0; q < 4; q++) put(g, new T.SphereGeometry(.045, 8, 6), mat([0xf6b3c6, 0xfbe1e8][q % 2]), Math.cos(q * 1.6) * .12, .62 + (q % 2) * .1, Math.sin(q * 1.6) * .12);
      room.add(g);
      const col = { cx: at[0], cz: at[1], r: .22 };
      colliders.push(col);
      g.userData.col = col;
      meet.sprouts.push(g);
      if (!reducedMotion()) gsap.from(g.scale, { x: 0, y: 0, z: 0, duration: .7, delay: .15, ease: "back.out(2.2)" });
    }
    function resetGrowth() {
      if (peachG) {
        peachG.userData.tree.scale.setScalar(.55);
        const B = peachG.userData.bloom;
        while (B.children.length) B.remove(B.children[0]);
      }
      for (const g of meet.sprouts) {
        room.remove(g);
        const ix = colliders.indexOf(g.userData.col);
        if (ix >= 0) colliders.splice(ix, 1);
      }
      meet.sprouts = [];
      if (mailG) { const P = mailG.userData.pile; while (P.children.length) P.remove(P.children[0]); }
      meet.envs = [];
    }
    function readLetter(i) {
      const m = meet.list[i];
      if (!m) return;
      document.querySelectorAll(".mt-read").forEach((x) => x.remove());
      const close = h("button", { type: "button", class: "mt-read-x", "aria-label": "把信收起來" }, "×");
      const prev = h("button", { type: "button", class: "mt-read-nav" }, "上一封");
      const nxt = h("button", { type: "button", class: "mt-read-nav" }, "下一封");
      prev.disabled = i <= 0;
      nxt.disabled = i >= meet.list.length - 1;
      prev.addEventListener("click", () => readLetter(i - 1));
      nxt.addEventListener("click", () => readLetter(i + 1));
      const paper = h("article", { class: "mt-paper" },
        h("p", { class: "mt-paper-to" }, "宜秀老師："),
        h("p", { class: "mt-paper-body" }, m.body),
        h("p", { class: "mt-paper-from" }, `— ${m.name}${m.subtitle ? `（${m.subtitle}）` : ""}`),
        h("div", { class: "mt-paper-nav" }, prev, h("span", {}, `${i + 1}／${meet.list.length}`), nxt), close);
      const wrap = h("div", { class: "mt-read", role: "dialog", "aria-label": `${m.name} 的信` }, paper);
      const shut = () => { wrap.remove(); document.removeEventListener("keydown", esc); };
      const esc = (e) => { if (e.key === "Escape") shut(); };
      wrap.addEventListener("click", (e) => { if (e.target === wrap) shut(); });
      close.addEventListener("click", shut);
      document.addEventListener("keydown", esc);
      $("day").append(wrap);
      close.focus();
      if (!reducedMotion()) gsap.from(paper, { scale: .3, rotation: -8, autoAlpha: 0, duration: .45, ease: "back.out(1.6)" });
    }
    function sitPose(t) {
      fig.root.position.set(me.x, me.y, me.z);
      fig.root.rotation.y = me.face;
      fig.update(t, 0, 0, false);
      fig.legs.forEach((l) => { l.rotation.x = -1.45; });
      fig.body.position.y = Math.sin(t * 2) * .01;
      fig.head.rotation.x = 0;
    }
    function meetingStop() {
      document.querySelectorAll(".mt-read").forEach((x) => x.remove());
      gsap.killTweensOf(dusk);
      fig.head.rotation.x = 0;
      dayLight();
    }

    /* ---------- 22:00 夜裡的研究大樓：從 813 的窗戶退出來，燈一盞一盞熄掉 ---------- */
    function nightStart(opts = {}) {
      if (!campus) campus = buildCampus();
      campus.visible = true;
      room.visible = false;
      lights("morning");
      $("day").classList.add("is-night");
      keyLight.color.setHex(0x7f9cff); keyLight.intensity = .12; keyLight.position.set(4.5, 7, 4);
      hemiLight.color.setHex(0x3550c8); hemiLight.groundColor.setHex(0x1b2a78); hemiLight.intensity = .34;
      fillLight.intensity = .02;
      campus.userData.rain.visible = false;
      car.position.set(1.5, 0, -2.6);
      car.rotation.y = Math.PI * .75;
      const W = campus.userData.wins;
      W.group.visible = true;
      W.list.forEach((m) => { m.visible = Math.random() < .6; });
      W.lamp.visible = true;
      const f = Math.max(1, Math.min(2, 1.45 / camera.aspect)), w8 = campus.userData.w813;
      const end = v3().set(CAMPUS_X - .6, 11 + 2.2 * (f - 1) * 2, 14 + 36 * f), to = v3().set(CAMPUS_X - .6, 13.4 + (f - 1) * 4.5, -7);
      const near = v3().set(CAMPUS_X + w8.x, w8.y, 1.5 + 1.5 * f), at = v3().set(CAMPUS_X + w8.x, w8.y, -4);
      const o = { k: opts.from === "window" && !reducedMotion() ? 0 : 1 };
      const cp = v3(), lk = v3();
      chase = () => { camera.position.copy(cp.lerpVectors(near, end, o.k)); camera.lookAt(lk.lerpVectors(at, to, o.k)); };
      if (o.k < 1) q(gsap.to(o, { k: 1, duration: 3.4, delay: .5, ease: "power2.inOut" }));
      // 熄燈：整棟樓先暗，最後才是 813
      const t0 = o.k < 1 ? 2.2 : .6;
      const lit = W.list.filter((m) => m.visible).sort(() => Math.random() - .5);
      if (reducedMotion()) { lit.forEach((m) => { m.visible = false; }); W.lamp.visible = false; return; }
      const tl = q(gsap.timeline());
      lit.forEach((m, i) => tl.call(() => { m.visible = false; }, null, t0 + i * (1.6 / lit.length)));
      for (let k = 0; k < 4; k++) tl.call(() => { W.lamp.visible = k % 2 === 1; }, null, t0 + 2 + k * .12);
      tl.call(() => { W.lamp.visible = false; Sfx.play("tap"); }, null, t0 + 2.7);
    }

    function pause() {
      running = false;
      if (!ok) return;
      cancelAnimationFrame(raf);
      keys.clear();
      if (gateTL) { gateTL.kill(); gateTL = null; }
      if (trail) trail.visible = false;
      clearDesk();
      povOff();
      setHover(null);
      busy = false;
      if (fig) fig.root.visible = true;
      if (planeMesh) planeMesh.visible = false;
      if (outsideWorld) outsideWorld.visible = false;
      if (doorG) doorG.rotation.y = 0;
      if (campus) campus.visible = false;
      room.visible = true;
      chase = null;
      me.sit = false;
      if (mode === "meeting") meetingStop();
      if (mode === "end") dayLight();
      $("day").classList.remove("is-3d");
      $("day-labels").hidden = true;
      $("day-bubble").hidden = true;
      mode = "off";
    }
    function fallback() {
      $("day-2d").innerHTML = `<div class="day-flat"><p>清晨 5 點起床，7 點開車到學校，研究大樓 813 的門打開了。</p><p>白板上寫著今天的行程，桌上放著一疊 321。今天，換我們交給您。</p></div>`;
    }

    function play() { if (gateTL && gateTL.paused()) gateTL.play(); }
    return { enter, pause, key, toNight, toDesk, dive, play, hit: () => lastHit, laptop: () => (ok && running && mode === "vr" ? povAim() : null) };
  })();

  /* 換場景時的點擊漣漪 */
  function ripple(x, y) {
    Sfx.play("tap", 60);
    if (reducedMotion()) return;
    const r = h("span", { class: "day-ripple" });
    r.style.left = `${x}px`; r.style.top = `${y}px`;
    $("day").append(r);
    setTimeout(() => r.remove(), 700);
  }

  /* 照片：開發版直接讀檔，加密版要先解密 */
  function loadPhoto(img, photo) {
    if (!photo) return;
    if (window.Yixiu && Yixiu.photoURL) Yixiu.photoURL(photo).then((url) => { img.src = url; }).catch(() => { img.classList.add("missing"); });
    else img.src = photo.src;
  }
  const photoByStem = (stem) => (D.photos || []).find((p) => p.stem === stem);
  const sortedPhotos = () => (D.photos || []).slice().sort((a, b) => String(a.date || a.year || "").localeCompare(String(b.date || b.year || "")));   // 沒有日期的排最前面，最後一張才會是最近的
  const TEACHER_FACE = `<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="44" r="28" fill="#e9b999"/><path d="M12 40c0-22 14-30 28-30s30 8 28 30c-6-9-14-13-28-13s-22 4-28 13z" fill="#bbbcb4"/><rect x="20" y="38" width="16" height="12" rx="4" fill="none" stroke="#30382f" stroke-width="3"/><rect x="44" y="38" width="16" height="12" rx="4" fill="none" stroke="#30382f" stroke-width="3"/><path d="M36 44h8" stroke="#30382f" stroke-width="3"/><circle cx="28" cy="44" r="2.4" fill="#30382f"/><circle cx="52" cy="44" r="2.4" fill="#30382f"/><path d="M32 58q8 6 16 0" stroke="#9d6251" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;

  /* =====================================================================
     11:00 VR 知識網：62 篇論文、13 個議題，在虛擬空間裡連成一張網
     ===================================================================== */
  const VR = (() => {
    let sim = null, svg = null, alive = false, sel = -1, lastTouch = 0, tourAt = 0, timer = 0, ro = null;
    let topics = [], tNodes = [], pNodes = [], links = [];
    // 13 個議題：低彩度、彼此分得開的顏色
    const PAL = KG_PAL;
    const tint = (hex, k) => {
      const n = parseInt(hex.slice(1), 16), mix = (c) => Math.round(c + (255 - c) * k);
      return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
    };
    const now = () => performance.now();
    function enter(opts = {}) {
      topics = (D.topics || []).slice().sort((a, b) => b.n - a.n);
      const total = D.stats.theses_total;
      $("day-2d").innerHTML = `
        <section class="vr-scene kg" id="kg" aria-label="11:00 論文知識網">
          <div class="kg-screen">
            <header class="kg-bar"><span class="kg-dots" aria-hidden="true"><i></i><i></i><i></i></span><b>論文地圖</b><span class="kg-meta">${total} 篇・${topics.length} 個議題</span></header>
            <div class="kg-map" id="kg-map"><svg id="kg-svg" role="group" aria-label="議題和論文的關係圖"></svg><p class="kg-year" id="kg-year" aria-hidden="true"></p></div>
          </div>
          <aside class="kg-panel" id="kg-panel" aria-live="polite"></aside>
        </section>`;
      hint("點一個圓，看這個議題的論文");
      busy = false;
      alive = true; sel = -1; lastTouch = 0; tourAt = now();
      layout();
      if (!build()) $("kg-panel").innerHTML = `<h3>論文地圖載入失敗</h3><p>重新整理一次看看。</p>`;
      if (!reducedMotion()) {
        gsap.fromTo(".kg-screen", { autoAlpha: 0 }, { autoAlpha: 1, duration: .3, ease: "none" });
        gsap.set(".kg-panel", { autoAlpha: 0 });
      }
      timer = setInterval(tour, 200);
      if (opts.from === "dive" && sim) {
        later(.3, () => punch("vr", { reveal: () => later(.25, grow) }));
      } else later(.4, grow);
    }
    let pend = [], growTL = null, grown = false;
    const later = (sec, fn) => { pend.push(gsap.delayedCall(sec, () => { if (alive) fn(); })); };
    /* 論文一年一年迸出來，議題的圓跟著長大 */
    function grow() {
      if (!alive || !svg) return;
      const years = [...new Set(pNodes.map((p) => p.th.year))].filter(Boolean).sort((a, b) => a - b);
      const R = (n) => (n ? 15 + Math.sqrt(n) * 5.5 : 0);
      const tEl = svg.selectAll(".kg-t"), pEl = svg.selectAll(".kg-p"), lEl = svg.selectAll(".kg-l");
      const count = new Map(tNodes.map((n) => [n, 0]));
      const Y = $("kg-year");
      growTL = gsap.timeline({ onComplete: grownUp });
      years.forEach((y, i) => growTL.call(() => {
        const now = pNodes.filter((p) => p.th.year === y);
        Y.textContent = (now[0].th.year_label || "").replace("學年度", " 學年");
        gsap.fromTo(Y, { scale: 1.3 }, { scale: 1, duration: .25, ease: "back.out(2)" });
        Sfx.play("pop");
        pEl.filter((p) => p.th.year === y).each(function () { gsap.fromTo(this, { attr: { r: 0 }, opacity: 1 }, { attr: { r: 4.5 }, duration: .3, ease: "back.out(3)", delay: Math.random() * .12, clearProps: "opacity" }); });
        now.forEach((p) => p.owners.forEach((o) => count.set(o, count.get(o) + 1)));
        tEl.each(function (n) {
          const k = count.get(n);
          if (!k) return;
          gsap.to(this.querySelector("circle"), { attr: { r: R(k) }, duration: .3, ease: "back.out(2.4)" });
          this.querySelector(".kg-n").textContent = k;
          gsap.to(this.querySelectorAll("text"), { opacity: 1, duration: .2 });
        });
        lEl.filter((l) => l.kind === "pt" && l.source.th.year === y).each(function () { gsap.to(this, { opacity: 1, duration: .3 }); });
      }, null, .15 + i * .27));
      growTL.to({}, { duration: .45 });
    }
    function grownUp() {
      growTL = null;
      grown = true;
      if (!alive || !svg) return;
      const restore = (sel, v) => svg.selectAll(sel).each(function (n) { gsap.killTweensOf(this); if (v) v(this, n); });
      restore(".kg-t circle", (el, n) => el.setAttribute("r", n.r));
      restore(".kg-p", (el, n) => { el.setAttribute("r", n.r); el.style.opacity = ""; });
      restore(".kg-t text", (el) => { el.style.opacity = ""; });
      svg.selectAll(".kg-l").each(function () { gsap.to(this, { opacity: 1, duration: .4, clearProps: "opacity" }); });
      gsap.to("#kg-year", { autoAlpha: 0, duration: .3 });
      gsap.to("#kg-svg", { xPercent: 0, duration: .5, ease: "power2.inOut", clearProps: "transform" });
      gsap.fromTo(".kg-panel", { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .35, delay: .2, ease: "power2.out" });
      if (sel < 0) select(0);
      ready();
      if (auto) autoNext(8000);
    }
    /* 螢幕落在畫面的哪裡，由 3D 筆電決定；沒有 3D 就放在正中間 */
    function layout() {
      const box = $("kg");
      if (!box) return;
      const W = $("day").clientWidth, H = $("day").clientHeight;
      let f = World.laptop();
      if (!f) { const w = Math.min(W - 32, (H - 220) * 1.6); f = { x: (W - w) / 2, y: 120, w, h: w / 1.6, W, H, tall: W < 760 && H > W, low: false, deck: 0 }; }
      const set = (k, v) => box.style.setProperty(k, `${v.toFixed(1)}px`);
      set("--sx", f.x); set("--sy", f.y); set("--sw", f.w); set("--sh", f.h);
      set("--deck", Math.max(f.deck, f.y + f.h + 24));
      box.classList.toggle("tall", !!f.tall);
      box.classList.toggle("low", !!f.low);
    }
    let pre = null;   // { asp, tNodes, pNodes, links, sim }
    function prepare(asp) {
      if (pre && Math.abs(pre.asp - asp) < .25) return;
      topics = (D.topics || []).slice().sort((a, b) => b.n - a.n);
      const byName = new Map();
      const tN = topics.map((t, i) => {
        const n = { kind: "t", i, t, r: 15 + Math.sqrt(t.n) * 5.5, color: PAL[i % PAL.length] };
        const a = (i / topics.length) * Math.PI * 2;
        n.x = Math.cos(a) * 240; n.y = Math.sin(a) * 170;
        byName.set(t.name, n);
        return n;
      });
      const pN = (D.theses || []).map((th, i) => {
        const owners = (th.topics || []).map((x) => byName.get(x)).filter(Boolean);
        const o = owners[0], a = i * 2.399963;
        return { kind: "p", th, r: 4.5, owners, x: (o ? o.x : 0) + Math.cos(a) * 15, y: (o ? o.y : 0) + Math.sin(a) * 15 };
      });
      const L = [];
      pN.forEach((p) => p.owners.forEach((o) => L.push({ source: p, target: o, kind: "pt" })));
      (D.topic_links || []).forEach((l) => { const a = byName.get(l.a), b = byName.get(l.b); if (a && b) L.push({ source: a, target: b, kind: "tt", n: l.n }); });
      // 螢幕越扁，圖就拉得越寬
      const S = d3.forceSimulation(tN.concat(pN))
        .force("link", d3.forceLink(L).distance((l) => (l.kind === "pt" ? l.target.r + 24 : 200)).strength((l) => (l.kind === "pt" ? .8 / Math.max(1, l.source.owners.length) : .015 + Math.min(.06, (l.n || 1) * .008))))
        .force("charge", d3.forceManyBody().strength((n) => (n.kind === "t" ? -760 : -18)))
        .force("collide", d3.forceCollide((n) => (n.kind === "t" ? Math.max(n.r + 26, n.t.name.length * 9) : n.r + 2)).strength(.9))
        .force("x", d3.forceX(0).strength(.065 / asp))
        .force("y", d3.forceY(0).strength(.06 * asp))
        .stop();
      for (let k = 0; k < 360; k++) S.tick();
      pre = { asp, tNodes: tN, pNodes: pN, links: L, sim: S };
    }
    /* 封面停著的時候先算，播到 11:00 才不會卡住 */
    function warm() {
      if (!window.d3 || pre || !D || !(D.topics || []).length) return;
      const small = (innerWidth < 760 && innerHeight > innerWidth) || innerHeight < 560;
      prepare(small ? 1.71 : 1.09);
    }
    function build() {
      if (!window.d3) return false;
      prepare(Math.max(1, Math.min(2.2, ($("kg-map").clientWidth || 5) / ($("kg-map").clientHeight || 4))));
      ({ tNodes, pNodes, links, sim } = pre);
      draw();
      fit();
      ro = new ResizeObserver(() => { layout(); fit(); });
      ro.observe($("day"));
      if (reducedMotion()) { grown = true; select(0); autoNext(9000); }
      else {
        grown = false;
        svg.selectAll(".kg-l, .kg-p, .kg-t text").each(function () { gsap.set(this, { opacity: 0 }); });
        svg.selectAll(".kg-t circle").attr("r", 0);
        if (!$("kg").matches(".tall, .low")) gsap.set("#kg-svg", { xPercent: 28 });
      }
      return true;
    }
    function draw() {
      svg = d3.select("#kg-svg");
      svg.selectAll("*").remove();
      svg.append("g").attr("class", "kg-links").selectAll("line").data(links).join("line").attr("class", (l) => `kg-l ${l.kind}`);
      svg.append("g").attr("class", "kg-ps").selectAll("circle").data(pNodes).join("circle")
        .attr("class", "kg-p").attr("r", (n) => n.r).attr("tabindex", 0).attr("role", "button")
        .attr("aria-label", (n) => `${n.th.year_label || ""} ${n.th.title}`)
        .on("click", (e, n) => { lastTouch = now(); thesis(n); })
        .on("keydown", (e, n) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); lastTouch = now(); thesis(n); } })
        .append("title").text((n) => `${n.th.year_label || ""}・${n.th.title}`);
      const g = svg.append("g").attr("class", "kg-ts").selectAll("g").data(tNodes).join("g")
        .attr("class", (n) => `kg-t${n.i >= 7 ? " minor" : ""}`).attr("tabindex", 0).attr("role", "button")
        .attr("aria-label", (n) => `${n.t.name}，${n.t.n} 篇`)
        .style("--c", (n) => n.color).style("--tint", (n) => tint(n.color, .82))
        .on("click", (e, n) => { lastTouch = now(); select(n.i); })
        .on("keydown", (e, n) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); lastTouch = now(); select(n.i); } });
      g.append("circle").attr("r", (n) => n.r);
      g.append("text").attr("class", "kg-n").attr("dy", ".36em").text((n) => n.t.n);
      g.append("text").attr("class", "kg-name").attr("y", (n) => n.r + 15).text((n) => n.t.name);
      // 議題可以拖著走，其他點會跟著動
      g.call(d3.drag()
        .on("start", (e, n) => { lastTouch = now(); if (!e.active) sim.alphaTarget(.25).restart(); n.fx = n.x; n.fy = n.y; })
        .on("drag", (e, n) => { lastTouch = now(); n.fx = e.x; n.fy = e.y; })
        .on("end", (e, n) => { if (!e.active) sim.alphaTarget(0); n.fx = null; n.fy = null; }));
      sim.on("tick", place);
      place();
    }
    function place() {
      if (!svg) return;
      svg.selectAll(".kg-l").attr("x1", (l) => l.source.x).attr("y1", (l) => l.source.y).attr("x2", (l) => l.target.x).attr("y2", (l) => l.target.y);
      svg.selectAll(".kg-p").attr("cx", (n) => n.x).attr("cy", (n) => n.y);
      svg.selectAll(".kg-t").attr("transform", (n) => `translate(${n.x},${n.y})`);
    }
    /* 依照螢幕大小把整張網放進畫面；字維持差不多的大小 */
    function fit() {
      const map = $("kg-map");
      if (!map || !svg) return;
      const W = map.clientWidth || 600, H = map.clientHeight || 400;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of tNodes.concat(pNodes)) {
        const half = n.kind === "t" ? Math.max(n.r, n.t.name.length * 7 + 6) : n.r;
        x0 = Math.min(x0, n.x - half); x1 = Math.max(x1, n.x + half);
        y0 = Math.min(y0, n.y - n.r); y1 = Math.max(y1, n.y + (n.kind === "t" ? n.r + 28 : n.r));
      }
      const pad = 14, w = x1 - x0 + pad * 2, hh = y1 - y0 + pad * 2;
      const s = Math.min(W / w, H / hh);
      svg.attr("viewBox", `${(x0 - pad).toFixed(1)} ${(y0 - pad).toFixed(1)} ${w.toFixed(1)} ${hh.toFixed(1)}`).attr("preserveAspectRatio", "xMidYMid meet");
      const fs = (W < 400 ? 10 : W < 520 ? 11.5 : 13) * (BigText.on() ? 1.22 : 1) / s;
      svg.style("--fs", `${fs.toFixed(2)}px`);
      svg.selectAll(".kg-name").attr("y", (n) => n.r + fs * 1.15);   // 名稱放在圓的下面，不要壓到圓
      map.classList.toggle("small", W < 400);
    }
    function select(i) {
      if (!svg) return;
      sel = i;
      tourAt = now();
      const n = tNodes[i];
      const near = new Set([n]);
      links.forEach((l) => { if (l.kind === "tt" && (l.source === n || l.target === n)) { near.add(l.source); near.add(l.target); } });
      svg.selectAll(".kg-t").classed("on", (d) => d === n).classed("dim", (d) => !near.has(d));
      svg.selectAll(".kg-t").filter((d) => d === n).raise();
      svg.selectAll(".kg-p").classed("on", (d) => d.owners.includes(n)).classed("pick", false).style("fill", (d) => (d.owners.includes(n) ? n.color : null));
      svg.selectAll(".kg-l").classed("on", (l) => l.target === n || l.source === n).style("stroke", (l) => (l.target === n || l.source === n ? n.color : null));
      const panel = $("kg-panel");
      panel.innerHTML = listHTML(n);
      panel.scrollTop = 0;
    }
    const waiting = (x) => /ah\.lib\.nccu\.edu\.tw\/scholar/.test(x.url || "");
    function listHTML(n) {
      const list = (D.theses || []).filter((x) => (x.topics || []).includes(n.t.name)).sort((a, b) => (b.year || 0) - (a.year || 0));
      return `<p class="kg-k"><i style="background:${n.color}"></i>${n.t.years || ""}</p><h3>${n.t.name}<small>${list.length} 篇</small></h3>
        <ol>${list.map((x) => `<li><a href="${x.url || "#"}" target="_blank" rel="noopener"><span class="y">${x.year_label || ""}</span><span class="tt">${x.title}${waiting(x) ? '<em>頁面還沒上架</em>' : ""}</span></a></li>`).join("")}</ol>`;
    }
    function thesis(p) {
      svg.selectAll(".kg-p").classed("pick", (d) => d === p);
      const back = tNodes[sel] || p.owners[0];
      const panel = $("kg-panel");
      panel.innerHTML = `<p class="kg-k">${p.th.year_label || ""}</p><h3 class="kg-title">${p.th.title}</h3>
        <p class="kg-tags">${p.owners.map((o) => `<button type="button" class="kg-tag" data-i="${o.i}" style="--c:${o.color}">${o.t.name}</button>`).join("")}</p>
        ${p.th.url ? `<a class="kg-open" href="${p.th.url}" target="_blank" rel="noopener">${waiting(p.th) ? "看老師的論文清單" : "打開論文頁面"}</a>` : ""}
        ${back ? `<button type="button" class="kg-back" data-i="${back.i}">‹ 回到〈${back.t.name}〉</button>` : ""}`;
      panel.querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => { lastTouch = now(); select(+b.dataset.i); }));
    }
    /* 閒著的時候，自己一個一個議題逛 */
    function tour() {
      if (!alive || !grown || busy || reducedMotion() || !tNodes.length) return;
      if (now() - lastTouch < (auto ? 2500 : 7000) || now() - tourAt < (auto ? 3200 : 7000) / rate) return;
      select((sel + 1) % tNodes.length);
    }
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1, { from: "vr" }); return; }
      // 議題的圓從螢幕裡飛出來，變成下一段的獎章
      const D0 = $("day").getBoundingClientRect();
      const dots = tNodes.map((n) => {
        const c = [...document.querySelectorAll("#kg-svg .kg-t")].find((g) => g.__data__ === n).querySelector("circle").getBoundingClientRect();
        const d = h("i", { class: "fx-dot", "aria-hidden": "true" });
        d.style.cssText = `left:${c.left - D0.left}px;top:${c.top - D0.top}px;width:${c.width}px;height:${c.height}px;background:${n.color}`;
        $("day-fx").append(d);
        return d;
      });
      Sfx.play("whoosh");
      gsap.to(".kg-screen, .kg-panel", { opacity: 0, duration: .25 });
      gsap.to(dots, { scale: 1.3, duration: .26, ease: "power2.out", onComplete: () => go(current + 1, { from: "vr", dots }) });
    }
    function leave() {
      alive = false;
      busy = false;
      clearInterval(timer);
      pend.forEach((t) => t.kill());
      pend = [];
      if (growTL) { growTL.kill(); growTL = null; }
      if (sim) { sim.stop(); sim.on("tick", null); sim = null; }
      if (ro) { ro.disconnect(); ro = null; }
      svg = null;
    }
    window.addEventListener("bigtext", () => { if (alive) { layout(); fit(); } });
    return { enter, out, leave, warm };
  })();

  /* =====================================================================
     音效：用瀏覽器即時合成（不另外下載檔案）。按「開始」之後才會出聲，喇叭按鈕可以關
     ===================================================================== */
  const Sfx = (() => {
    let ctx = null, on = true, last = {};
    function ac() {
      if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }
    function tone(freq, dur = .15, type = "sine", vol = .08, when = 0, slide = 0) {
      const c = ac(); if (!c) return;
      const t = c.currentTime + when;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + .05);
    }
    function noise(dur = .2, vol = .08, freq = 2000, when = 0, q = 1) {
      const c = ac(); if (!c) return;
      const t = c.currentTime + when;
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = vol;
      src.connect(f).connect(g).connect(c.destination);
      src.start(t);
    }
    const kit = {
      tap: () => tone(740, .09, "sine", .045, 0, 1.5),
      pop: () => { tone(523, .12, "triangle", .06, 0, 1.6); tone(784, .1, "sine", .03, .05); },
      chime: () => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, .7, "sine", .045, i * .08)),
      whoosh: () => noise(.7, .07, 700, 0, .7),
      paper: () => noise(.35, .05, 2600, 0, 2),
      shutter: () => { noise(.05, .25, 3500, 0, 1.5); noise(.07, .18, 1600, .06, 1.5); },
      flash: () => tone(3200, .35, "sine", .02, 0, .4),
      door: () => { noise(.4, .03, 300, 0, 3); tone(140, .35, "triangle", .03, .05, .8); },
      honk: () => { tone(415, .16, "square", .035); tone(415, .24, "square", .035, .2); },
      eject: () => { noise(.6, .035, 500, 0, 2); tone(110, .55, "sawtooth", .012, 0, 1.15); },
      boom: () => { noise(.9, .08, 260, 0, .8); tone(70, .6, "sine", .07, 0, .5); },
      step: () => noise(.06, .03, 900, 0, 2),
      unlock: () => { tone(659, .12, "square", .025); tone(988, .25, "square", .025, .1); },
      rain: () => { noise(4.2, .045, 2600, 0, .5); noise(4.2, .03, 900, .1, .6); },
      grow: () => [784, 988, 1175].forEach((f, i) => tone(f, .35, "sine", .03, i * .06)),
    };
    function play(name, gap = 0) {
      if (!on || !kit[name]) return;
      const now = performance.now();
      if (gap && now - (last[name] || 0) < gap) return;
      last[name] = now;
      try { kit[name](); } catch { /* 瀏覽器不支援就算了 */ }
    }
    return { play, set(v) { on = v; }, unlock() { ac(); } };
  })();

  /* =====================================================================
     12:30 先是這十年的成績（教學優良、TAICHI、譯作……）一個一個蹦出來，再來是學生給的稱號和隱藏成就
     ===================================================================== */
  const Trophies = (() => {
    let tl = null, items = [];
    const ICON = {
      稱號: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"/></svg>',
      成就: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v4a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M12 13v4M8 21h8l-1-4H9z"/></svg>',
    };
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const nick = (D.copy.nicknames || []).filter((n) => msgOf(n.name)).map((n) => ({ t: n.word, q: n.text, who: n.name, kind: "稱號" }));
      const ach = (D.copy.achievements || []).filter((a) => msgOf(a.name)).map((a) => ({ t: a.title, q: a.text, who: a.name, kind: "成就" }));
      const F = D.copy.facts || {}, hon = (F.honors || []).slice(0, 4);
      const tiny = (t) => (t && t.length > 14 ? t.split("《")[0] : t || "");
      items = nick.concat(ach);
      $("day-2d").innerHTML = `
        <section class="tr-scene" aria-label="12:30 成績和稱號">
          <div class="tr-hon" id="tr-hon">
            <div class="tr-hs">${hon.map(([n, l, t], i) => `<div class="tr-h c${i}"><b>${n}</b><span>${l}</span><small>${tiny(t)}</small></div>`).join("")}</div>
            ${F.award ? `<p class="tr-award">${F.award.replace(/。$/, "")}</p>` : ""}
          </div>
          <div class="tr-grid" id="tr-grid">${items.map((x, i) => `<button type="button" class="tr-medal k-${x.kind === "稱號" ? "a" : "b"}" data-i="${i}" aria-label="${x.t}">
            <span class="tr-ico">${ICON[x.kind]}</span><b>${x.t}</b></button>`).join("")}</div>
          <div class="tr-toast" id="tr-toast" aria-live="polite"></div>
        </section>`;
      hint("點獎章，看是誰給的");
      document.querySelectorAll(".tr-medal").forEach((b) => b.addEventListener("click", (e) => { ripple(e.clientX, e.clientY); unlock(+b.dataset.i, true); }));
      busy = false;
      const medals = [...document.querySelectorAll(".tr-medal")], cs = [...document.querySelectorAll(".tr-h")];
      const dots = opts.dots || [];
      gsap.set("#tr-grid", { autoAlpha: 0 });
      if (reducedMotion()) {
        dots.forEach((d) => d.remove());
        tl = gsap.timeline().call(() => { $("tr-hon").hidden = true; gsap.set("#tr-grid", { autoAlpha: 1 }); medals.forEach((m) => m.classList.add("on")); toast(0); }, null, 5);
        autoNext(11000);
        return;
      }
      const t0 = flyIn(dots, cs);
      tl = gsap.timeline();
      gsap.set(".tr-award", { autoAlpha: 0 });
      cs.forEach((c, i) => {
        const b = c.querySelector("b"), n = +b.textContent, o = { v: 0 }, at = t0 + i * .3;
        b.textContent = "0";
        gsap.set(c, { scale: 0 });
        tl.fromTo(c, { scale: dots.length ? .85 : 0, rotate: dots.length ? 0 : -25 }, { scale: 1, rotate: 0, duration: .55, ease: "back.out(2.4)", immediateRender: false }, at)
          .to(o, { v: n, duration: .5, ease: "power1.out", onUpdate: () => { b.textContent = Math.round(o.v); } }, at + .1)
          .call(() => Sfx.play("unlock"), null, at + .15);
      });
      const hold = t0 + cs.length * .3 + .3;
      tl.fromTo(".tr-award", { y: 30, scale: .9, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: .45, ease: "back.out(2)" }, hold)
        .call(() => Sfx.play("chime"), null, hold);
      const b0 = hold + (auto ? 3.4 : 4.6);
      tl.to(cs, { scale: 0, rotate: 20, duration: .3, stagger: .06, ease: "back.in(1.8)" }, b0)
        .to(".tr-award", { scale: .8, autoAlpha: 0, duration: .25 }, b0)
        .set("#tr-grid", { autoAlpha: 1 }, b0 + .4)
        .fromTo(medals, { scale: .2, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, stagger: .02, duration: .35, ease: "back.out(2)" }, b0 + .4);
      tl.call(ready, null, b0 + 1);
      if (!auto) { tl.call(() => unlock(0), null, b0 + 1.2); return; }
      medals.forEach((m, i) => tl.call(() => unlock(i, false, true), null, b0 + .75 + i * .11));
      const b1 = b0 + .75 + medals.length * .11 + .1;
      const pick = [0, items.findIndex((x) => x.t === "男神"), items.findIndex((x) => /衛生紙/.test(x.t))].filter((i, k, a) => i >= 0 && a.indexOf(i) === k);
      let at = b1;
      pick.forEach((i) => { tl.call(() => unlock(i, true, false, true), null, at); at += readFor(items[i].t + items[i].q, 4.6); });
      tl.call(() => autoNext(100), null, at);
    }
    /* 從 11:00 螢幕飛出來的圓：前四個變成成績，其他散開 */
    function flyIn(dots, cs) {
      if (!dots.length) return .25;
      const W = innerWidth, H = innerHeight;
      const rects = cs.map((c) => c.getBoundingClientRect());
      dots.forEach((d, i) => {
        const r = d.getBoundingClientRect(), t = rects[i];
        if (t) {
          gsap.to(d, { x: t.left + t.width / 2 - (r.left + r.width / 2), y: t.top + t.height / 2 - (r.top + r.height / 2), scale: t.width / d.offsetWidth, backgroundColor: getComputedStyle(cs[i]).backgroundColor, duration: .6, ease: "power3.inOut", delay: i * .06 });
          gsap.to(d, { autoAlpha: 0, duration: .15, delay: .75 + i * .3, onComplete: () => d.remove() });
        } else gsap.to(d, { x: (Math.random() - .5) * W * 1.3, y: (Math.random() - .5) * H * 1.3, scale: .4, autoAlpha: 0, duration: .9, ease: "power2.out", onComplete: () => d.remove() });
      });
      return .72;
    }
    function unlock(i, manual, quiet, show) {
      const m = document.querySelector(`.tr-medal[data-i="${i}"]`);
      if (!m) return;
      const fresh = !m.classList.contains("on");
      m.classList.add("on");
      if (fresh || manual) {
        gsap.fromTo(m, { scale: 1.35, rotate: -10 }, { scale: 1, rotate: 0, duration: .6, ease: "elastic.out(1.2, .4)" });
        Sfx.play(fresh ? "unlock" : "tap");
      }
      if (!quiet) toast(i);
      if (document.querySelectorAll(".tr-medal.on").length === items.length && !document.querySelector(".tr-scene.all")) {
        document.querySelector(".tr-scene").classList.add("all");
        if ((manual && !show) || !auto) setTimeout(() => egg("achievements", "全部解鎖", `${items.length} 個稱號與成就，都是同學給老師的。`), 600);
      }
    }
    function toast(i) {
      const x = items[i];
      const el = $("tr-toast");
      if (!x || !el) return;
      el.innerHTML = `<span class="tr-k">${x.kind === "稱號" ? "稱號解鎖" : "成就解鎖"}</span><b>${x.t}</b><span class="tr-q">「${x.q}」— ${x.who}</span>`;
      gsap.fromTo(el, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .35, ease: "back.out(2)" });
    }
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1); return; }
      if (tl) tl.kill();
      gsap.to(".tr-medal, .tr-h, .tr-toast, .tr-award", { y: -14, opacity: 0, duration: .35, stagger: .008, ease: "power2.in", overwrite: true });
      gsap.delayedCall(.18, () => punchTo("places"));
    }
    function leave() { if (tl) tl.kill(); document.querySelectorAll(".fx-dot").forEach((x) => x.remove()); busy = false; }
    return { enter, out, leave };
  })();

  /* =====================================================================
     16:30 照片：閃光燈一閃，拍立得幫大家拍一張，接著一直吐出照片
     ===================================================================== */
  const Photos = (() => {
    let list = [], idx = 0, alive = false, loop = null, intro = null, boost = 0, geo = null, viewing = false, onResize = null, wait = null, resume = null;
    const o = { off: 0 };
    // 往回拖：x 是把整條繩子往右拉了多少（0 就是最新的那一張）
    const drag = { x: 0, on: false, moved: false };
    const CAMERA = `<svg viewBox="0 0 240 170" aria-hidden="true">
      <rect x="10" y="20" width="220" height="140" rx="22" fill="#f4f1ea" stroke="#1c1a22" stroke-width="4"/>
      <rect x="10" y="118" width="220" height="42" rx="0" fill="#e7e2d8"/><path d="M10 118h220" stroke="#1c1a22" stroke-width="3"/>
      <path d="M10 138a22 22 0 0 0 22 22h176a22 22 0 0 0 22-22" fill="none" stroke="#1c1a22" stroke-width="4"/>
      <rect x="60" y="150" width="120" height="6" rx="3" fill="#1c1a22"/>
      <g class="pz-rainbow"><rect x="104" y="20" width="8" height="98" fill="#ff6c2f"/><rect x="112" y="20" width="8" height="98" fill="#ffe800"/><rect x="120" y="20" width="8" height="98" fill="#00a95c"/><rect x="128" y="20" width="8" height="98" fill="#0078bf"/></g>
      <circle cx="120" cy="78" r="38" fill="#1c1a22"/><circle cx="120" cy="78" r="26" fill="#3a4466"/><circle cx="112" cy="70" r="7" fill="#9fb7d9" opacity=".8"/>
      <rect x="168" y="34" width="44" height="26" rx="5" fill="#1c1a22"/><rect class="pz-bulb" x="172" y="38" width="36" height="18" rx="3" fill="#e9eef6"/>
      <circle cx="40" cy="44" r="9" fill="#ff48b0" stroke="#1c1a22" stroke-width="3"/>
    </svg>`;
    /* 自動播放時間短：從每一年挑幾張，讓 2019 到 2026 都出現 */
    const pickEven = (a, n) => (a.length <= n ? a : Array.from({ length: n }, (_, k) => a[Math.round(k * (a.length - 1) / (n - 1))]));
    /* 照片先抓好、解碼好，輪到它的時候才不會一片黑 */
    const ahead = new Map();
    function fetchPhoto(p) {
      if (!p || ahead.has(p)) return ahead.get(p);
      const img = h("img", { alt: p.caption || "", decoding: "async", draggable: "false" });
      const done = new Promise((ok) => {
        img.addEventListener("load", () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(ok), { once: true });
        img.addEventListener("error", ok, { once: true });
        setTimeout(ok, 8000);
      });
      loadPhoto(img, p);
      ahead.set(p, { img, done });
      return ahead.get(p);
    }
    function warm() { (auto ? pickEven(sortedPhotos(), 10) : sortedPhotos()).slice(0, 4).forEach(fetchPhoto); }
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      list = auto ? pickEven(sortedPhotos(), 10) : sortedPhotos();
      idx = 0; boost = 0; o.off = 0; viewing = false; alive = true; geo = null;
      Object.assign(drag, { x: 0, on: false, moved: false });
      $("day-2d").innerHTML = `
        <section class="pz-scene" id="pz-scene" aria-label="16:30 大家拍的照片">
          <p class="pz-year" id="pz-year" aria-hidden="true"></p>
          <div class="pz-line" id="pz-line" aria-hidden="true"></div>
          <div class="pz-strip" id="pz-strip"></div>
          <div class="pz-cam" id="pz-cam">${CAMERA}<span class="pz-speed" id="pz-speed" aria-hidden="true"></span></div>
          <div class="pz-view" id="pz-view" role="dialog" aria-label="照片大圖" hidden><button type="button" class="pz-close" aria-label="關閉大圖">×</button><img alt=""><p></p></div>
        </section>`;
      hint("左右拖拉，可以回頭看照片");
      const sc = $("pz-scene");
      $("pz-view").addEventListener("click", (e) => { if (e.target === e.currentTarget || e.target.closest(".pz-close")) closeView(); });
      sc.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) pull(-e.deltaX); else push(Math.abs(e.deltaY)); }, { passive: true });
      bindDrag(sc);
      measure();
      onResize = () => measure();
      window.addEventListener("resize", onResize);
      gsap.ticker.add(tick);
      busy = false;
      if (!list.length) return;
      if (reducedMotion()) {
        for (let k = 0; k < list.length; k++) { eject(true); o.off += geo.slot; }
        applyOff();
        ready();
        autoNext(9000);
        return;
      }
      if (opts.from === "punch") {
        // 剛剛 14:00 已經閃過燈、拍過了，直接開始吐
        wait = gsap.delayedCall(1.25, () => { wait = null; measure(); cycle(); });
        gsap.from("#pz-cam", { scale: .3, autoAlpha: 0, duration: .5, delay: 1.2, ease: "back.out(2)" });
        gsap.delayedCall(4, () => { if (alive) ready(); });
        autoNext(30000);
        return;
      }
      // 一進來：拍立得對著你，閃光燈一閃，你被拍了一張
      const cam = $("pz-cam"), C = cam.getBoundingClientRect(), S = sc.getBoundingClientRect();
      const dx = S.left + S.width / 2 - (C.left + C.width / 2), dy = S.top + S.height * .46 - (C.top + C.height / 2);
      const big = Math.min(2.2, (S.width * .5) / C.width, (S.height * .42) / C.height);
      const flash = h("div", { class: "fx-flash" });
      $("day-fx").append(flash);
      const smile = h("p", { class: "pz-smile" }, "看這裡，笑一個");
      sc.append(smile);
      gsap.set("#pz-line", { autoAlpha: 0 });
      intro = gsap.timeline()
        .fromTo(cam, { x: dx, y: dy, scale: big * .8, autoAlpha: 0 }, { scale: big, autoAlpha: 1, duration: .5, ease: "back.out(1.6)" })
        .fromTo(smile, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .3 }, .25)
        .call(() => Sfx.play("flash"), null, .8)
        .to(".pz-bulb", { attr: { fill: "#fff6c4" }, duration: .4 }, .8)
        .call(() => Sfx.play("shutter"), null, 1.3)
        .set(flash, { autoAlpha: 1 }, 1.3)
        .set(smile, { autoAlpha: 0 }, 1.3)
        .to(flash, { autoAlpha: 0, duration: 1.6, ease: "power2.out" }, 1.4)
        .to(".pz-bulb", { attr: { fill: "#e9eef6" }, duration: .4 }, 1.5)
        .to(cam, { x: 0, y: 0, scale: 1, duration: .9, ease: "power3.inOut" }, 1.8)
        .to("#pz-line", { autoAlpha: 1, duration: .4 }, 2.4)
        .call(() => { flash.remove(); smile.remove(); intro = null; measure(); cycle(); ready(); }, null, 2.75);
      autoNext(30000);
    }
    /* 照片的大小、出口和晾衣繩的位置，都跟著視窗算 */
    function measure() {
      const sc = $("pz-scene"), cam = $("pz-cam"), strip = $("pz-strip");
      if (!sc || !cam || intro) return;
      const S = sc.getBoundingClientRect();
      // 手機直式畫面窄，照片放大一點，才不會下半部空空的
      const W = Math.round(Math.max(92, Math.min(290, S.width * (S.width < 600 ? .6 : .27), S.height * .32)));
      sc.style.setProperty("--pz-w", `${W}px`);
      const C = cam.getBoundingClientRect();
      const old = geo;
      geo = { W, slot: Math.round(W * 1.16), slotX: C.left + C.width / 2 - S.left, lineY: C.top + C.height * .9 - S.top };
      strip.style.top = `${geo.lineY}px`;
      const ln = $("pz-line");
      ln.style.top = `${geo.lineY}px`;
      if (old && (old.W !== geo.W || Math.abs(old.slotX - geo.slotX) > 1)) {
        o.off = o.off / old.slot * geo.slot;
        [...strip.children].forEach((el) => { el.style.left = `${+el.dataset.k * geo.slot + geo.slotX - W / 2}px`; });
        applyOff();
      }
    }
    /* 一張一張吐：從出口滑出來 → 等照片抓好、顯影 → 顯影完才沿著繩子往左移一格 */
    function cycle() {
      if (!alive || !geo) return;
      if (idx >= list.length) { loop = null; ready(); if (auto) autoNext(1600); else hint("洗完了。左右拖拉，可以回頭看照片"); return; }
      const p = list[idx], fig = eject(false), me = loop = gsap.timeline({ onComplete: cycle });
      list.slice(idx, idx + 2).forEach(fetchPhoto);   // 先抓後面兩張
      const Y = $("pz-year"), y = fig.dataset.y;
      if (Y && y && Y.textContent !== y) { Y.textContent = y; gsap.fromTo(Y, { scale: .6, autoAlpha: 0, rotate: -6 }, { scale: 1, autoAlpha: 1, rotate: 0, duration: .5, ease: "back.out(2.4)" }); Sfx.play("pop"); }
      loop.fromTo(fig, { yPercent: -101 }, { yPercent: 0, duration: .65, ease: "power1.out" })
        .call(() => fig.parentNode.classList.add("out"))
        .addPause("+=0", () => {
          me.waiting = true;
          fetchPhoto(p).done.then(() => {
            if (!alive || loop !== me) return;
            me.waiting = false;
            fig.classList.add("dev");
            goOn();
          });
        })
        .to({}, { duration: 1.15 })   // 顯影
        .to(o, { off: (idx) * geo.slot, duration: .75, ease: "power2.inOut", onUpdate: applyOff });
      loop.timeScale(1 + boost);
      if (viewing || drag.on || resume) loop.pause();
    }
    /* 沒有人在拖、沒有在看大圖，照片也抓好了，才繼續洗下一張 */
    function goOn() { if (loop && alive && !loop.waiting && !viewing && !drag.on && !resume) loop.play(); }
    function eject(still) {
      const strip = $("pz-strip");
      if (!strip || !list.length || !geo) return null;
      const p = list[idx], k = idx;
      idx += 1;
      const hang = h("div", { class: `pz-hang${still ? " out" : ""}`, "data-k": k, style: `left:${k * geo.slot + geo.slotX - geo.W / 2}px;--sw:${(Math.random() * 2 - 1).toFixed(2)};--d:${(-Math.random() * 3).toFixed(2)}s` });
      const fig = h("figure", { class: `pz-photo${still ? " dev" : ""}`, tabindex: "0", role: "button", "aria-label": `看大圖：${p.caption || "照片"}` });
      if (p.year) fig.dataset.y = p.year;
      const img = fetchPhoto(p).img;
      fig.append(h("span", { class: "pz-img" }, img), h("figcaption", {}, `${p.year || ""}・${p.caption || ""}`));
      hang.append(fig);
      strip.append(hang);
      const open = () => { if (!drag.moved) view(p, img); };
      fig.addEventListener("click", open);
      fig.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); open(); } });
      if (!still) Sfx.play("eject", 380);
      return fig;
    }
    function applyOff() {
      const strip = $("pz-strip");
      if (!strip || !geo) return;
      strip.style.transform = `translate3d(${drag.x - o.off}px, 0, 0)`;
      if (!drag.x) return;
      // 往回看的時候，年份跟著畫面中間那張走
      const mid = $("pz-scene").clientWidth / 2, Y = $("pz-year");
      let best = null, bd = 1e9;
      for (const el of strip.children) { const d = Math.abs(parseFloat(el.style.left) + geo.W / 2 + drag.x - o.off - mid); if (d < bd) { bd = d; best = el; } }
      const y = best && best.firstChild.dataset.y;
      if (Y && y) Y.textContent = y;
    }
    /* 前後拖拉：往右拉看前面的照片。拖的時候先停，放手一下子沒動，再回到最新的那張繼續洗 */
    const maxBack = () => (geo ? Math.max(0, o.off - geo.slotX + geo.W / 2 + Math.min(60, geo.W * .25)) : 0);
    const clampX = (x) => Math.max(0, Math.min(maxBack(), x));
    function pull(dx) {
      if (!alive || viewing || intro || !geo) return;
      hold();
      drag.x = clampX(drag.x + dx);
      applyOff();
      release();
    }
    function hold() {
      gsap.killTweensOf(drag);
      if (resume) { resume.kill(); resume = null; }
      if (loop) loop.pause();
    }
    function release() {
      if (resume) resume.kill();
      resume = gsap.delayedCall(idx >= list.length && !loop ? 1e6 : 2.6, () => {
        gsap.to(drag, { x: 0, duration: .8, ease: "power2.inOut", onUpdate: applyOff, onComplete: () => { resume = null; goOn(); } });
      });
    }
    function bindDrag(sc) {
      let d = null;
      sc.addEventListener("pointerdown", (e) => {
        drag.moved = false;
        if (e.target.closest(".pz-view, button") || intro || !geo) return;
        d = { id: e.pointerId, x: e.clientX, from: drag.x, lx: e.clientX, lt: performance.now(), v: 0 };
      });
      sc.addEventListener("pointermove", (e) => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.x;
        if (!drag.on) {
          if (Math.abs(dx) < 7) return;
          drag.on = drag.moved = true;
          hold();
          try { sc.setPointerCapture(e.pointerId); } catch { /* 指標已經放開 */ }
          sc.classList.add("grab");
        }
        const n = performance.now();
        d.v = d.v * .6 + (e.clientX - d.lx) / Math.max(1, n - d.lt) * .4;
        d.lx = e.clientX; d.lt = n;
        drag.x = clampX(d.from + dx);
        applyOff();
      });
      const up = (e) => {
        if (!d || e.pointerId !== d.id) return;
        const v = d.v;
        d = null;
        if (!drag.on) return;
        drag.on = false;
        sc.classList.remove("grab");
        gsap.to(drag, { x: clampX(drag.x + v * 260), duration: .7, ease: "power3.out", onUpdate: applyOff });
        release();
      };
      sc.addEventListener("pointerup", up);
      sc.addEventListener("pointercancel", up);
      sc.addEventListener("click", (e) => { if (drag.moved) { e.stopPropagation(); e.preventDefault(); drag.moved = false; } }, true);
    }
    /* 滾動、滑動：吐得更快，放手後慢慢回到原本的速度 */
    function push(a) {
      if (!alive || viewing || intro) return;
      boost = Math.min(7, boost + a * .012);
    }
    function tick(time, dtMs) {
      if (!alive) return;
      const dt = Math.min(.1, (dtMs || 16) / 1000);
      boost *= Math.exp(-dt * 1.1);
      if (boost < .02) boost = 0;
      if (loop && !viewing) loop.timeScale(1 + boost);
      const sp = $("pz-speed"), cam = $("pz-cam");
      if (sp) sp.textContent = boost > .3 ? `×${(1 + boost).toFixed(1)}` : "";
      if (cam) cam.classList.toggle("fast", boost > 1.5);
    }
    function view(p, img) {
      const v = $("pz-view");
      viewing = true;
      if (loop) loop.pause();
      v.querySelector("img").src = img.src || "";
      v.querySelector("img").alt = p.caption || "";
      v.querySelector("p").textContent = `${p.date_label || p.year || ""}・${p.caption || ""}`;
      v.hidden = false;
      v.querySelector(".pz-close").focus();
      if (p.stem === (D.copy.eggs || {}).coffee_photo) egg("coffee", "反戴帽子喝咖啡", "大家都記得這一張。");
      if (!reducedMotion()) gsap.from(v.querySelector("img"), { scale: .7, rotate: -4, autoAlpha: 0, duration: .4, ease: "back.out(1.8)" });
    }
    function closeView() {
      const v = $("pz-view");
      if (!v || v.hidden) return;
      v.hidden = true;
      viewing = false;
      goOn();
    }
    function key(e) {
      if (e.type !== "keydown") return;
      if (e.key === "Escape") closeView();
      if (e.key === "ArrowDown") { e.preventDefault(); push(120); }
    }
    function stop() {
      alive = false;
      if (loop) { loop.kill(); loop = null; }
      if (intro) { intro.kill(); intro = null; }
      if (wait) { wait.kill(); wait = null; }
      if (resume) { resume.kill(); resume = null; }
      gsap.killTweensOf(drag);
      gsap.ticker.remove(tick);
      if (onResize) window.removeEventListener("resize", onResize);
      $("day-fx").querySelectorAll(".fx-flash").forEach((x) => x.remove());
    }
    function out() {
      if (busy) return;
      busy = true;
      stop();
      if (reducedMotion()) { go(current + 1); return; }
      // 照片從中間被衝開，數字跳出來，後面換成黃昏的 813
      document.querySelectorAll(".pz-hang").forEach((el) => {
        const r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - innerWidth / 2;
        el.style.animation = "none";
        gsap.to(el, { x: (dx < 0 ? -1 : 1) * innerWidth * .35, y: 60 + Math.random() * 80, rotate: (Math.random() - .5) * 40, opacity: 0, duration: .6, ease: "power2.in" });
      });
      gsap.to("#pz-cam, #pz-year, #pz-line", { opacity: 0, duration: .4 });
      gsap.delayedCall(.25, () => punchTo("meeting"));
    }
    function leave() { stop(); busy = false; }
    return { enter, out, leave, key, warm };
  })();

  /* =====================================================================
     老師口袋裡的歌單：14:00 抓到影子就掉出一段
     ===================================================================== */
  const Songs = (() => {
    let got = new Set();
    try { got = new Set(JSON.parse(localStorage.getItem("day-songs") || "[]").filter(Number.isInteger)); } catch { /* 無痕模式 */ }
    const list = () => ((D.copy.ktv || {}).songs || []);
    function parts(n) {
      const L = list().length, out = [];
      let k = 0;
      for (let i = 0; i < n; i++) {
        const m = Math.ceil((L - k) / (n - i));
        out.push(Array.from({ length: m }, (_, j) => k + j));
        k += m;
      }
      return out;
    }
    function add(ids) {
      ids.forEach((i) => got.add(i));
      try { localStorage.setItem("day-songs", JSON.stringify([...got])); } catch { /* 無痕模式 */ }
    }
    return { list, parts, add, has: (i) => got.has(i), count: () => list().filter((_, i) => got.has(i)).length };
  })();

  /* =====================================================================
     14:00 常出沒的地點：老師的影子跑來跑去，抓到一次，口袋掉出一段歌單
     ===================================================================== */
  const Places = (() => {
    let places = [], caught = new Set(), runTL = null, autoCatch = 0, stopped = false, at = 0, parts = [], opened = 0, timers = [], played = new Set();
    const SPOT = [.17, .5, .83];
    const SHADOW = `<svg viewBox="0 0 90 140" aria-hidden="true"><ellipse cx="45" cy="132" rx="34" ry="7" class="sh-ground"/>
      <g class="sh-body"><circle cx="45" cy="34" r="26"/><path d="M22 92c0-26 10-40 23-40s23 14 23 40v8H22z"/>
      <g class="sh-leg l"><rect x="30" y="96" width="12" height="32" rx="6"/></g><g class="sh-leg r"><rect x="48" y="96" width="12" height="32" rx="6"/></g>
      <g class="sh-arm l"><rect x="14" y="60" width="11" height="32" rx="5.5"/></g><g class="sh-arm r"><rect x="65" y="60" width="11" height="32" rx="5.5"/></g></g></svg>`;
    const ART = (p) => /813/.test(p) ? `<svg viewBox="0 0 120 120" aria-hidden="true"><rect x="26" y="10" width="68" height="100" rx="2" fill="#8f9294"/><rect x="31" y="15" width="58" height="95" rx="2" fill="#f7f5f0"/><ellipse cx="60" cy="30" rx="13" ry="7" fill="#dfe5e8"/><text x="60" y="33.4" text-anchor="middle" font-size="9" font-weight="700" fill="#4b5157" font-family="Bricolage Grotesque, sans-serif">0813</text><rect x="45" y="41" width="30" height="27" fill="#33373b"/><rect x="46.5" y="42.5" width="27" height="24" fill="#f4f6f3"/><text x="60" y="51" text-anchor="middle" font-size="6" font-weight="700" fill="#3f7a5a" font-family="Noto Sans TC, sans-serif">傳播學院</text><text x="60" y="59.5" text-anchor="middle" font-size="6" font-weight="700" fill="#3f7a5a" font-family="Noto Sans TC, sans-serif">陳 宜 秀</text><circle cx="81" cy="76" r="3" fill="#b4b7ba"/><rect x="72" y="74.8" width="9" height="2.4" rx="1.2" fill="#b4b7ba"/></svg>`
      : /車/.test(p) ? `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M24 70l12-22h46l14 22z" fill="#9fb7d9"/><path d="M14 70h92a6 6 0 0 1 6 6v14H8V76a6 6 0 0 1 6-6z" fill="#f4f1ea" stroke="#22324a" stroke-width="2"/><circle cx="34" cy="92" r="10" fill="#26242b"/><circle cx="86" cy="92" r="10" fill="#26242b"/></svg>`
      : `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M14 46 60 18l46 28z" fill="#ad4f36"/><rect x="20" y="46" width="80" height="64" fill="#efe2cf"/><rect x="32" y="60" width="16" height="18" fill="#3f4954"/><rect x="72" y="60" width="16" height="18" fill="#3f4954"/><rect x="52" y="78" width="16" height="32" fill="#6b4a2d"/><text x="60" y="42" text-anchor="middle" font-size="13" font-weight="700" fill="#fffdf6" font-family="Noto Sans TC, sans-serif">藝中</text></svg>`;
    const later = (fn, ms) => { timers.push(setTimeout(fn, ms / PACE)); };
    const alive = () => !!document.querySelector(".sh-scene");
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const wait = opts.from === "punch" ? 1.05 : 0;
      places = (D.copy.places || []).filter((p) => msgOf(p.name)).slice(0, 3);
      caught = new Set(); stopped = false; at = 0; opened = 0;
      parts = Songs.parts(Math.max(1, places.length));
      const songs = Songs.list();
      $("day-2d").innerHTML = `
        <section class="sh-scene" aria-label="14:00 常出沒的地點">
          <div class="sh-stage" id="sh-stage">
            ${places.map((p, i) => `<div class="sh-place" style="left:${SPOT[i] * 100}%" data-i="${i}">${ART(p.place)}<b>${p.place}</b></div>`).join("")}
            <button type="button" class="sh-shadow" id="sh-shadow" aria-label="老師的影子，點它">${SHADOW}<span class="sh-face">${TEACHER_FACE}</span></button>
            <div class="sh-floor" aria-hidden="true"></div>
          </div>
          <div class="sh-quote" id="sh-quote" aria-live="polite"></div>
          <div class="sh-book" id="sh-book" role="group" aria-label="老師口袋裡的歌單">
            <p class="sh-book-k"><span>口袋裡的歌單</span><span class="sh-book-n" id="sh-book-n">抓到 0／${places.length}</span></p>
            <ol class="sh-songs">${songs.map((t, i) => `<li class="sh-song" data-i="${i}"><button type="button" class="sh-sbtn" disabled><span class="n">${i + 1}.</span><span class="sh-lock" aria-hidden="true">？？？</span><span class="sh-name">${t}</span></button></li>`).join("")}</ol>
            <p class="sh-from" id="sh-from">— ${(D.copy.ktv || {}).from || ""}</p>
          </div>
        </section>`;
      hint("點影子，抓住老師");
      $("sh-shadow").addEventListener("click", (e) => { ripple(e.clientX, e.clientY); catchIt(false); });
      played = new Set();
      document.querySelectorAll(".sh-sbtn").forEach((b) => b.addEventListener("click", () => listen(+b.closest(".sh-song").dataset.i)));
      busy = false;
      if (!places.length) return;
      if (!reducedMotion()) {
        gsap.fromTo(".sh-place", { y: 60, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: .1, duration: .5, delay: wait, ease: "back.out(1.8)" });
        gsap.fromTo(".sh-book", { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .5, delay: wait + .25, ease: "back.out(1.6)" });
      }
      later(run, 600 + wait * 1000);
      later(ready, 1500 + wait * 1000);
    }
    const stageW = () => ($("sh-stage") || {}).clientWidth || 600;
    function run() {
      if (!alive()) return;
      stopped = false;
      const sh = $("sh-shadow");
      sh.classList.remove("got");
      sh.setAttribute("aria-label", "老師的影子，點它");
      if (runTL) runTL.kill();
      runTL = gsap.timeline({ repeat: -1 });
      // 在幾個地方之間亂跑；還沒找過的地方，停久一點
      for (let k = 0; k < 6; k++) {
        let nx = Math.floor(Math.random() * places.length);
        if (nx === at) nx = (nx + 1) % places.length;
        const from = at, to = nx;
        at = nx;
        const dx = (SPOT[to] - SPOT[from]) * stageW();
        runTL.call(() => { sh.style.setProperty("--face", dx < 0 ? -1 : 1); sh.classList.add("run"); Sfx.play("step", 200); })
          .to(sh, { left: `${SPOT[to] * 100}%`, duration: Math.max(.6, Math.abs(dx) / 420), ease: "power1.inOut" })
          .call(() => sh.classList.remove("run"))
          .to(sh, { autoAlpha: .35, duration: .2 })
          .to(sh, { autoAlpha: 1, duration: .2, delay: caught.has(to) ? .4 : 1 });
      }
      clearTimeout(autoCatch);
      if (auto) autoCatch = setTimeout(() => { if (!stopped && alive()) catchIt(true); }, 1400 / rate);
    }
    function nearest() {
      const sh = $("sh-shadow");
      const x = (parseFloat(getComputedStyle(sh).left) || 0) / stageW();
      let best = 0, bd = 9;
      SPOT.forEach((s, i) => { if (i < places.length && Math.abs(s - x) < bd) { bd = Math.abs(s - x); best = i; } });
      return best;
    }
    function catchIt(auto) {
      if (stopped || caught.size >= places.length) return;
      stopped = true;
      clearTimeout(autoCatch);
      if (runTL) runTL.kill();
      const sh = $("sh-shadow");
      let i = nearest();
      // 自動播放時，直接帶去還沒找過的地方
      if (auto && caught.has(i)) { const left = places.map((_, k) => k).filter((k) => !caught.has(k)); i = left[Math.floor(Math.random() * left.length)]; }
      at = i;
      gsap.to(sh, { left: `${SPOT[i] * 100}%`, autoAlpha: 1, duration: auto ? .5 : .3 });
      sh.classList.remove("run");
      const q = $("sh-quote");
      const p = places[i];
      if (caught.has(i)) {
        Sfx.play("tap");
        q.innerHTML = `<span class="k">${p.place}・這裡找過了</span>老師又溜走了，去別的地方找找看`;
        gsap.fromTo(q, { y: 8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .3 });
        later(() => { if (alive()) run(); }, 1300);
        return;
      }
      sh.classList.add("got");
      sh.setAttribute("aria-label", "抓到老師了");
      Sfx.play("pop");
      caught.add(i);
      document.querySelectorAll(".sh-place").forEach((el) => el.classList.toggle("on", +el.dataset.i === i));
      q.innerHTML = `<span class="k">${auto ? "老師在這裡" : "抓到了"}・${p.place}</span>「${p.text}」<small>— ${p.name}</small>`;
      gsap.fromTo(q, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .4, ease: "back.out(2)" });
      $("sh-book-n").textContent = `抓到 ${caught.size}／${places.length}`;
      const part = parts[opened] || [];
      opened += 1;
      dropSlip(part, sh);
      if (caught.size === places.length) {
        later(() => {
          $("sh-book").classList.add("all");
          const K = D.copy.ktv || {};
          if (K.message) {
            const q = $("sh-quote");
            q.innerHTML = `<span class="k">歌單全部找回來了</span>「${K.message}」<small>— ${K.from || ""}</small>`;
            gsap.fromTo(q, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .4, ease: "back.out(2)" });
          }
          if (!auto) egg("places", "歌單拼好了", `${places.map((x) => x.place).join("、")}都找到了。口袋裡的歌單全部攤開了，點一首，到 YouTube 聽。`, 7000);
          autoNext(K.message ? readFor(K.message) * 1000 : 3000);
        }, readFor(p.text) * 1000);
      } else later(() => { if (alive()) run(); }, readFor(p.text) * 1000 + (auto ? 0 : 1200));
    }
    /* 影子的口袋掉出一張紙條，飛進下面的歌單 */
    function dropSlip(part, from) {
      const names = part.map((k) => `〈${Songs.list()[k]}〉`).join("");
      if (reducedMotion() || !part.length) { reveal(part); return; }
      const sc = document.querySelector(".sh-scene"), book = $("sh-book");
      const S = sc.getBoundingClientRect(), F = from.getBoundingClientRect(), B = book.getBoundingClientRect();
      const slip = h("div", { class: "sh-slip", "aria-hidden": "true" }, `♪ ${names}`);
      sc.append(slip);
      Sfx.play("paper");
      gsap.timeline()
        .fromTo(slip, { x: F.left + F.width / 2 - S.left, y: F.top + F.height * .5 - S.top, xPercent: -50, rotate: -18, scale: .3, autoAlpha: 0 },
          { y: `-=${Math.min(70, F.top - S.top - 20)}`, rotate: 6, scale: 1, autoAlpha: 1, duration: .5, ease: "back.out(2)" })
        .to(slip, { x: B.left + B.width / 2 - S.left, y: B.top + 10 - S.top, rotate: 0, scale: .55, autoAlpha: 0, duration: .55, ease: "power2.in" }, "+=.55")
        .call(() => { slip.remove(); reveal(part); });
    }
    function reveal(part) {
      Songs.add(part);
      part.forEach((k, j) => {
        const li = document.querySelector(`.sh-song[data-i="${k}"]`);
        if (!li) return;
        later(() => {
          li.classList.add("open");
          li.querySelector(".sh-sbtn").disabled = false;
          Sfx.play("unlock", 60);
          if (!reducedMotion()) gsap.fromTo(li, { scale: 1.25, rotate: -3 }, { scale: 1, rotate: 0, duration: .45, ease: "back.out(2.4)" });
        }, j * 200);
      });
    }
    function listen(i) {
      const name = Songs.list()[i];
      if (!name || !Songs.has(i)) return;
      const id = SONG_VIDEOS[name];
      document.querySelectorAll(".sh-song").forEach((li) => li.classList.toggle("on", +li.dataset.i === i));
      Sfx.play("tap");
      note(`<b>♪ ${name}</b>${id ? `<a class="note-yt" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">到 YouTube 聽這首</a>` : ""}`, 5200);
      played.add(i);
      const K = D.copy.ktv || {};
      if (played.size === Songs.list().length && K.fact) setTimeout(() => egg("ktv", "七首都點過了", K.fact), 900);
    }
    /* 觀景窗對準老師，喀嚓一聲，接到 16:30 的拍立得 */
    function out() {
      if (busy) return;
      busy = true;
      stopped = true;
      clearTimeout(autoCatch);
      if (runTL) runTL.kill();
      if (reducedMotion()) { go(current + 1); return; }
      const sh = $("sh-shadow");
      sh.classList.remove("run");
      gsap.set(sh, { autoAlpha: 1 });
      Photos.warm();
      const r = sh.getBoundingClientRect(), W = $("day").clientWidth, H = $("day").clientHeight;
      const m = Math.max(40, r.width * .7);
      const vf = h("div", { class: "fx-vf", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"));
      const flash = h("div", { class: "fx-flash" });
      flash.style.visibility = "hidden";
      $("day-fx").append(vf, flash);
      gsap.timeline()
        .set(vf, { left: r.left - m, top: r.top - m * .6, width: r.width + m * 2, height: r.height + m * 1.1 })
        .fromTo(vf.children, { x: (i) => (i % 2 ? 1 : -1) * W * .3, y: (i) => (i < 2 ? -1 : 1) * H * .25, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: .5, ease: "power3.out" })
        .call(() => Sfx.play("flash"), null, .3)
        .call(() => {
          Sfx.play("shutter");
          vf.remove();
          gsap.fromTo(flash, { autoAlpha: 1 }, { autoAlpha: 0, duration: .9, ease: "power1.out", onComplete: () => flash.remove() });
          punchTo("photos");
        }, null, .75);
    }
    function leave() {
      clearTimeout(autoCatch);
      timers.forEach(clearTimeout);
      timers = [];
      if (runTL) runTL.kill();
      stopped = true;
      busy = false;
    }
    return { enter, out, leave };
  })();

  /* 口袋歌單裡每首歌的 YouTube 影片（官方上傳）；版權方多半不給別的網站嵌入，所以開新分頁聽 */
  const SONG_VIDEOS = {
    "山丘": "rVEMTxg_LrU", "我的背包": "s3AmqV6VlE0", "酒後的心聲": "Y1H22SMnS5M", "台北今夜冷清清": "naI_GG5nxGQ",
    "鬼迷心竅": "wF0kCGbuVT4", "問": "HgqlVxxJcls", "領悟": "RhfUGpEp9to",
  };   // 歌名 → YouTube 影片 ID（官方上傳）
  /* =====================================================================
     22:00 晚安：813 熄燈、煙火、片尾名單
     ===================================================================== */
  const Ending = (() => {
    let raf = 0, alive = false, cv, ctx, stars = [], sparks = [], lastBurst = 0, rollTL = null, rollIntro = null, timers = [], quietUntil = 0;
    function enter(opts = {}) {
      const names = [...new Set((D.messages || []).map((m) => m.name))];
      const N = D.copy.next_stop || { items: [] };
      $("day-2d").innerHTML = `
        <section class="en-scene" aria-label="22:00 晚安">
          <canvas class="en-sky" id="en-sky"></canvas>
          <div class="en-title" id="en-title">
            <p class="en-k">2017 — 2026</p>
            <h2><button type="button" id="en-hooray">宜秀老師，退休快樂</button></h2>
            <p class="en-s">謝謝您，這十年。</p>
          </div>
          <div class="en-roll" id="en-roll-box" aria-label="片尾名單"><div class="en-roll-in" id="en-roll">
            <p class="en-h">這份禮物來自</p>
            <ul class="en-names">${names.map((n) => `<li>${n}</li>`).join("")}</ul>
            <p class="en-h">老師的下一站</p>
            <p class="en-next">${(N.items || []).map((x) => `<button type="button" class="en-hobby" data-n="${x}">${x}</button>`).join("")}</p>
            <p class="en-h">數位內容碩士學程的學生們</p>
          </div></div>
          <div class="en-acts" id="en-acts"><button type="button" class="day-btn" id="en-again">再看一次</button><a class="day-btn ghost" href="#board">去佈告欄留言</a></div>
        </section>`;
      $("day-card").innerHTML = "";
      hint("點夜空放煙火");
      $("en-again").addEventListener("click", () => go(0, { jump: true }));
      $("en-hooray").addEventListener("click", (e) => { burst(e.clientX, e.clientY - 40, 120); egg("confetti", "退休快樂", "謝謝您，這十年。", 4000); });
      document.querySelectorAll(".en-hobby").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation();
        burst(e.clientX, e.clientY, 40);
        if (b.dataset.n === "木工") {
          const p = photoByStem((D.copy.eggs || {}).woodwork_photo);
          if (p) { egg("woodwork", "木工老師", `<img class="note-img" alt="帶大學生做木工的老師">${p.caption || ""}`); loadPhoto($("day-note").querySelector("img"), p); }
        }
      }));
      cv = $("en-sky");
      ctx = cv.getContext("2d");
      size();
      window.addEventListener("resize", size);
      cv.addEventListener("pointerdown", (e) => burst(e.clientX, e.clientY, 70));
      busy = false;
      alive = true;
      quietUntil = Infinity;   // 鏡頭還沒退遠之前先不放煙火
      loop();
      // 夜裡的研究大樓：從 813 的窗戶退出來 → 熄燈 → 煙火 → 片名 → 名單往上捲（大樓和燈由 World.nightStart 負責）
      const tlx = rollIntro = gsap.timeline();
      gsap.set(".en-title, .en-roll, .en-acts", { autoAlpha: 0 });
      if (reducedMotion()) { gsap.set(".en-title, .en-roll, .en-acts", { autoAlpha: 1 }); quietUntil = 0; return; }
      const t0 = opts.from === "window" ? 4.4 : 2.8;
      tlx.call(() => { for (let k = 0; k < 5; k++) timers.push(setTimeout(() => alive && burst(innerWidth * (.2 + Math.random() * .6), innerHeight * (.12 + Math.random() * .25), 90), k * 420)); }, null, t0)
        .fromTo(".en-title", { autoAlpha: 0, y: 24, scale: .94 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.1, ease: "back.out(1.4)" }, t0 + .5)
        .to(".en-roll", { autoAlpha: 1, duration: .8 }, t0 + 2)
        .to(".en-acts", { autoAlpha: 1, duration: .6 }, t0 + 2.6)
        .call(roll, null, t0 + 2);
      quietUntil = performance.now() / 1000 + t0 / PACE;
    }
    function roll() {
      const box = $("en-roll-box"), inn = $("en-roll");
      if (!box || !inn) return;
      const dist = inn.scrollHeight + box.clientHeight;
      rollTL = gsap.fromTo(inn, { y: box.clientHeight }, { y: -inn.scrollHeight, duration: dist / 23, ease: "none", repeat: -1 });
      box.addEventListener("pointerenter", () => rollTL && rollTL.pause());
      box.addEventListener("pointerleave", () => rollTL && rollTL.resume());
    }
    function size() {
      if (!cv) return;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round(innerWidth * innerHeight / 5000) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight * .7, r: Math.random() * 1.3 + .3, p: Math.random() * 6 }));
    }
    function burst(x, y, n) {
      if (reducedMotion()) return;
      Sfx.play("boom", 300);
      const hues = [330, 45, 190, 140, 270, 15];
      const hue = hues[Math.floor(Math.random() * hues.length)];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3.5;
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, hue: hue + Math.random() * 30 });
      }
    }
    function loop() {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const t = performance.now() / 1000;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const s of stars) {
        ctx.globalAlpha = .4 + Math.sin(t * 2 + s.p) * .3;
        ctx.fillStyle = "#e8eeff";
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter";
      sparks = sparks.filter((p) => p.life > 0);
      for (const p of sparks) {
        p.x += p.vx; p.y += p.vy; p.vy += .04; p.vx *= .985; p.vy *= .985; p.life -= .012;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = `hsl(${p.hue}, 95%, 65%)`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      if (t > quietUntil && t - lastBurst > 1.15 && !reducedMotion()) { lastBurst = t - Math.random() * .4; burst(innerWidth * (.1 + Math.random() * .8), innerHeight * (.1 + Math.random() * .34), 80); }
    }
    function leave() {
      alive = false;
      cancelAnimationFrame(raf);
      if (rollTL) rollTL.kill();
      if (rollIntro) rollIntro.kill();
      timers.forEach(clearTimeout);
      timers = [];
      window.removeEventListener("resize", size);
      sparks = [];
      busy = false;
    }
    return { enter, leave };
  })();

  /* 背景音樂：訪客按了才播；最後一段換成結尾曲 */
  const SOUND_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.8c2 1.8 2 4.6 0 6.4M19.2 6c3.6 3.3 3.6 8.7 0 12"/></svg>`;
  const SOUND_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="x" d="m16.5 9.5 5 5m0-5-5 5"/></svg>`;
  const Music = (() => {
    let on = false;
    function sync() {
      const a = $("bgm");
      const tracks = D && D.music && D.music.tracks;
      const btn = $("day-music");
      if (btn) {
        btn.setAttribute("aria-pressed", String(on));
        btn.setAttribute("aria-label", on ? "關掉聲音" : "開啟聲音");
        btn.title = on ? "聲音開著，按一下靜音" : "目前靜音，按一下開聲音";
        if (btn.dataset.on !== String(on)) { btn.dataset.on = String(on); btn.innerHTML = on ? SOUND_ON : SOUND_OFF; }
      }
      if (!a || !tracks) return;
      if (!on || !active || document.hidden || held) { a.pause(); return; }
      const src = new URL(tracks[current >= SCENES.length - 2 ? "ending" : "main"], location.href).href;
      const start = () => {
        a.src = src;
        a.volume = 0;
        a.play().then(() => gsap.to(a, { volume: .32, duration: 1.6 })).catch(blocked);
      };
      if (a.src !== src) {
        gsap.killTweensOf(a);
        if (a.paused || !a.src) start();
        else gsap.to(a, { volume: 0, duration: 1.1, onComplete: start });
      } else if (a.paused) { a.volume = .32; a.play().catch(blocked); }
    }
    document.addEventListener("visibilitychange", sync);
    let held = false;
    /* 瀏覽器不准播才算靜音；換曲子時被打斷不算 */
    function blocked(e) { if (e && e.name === "NotAllowedError") { on = false; sync(); } }
    return {
      toggle() { on = !on; Sfx.set(on); sync(); },
      start() { on = true; Sfx.set(true); Sfx.unlock(); sync(); },
      hold(v) { held = v; sync(); },
      sync, available: () => !!(D && D.music && D.music.tracks),
    };
  })();

  /* 還在做的場景：先放預告 */
  const Soon = {
    enter(s) {
      $("day-3d").style.opacity = "0";
      busy = false;
      const text = {
        meeting: "同學陸陸續續進來，一位一位坐上那張鐵椅；有些是背影，有些是剪影，留言像很多段對話一樣飄出來。",
        coffee: "掉進咖啡裡：底片顆粒、襯線字，照片一張張沖洗出來。",
        ktv: "霓虹的 KTV：大家的話像卡拉 OK 字幕，一個字一個字亮起。",
        question: "「老師，接下來要去哪裡玩？」羊毛氈的小場景，一個興趣一個。",
      }[s.slug] || "";
      $("day-2d").innerHTML = `<section class="soon"><p class="soon-k">${s.time}・${s.part}</p><h2>${s.label}</h2><p>${text}</p><p class="soon-note">原型到這裡。這一段還在製作中。</p>
        <div class="soon-acts"><button type="button" class="day-btn" id="soon-restart">從頭再走一次</button><a class="day-btn ghost" href="#board">去佈告欄</a></div></section>`;
      $("soon-restart").addEventListener("click", () => go(0, { jump: true }));
      hint("");
      if (!reducedMotion()) gsap.from(".soon > *", { autoAlpha: 0, y: 20, stagger: .08, duration: .45, ease: "back.out(2)" });
    },
  };

  function show(data, slug) {
    D = data;
    if (!ui) ui = buildUI();
    active = true;
    $("day-music").hidden = !Music.available();
    document.body.classList.add("view-day");
    if (slug === "ktv") slug = "places";   // 舊的 19:00 KTV 連結，改到 17:30
    const i = Math.max(0, SCENES.findIndex((s) => s.slug === slug));
    if (!started) { poster(i); return; }
    if (i !== current) go(i, { jump: true });
  }
  /* 定格的封面：校門口的畫面停著，按「開始」才播 */
  let started = false;
  function poster(target) {
    if (current !== 0) go(0, { jump: true });
    document.querySelectorAll(".day-poster").forEach((x) => x.remove());
    $("day").classList.add("posing");
    const btn = h("button", { type: "button", class: "day-start", id: "day-start" }, h("span", { class: "tri", "aria-hidden": "true" }), "開始");
    const el = h("div", { class: "day-poster", role: "dialog", "aria-label": "宜秀老師的政大十年" },
      h("p", { class: "dp-k" }, "2017 — 2026"),
      h("h1", { class: "dp-t" }, "宜秀老師的政大十年"),
      h("p", { class: "dp-s" }, "陪老師過一天：從校門口到研究大樓 813"),
      btn,
      h("div", { class: "dp-opts", html: `${SEG}<button class="day-big" type="button" data-big aria-pressed="false">大字</button>${SPD}` }),
      h("p", { class: "dp-n" }, "有音樂。點空白處，就往下走"),
      h("a", { class: "dp-board", href: "#board" }, "直接看佈告欄"));
    $("day").append(el);
    syncMode(); syncRate();
    BigText.sync();
    setTimeout(() => VR.warm(), 500);
    btn.focus();
    btn.addEventListener("click", () => {
      started = true;
      notReady(14000);
      $("day").classList.remove("posing");
      Music.start();
      gsap.to(el, { autoAlpha: 0, scale: 1.04, duration: .5, ease: "power2.in", onComplete: () => el.remove() });
      if (target === 0) World.play();
      else go(target, { jump: true });
    });
  }
  function hide() {
    if (!active) return;
    active = false;
    document.body.classList.remove("view-day");
    const s = SCENES[current];
    if (s) leave(s);
    current = -1;
    Music.sync();
  }

  return { show, hide };
})();
