/* 「813 的一天」：宜秀老師在政大的一天，每一段都在一個畫面裡自動播放，也可以動手玩。
   07:00 學校門口（3D）→ 09:00 書桌打開筆電（3D）→ 11:00 同一台筆電上的論文地圖 → 12:30 稱號與成就
   → 14:00 開會，對話摺成信（3D）→ 16:30 照片自動輪播 → 17:30 常出沒的地點（躲貓貓，找回歌單）
   → 熄燈 → 22:00 晚安（煙火與片尾名單）。 */
window.Day = (() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = () => matchMedia("(pointer: coarse)").matches;
  if (window.gsap) gsap.ticker.lagSmoothing(0);
  let D = null;
  let ui = null;
  let active = false;
  let current = -1;
  let busy = false;

  const SCENES = [
    { slug: "gate", time: "07:00", label: "學校門口", icon: "gate" },
    { slug: "desk", time: "09:00", label: "打開電腦", icon: "laptop" },
    { slug: "vr", time: "11:00", label: "論文知識網", icon: "laptop" },
    { slug: "trophies", time: "12:30", label: "隱藏成就", icon: "gate" },
    { slug: "meeting", time: "14:00", label: "開會", icon: "chair" },
    { slug: "photos", time: "16:30", label: "照片", icon: "photo" },
    { slug: "places", time: "17:30", label: "常出沒的地點", icon: "pin" },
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

  /* ---------- 外框：行程表、字卡、提示、下一站 ---------- */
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
        <button class="day-auto" id="day-auto" type="button" aria-pressed="true">自動播放</button>
        <span class="day-eggs" id="day-eggs" aria-live="polite"></span>
        <a class="day-exit" href="#board">佈告欄</a>
      </header>
      <div class="day-card" id="day-card" aria-live="polite"></div>
      <footer class="day-bottom">
        <p class="day-hint" id="day-hint"></p>
        <button class="day-next" id="day-next" type="button">下一站</button>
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
    $("day-next").addEventListener("click", () => { if (!busy) next(); });
    $("day-prev").addEventListener("click", () => prev());
    $("day-music").addEventListener("click", () => Music.toggle());
    const ab = $("day-auto");
    const syncAuto = () => {
      ab.setAttribute("aria-pressed", String(auto));
      ab.textContent = auto ? "自動播放" : "自己逛";
      $("day").dataset.mode = auto ? "auto" : "explore";
      if (lastSay) headline(lastSay);
    };
    syncAuto();
    ab.addEventListener("click", () => { auto = !auto; try { localStorage.setItem("day-auto", auto ? "1" : "0"); } catch { /* 無痕 */ } syncAuto(); if (auto) autoNext(5000); else clearTimeout(autoTimer); });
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
        // 第一次出現時探出頭一下，讓人知道這裡可以回去
        if (!prevPeeked && !reducedMotion()) { prevPeeked = true; pb.classList.add("peek"); setTimeout(() => pb.classList.remove("peek"), 2200); }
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
  function card(scene, title) {
    const el = $("day-card");
    el.innerHTML = `<span class="k">${scene.time}・${scene.label}</span>${title ? `<span class="v">${title}</span>` : ""}`;
    if (reducedMotion()) return;
    gsap.fromTo(el, { autoAlpha: 0, y: -12 }, { autoAlpha: 1, y: 0, duration: .5, ease: "back.out(2)" });
  }
  const hint = (text) => { $("day-hint").textContent = text; };
  let lastSay = "";
  function sayText(key) {
    const F = D.copy.facts || {}, st = D.stats || {};
    const nicks = (D.copy.nicknames || []).filter((n) => msgOf(n.name)).map((n) => n.word);
    const T = {
      gate: ["5 點起床，7 點就到學校", "按一下車子：叭叭！"],
      desk: ["", "行事曆、書架、時鐘，都藏了東西"],
      cal: [`${F.semesters} 個學期，${F.course_records} 門課`, "行事曆、書架、時鐘，都藏了東西"],
      vr: [`${st.theses_total} 篇論文，${(D.topics || []).length} 個議題`, "點一個議題，看它的論文"],
      trophies: [nicks.length > 1 ? `${nicks[0]}、${nicks[1]}，都是大家給的稱號` : "大家給老師的稱號", "點獎章，看是誰給的"],
      meeting: ["教學像種樹，來的人越多，門外開得越滿", "點門外的信箱，讀大家的信"],
      photos: [`${(D.photos || []).length} 張合照，一張接一張洗出來`, "往下滾，拍立得吐得更快"],
      places: ["抓到影子，口袋掉出歌單", "點影子，抓住老師"],
      placesDone: ["口袋裡那張沒拿出來的歌單", "點一首歌，到 YouTube 聽"],
    }[key] || ["", ""];
    return auto ? T[0] : T[1];
  }
  function headline(key) {
    lastSay = key;
    const s = SCENES[current];
    if (s) card(s, sayText(key));
  }
  function note(html, ms = 3600) {
    const el = $("day-note");
    el.innerHTML = html;
    el.hidden = false;
    gsap.fromTo(el, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .3, ease: "back.out(2)" });
    clearTimeout(note.t);
    note.t = setTimeout(() => gsap.to(el, { autoAlpha: 0, duration: .25, onComplete: () => { el.hidden = true; } }), ms);
  }

  function clearNote() {
    const el = $("day-note");
    clearTimeout(note.t);
    if (!el || el.hidden) return;
    gsap.killTweensOf(el);
    el.hidden = true;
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
  let auto = true;
  try { auto = localStorage.getItem("day-auto") !== "0"; } catch { /* 無痕 */ }
  let autoTimer = 0, autoMs = 0;
  function autoNext(ms) {
    clearTimeout(autoTimer);
    autoTimer = 0;
    autoMs = ms;
    if (!auto || current >= SCENES.length - 1) return;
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
    if (s.slug === "gate") World.toDesk();
    else if (s.slug === "desk") World.dive();
    else if (s.slug === "vr") VR.out();
    else if (s.slug === "trophies") Trophies.out();
    else if (s.slug === "meeting") go(current + 1, { from: "meeting" });
    else if (s.slug === "photos") Photos.out();
    else if (s.slug === "places") Places.out();
  }
  function prev() {
    if (busy || current <= 0 || document.querySelector(".day-poster")) return;
    go(current - 1, { jump: true, back: true });
  }
  function go(i, opts = {}) {
    clearTimeout(autoTimer);
    autoTimer = 0;
    const leaving = SCENES[current];
    if (leaving) leave(leaving);
    current = i;
    lastSay = "";
    clearNote();          // 上一站的彩蛋和小卡片，不要帶到下一站
    const s = SCENES[i];
    setPlan();
    $("day").dataset.scene = s.slug;
    if (history.replaceState && location.hash !== `#day-${s.slug}`) history.replaceState(null, "", `#day-${s.slug}`);
    $("day-fx").querySelectorAll(".fx-paper, .fx-dialog").forEach((el) => { if (!gsap.isTweening(el)) el.remove(); });
    if (["gate", "desk", "meeting"].includes(s.slug)) World.enter(opts);
    else if (s.slug === "vr") { World.enter(opts); VR.enter(opts); }
    else if (s.slug === "trophies") Trophies.enter(opts);
    else if (s.slug === "photos") Photos.enter(opts);
    else if (s.slug === "places") Places.enter(opts);
    else if (s.slug === "end") Ending.enter(opts);
    else Soon.enter(s);
    Music.sync();
  }
  function leave(s) {
    if (["gate", "desk", "meeting"].includes(s.slug)) World.pause();
    if (s.slug === "vr") { VR.leave(); World.pause(); }
    if (s.slug === "trophies") Trophies.leave();
    if (s.slug === "photos") Photos.leave();
    if (s.slug === "places") Places.leave();
    if (s.slug === "end") Ending.leave();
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
    let floorMesh, planeMesh, stack, topSheet, hovered = null, labelsBuilt = false, intro = null, chase = null, outsideWorld = null;
    let keyLight, hemiLight, officeChair, cupsGroup, doorG, calG, mailG, peachG, setClock = () => {}, mode = "morning";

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
      // 木地板
      const floorTex = tex(512, 512, (ctx, w, hh) => {
        ctx.fillStyle = "#c9996a"; ctx.fillRect(0, 0, w, hh);
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i % 2 ? "#c48f5e" : "#d0a274"; ctx.fillRect(0, i * 64, w, 62);
          ctx.fillStyle = "rgba(90,50,20,.22)"; ctx.fillRect(0, i * 64 + 62, w, 2);
          ctx.fillRect(((i * 197) % 400) + 40, i * 64, 2, 62);
        }
      });
      floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping;
      floorTex.repeat.set(2.5, 2.5);
      floorMesh = put(room, rboxGeo(6.1, .12, 5.3, .04), new T.MeshStandardMaterial({ map: floorTex, roughness: .6 }), 0, -.06, 0, false);
      // 牆（後牆有窗洞，不擋陽光）
      const wallM = mat(COL.wall);
      const backPieces = [[-3.05, .6, -1.6, 2.8], [1.98, 3.05, -1.6, 2.8], [.6, 1.98, -1.6, .95], [.6, 1.98, 2.05, 2.8]];
      for (const [x1, x2, y1, y2] of backPieces) {
        const yy1 = Math.max(0, y1);
        const m = put(room, rboxGeo(x2 - x1, y2 - yy1, .14, .03), wallM, (x1 + x2) / 2, (yy1 + y2) / 2, -2.67, false);
        m.receiveShadow = true;
      }
      put(room, rboxGeo(.14, 2.8, 5.3, .03), mat(COL.wall2), -3.12, 1.4, 0, true);
      rb(room, 6.1, .12, .05, COL.woodD, 0, .06, -2.58, .02);
      rb(room, .05, .12, 5.2, COL.woodD, -3.03, .06, 0, .02);
      // 窗框＋窗外的早晨（研究大樓）
      for (const [w, hh, x, y] of [[1.46, .07, 1.29, .95], [1.46, .07, 1.29, 2.05], [.07, 1.14, .6, 1.5], [.07, 1.14, 1.98, 1.5], [.04, 1.1, 1.29, 1.5]]) rb(room, w, hh, .16, COL.white, x, y, -2.66, .02);
      rb(room, 1.6, .06, .3, COL.white, 1.29, .92, -2.55, .02);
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
      const view = tex(512, 400, (ctx, w, hh) => {
        const g = ctx.createLinearGradient(0, 0, 0, hh);
        g.addColorStop(0, "#9fc4e8"); g.addColorStop(.75, "#f6dcc3"); g.addColorStop(1, "#f3e6d4");
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.beginPath(); ctx.ellipse(120, 70, 70, 18, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e8dccb"; ctx.fillRect(250, 120, 190, 280);
        ctx.fillStyle = "#c98f6c";
        for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) ctx.fillRect(266 + c * 34, 138 + r * 32, 18, 16);
        ctx.fillStyle = "#8aa57c";
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(20 + i * 90, 400, 52, Math.PI, 0); ctx.fill(); }
      });
      face(room, 1.42, 1.12, view, 1.29, 1.5, -2.74);
      // 窗外地面＋幾棟方塊建築，紙飛機會飛過
      put(outside, new T.PlaneGeometry(30, 18), mat(0xb3c7a0), 1, -.7, -9, false).rotation.x = -Math.PI / 2;
      const gateOut = buildGate(outside, 1.4, -8.2, .42);
      gateOut.g.position.y = -.7;
      for (const [x, z, w, hh, c] of [[-3.2, -6.5, 1.6, 2.6, 0xe8dccb], [5.6, -9, 2.2, 3.6, 0xefe2cf], [6.5, -13, 2, 4.4, 0xe8dccb]]) {
        rb(outside, w, hh, w, c, x, hh / 2 - .7, z, .08);
        for (let i = 0; i < 2; i++) rb(outside, .5, .5, .5, COL.sage, x - w / 2 - .4 + i * (w + .8), -.45, z + w / 2, .2);
      }

      // 地毯
      cy(room, 1.6, 1.6, .02, COL.sage, .1, .01, .25, 48);
      cy(room, 1.3, 1.3, .021, 0xbfcdb2, .1, .012, .25, 48);
      // 書桌
      const desk = new T.Group();
      rb(desk, 2.3, .07, .86, COL.woodL, .5, .76, -2.12, .03);
      for (const [x, z] of [[-.58, -1.75], [1.58, -1.75], [1.58, -2.48]]) rb(desk, .07, .73, .07, COL.woodD, x, .365, z, .02);
      rb(desk, .55, .7, .8, COL.wall2, -.35, .36, -2.12, .05);
      rb(desk, .45, .04, .03, COL.woodD, -.35, .5, -1.71, .01);
      rb(desk, .45, .04, .03, COL.woodD, -.35, .25, -1.71, .01);
      // L 的另一段：從主桌右端往前接出來，中間隔著老師和來談的人
      rb(desk, .62, .07, 1.2, COL.woodL, 1.52, .76, -1.12, .03);
      for (const [x, z] of [[1.27, -.56], [1.79, -.56]]) rb(desk, .07, .73, .07, COL.woodD, x, .365, z, .02);
      room.add(desk);
      colliders.push([-.75, -2.7, 1.7, -1.62]);
      colliders.push([1.18, -1.75, 1.88, -.48]);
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
      cups.position.set(1.42, .8, -1.5);
      cy(cups, .085, .07, .17, COL.clay, 0, .085, 0, 24);
      cy(cups, .075, .075, .005, 0x6b4a2d, 0, .165, 0, 24);
      cy(cups, .09, .09, .15, COL.navy, .22, .075, -.18, 24);
      cy(cups, .08, .08, .005, 0x4a2f1c, .22, .148, -.18, 24);
      const steam = [];
      for (let i = 0; i < 3; i++) {
        const p = new T.Mesh(new T.SphereGeometry(.03, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 }));
        cups.add(p);
        steam.push({ m: p, off: i / 3 });
      }
      cups.userData.steam = steam;
      room.add(hotspot(cups, { label: "茶與咖啡", stand: [1.3, -1.35], act: cupsAct }));
      // 桌燈（晚上會用到）
      const lamp = new T.Group();
      lamp.position.set(-.45, .8, -2.35);
      cy(lamp, .12, .14, .04, COL.navy, 0, .02, 0);
      const arm = rb(lamp, .03, .55, .03, COL.navy, 0, .3, 0, .01);
      arm.rotation.z = .25;
      const head = cy(lamp, .06, .14, .14, COL.mustard, .12, .58, .05, 24);
      head.rotation.z = -.9;
      room.add(lamp);
      // 時鐘：早上 8 點，開會時換成下午 2 點
      const clockCanvas = document.createElement("canvas");
      clockCanvas.width = clockCanvas.height = 256;
      const clockTex = new T.CanvasTexture(clockCanvas);
      clockTex.encoding = T.sRGBEncoding;
      setClock = (hr, mn) => {
        const ctx = clockCanvas.getContext("2d");
        ctx.clearRect(0, 0, 256, 256);
        ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#22324a"; ctx.lineWidth = 12; ctx.stroke();
        ctx.fillStyle = "#22324a";
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.fillRect(128 + Math.sin(a) * 96 - 4, 128 - Math.cos(a) * 96 - 4, 8, 8); }
        const hand = (a, len, wd, c) => { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); ctx.stroke(); };
        hand((((hr % 12) + mn / 60) / 12) * Math.PI * 2, 58, 12, "#22324a");
        hand((mn / 60) * Math.PI * 2, 86, 8, "#ad4f36");
        clockTex.needsUpdate = true;
      };
      setClock(8, 0);
      const clockG = new T.Group();
      clockG.position.set(-.5, 2.25, -2.58);
      cy(clockG, .27, .27, .05, COL.navy, 0, 0, 0, 32).rotation.x = Math.PI / 2;
      face(clockG, .48, .48, clockTex, 0, 0, .03).material.transparent = true;
      room.add(hotspot(clockG, { label: "時鐘", stand: [-.5, -1.55], act: clockAct }));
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
      // 白板：今天的行程
      const board = new T.Group();
      board.position.set(-3.03, 1.55, -.75);
      board.rotation.y = Math.PI / 2;
      rb(board, 2.0, 1.25, .06, COL.white, 0, 0, 0, .03);
      const planTex = tex(1000, 620, (ctx, w, hh) => {
        ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "#ad4f36"; ctx.font = `700 64px "LXGW WenKai TC", serif`; ctx.fillText("今天的行程", 50, 90);
        ctx.font = `700 40px "LXGW WenKai TC", serif`;
        SCENES.slice(1).forEach((s, i) => {
          const y = 170 + i * 72;
          ctx.fillStyle = "#325bcc"; ctx.fillText(s.time, 60, y);
          ctx.fillStyle = "#303c33"; ctx.fillText(s.label, 230, y);
          ctx.font = `700 40px "LXGW WenKai TC", serif`;
        });
      });
      face(board, 1.92, 1.17, planTex, 0, 0, .035);
      rb(board, 1.0, .05, .1, COL.steel, 0, -.66, .05, .02);
      room.add(hotspot(board, { label: "今天的行程", stand: [-2.35, -.75], act: () => { const Q = (D.copy.eggs || {}).question; if (Q) egg("question", "白板角落的問題", Q); } }));
      // 書架：大家的論文
      const shelf = new T.Group();
      shelf.position.set(-2.45, 0, -2.3);
      rb(shelf, 1.0, 1.9, .05, COL.woodD, 0, .95, -.2, .02);
      for (const x of [-.48, .48]) rb(shelf, .05, 1.9, .42, COL.woodD, x, .95, 0, .02);
      const colors = [COL.clay, COL.navy, COL.mustard, COL.sage, COL.blue, 0xe9c0aa, COL.white, COL.sageD];
      let seed = 5;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let row = 0; row < 4; row++) {
        const y = .04 + row * .46;
        rb(shelf, .96, .04, .4, COL.woodD, 0, y, 0, .015);
        let x = -.44;
        while (x < .4) {
          const bw = .05 + rnd() * .05, bh = .26 + rnd() * .12;
          const book = rb(shelf, bw, bh, .3, colors[Math.floor(rnd() * colors.length)], x + bw / 2, y + .02 + bh / 2, 0, .012);
          book.userData.y = book.position.y;
          (shelf.userData.books = shelf.userData.books || []).push(book);
          if (rnd() > .86) book.rotation.z = .12;
          x += bw + .006;
        }
      }
      rb(shelf, .96, .04, .42, COL.woodD, 0, 1.9, 0, .015);
      room.add(hotspot(shelf, { label: "論文書架", stand: [-2.2, -1.55], act: booksAct }));
      colliders.push([-3, -2.7, -1.9, -2.0]);
      // 佈告欄
      const cork = new T.Group();
      cork.position.set(-1.25, 1.6, -2.58);
      rb(cork, 1.0, .75, .05, 0xc49a6c, 0, 0, 0, .03);
      const corkTex = tex(500, 375, (ctx, w, hh) => {
        ctx.fillStyle = "#c49a6c"; ctx.fillRect(0, 0, w, hh);
        for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(${i % 2 ? "0,0,0" : "255,255,255"},.08)`; ctx.fillRect((i * 97) % w, (i * 57) % hh, 3, 3); }
        for (const [c, x, y, r] of [["#f0e3bf", 40, 40, -4], ["#edcfc4", 200, 30, 3], ["#d5e0da", 340, 60, -2], ["#fffdf6", 90, 200, 2], ["#f0e3bf", 260, 210, -3]]) {
          ctx.save(); ctx.translate(x + 55, y + 55); ctx.rotate(r * Math.PI / 180);
          ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(-50, -48, 110, 110);
          ctx.fillStyle = c; ctx.fillRect(-55, -55, 110, 110);
          ctx.fillStyle = "rgba(48,60,51,.45)"; for (let k = 0; k < 3; k++) ctx.fillRect(-40, -25 + k * 20, 70 - k * 10, 6);
          ctx.fillStyle = "#ad4f36"; ctx.beginPath(); ctx.arc(0, -48, 7, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      });
      face(cork, .94, .69, corkTex, 0, 0, .03);
      room.add(hotspot(cork, { label: "佈告欄", stand: [-1.25, -1.5], text: "大家貼的便利貼都在佈告欄。看完這一天，也可以去貼一張。" }));
      // 老師的黑色辦公椅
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
      const back = rb(office, .52, .7, .09, COL.black, 0, .92, -.26, .05);
      back.rotation.x = .1;
      for (const x of [-.3, .3]) { rb(office, .035, .18, .035, 0x3a3842, x, .6, 0, .01); rb(office, .07, .04, .3, COL.black, x, .7, 0, .015); }
      room.add(office);
      colliders.push({ cx: .75, cz: -1.3, r: .36 });
      // 可以收起來的鐵椅：下午很多人會來坐
      const steel = new T.Group();
      steel.position.set(2.38, 0, -1.1);
      steel.rotation.y = -Math.PI / 2;
      for (const x of [-.19, .19]) {
        const f = rb(steel, .032, .48, .032, 0x9aa1a8, x, .24, .18, .01); f.rotation.x = .1;
        const r = rb(steel, .032, .98, .032, 0x9aa1a8, x, .49, -.18, .01); r.rotation.x = -.1;
      }
      rb(steel, .42, .035, .4, COL.steel, 0, .47, 0, .012);
      rb(steel, .4, .19, .03, COL.steel, 0, .85, -.22, .012);
      room.add(hotspot(steel, { label: "鐵椅", stand: [1.45, -.55], text: "這張可以收起來的鐵椅。下午 14:00，很多人會陸陸續續來坐。",
        meet: () => { const M = (D.copy.eggs || {}).meeting; if (M && msgOf(M.name)) egg("meeting", "開完會", `「${M.text}」— ${M.name}`); } }));
      colliders.push({ cx: 2.38, cz: -1.1, r: .34 });
      // 衛生紙（衛生紙補給站）
      const tissue = new T.Group();
      tissue.position.set(1.6, .8, -.72);
      tissue.rotation.y = 1.2;
      rb(tissue, .26, .1, .14, COL.white, 0, .05, 0, .02);
      rb(tissue, .26, .02, .14, COL.blue, 0, .02, 0, .008);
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
      rb(door, .08, 2.1, .95, COL.navy, 0, 1.05, 0, .03);
      cy(door, .035, .035, .08, COL.mustard, .06, 1.0, -.32, 12).rotation.z = Math.PI / 2;
      const plateTex = tex(256, 128, (ctx, w, hh) => { ctx.fillStyle = "#fffdf6"; ctx.fillRect(0, 0, w, hh); ctx.fillStyle = "#22324a"; ctx.font = `700 84px "Bricolage Grotesque", sans-serif`; ctx.textAlign = "center"; ctx.fillText("813", w / 2, 96); });
      face(door, .36, .18, plateTex, .05, 1.65, 0, Math.PI / 2);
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
        setTimeout(() => setClock(mode === "meeting" ? 14 : 7, 0), 3500);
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
      headline("gate");
      hint("點車子按喇叭；點研究大樓，走進去");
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
      gateTL = gsap.timeline({ paused: !started, onComplete: () => { parked = true; autoNext(1400); } })
        .call(() => { if (sky.w > 0) Sfx.play("rain"); }, null, 0)
        .to(sky, { w: 0, duration: 3.6, ease: "sine.inOut", onUpdate: () => applyWeather(sky.w) }, .7)
        .to(car.position, { x: 5.8, duration: 3.4, ease: "power1.inOut" }, .3)
        .to(camPos, { x: CAMPUS_X - 1, duration: 3.8, ease: "sine.inOut" }, .3)
        .to(look, { x: CAMPUS_X + 1.5, duration: 3.8, ease: "sine.inOut" }, .3)
        .to(car.rotation, { y: Math.PI / 2, duration: .45, ease: "power1.inOut" }, 3.6)
        .to(car.position, { z: 3.2, duration: 1, ease: "power1.in" }, 3.8)
        .to(car.position, { x: 1.5, z: -2.6, duration: .9, ease: "power1.out" }, 4.8)
        .to(car.rotation, { y: Math.PI * .75, duration: .9 }, 4.8);
    }
    const gate = { cam: null, look: null };
    function gateClick(e) {
      raycaster.setFromCamera(ndc(e), camera);
      if (raycaster.intersectObject(car, true).length) { honk(e); return; }
      if (raycaster.intersectObjects(campus.userData.tower, false).length) { toDesk(); return; }
      if (raycaster.intersectObject(campus.userData.gate, true).length) {
        gsap.fromTo(campus.userData.gate.scale, { y: .92 }, { y: 1, duration: .6, ease: "elastic.out(1.2, .4)" });
        note("<b>政大正門</b>紅褐色的石碑上，金色直書「國立政治大學」。", 3000);
      }
    }
    /* 鏡頭沿著研究大樓往上，鑽進 8 樓那扇亮著的 813 */
    function toDesk() {
      if (busy) return;
      busy = true;
      if (gateTL) { gateTL.kill(); gateTL = null; }
      if (reducedMotion()) { go(current + 1, { from: "gate" }); return; }
      const camPos = gate.cam, look = gate.look;
      const f = Math.max(1, Math.min(2, 1.45 / camera.aspect));
      gsap.timeline({ onComplete: () => {
        const flash = h("div", { class: "fx-flash" });
        $("day-fx").append(flash);
        gsap.fromTo(flash, { autoAlpha: 1 }, { autoAlpha: 0, duration: .8, onComplete: () => flash.remove() });
        go(current + 1, { from: "gate" });
      } })
        .to(camPos, { x: CAMPUS_X + campus.userData.w813.x, y: campus.userData.w813.y + .15, z: 4 + 3 * f, duration: 1.8, ease: "power2.inOut" }, 0)
        .to(look, { x: CAMPUS_X + campus.userData.w813.x, y: campus.userData.w813.y, z: -4, duration: 1.8, ease: "power2.inOut" }, 0)
        .to(camPos, { z: -3.2, duration: .7, ease: "power2.in" }, 1.8);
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
      document.querySelectorAll(".cal-pop, .fx-blink").forEach((x) => x.remove());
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
      headline("desk");
      hint("房間裡的東西都可以點；點筆電，看老師的螢幕");
      if (reducedMotion()) { fig.root.visible = true; sitDown(); autoNext(2500); return; }
      planeIn();
    }
    /* 紙飛機從窗外飛進來，停在書桌上 */
    function planeIn() {
      if (outsideWorld) outsideWorld.visible = true;
      planeMesh.visible = true;
      planeMesh.scale.setScalar(1);
      Sfx.play("whoosh");
      const curve = new T.CatmullRomCurve3([v3().set(2.4, 2.4, -8), v3().set(1.5, 1.7, -4.6), v3().set(1.29, 1.5, -2.67), v3().set(.85, 1.2, -2.15), v3().set(.2, .86, -1.95)]);
      const o = { u: 0 };
      chase = () => {
        const u = Math.min(1, o.u);
        const p = curve.getPointAt(u), ahead = curve.getPointAt(Math.min(1, u + .02));
        planeMesh.position.copy(p);
        if (u < .995) planeMesh.lookAt(ahead);
        planeMesh.rotateZ(Math.sin(u * 12) * .2 * (1 - u));
        const back = p.clone().sub(ahead).normalize().multiplyScalar(1.7).add(p).add(v3().set(0, .35, 0));
        camera.position.copy(back);
        camera.lookAt(p);
      };
      deskTL = gsap.timeline()
        .to(o, { u: 1, duration: 2.6, ease: "power1.inOut" })
        .call(() => {
          planeMesh.rotation.set(0, .6, 0);
          if (outsideWorld) outsideWorld.visible = false;
          moveCam(isoPos(), v3().set(cam.tx, cam.ty, cam.tz), 1.1, () => { chase = null; doorAndWalk(); });
        });
    }
    /* 老師打開門，走到書桌邊坐下 */
    function doorAndWalk() {
      fig.root.visible = true;
      Sfx.play("door");
      q(gsap.timeline().to(doorG.rotation, { y: -1.4, duration: .6, ease: "power2.out" }).to(doorG.rotation, { y: 0, duration: .7, ease: "bounce.out" }, 2.4));
      let looked = false;
      const look = () => {
        if (looked || mode !== "desk") return;
        looked = true;
        intro = null;
        me.face = -Math.PI / 2;
        calendarShow(true);
      };
      intro = { x: -2.3, z: 1.25, done: look };
      later(4.2, look);
    }
    /* 行事曆：翻過 18 個學期，再列出開過的課 */
    function calendarShow(flow) {
      const F = D.copy.facts;
      const years = [];
      for (let y = 106; years.length < (F.semesters || 18); y++) { years.push(`${y} 上`); if (years.length < (F.semesters || 18)) years.push(`${y} 下`); }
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
      if (flow) headline("cal");
      let closed = false;
      const done = () => {
        if (closed) return;
        closed = true;
        gsap.to(pop, { autoAlpha: 0, scale: .96, duration: .4, onComplete: () => pop.remove() });
        if (!flow || mode !== "desk") return;
        moveCam(isoPos(), v3().set(cam.tx, cam.ty, cam.tz), .9, () => {
          chase = null;
          // 自己逛：留在房間裡，換你點；自動播放：走到桌邊坐下、打開電腦
          if (!auto) { headline("desk"); return; }
          let sat = false;
          const sitOnce = () => { if (sat || mode !== "desk") return; sat = true; intro = null; sitDown(); };
          intro = { x: .75, z: -.66, done: sitOnce };
          later(5.2, sitOnce);
        });
      };
      pop.addEventListener("click", () => { if (!flow || !auto) done(); });
      if (reducedMotion()) { gsap.set("#cal-list", { autoAlpha: 1 }); if (flow) later(4, done); return; }
      // 從房間右側遠遠拍：老師站在行事曆左邊看著它，右邊留給清單（鏡頭視角窄，太近會被老師的頭塞滿）
      if (flow) moveCam(v3().set(2.5, 1.75, 1.3), v3().set(-3.03, 1.4, 0), 1);
      const o = { i: 0 };
      q(gsap.timeline({ onComplete: () => { if (flow) later(auto ? 1.8 : 4.2, done); } })
        .fromTo(".cal-card", { y: 30, autoAlpha: 0, rotateX: -20 }, { y: 0, autoAlpha: 1, rotateX: 0, duration: .5, ease: "back.out(1.6)" }, flow ? .8 : 0)
        .to(o, { i: years.length - 1, duration: auto ? 1.6 : 2.2, ease: "power1.in", onUpdate: () => {
          const k = Math.round(o.i);
          const sem = $("cal-sem");
          if (sem && sem.textContent !== years[k]) {
            sem.textContent = years[k];
            $("cal-n").textContent = `第 ${k + 1} 學期`;
            gsap.fromTo(".cal-page", { rotateX: 70 }, { rotateX: 0, duration: .12 });
            Sfx.play("paper", 90);
          }
        } })
        .fromTo("#cal-list", { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: .4 })
        .fromTo(".cal-row i", { width: 0 }, { width: (i, el) => el.style.getPropertyValue("--w"), duration: .6, stagger: .1, ease: "power2.out" }, "<.1"));
    }
    /* 走到桌邊坐下，接著打開電腦（自動播放才會走到這裡） */
    function sitDown() {
      const turn = fig.root.rotation.y + Math.atan2(Math.sin(Math.PI - fig.root.rotation.y), Math.cos(Math.PI - fig.root.rotation.y));
      Object.assign(me, { x: .75, vx: 0, vz: 0, face: fig.root.rotation.y, sit: true });
      if (reducedMotion()) { Object.assign(me, { z: -1.3, y: .03, face: Math.PI }); laptopReal.lid.rotation.x = LID_OPEN; laptopReal.screen.material.opacity = 1; return; }
      q(gsap.to(me, { z: -1.3, y: .03, face: turn, duration: .45, ease: "power2.out" }));
      q(gsap.to(cam, { k: .74, ty: .8, duration: 1.3, ease: "power2.inOut" }));
      later(1.15, dive);
    }
    /* 眨一下眼睛：閉上的那一瞬間換鏡頭，人和椅子就不會在鏡頭前穿模 */
    function blink(mid) {
      const el = h("div", { class: "fx-blink", "aria-hidden": "true" }, h("i"), h("i"));
      $("day-fx").append(el);
      const [a, b] = el.children;
      q(gsap.timeline({ onComplete: () => el.remove() })
        .fromTo(a, { yPercent: -100 }, { yPercent: 0, duration: .24, ease: "power2.in" }, 0)
        .fromTo(b, { yPercent: 100 }, { yPercent: 0, duration: .24, ease: "power2.in" }, 0)
        .call(mid, null, .28)
        .to(a, { yPercent: -100, duration: .42, ease: "power2.out" }, .36)
        .to(b, { yPercent: 100, duration: .42, ease: "power2.out" }, .36));
    }
    /* 老師的眼睛看到的筆電：掀開、亮起來，直接接 11:00 */
    function dive() {
      if (busy || mode !== "desk") return;
      clearDesk();
      busy = true;
      setHover(null);
      $("day-bubble").hidden = true;
      if (reducedMotion()) { go(current + 1, { from: "dive" }); return; }
      blink(() => {
        povOn();
        laptopReal.lid.rotation.x = LID_CLOSED;
        laptopReal.screen.material.opacity = 0;
      });
      deskTL = gsap.timeline()
        .to(laptopReal.lid.rotation, { x: LID_OPEN, duration: .95, ease: "power2.inOut" }, .62)
        .to(laptopReal.screen.material, { opacity: 1, duration: .45 }, 1.3)
        .call(() => { deskTL = null; go(current + 1, { from: "dive" }); }, null, 1.95);
    }

    /* 鏡頭正對螢幕（和螢幕平行），所以螢幕在畫面上是正正的長方形，網頁可以剛好貼上去；
       鍵盤在下面，有一點俯視。laptopFrame() 算出鏡頭要站哪裡、螢幕落在畫面的哪一塊。 */
    const POV = { on: false, pos: null, look: null, frames: 0 };
    function laptopFrame() {
      if (!renderer || !laptopReal) return null;
      const host = $("day-3d"), W = host.clientWidth, H = host.clientHeight;
      if (!W || !H) return null;
      const tall = W < 760 && H > W, low = !tall && H < 560;
      const head = $("day-card").offsetTop + (tall ? 52 : 72);   // 左上角標題佔掉的高度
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
      m.castShadow = true;
      return m;
    }

    function init() {
      if (ok !== null) return ok;
      ok = supported();
      if (!ok) return false;
      try {
        T = window.THREE;
        if (/[?&]debug\b/.test(location.search)) window.__dayDebug = () => ({ me: { ...me }, cam: camera && camera.position.toArray().map((v) => +v.toFixed(2)), mode, chase: !!chase, intro: !!intro });
        const host = $("day-3d");
        renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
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
        const fill = new T.DirectionalLight(0xdce8ef, .35);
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
      cam.dist = 14 * Math.max(1, Math.min(2.2, 1.55 / camera.aspect));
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
        if (mode === "gate") { if (!busy) gateClick(e); return; }
        if (busy || (chase && mode === "desk")) return;
        ripple(e.clientX, e.clientY);
        if (mode === "meeting") {
          raycaster.setFromCamera(ndc(e), camera);
          const env = meet.envs.find((g) => raycaster.intersectObject(g, true).length);
          if (env) { readLetter(meet.letters.indexOf(env.userData.letter)); return; }
          const who = meet.queue.find((g) => raycaster.intersectObject(g, true).length);
          if (who) { clearTimeout(meet.timer); seatNext(); return; }
          if (pickFig(e)) {
            gsap.fromTo(fig.head.rotation, { x: 0 }, { x: .25, duration: .2, yoyo: true, repeat: 3 });
            const lines = goldenLines();
            if (lines.length) note(`<b>老師說</b>「${lines[poke.i++ % lines.length]}」`, 3200);
            return;
          }
        } else if (pickFig(e)) { poke(); return; }
        const t = pickHot(e);
        if (t) { activate(t); return; }
        const p = pickFloor(e);
        if (p) walkTo(p.x, p.z);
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
    function say(text, ms = 3000) {
      const b = $("day-bubble");
      b.textContent = text;
      b.hidden = false;
      gsap.fromTo(b, { autoAlpha: 0, scale: .85 }, { autoAlpha: 1, scale: 1, duration: .3, ease: "back.out(2)" });
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => { b.hidden = true; }, ms);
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
      const max = 2.1, acc = 12;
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
      if (!b.hidden && b.dataset.track === "seat" && meet.people[0]) {
        const p = project(v3().set(CHAIR.x, 1.55, CHAIR.z));
        b.style.transform = `translate(${fit(p.x)}px, ${p.y}px) translate(-50%, -100%)`;
      } else if (!b.hidden) {
        const p = project(v3().set(me.x, me.y + 1.85, me.z));
        b.style.transform = `translate(${fit(p.x)}px, ${p.y}px) translate(-50%, -100%)`;
      }
    }

    function loop() {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      const dt = Math.min(.05, clock.getDelta());
      const t = clock.elapsedTime;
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

    function enter(opts = {}) {
      $("day-2d").replaceChildren();
      $("day").classList.add("is-3d");
      if (!init()) { if (SCENES[current].slug !== "vr") fallback(); return; }
      mode = SCENES[current].slug;
      setHover(null);
      povOff();
      cam.ty = .6;
      officeChair.visible = true;
      laptopReal.g.visible = mode !== "meeting";   // 14:00 桌上不放電腦，專心聊天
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
      if (mode === "meeting") { if (campus) campus.visible = false; room.visible = true; fig.root.visible = true; planeMesh.visible = false; meetingStart(); }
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
    /* ---------- 14:00 開會：同學陸陸續續進來，一位一位坐上鐵椅 ---------- */
    const meet = { queue: [], people: [], n: 0, timer: 0, list: [], letters: [], seq: 0, envs: [], leaving: [], sprouts: [] };
    const CHAIR = { x: 2.38, z: -1.1, face: -Math.PI / 2 };
    const DOOR = { x: -2.6, z: 1.6 };
    function student(i) {
      const g = new T.Group();
      const tones = [0xa9bb9c, 0xe9c0aa, 0x9fb7d9, 0xd8bf83, 0xc7a7c9, 0x8fa58a, 0xe2a689];
      const body = new T.Group();
      g.add(body);
      const hip = [];
      for (const x of [-.09, .09]) {
        const leg = new T.Group();
        leg.position.set(x, .32, 0);
        rb(leg, .1, .32, .1, 0x3d4a5c, 0, -.16, 0, .04);
        body.add(leg);
        hip.push(leg);
      }
      rb(body, .38, .46, .26, tones[i % tones.length], 0, .55, 0, .1);
      put(body, new T.SphereGeometry(.2, 20, 14), mat(0xead2bd), 0, .98, 0);
      const hair = put(body, new T.SphereGeometry(.212, 20, 14, 0, Math.PI * 2, 0, Math.PI * (.45 + (i % 3) * .08)), mat([0x2f2a28, 0x4a3a30, 0x6b5848][i % 3]), 0, 1.0, -.01);
      hair.rotation.x = -.2;
      if (i % 3 === 1) rb(body, .26, .3, .12, [0xad4f36, 0x22324a, 0x6f8a6a][i % 3], 0, .6, -.18, .05);   // 背包
      g.userData = { body, hip };
      g.scale.setScalar(.95);
      room.add(g);
      return g;
    }
    function walkPath(g, pts, speed = 1.5) {
      const tl = gsap.timeline();
      let from = { x: g.position.x, z: g.position.z };
      for (const p of pts) {
        const d = Math.hypot(p.x - from.x, p.z - from.z);
        tl.call(() => { g.rotation.y = Math.atan2(p.x - g.position.x, p.z - g.position.z); g.userData.walking = true; })
          .to(g.position, { x: p.x, z: p.z, duration: Math.max(.2, d / speed), ease: "none" });
        if (p.fn) tl.call(p.fn);
        from = p;
      }
      tl.call(() => { g.userData.walking = false; });
      return tl;
    }
    function meetingStart() {
      lights("afternoon");
      setClock(14, 0);
      stack.userData.ring.visible = false;
      topSheet.visible = false;
      // 老師坐在辦公椅上，轉向鐵椅
      const faceChair = Math.atan2(CHAIR.x - .75, CHAIR.z + 1.3);
      officeChair.rotation.y = faceChair;          // 椅子面向和老師一樣，椅背在老師身後
      Object.assign(me, { x: .75, z: -1.3, vx: 0, vz: 0, y: .03, vy: 0, face: faceChair, target: null, arrive: null, air: false, sit: true });
      fig.root.rotation.y = faceChair;
      intro = null;
      cam.ox = -1.35; cam.oz = .5; cam.k = 1.14;   // 往左、拉遠一點：門外的信箱和桃樹都在畫面裡
      cam.tx = -.55; cam.tz = -.15;
      meet.n = 0;
      meet.seq = 0;
      meet.list = (D.messages || []).filter((m) => m.quote || m.body);
      headline("meeting");
      hint("談完的同學把信投進門外的信箱；點信箱讀信，點門口的同學請他進來");
      const pile = h("p", { class: "mt-count", id: "mt-count" }, "談完的同學，會把信投進門外的信箱");
      const nextBtn = h("button", { type: "button", class: "mt-next" }, "請下一位");
      nextBtn.addEventListener("click", () => { clearTimeout(meet.timer); seatNext(); });
      $("day-2d").append(pile, nextBtn);
      meet.letters = [];
      resetGrowth();
      spawnQueue();
      meet.timer = setTimeout(seatNext, reducedMotion() ? 200 : 900);
      autoNext(15000);
    }
    function spawnQueue() {
      // 門口排兩位
      while (meet.queue.length < 2) {
        const i = meet.n + meet.queue.length + meet.people.length;
        const g = student(i);
        g.position.set(DOOR.x, 0, DOOR.z);
        g.userData.msg = meet.list[i % meet.list.length];
        meet.queue.push(g);
        const slot = meet.queue.length - 1;
        walkPath(g, [{ x: -1.9 + slot * .2, z: 1.2 - slot * .55 }], 1.2);
      }
    }
    function seatNext() {
      if (mode !== "meeting" || busy) return;
      clearTimeout(meet.timer);
      const seq = ++meet.seq;   // 只有最新一次「請下一位」算數，舊的計時不會再疊上來
      // 上一位起身離開
      const prev = meet.people.shift();
      if (prev) {
        const msg = prev.userData.msg;
        prev.userData.sit = false;
        prev.position.y = 0;
        hideSeatBubble();
        meet.leaving.push(prev);
        walkPath(prev, [{ x: 2.35, z: -.1 }, { x: -1.2, z: 1.4 }, { x: DOOR.x, z: DOOR.z, fn: () => doorAct(doorG) }, { x: -3.7, z: 1.85 }, { x: -3.72, z: 3.05, fn: () => { if (mode === "meeting") makeLetter(msg, prev); } }, { x: -5.6, z: 3.3 }], 2.3)
          .call(() => { room.remove(prev); meet.leaving = meet.leaving.filter((x) => x !== prev); });
      }
      const g = meet.queue.shift();
      if (!g) return;
      gsap.killTweensOf(g.position);
      meet.people.push(g);
      meet.n += 1;
      walkPath(g, [{ x: .2, z: .3 }, { x: 2.35, z: -.1 }, { x: CHAIR.x, z: CHAIR.z }], 1.7).call(() => {
        if (mode !== "meeting" || seq !== meet.seq) return;
        g.rotation.y = CHAIR.face;
        g.userData.sit = true;
        g.position.y = .17;
        showSeatBubble(g);
        clearTimeout(meet.timer);
        meet.timer = setTimeout(seatNext, auto ? 3000 : 5200);
      });
      spawnQueue();
    }
    function showSeatBubble(g) {
      const m = g.userData.msg;
      if (!m || mode !== "meeting" || !running) return;
      const b = $("day-bubble");
      b.classList.add("seat");
      b.innerHTML = `<span class="who">第 ${meet.n} 位・${m.name}${m.subtitle ? `<small>${m.subtitle}</small>` : ""}</span>「${m.quote || m.body.slice(0, 60)}」`;
      b.hidden = false;
      b.dataset.track = "seat";
      if (!reducedMotion()) gsap.fromTo(b, { autoAlpha: 0, scale: .85 }, { autoAlpha: 1, scale: 1, duration: .35, ease: "back.out(2)" });
    }
    function hideSeatBubble() {
      const b = $("day-bubble");
      b.hidden = true;
      b.classList.remove("seat");
      delete b.dataset.track;
    }
    /* 對話摺成一封信，飛到房間旁邊疊起來；點信可以讀 */
    function makeLetter(m, who) {
      if (!m || meet.letters.includes(m)) return;
      meet.letters.push(m);
      const k = meet.letters.length;
      const env = new T.Group();
      rb(env, .3, .014, .2, [0xfffaf0, 0xeef3f6, 0xfbe9e2, 0xf3f0dc][k % 4], 0, .007, 0, .004);
      rb(env, .22, .004, .006, 0xc9b9a2, 0, .016, -.02, .002).rotation.y = .5;
      rb(env, .22, .004, .006, 0xc9b9a2, 0, .016, -.02, .002).rotation.y = -.5;
      cy(env, .028, .028, .008, COL.clay, 0, .018, .03, 16);
      env.userData.letter = m;
      const pile = mailG.userData.pile;
      const n = pile.children.length;
      const end = { x: (Math.random() - .5) * .08, y: .76 + n * .018, z: (Math.random() - .5) * .06 };
      pile.add(env);
      meet.envs.push(env);
      // 從同學手上（信箱前面）飛進信箱
      const from = who ? mailG.worldToLocal(who.position.clone().setY(.85)) : { x: 0, y: 1.3, z: .4 };
      env.position.set(from.x, from.y, from.z);
      gsap.to(env.position, { x: end.x, z: end.z, duration: .5, ease: "power1.out" });
      gsap.to(env.position, { y: end.y, duration: .5, ease: "bounce.out" });
      gsap.to(env.rotation, { y: (Math.random() - .5) * .5, duration: .5 });
      Sfx.play("paper");
      setTimeout(() => grow(k), 350);
      const c = $("mt-count");
      if (c) c.textContent = `門外信箱有 ${k} 封信，點信箱來讀`;
    }
    function mailAct() {
      if (meet.letters.length) { readLetter(meet.letters.length - 1); return; }
      note("<b>813 信箱</b>14:00 來談的同學，走的時候會在這裡留一封信。", 3200);
    }
    function treeAct() {
      const B = peachG.userData.bloom;
      gsap.fromTo(peachG.userData.tree.rotation, { z: 0 }, { z: .06, duration: .12, yoyo: true, repeat: 5 });
      B.children.forEach((b, i) => gsap.fromTo(b.position, { y: b.position.y }, { y: b.position.y + .05, duration: .2, yoyo: true, repeat: 1, delay: i * .01 }));
      note("<b>門外的桃樹</b>教學像種樹：來談過的人越多，這棵樹開得越滿。", 3600);
    }
    /* 越來越茂密：門外的桃樹長高、開花；房間裡一盆一盆冒出來 */
    const SPROUT_AT = [[2.92, -2.45], [-1.6, 2.56], [2.95, .85], [.45, 2.6], [-2.9, .12], [1.55, 2.6], [-.6, 2.6], [2.95, -.25]];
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
      const m = meet.letters[i];
      if (!m) return;
      document.querySelectorAll(".mt-read").forEach((x) => x.remove());
      const close = h("button", { type: "button", class: "mt-read-x", "aria-label": "把信收起來" }, "×");
      const prev = h("button", { type: "button", class: "mt-read-nav" }, "上一封");
      const nxt = h("button", { type: "button", class: "mt-read-nav" }, "下一封");
      prev.disabled = i <= 0;
      nxt.disabled = i >= meet.letters.length - 1;
      prev.addEventListener("click", () => readLetter(i - 1));
      nxt.addEventListener("click", () => readLetter(i + 1));
      const paper = h("article", { class: "mt-paper" },
        h("p", { class: "mt-paper-to" }, "宜秀老師："),
        h("p", { class: "mt-paper-body" }, m.body),
        h("p", { class: "mt-paper-from" }, `— ${m.name}${m.subtitle ? `（${m.subtitle}）` : ""}`),
        h("div", { class: "mt-paper-nav" }, prev, h("span", {}, `${i + 1}／${meet.letters.length}`), nxt), close);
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
      // 有人坐著的時候，老師會點頭
      const anyone = meet.people.some((g) => g.userData.sit);
      fig.head.rotation.x = anyone ? Math.max(0, Math.sin(t * 3)) * .12 : 0;
      for (const g of meet.people.concat(meet.queue, meet.leaving)) {
        const u = g.userData;
        const sw = u.walking ? Math.sin(t * 10 + g.id) * .6 : 0;
        if (u.sit) { u.hip.forEach((l) => { l.rotation.x = -1.4; }); u.body.position.y = 0; }
        else { u.hip[0].rotation.x = sw; u.hip[1].rotation.x = -sw; u.body.position.y = u.walking ? Math.abs(Math.sin(t * 10 + g.id)) * .05 : 0; }
      }
    }
    function meetingStop() {
      clearTimeout(meet.timer);
      document.querySelectorAll(".mt-read").forEach((x) => x.remove());
      for (const g of meet.people.concat(meet.queue, meet.leaving)) { gsap.killTweensOf(g.position); room.remove(g); }
      meet.leaving = [];
      for (const g of meet.envs) gsap.killTweensOf(g.position);
      meet.people = []; meet.queue = [];
      hideSeatBubble();
      me.sit = false;
      fig.legs.forEach((l) => { l.rotation.x = 0; });
      fig.head.rotation.x = 0;
    }

    /* 掉進咖啡裡：鏡頭飛到馬克杯上方，往下掉進咖啡 */
    function toCoffee() {
      if (busy) return;
      busy = true;
      clearTimeout(meet.timer);
      if (meet.people[0] && meet.people[0].userData.sit) makeLetter(meet.people[0].userData.msg);
      hideSeatBubble();
      if (!ok || reducedMotion()) { go(current + 1, { from: "coffee" }); return; }
      const mug = v3();
      cupsGroup.localToWorld(mug.set(.22, .15, -.18));
      const from = camera.position.clone();
      const above = mug.clone().add(v3().set(.15, 1.4, .35));
      const into = mug.clone().add(v3().set(0, .05, .001));
      const look = v3().copy(cupsGroup.getWorldPosition(v3()));
      const o = { k: 0 };
      let started = false;
      chase = () => {
        const k = o.k;
        if (k < .6) { const q = k / .6; camera.position.lerpVectors(from, above, q * q * (3 - 2 * q)); }
        else camera.position.lerpVectors(above, into, (k - .6) / .4);
        look.lerp(mug, .15);
        camera.lookAt(look);
        if (!started && k > .82) {
          started = true;
          const swirl = h("div", { class: "fx-coffee" });
          $("day-fx").append(swirl);
          gsap.fromTo(swirl, { scale: .05, rotate: 0, autoAlpha: 1 }, { scale: 1.6, rotate: 220, duration: .8, ease: "power2.in",
            onComplete: () => { go(current + 1, { from: "coffee" }); gsap.to(swirl, { autoAlpha: 0, duration: .7, delay: .2, onComplete: () => swirl.remove() }); } });
        }
      };
      gsap.to(o, { k: 1, duration: 1.9, ease: "power1.inOut" });
    }

    function pause() {
      running = false;
      if (!ok) return;
      cancelAnimationFrame(raf);
      keys.clear();
      if (gateTL) { gateTL.kill(); gateTL = null; }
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
      $("day").classList.remove("is-3d");
      $("day-labels").hidden = true;
      $("day-bubble").hidden = true;
      $("day-bubble").classList.remove("seat");
      delete $("day-bubble").dataset.track;
      mode = "off";
    }
    function fallback() {
      card(SCENES[current], "老師打開研究大樓 813 的門");
      $("day-2d").innerHTML = `<div class="day-flat"><p>清晨 5 點起床，7 點開車到學校，研究大樓 813 的門打開了。</p><p>白板上寫著今天的行程，桌上放著一疊 321。今天，換我們交給您。</p></div>`;
      hint("按「下一站」出發。");
    }

    function play() { if (gateTL && gateTL.paused()) gateTL.play(); }
    return { enter, pause, key, toCoffee, toDesk, dive, play, laptop: () => (ok && running && mode === "vr" ? povAim() : null) };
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
  const sortedPhotos = () => (D.photos || []).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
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
    function enter() {
      topics = (D.topics || []).slice().sort((a, b) => b.n - a.n);
      const total = D.stats.theses_total;
      $("day-2d").innerHTML = `
        <section class="vr-scene kg" id="kg" aria-label="11:00 論文知識網">
          <div class="kg-screen">
            <header class="kg-bar"><span class="kg-dots" aria-hidden="true"><i></i><i></i><i></i></span><b>論文地圖</b><span class="kg-meta">${total} 篇・${topics.length} 個議題</span></header>
            <div class="kg-map" id="kg-map"><svg id="kg-svg" role="group" aria-label="議題和論文的關係圖"></svg></div>
          </div>
          <aside class="kg-panel" id="kg-panel" aria-live="polite"></aside>
        </section>`;
      headline("vr");
      hint("點議題看論文；點小圓點，看是哪一篇；議題可以拖著走");
      busy = false;
      alive = true; sel = -1; lastTouch = 0; tourAt = now();
      layout();
      if (!build()) $("kg-panel").innerHTML = `<h3>論文地圖載入失敗</h3><p>重新整理一次看看。</p>`;
      if (!reducedMotion()) {
        gsap.fromTo(".kg-screen", { autoAlpha: 0 }, { autoAlpha: 1, duration: .3, ease: "none" });
        gsap.fromTo(".kg-panel", { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .5, delay: .5, ease: "power2.out" });
      }
      timer = setInterval(tour, 300);
      autoNext(13000);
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
    function build() {
      if (!window.d3) return false;
      const byName = new Map();
      tNodes = topics.map((t, i) => {
        const n = { kind: "t", i, t, r: 15 + Math.sqrt(t.n) * 5.5, color: PAL[i % PAL.length] };
        const a = (i / topics.length) * Math.PI * 2;
        n.x = Math.cos(a) * 240; n.y = Math.sin(a) * 170;
        byName.set(t.name, n);
        return n;
      });
      pNodes = (D.theses || []).map((th) => {
        const owners = (th.topics || []).map((x) => byName.get(x)).filter(Boolean);
        const o = owners[0];
        return { kind: "p", th, r: 4.5, owners, x: (o ? o.x : 0) + (Math.random() - .5) * 30, y: (o ? o.y : 0) + (Math.random() - .5) * 30 };
      });
      links = [];
      pNodes.forEach((p) => p.owners.forEach((o) => links.push({ source: p, target: o, kind: "pt" })));
      (D.topic_links || []).forEach((l) => { const a = byName.get(l.a), b = byName.get(l.b); if (a && b) links.push({ source: a, target: b, kind: "tt", n: l.n }); });
      // 螢幕越扁，圖就拉得越寬
      const asp = Math.max(1, Math.min(2.2, ($("kg-map").clientWidth || 5) / ($("kg-map").clientHeight || 4)));
      sim = d3.forceSimulation(tNodes.concat(pNodes))
        .force("link", d3.forceLink(links).distance((l) => (l.kind === "pt" ? l.target.r + 24 : 200)).strength((l) => (l.kind === "pt" ? .8 / Math.max(1, l.source.owners.length) : .015 + Math.min(.06, (l.n || 1) * .008))))
        .force("charge", d3.forceManyBody().strength((n) => (n.kind === "t" ? -760 : -18)))
        .force("collide", d3.forceCollide((n) => (n.kind === "t" ? Math.max(n.r + 26, n.t.name.length * 9) : n.r + 2)).strength(.9))
        .force("x", d3.forceX(0).strength(.065 / asp))
        .force("y", d3.forceY(0).strength(.06 * asp))
        .stop();
      for (let k = 0; k < 360; k++) sim.tick();
      draw();
      fit();
      ro = new ResizeObserver(() => { layout(); fit(); });
      ro.observe($("day"));
      if (!reducedMotion()) {
        gsap.from("#kg-svg .kg-l", { opacity: 0, duration: .8, delay: .7, clearProps: "opacity" });
        gsap.from("#kg-svg .kg-p", { opacity: 0, duration: .5, delay: .5, stagger: .008, clearProps: "opacity" });
        gsap.from("#kg-svg .kg-t circle", { attr: { r: 0 }, duration: .6, delay: .35, stagger: .05, ease: "back.out(2)" });
        gsap.from("#kg-svg .kg-t text", { opacity: 0, duration: .4, delay: .8, stagger: .04, clearProps: "opacity" });
      }
      setTimeout(() => { if (alive && sel < 0) select(0); }, auto ? 1100 : 1500);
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
      const fs = (W < 400 ? 10 : W < 520 ? 11.5 : 13) / s;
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
      if (!alive || reducedMotion() || !tNodes.length) return;
      if (now() - lastTouch < (auto ? 2500 : 6000) || now() - tourAt < (auto ? 2400 : 5200)) return;
      select((sel + 1) % tNodes.length);
    }
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1, { from: "vr" }); return; }
      const dark = h("div", { class: "fx-iris" });
      $("day-fx").append(dark);
      gsap.fromTo(dark, { "--r": "150vmax" }, { "--r": "0vmax", duration: .8, ease: "power2.in", onComplete: () => {
        go(current + 1, { from: "vr" });
        gsap.to(dark, { autoAlpha: 0, duration: .6, delay: .2, onComplete: () => dark.remove() });
      } });
    }
    function leave() {
      alive = false;
      busy = false;
      clearInterval(timer);
      if (sim) { sim.stop(); sim.on("tick", null); sim = null; }
      if (ro) { ro.disconnect(); ro = null; }
      svg = null;
    }
    return { enter, out, leave };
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
     12:30 隱藏成就：大家給老師的稱號（燈塔、男神……）和隱藏成就，一個一個解鎖
     ===================================================================== */
  const Trophies = (() => {
    let tl = null, items = [];
    const ICON = {
      稱號: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"/></svg>',
      成就: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v4a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M12 13v4M8 21h8l-1-4H9z"/></svg>',
    };
    function enter() {
      $("day-3d").style.opacity = "0";
      const nick = (D.copy.nicknames || []).filter((n) => msgOf(n.name)).map((n) => ({ t: n.word, q: n.text, who: n.name, kind: "稱號" }));
      const ach = (D.copy.achievements || []).filter((a) => msgOf(a.name)).map((a) => ({ t: a.title, q: a.text, who: a.name, kind: "成就" }));
      items = nick.concat(ach);
      $("day-2d").innerHTML = `
        <section class="tr-scene" aria-label="12:30 隱藏成就">
          <div class="tr-grid">${items.map((x, i) => `<button type="button" class="tr-medal k-${x.kind === "稱號" ? "a" : "b"}" data-i="${i}" aria-label="${x.t}">
            <span class="tr-ico">${ICON[x.kind]}</span><b>${x.t}</b></button>`).join("")}</div>
          <div class="tr-toast" id="tr-toast" aria-live="polite"></div>
        </section>`;
      headline("trophies");
      hint(`${nick.length} 個稱號、${ach.length} 個隱藏成就；點獎章，看是誰給的`);
      document.querySelectorAll(".tr-medal").forEach((b) => b.addEventListener("click", (e) => { ripple(e.clientX, e.clientY); unlock(+b.dataset.i, true); }));
      busy = false;
      const medals = [...document.querySelectorAll(".tr-medal")];
      if (reducedMotion()) { medals.forEach((m, i) => m.classList.add("on")); toast(0); autoNext(6000); return; }
      gsap.from(medals, { scale: .4, autoAlpha: 0, stagger: .03, duration: .4, ease: "back.out(2)" });
      if (!auto) { tl = gsap.timeline({ delay: 1 }).call(() => unlock(0)); return; }
      tl = gsap.timeline({ delay: .8, onComplete: () => autoNext(3400) });
      medals.forEach((m, i) => tl.call(() => unlock(i), null, i * .42));
      tl.to({}, { duration: 1.2 });
    }
    function unlock(i, manual) {
      const m = document.querySelector(`.tr-medal[data-i="${i}"]`);
      if (!m) return;
      const fresh = !m.classList.contains("on");
      m.classList.add("on");
      if (fresh || manual) {
        gsap.fromTo(m, { scale: 1.35, rotate: -10 }, { scale: 1, rotate: 0, duration: .6, ease: "elastic.out(1.2, .4)" });
        Sfx.play(fresh ? "unlock" : "tap");
      }
      toast(i);
      if (document.querySelectorAll(".tr-medal.on").length === items.length && !document.querySelector(".tr-scene.all")) {
        document.querySelector(".tr-scene").classList.add("all");
        setTimeout(() => egg("achievements", "全部解鎖", `${items.length} 個稱號與成就，都是同學給老師的。`), 600);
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
      gsap.to(".tr-medal", { scale: 0, autoAlpha: 0, stagger: { each: .02, from: "random" }, duration: .3, onComplete: () => go(current + 1, { from: "trophies" }) });
    }
    function leave() { if (tl) tl.kill(); busy = false; }
    return { enter, out, leave };
  })();

  /* =====================================================================
     16:30 照片：閃光燈一閃，拍立得幫大家拍一張，接著一直吐出照片
     ===================================================================== */
  const Photos = (() => {
    let list = [], idx = 0, alive = false, loop = null, intro = null, boost = 0, geo = null, viewing = false, onResize = null;
    const o = { off: 0 };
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
    function enter() {
      $("day-3d").style.opacity = "0";
      list = sortedPhotos();
      idx = 0; boost = 0; o.off = 0; viewing = false; alive = true; geo = null;
      $("day-2d").innerHTML = `
        <section class="pz-scene" id="pz-scene" aria-label="16:30 大家拍的照片">
          <div class="pz-line" id="pz-line" aria-hidden="true"></div>
          <div class="pz-strip" id="pz-strip"></div>
          <div class="pz-cam" id="pz-cam">${CAMERA}<span class="pz-speed" id="pz-speed" aria-hidden="true"></span></div>
          <div class="pz-view" id="pz-view" role="dialog" aria-label="照片大圖" hidden><button type="button" class="pz-close" aria-label="關閉大圖">×</button><img alt=""><p></p></div>
        </section>`;
      headline("photos");
      hint("往下滾或滑一下，拍立得吐得更快；點照片看大圖");
      const sc = $("pz-scene");
      $("pz-view").addEventListener("click", (e) => { if (e.target === e.currentTarget || e.target.closest(".pz-close")) closeView(); });
      sc.addEventListener("wheel", (e) => push(Math.abs(e.deltaY) + Math.abs(e.deltaX)), { passive: true });
      let ty = null;
      sc.addEventListener("touchstart", (e) => { ty = e.touches[0].clientY; }, { passive: true });
      sc.addEventListener("touchmove", (e) => { const y = e.touches[0].clientY; if (ty != null) push(Math.abs(y - ty) * 3); ty = y; }, { passive: true });
      measure();
      onResize = () => measure();
      window.addEventListener("resize", onResize);
      gsap.ticker.add(tick);
      busy = false;
      if (!list.length) return;
      if (reducedMotion()) {
        for (let k = 0; k < 8; k++) { eject(true); o.off += geo.slot; }
        applyOff();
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
        .call(() => { flash.remove(); smile.remove(); intro = null; measure(); cycle(); }, null, 2.75);
      autoNext(16000);
    }
    /* 照片的大小、出口和晾衣繩的位置，都跟著視窗算 */
    function measure() {
      const sc = $("pz-scene"), cam = $("pz-cam"), strip = $("pz-strip");
      if (!sc || !cam || intro) return;
      const S = sc.getBoundingClientRect();
      // 手機直式畫面窄，照片放大一點，才不會下半部空空的
      const W = Math.round(Math.max(92, Math.min(210, S.width * (S.width < 600 ? .42 : .27), S.height * .24)));
      sc.style.setProperty("--pz-w", `${W}px`);
      const C = cam.getBoundingClientRect();
      const old = geo;
      geo = { W, slot: Math.round(W * 1.16), slotX: C.left + C.width / 2 - S.left, lineY: C.top + C.height * .9 - S.top };
      strip.style.top = `${geo.lineY}px`;
      const ln = $("pz-line");
      ln.style.top = `${geo.lineY}px`;
      ln.style.width = `${geo.slotX}px`;
      if (old && (old.W !== geo.W || Math.abs(old.slotX - geo.slotX) > 1)) {
        const kids = [...strip.children];
        kids.forEach((el, j) => { el.style.left = `${o.off + geo.slotX - W / 2 - (kids.length - 1 - j) * geo.slot}px`; });
        applyOff();
      }
    }
    /* 一張一張吐：先從出口滑出來，再沿著繩子往左移一格 */
    function cycle() {
      if (!alive || !geo) return;
      const fig = eject(false);
      loop = gsap.timeline({ onComplete: cycle });
      if (fig) {
        loop.fromTo(fig, { yPercent: -101 }, { yPercent: 0, duration: .8, ease: "power1.out" })
          .call(() => { fig.parentNode.classList.add("out"); fig.classList.add("dev"); });
      }
      loop.to(o, { off: o.off + geo.slot, duration: .75, ease: "power2.inOut", onUpdate: applyOff }, "+=.12");
      loop.timeScale(1 + boost);
      if (viewing) loop.pause();
    }
    function eject(still) {
      const strip = $("pz-strip");
      if (!strip || !list.length || !geo) return null;
      const p = list[idx % list.length];
      idx += 1;
      const hang = h("div", { class: `pz-hang${still ? " out" : ""}`, style: `left:${o.off + geo.slotX - geo.W / 2}px;--sw:${(Math.random() * 2 - 1).toFixed(2)};--d:${(-Math.random() * 3).toFixed(2)}s` });
      const fig = h("figure", { class: `pz-photo${still ? " dev" : ""}`, tabindex: "0", role: "button", "aria-label": `看大圖：${p.caption || "照片"}` });
      const img = h("img", { alt: p.caption || "" });
      fig.append(h("span", { class: "pz-img" }, img), h("figcaption", {}, `${p.year || ""}・${p.caption || ""}`));
      hang.append(fig);
      strip.append(hang);
      loadPhoto(img, p);
      const open = () => view(p, img);
      fig.addEventListener("click", open);
      fig.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); open(); } });
      if (!still) Sfx.play("eject", 380);
      return fig;
    }
    function applyOff() {
      const strip = $("pz-strip");
      if (!strip || !geo) return;
      strip.style.transform = `translate3d(${-o.off}px, 0, 0)`;
      for (const el of [...strip.children]) if (parseFloat(el.style.left) + geo.W - o.off < -80) el.remove();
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
      if (loop && !viewing) loop.timeScale(1 + boost + (auto ? .7 : 0));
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
      if (loop) loop.resume();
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
      gsap.ticker.remove(tick);
      if (onResize) window.removeEventListener("resize", onResize);
      $("day-fx").querySelectorAll(".fx-flash").forEach((x) => x.remove());
    }
    function out() {
      if (busy) return;
      busy = true;
      stop();
      if (reducedMotion()) { go(current + 1); return; }
      gsap.to(".pz-hang", { y: 40, autoAlpha: 0, stagger: .03, duration: .35 });
      gsap.to("#pz-cam", { autoAlpha: 0, y: -30, duration: .45, onComplete: () => go(current + 1, { from: "photos" }) });
    }
    function leave() { stop(); busy = false; }
    return { enter, out, leave, key };
  })();

  /* =====================================================================
     老師口袋裡的歌單：17:30 抓到影子就掉出一段，19:00 拿去 KTV 唱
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
     17:30 常出沒的地點：老師的影子跑來跑去，抓到一次，口袋掉出一段歌單
     ===================================================================== */
  const Places = (() => {
    let places = [], caught = new Set(), runTL = null, autoCatch = 0, stopped = false, at = 0, parts = [], opened = 0, timers = [], played = new Set();
    const SPOT = [.17, .5, .83];
    const SHADOW = `<svg viewBox="0 0 90 140" aria-hidden="true"><ellipse cx="45" cy="132" rx="34" ry="7" class="sh-ground"/>
      <g class="sh-body"><circle cx="45" cy="34" r="26"/><path d="M22 92c0-26 10-40 23-40s23 14 23 40v8H22z"/>
      <g class="sh-leg l"><rect x="30" y="96" width="12" height="32" rx="6"/></g><g class="sh-leg r"><rect x="48" y="96" width="12" height="32" rx="6"/></g>
      <g class="sh-arm l"><rect x="14" y="60" width="11" height="32" rx="5.5"/></g><g class="sh-arm r"><rect x="65" y="60" width="11" height="32" rx="5.5"/></g></g></svg>`;
    const ART = (p) => /813/.test(p) ? `<svg viewBox="0 0 120 120" aria-hidden="true"><rect x="30" y="14" width="60" height="96" rx="4" fill="#22324a"/><rect x="44" y="30" width="32" height="14" rx="2" fill="#fffdf6"/><text x="60" y="41" text-anchor="middle" font-size="11" font-weight="700" fill="#22324a" font-family="Bricolage Grotesque, sans-serif">813</text><circle cx="80" cy="66" r="4" fill="#f1ce59"/></svg>`
      : /車/.test(p) ? `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M24 70l12-22h46l14 22z" fill="#9fb7d9"/><path d="M14 70h92a6 6 0 0 1 6 6v14H8V76a6 6 0 0 1 6-6z" fill="#f4f1ea" stroke="#22324a" stroke-width="2"/><circle cx="34" cy="92" r="10" fill="#26242b"/><circle cx="86" cy="92" r="10" fill="#26242b"/></svg>`
      : `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M14 46 60 18l46 28z" fill="#ad4f36"/><rect x="20" y="46" width="80" height="64" fill="#efe2cf"/><rect x="32" y="60" width="16" height="18" fill="#3f4954"/><rect x="72" y="60" width="16" height="18" fill="#3f4954"/><rect x="52" y="78" width="16" height="32" fill="#6b4a2d"/><text x="60" y="42" text-anchor="middle" font-size="13" font-weight="700" fill="#fffdf6" font-family="Noto Sans TC, sans-serif">藝中</text></svg>`;
    const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
    const alive = () => !!document.querySelector(".sh-scene");
    function enter() {
      $("day-3d").style.opacity = "0";
      places = (D.copy.places || []).filter((p) => msgOf(p.name)).slice(0, 3);
      caught = new Set(); stopped = false; at = 0; opened = 0;
      parts = Songs.parts(Math.max(1, places.length));
      const songs = Songs.list();
      $("day-2d").innerHTML = `
        <section class="sh-scene" aria-label="17:30 常出沒的地點">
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
      headline("places");
      hint("每抓到一次，老師口袋就掉出一段歌單");
      $("sh-shadow").addEventListener("click", (e) => { ripple(e.clientX, e.clientY); catchIt(false); });
      played = new Set();
      document.querySelectorAll(".sh-sbtn").forEach((b) => b.addEventListener("click", () => listen(+b.closest(".sh-song").dataset.i)));
      busy = false;
      if (!places.length) return;
      if (!reducedMotion()) {
        gsap.from(".sh-place", { y: 30, autoAlpha: 0, stagger: .12, duration: .5, ease: "back.out(1.8)" });
        gsap.from(".sh-book", { y: 30, autoAlpha: 0, duration: .5, delay: .3, ease: "back.out(1.6)" });
      }
      later(run, 700);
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
      if (auto) autoCatch = setTimeout(() => { if (!stopped && alive()) catchIt(true); }, 2600);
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
          egg("places", "歌單拼好了", `${places.map((x) => x.place).join("、")}都找到了。口袋裡的歌單全部攤開了，點一首，到 YouTube 聽。`, 7000);
          headline("placesDone");
          autoNext(7500);
        }, 1700);
      } else later(() => { if (alive()) run(); }, auto ? 2400 : 3800);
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
    /* 天黑了：燈一盞一盞熄掉，接到 22:00 */
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1); return; }
      const dark = h("div", { class: "fx-dark" });
      $("day-fx").append(dark);
      gsap.timeline()
        .to(".sh-place, .sh-shadow, .sh-quote, .sh-book", { autoAlpha: 0, duration: .1, stagger: { each: .12, from: "end" }, ease: "steps(2)" })
        .to(dark, { autoAlpha: 1, duration: .5 })
        .call(() => go(current + 1, { from: "dark" }))
        .to(dark, { autoAlpha: 0, duration: 1, delay: .2, onComplete: () => dark.remove() });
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
    let raf = 0, alive = false, cv, ctx, stars = [], sparks = [], lastBurst = 0, rollTL = null;
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const names = [...new Set((D.messages || []).map((m) => m.name))];
      const N = D.copy.next_stop || { items: [] };
      $("day-2d").innerHTML = `
        <section class="en-scene" aria-label="22:00 晚安">
          <canvas class="en-sky" id="en-sky"></canvas>
          <svg class="en-city" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <rect x="0" y="230" width="1200" height="30" fill="#0d1428"/>
            <g fill="#141d36"><rect x="80" y="150" width="160" height="90"/><rect x="900" y="120" width="200" height="120"/><rect x="760" y="170" width="120" height="70"/></g>
            <rect x="420" y="40" width="300" height="200" fill="#18223f"/>
            <g id="en-wins">${Array.from({ length: 8 }, (_, r) => Array.from({ length: 7 }, (_, c) => `<rect class="w" x="${438 + c * 40}" y="${56 + r * 22}" width="22" height="12" rx="1"/>`).join("")).join("")}</g>
            <rect id="en-813" x="518" y="210" width="22" height="12" rx="1"/>
            <text x="728" y="120" class="en-sign">研究大樓</text>
          </svg>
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
      $("day-next").hidden = true;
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
      loop();
      // 一開場：813 的燈還亮著 → 熄燈 → 煙火 → 片名 → 名單往上捲
      const wins = document.querySelectorAll("#en-wins .w");
      const lamp = $("en-813");
      const tlx = gsap.timeline();
      gsap.set(".en-title, .en-roll, .en-acts", { autoAlpha: 0 });
      if (reducedMotion()) { gsap.set(".en-title, .en-roll, .en-acts", { autoAlpha: 1 }); return; }
      tlx.to(wins, { fill: "#2a3456", duration: .05, stagger: { each: .025, from: "random" } }, .6)
        .to(lamp, { fill: "#ffd98a", duration: .1, repeat: 3, yoyo: true }, 2.2)
        .to(lamp, { fill: "#2a3456", duration: .3 }, 2.9)
        .call(() => { for (let k = 0; k < 4; k++) setTimeout(() => burst(innerWidth * (.2 + Math.random() * .6), innerHeight * (.15 + Math.random() * .25), 90), k * 450); }, null, 3.2)
        .fromTo(".en-title", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 1.2, ease: "power2.out" }, 3.6)
        .to(".en-roll", { autoAlpha: 1, duration: .8 }, 5)
        .to(".en-acts", { autoAlpha: 1, duration: .6 }, 5.4)
        .call(roll, null, 5);
    }
    function roll() {
      const box = $("en-roll-box"), inn = $("en-roll");
      if (!box || !inn) return;
      const dist = inn.scrollHeight + box.clientHeight;
      rollTL = gsap.fromTo(inn, { y: box.clientHeight }, { y: -inn.scrollHeight, duration: dist / 28, ease: "none", repeat: -1 });
      box.addEventListener("pointerenter", () => rollTL && rollTL.pause());
      box.addEventListener("pointerleave", () => rollTL && rollTL.resume());
    }
    function size() {
      if (!cv) return;
      const dpr = Math.min(devicePixelRatio || 1, 2);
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
      if (t - lastBurst > 2.6 && !reducedMotion()) { lastBurst = t; burst(innerWidth * (.15 + Math.random() * .7), innerHeight * (.12 + Math.random() * .25), 70); }
    }
    function leave() {
      alive = false;
      cancelAnimationFrame(raf);
      if (rollTL) rollTL.kill();
      window.removeEventListener("resize", size);
      sparks = [];
      $("day-next").hidden = false;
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
      const src = new URL(tracks[current >= SCENES.length - 1 ? "ending" : "main"], location.href).href;
      if (a.src !== src) a.src = src;
      a.volume = .32;
      a.play().catch(() => { on = false; sync(); });
    }
    document.addEventListener("visibilitychange", sync);
    let held = false;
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
      card(s, s.label);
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
      h("p", { class: "dp-n" }, "大約 3 分鐘，有音樂，也可以自己逛"),
      h("a", { class: "dp-board", href: "#board" }, "直接看佈告欄"));
    $("day").append(el);
    btn.focus();
    btn.addEventListener("click", () => {
      started = true;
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
