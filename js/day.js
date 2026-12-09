/* 「813 的一天」：宜秀老師在政大的一天，每一段都在一個畫面裡自動播放，也可以動手玩。
   07:00 學校門口（3D）→ 09:00 書桌打開電腦（3D）→ 鑽進螢幕 → 11:00 VR 知識網 → 摘下眼鏡
   → 14:00 開會，對話摺成信（3D）→ 掉進咖啡 → 16:30 照片自動輪播 → 快門 → 17:30 常出沒的地點（躲貓貓）
   → 19:00 KTV → 熄燈 → 22:00 晚安（煙火與片尾名單）。 */
window.Day = (() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = () => matchMedia("(pointer: coarse)").matches;
  let D = null;
  let ui = null;
  let active = false;
  let current = -1;
  let busy = false;

  const SCENES = [
    { slug: "gate", time: "07:00", label: "學校門口", icon: "gate" },
    { slug: "desk", time: "09:00", label: "打開電腦", icon: "laptop" },
    { slug: "vr", time: "11:00", label: "VR 知識網", icon: "vr" },
    { slug: "meeting", time: "14:00", label: "開會", icon: "chair" },
    { slug: "photos", time: "16:30", label: "照片", icon: "photo" },
    { slug: "places", time: "17:30", label: "常出沒的地點", icon: "pin" },
    { slug: "ktv", time: "19:00", label: "KTV", icon: "mic" },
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
  const EGG_IDS = ["password", "clock", "tissue", "intuitive", "question", "places", "achievements", "meeting", "coffee", "ktv", "woodwork", "confetti"];
  let found = new Set();
  try { found = new Set(JSON.parse(localStorage.getItem("day-eggs") || "[]").filter((x) => EGG_IDS.includes(x))); } catch { /* 無痕模式 */ }
  function egg(id, title, html, ms = 6500) {
    const fresh = !found.has(id);
    found.add(id);
    try { localStorage.setItem("day-eggs", JSON.stringify([...found])); } catch { /* 無痕模式 */ }
    updateEggs(fresh);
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
        <button class="day-sound" id="day-music" type="button" aria-pressed="false" aria-label="開啟音樂"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 9 4 0 5-4v14l-5-4H4zm12-1c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/></svg></button>
        <button class="day-auto" id="day-auto" type="button" aria-pressed="true">自動播放</button>
        <span class="day-eggs" id="day-eggs" aria-live="polite"></span>
        <a class="day-exit" href="#board">佈告欄</a>
      </header>
      <div class="day-card" id="day-card" aria-live="polite"></div>
      <footer class="day-bottom">
        <p class="day-hint" id="day-hint"></p>
        <button class="day-next" id="day-next" type="button">下一站</button>
      </footer>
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
    $("day-music").addEventListener("click", () => Music.toggle());
    const ab = $("day-auto");
    const syncAuto = () => { ab.setAttribute("aria-pressed", String(auto)); ab.textContent = auto ? "自動播放" : "自己逛"; };
    syncAuto();
    ab.addEventListener("click", () => { auto = !auto; try { localStorage.setItem("day-auto", auto ? "1" : "0"); } catch { /* 無痕 */ } syncAuto(); if (auto) autoNext(5000); else clearTimeout(autoTimer); });
    // 有人在動手玩，就晚一點再換下一段
    $("day").addEventListener("pointerdown", () => { if (autoTimer) autoNext(Math.max(9000, autoMs)); });
    setTimeout(() => updateEggs(false));
    document.addEventListener("keydown", onKey);
    return { root };
  }

  function setPlan() {
    document.querySelectorAll(".day-stop").forEach((li, i) => {
      li.classList.toggle("now", i === current);
      li.classList.toggle("done", i < current);
      li.classList.toggle("todo", !!SCENES[i].todo);
    });
  }
  function card(scene, title) {
    const el = $("day-card");
    el.innerHTML = `<span class="k">${scene.time}・${scene.label}</span><span class="v">${title}</span>`;
    if (reducedMotion()) return;
    gsap.fromTo(el, { autoAlpha: 0, y: -12 }, { autoAlpha: 1, y: 0, duration: .5, ease: "back.out(2)" });
  }
  const hint = (text) => { $("day-hint").textContent = text; };
  function note(html, ms = 3600) {
    const el = $("day-note");
    el.innerHTML = html;
    el.hidden = false;
    gsap.fromTo(el, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .3, ease: "back.out(2)" });
    clearTimeout(note.t);
    note.t = setTimeout(() => gsap.to(el, { autoAlpha: 0, duration: .25, onComplete: () => { el.hidden = true; } }), ms);
  }

  function onKey(e) {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    const s = SCENES[current];
    if (!s) return;
    if (s.slug === "desk") World.key(e);
    else if (s.slug === "photos") Photos.key(e);
    if (e.type === "keydown" && e.key === "Enter" && !e.target.closest("a, button, input")) { e.preventDefault(); if (!busy) next(); }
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
    else if (s.slug === "meeting") World.toCoffee();
    else if (s.slug === "photos") Photos.out();
    else if (s.slug === "places") Places.out();
    else if (s.slug === "ktv") Karaoke.out();
  }
  function go(i, opts = {}) {
    clearTimeout(autoTimer);
    autoTimer = 0;
    const leaving = SCENES[current];
    if (leaving) leave(leaving);
    current = i;
    const s = SCENES[i];
    setPlan();
    $("day").dataset.scene = s.slug;
    if (history.replaceState && location.hash !== `#day-${s.slug}`) history.replaceState(null, "", `#day-${s.slug}`);
    $("day-fx").querySelectorAll(".fx-paper, .fx-dialog").forEach((el) => { if (!gsap.isTweening(el)) el.remove(); });
    if (["gate", "desk", "meeting"].includes(s.slug)) World.enter(opts);
    else if (s.slug === "vr") VR.enter(opts);
    else if (s.slug === "photos") Photos.enter(opts);
    else if (s.slug === "places") Places.enter(opts);
    else if (s.slug === "ktv") Karaoke.enter(opts);
    else if (s.slug === "end") Ending.enter(opts);
    else Soon.enter(s);
    Music.sync();
  }
  function leave(s) {
    if (["gate", "desk", "meeting"].includes(s.slug)) World.pause();
    if (s.slug === "vr") VR.leave();
    if (s.slug === "photos") Photos.leave();
    if (s.slug === "places") Places.leave();
    if (s.slug === "ktv") Karaoke.leave();
    if (s.slug === "end") Ending.leave();
  }

  /* =====================================================================
     07:00 研究室（3D）：老師公仔可以走、跳；點物件，老師會先走過去。14:00 開會也在這裡
     ===================================================================== */
  const World = (() => {
    let T, renderer, scene, camera, raycaster, clock, fig, room;
    let ok = null, running = false, raf = 0;
    const keys = new Set();
    const hot = [];                 // 可以點的物件
    const colliders = [];           // [x1, z1, x2, z2] 或 { cx, cz, r }
    const me = { x: -2.35, z: 1.6, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI / 2, target: null, arrive: null, speed: 0, air: false };
    const cam = { az: .62, pol: 1.0, dist: 12, tx: 0, ty: .6, tz: -.2, px: 0, py: 0 };
    let floorMesh, planeMesh, stack, topSheet, hovered = null, labelsBuilt = false, intro = null, chase = null, outsideWorld = null;
    let keyLight, hemiLight, officeChair, cupsGroup, setClock = () => {}, mode = "morning";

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
      room.add(desk);
      colliders.push([-.75, -2.7, 1.7, -1.62]);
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
      cups.position.set(1.35, .8, -1.95);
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
      face(clockG, .48, .48, clockTex, 0, 0, .03);
      room.add(hotspot(clockG, { label: "時鐘", stand: [-.5, -1.55], act: clockAct }));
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
      steel.position.set(2.0, 0, -1.05);
      steel.rotation.y = -1.9;
      for (const x of [-.19, .19]) {
        const f = rb(steel, .032, .48, .032, 0x9aa1a8, x, .24, .18, .01); f.rotation.x = .1;
        const r = rb(steel, .032, .98, .032, 0x9aa1a8, x, .49, -.18, .01); r.rotation.x = -.1;
      }
      rb(steel, .42, .035, .4, COL.steel, 0, .47, 0, .012);
      rb(steel, .4, .19, .03, COL.steel, 0, .85, -.22, .012);
      room.add(hotspot(steel, { label: "鐵椅", stand: [1.45, -.55], text: "這張可以收起來的鐵椅。下午 14:00，很多人會陸陸續續來坐。",
        meet: () => { const M = (D.copy.eggs || {}).meeting; if (M && msgOf(M.name)) egg("meeting", "開完會", `「${M.text}」— ${M.name}`); } }));
      colliders.push({ cx: 2.0, cz: -1.05, r: .34 });
      // 衛生紙（衛生紙補給站）
      const tissue = new T.Group();
      tissue.position.set(1.62, .8, -1.82);
      tissue.rotation.y = -.4;
      rb(tissue, .26, .1, .14, COL.white, 0, .05, 0, .02);
      rb(tissue, .26, .02, .14, COL.blue, 0, .02, 0, .008);
      const sheet = rb(tissue, .09, .09, .005, 0xffffff, 0, .14, 0, .002);
      sheet.rotation.z = .2;
      room.add(hotspot(tissue, { label: "衛生紙", stand: [1.45, -1.3], act: tissueAct }));
      // 拉胚機
      const wheel = new T.Group();
      wheel.position.set(2.2, 0, 1.55);
      cy(wheel, .36, .44, .36, 0x5a5560, 0, .18, 0);
      cy(wheel, .5, .45, .08, COL.sageD, 0, .4, 0, 36);
      const spin = new T.Group();
      spin.position.y = .45;
      cy(spin, .26, .26, .03, COL.steel, 0, 0, 0, 32);
      const profile = [[0, 0], [.13, 0], [.17, .06], [.18, .16], [.14, .26], [.09, .32], [.11, .38], [.1, .4]].map(([r, y]) => new T.Vector2(r, y));
      wheel.userData.vase = put(spin, new T.LatheGeometry(profile, 32), mat(COL.clay, { side: T.DoubleSide }), 0, .02, 0);
      wheel.add(spin);
      wheel.userData.spin = spin;
      room.add(hotspot(wheel, { label: "拉胚機", stand: [1.6, 1.0], act: wheelAct }));
      colliders.push({ cx: 2.2, cz: 1.55, r: .5 });
      // 盆栽
      const pot = new T.Group();
      pot.position.set(2.55, 0, -2.25);
      cy(pot, .2, .16, .36, COL.clay, 0, .18, 0);
      for (let i = 0; i < 7; i++) {
        const leaf = put(pot, new T.SphereGeometry(.16, 12, 8), mat(COL.sageD), Math.cos(i) * .14, .55 + (i % 3) * .12, Math.sin(i) * .14);
        leaf.scale.set(.5, 1.3, .35);
        leaf.rotation.set(Math.sin(i) * .6, i, Math.cos(i) * .6);
      }
      room.add(hotspot(pot, { label: "盆栽", stand: [2.0, -1.65], act: plantAct }));
      colliders.push({ cx: 2.55, cz: -2.25, r: .3 });
      // 門與門牌
      const doorPivot = new T.Group();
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
      for (let i = 0; i < 9; i++) {
        const mats = [plain, plain, plain, plain, new T.MeshStandardMaterial({ map: facade, roughness: .8 }), plain];
        put(g, new T.BoxGeometry(12, 1.06, 6), mats, -2, .53 + i * 1.08, -7, false);
      }
      rb(g, 12.4, .22, 6.4, 0xc9c4ba, -2, 9.8, -7, .06);
      rb(g, 7, 1.4, 4.2, 0xece9e2, -1.4, 10.6, -7.4, .1);
      const sign = new T.Mesh(new T.PlaneGeometry(.9, 3.8), new T.MeshBasicMaterial({ map: vText("研究大樓", "#33363c", 128, 512), transparent: true, toneMapped: false }));
      sign.position.set(4.02, 7.4, -5.2);
      sign.rotation.y = Math.PI / 2;
      g.add(sign);
      rb(g, 3, 9, 5, 0xddd2c2, 5.5, 4.5, -8.4, .1);
      // 813 那扇窗：暖黃色、會亮
      const glow = new T.Mesh(new T.PlaneGeometry(.95, .62), new T.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false }));
      glow.position.set(-2, 8.12, -3.98);
      g.add(glow);
      const plate = new T.Mesh(new T.PlaneGeometry(.7, .3), new T.MeshBasicMaterial({ toneMapped: false, map: tex(256, 110, (ctx, w, hh) => {
        ctx.fillStyle = "#22324a"; ctx.fillRect(0, 0, w, hh); ctx.fillStyle = "#f1ce59"; ctx.font = `700 80px "Bricolage Grotesque", sans-serif`; ctx.textAlign = "center"; ctx.fillText("813", w / 2, 84);
      }) }));
      plate.position.set(-2, 8.62, -3.97);
      g.add(plate);
      g.userData.glow = glow;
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
      g.visible = false;
      return g;
    }

    function honk(e) {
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
      note(`<b>論文書架</b>${D.stats.theses_floor} 篇以上的論文都在這裡。11:00 打開電腦，一篇一篇看。`);
    }
    function wheelAct(g) {
      g.userData.boost = 9;
      const vase = g.userData.vase;
      gsap.fromTo(vase.scale, { y: 1 }, { y: 1.5, duration: .6, yoyo: true, repeat: 1, ease: "sine.inOut" });
      note("<b>拉胚機</b>轉得好快——下課之後的事，晚上 22:00 再說。", 2600);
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
      card(SCENES[current], "清晨 5 點起床，7 點開車進政大");
      hint("點車子按喇叭，點 8 樓亮著的窗戶進研究室");
      const C = (x, y, z) => v3().set(CAMPUS_X + x, y, z);
      car.position.set(-26, 0, 13.8);
      car.rotation.y = 0;
      const f = Math.max(1, Math.min(2, 1.45 / camera.aspect));
      const camPos = C(-6, 6.5, 8 + 24 * f), look = C(1, 4.4, 0);
      camera.position.copy(camPos);
      chase = () => { camera.position.copy(camPos); camera.lookAt(look); };
      gate.cam = camPos; gate.look = look;
      gateTL = gsap.timeline({ onComplete: () => { parked = true; autoNext(2600); } })
        .to(car.position, { x: 5.8, duration: 2.6, ease: "power2.out" }, .4)
        .to(camPos, { x: CAMPUS_X - 3, duration: 3, ease: "sine.inOut" }, .4)
        .to(car.rotation, { y: Math.PI / 2, duration: .4, ease: "power1.inOut" }, 3)
        .to(car.position, { z: 3.2, duration: 1, ease: "power1.in" }, 3.2)
        .to(car.position, { x: 1.5, z: -2.6, duration: .9, ease: "power1.out" }, 4.2)
        .to(car.rotation, { y: Math.PI * .75, duration: .9 }, 4.2);
    }
    const gate = { cam: null, look: null };
    function gateClick(e) {
      raycaster.setFromCamera(ndc(e), camera);
      if (raycaster.intersectObject(car, true).length) { honk(e); return; }
      if (raycaster.intersectObject(campus.userData.glow, false).length) { toDesk(); return; }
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
        .to(camPos, { x: CAMPUS_X - 2, y: 8.3, z: 4 + 3 * f, duration: 1.4, ease: "power2.inOut" }, 0)
        .to(look, { x: CAMPUS_X - 2, y: 8.12, z: -4, duration: 1.4, ease: "power2.inOut" }, 0)
        .to(camPos, { z: -3.2, duration: .7, ease: "power2.in" }, 1.4);
    }

    /* ---------- 09:00 書桌：老師坐下來，打開電腦 ---------- */
    let deskTL = null;
    function deskStart() {
      if (campus) campus.visible = false;
      room.visible = true;
      lights("morning");
      setClock(9, 0);
      officeChair.rotation.y = Math.PI;
      stack.userData.ring.visible = false;
      laptopReal.lid.rotation.x = LID_CLOSED;
      laptopReal.screen.material.opacity = 0;
      card(SCENES[current], "坐下來，打開電腦");
      hint("房間裡的東西都可以點；點筆電直接進去");
      Object.assign(me, { x: -2.45, z: 1.6, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI / 2, target: null, arrive: null, air: false, sit: false });
      fig.legs.forEach((l) => { l.rotation.x = 0; });
      cam.tx = 0; cam.tz = -.2;
      const sitDown = () => {
        Object.assign(me, { x: .75, z: -1.3, y: .03, face: Math.PI, sit: true });
        deskTL = gsap.timeline({ onComplete: () => autoNext(3200) })
          .to(laptopReal.lid.rotation, { x: LID_OPEN, duration: 1.1, ease: "back.out(1.4)" }, .3)
          .to(laptopReal.screen.material, { opacity: 1, duration: .8 }, .9)
          .call(() => card(SCENES[current], `${D.copy.facts.semesters} 個學期，${D.copy.facts.course_records} 門次的課`), null, 1.4);
      };
      if (reducedMotion()) sitDown();
      else intro = { x: .75, z: -.75, done: sitDown };
    }
    /* 鏡頭鑽進筆電螢幕，接到 VR 知識網 */
    function dive() {
      if (busy) return;
      busy = true;
      if (deskTL) deskTL.kill();
      laptopReal.lid.rotation.x = LID_OPEN;
      laptopReal.screen.material.opacity = 1;
      if (reducedMotion()) { go(current + 1, { from: "dive" }); return; }
      const center = laptopReal.screen.localToWorld(v3());
      const normal = laptopReal.screen.getWorldDirection(v3());
      const from = camera.position.clone();
      const end = center.clone().add(normal.clone().multiplyScalar(.12));
      const look = v3().set(cam.tx, cam.ty, cam.tz);
      const o = { k: 0 };
      let fired = false;
      chase = () => {
        const k = o.k * o.k * (3 - 2 * o.k);
        camera.position.lerpVectors(from, end, k);
        look.lerp(center, .2);
        camera.lookAt(look);
        if (!fired && o.k > .88) {
          fired = true;
          const glow = h("div", { class: "fx-screen" });
          Object.assign(glow.style, { left: 0, top: 0, width: "100%", height: "100%", borderRadius: 0 });
          $("day-fx").append(glow);
          gsap.fromTo(glow, { autoAlpha: 0 }, { autoAlpha: 1, duration: .25, onComplete: () => {
            go(current + 1, { from: "dive" });
            gsap.to(glow, { autoAlpha: 0, duration: .7, delay: .2, onComplete: () => glow.remove() });
          } });
        }
      };
      gsap.to(o, { k: 1, duration: 1.5, ease: "power1.inOut" });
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
    function coursesTexture() {
      const F = D.copy.facts;
      return tex(1024, 640, (x, w, hh) => {
        x.fillStyle = "#192d48"; x.fillRect(0, 0, w, hh);
        x.fillStyle = "#f3efe6"; x.fillRect(0, 0, w, 44);
        x.fillStyle = "#192d48"; x.font = `600 24px "Bricolage Grotesque", sans-serif`; x.fillText("813", 20, 30); x.fillText("09:00", 930, 30);
        x.fillStyle = "#f1ce59"; x.font = `700 54px "Noto Sans TC", sans-serif`;
        x.fillText(`${F.semesters} 個學期・${F.course_records} 門次`, 56, 130);
        const top = (F.top_courses || []).slice(0, 5);
        const max = Math.max(...top.map((c) => c[1]), 1);
        top.forEach(([name, n], i) => {
          const y = 200 + i * 80;
          x.fillStyle = "#fff5db"; x.font = `500 34px "Noto Sans TC", sans-serif`; x.fillText(name, 56, y + 30);
          x.fillStyle = "rgba(255,245,219,.15)"; x.fillRect(470, y + 4, 440, 34);
          x.fillStyle = ["#ff6fb5", "#6fe3ff", "#ffd66b", "#9dff8a", "#b592ff"][i]; x.fillRect(470, y + 4, 440 * n / max, 34);
          x.fillStyle = "#192d48"; x.font = `700 26px "Bricolage Grotesque", sans-serif`; x.fillText(`${n}`, 480, y + 31);
        });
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
      const screen = new T.Mesh(new T.PlaneGeometry(2.74, 1.71), new T.MeshBasicMaterial({ map: coursesTexture(), toneMapped: false, transparent: true }));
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
      const hit = raycaster.intersectObjects(hot, true)[0];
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
        if (!busy) setHover(pickHot(e));
      });
      el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
      el.addEventListener("pointerup", (e) => {
        if (!down) return;
        const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8;
        down = null;
        if (moved) return;
        if (mode === "gate") { if (!busy) gateClick(e); return; }
        if (busy) return;
        ripple(e.clientX, e.clientY);
        if (mode === "meeting") {
          raycaster.setFromCamera(ndc(e), camera);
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

    function setHover(g) {
      if (hovered === g) return;
      if (hovered) { gsap.to(hovered.scale, { x: 1, y: 1, z: 1, duration: .25 }); hovered.userData.el.classList.remove("hot"); }
      hovered = g;
      renderer.domElement.style.cursor = g ? "pointer" : "";
      if (g) { gsap.to(g.scale, { x: 1.06, y: 1.06, z: 1.06, duration: .25, ease: "back.out(3)" }); g.userData.el.classList.add("hot"); }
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
        gsap.fromTo(g.scale, { x: 1.15, y: .9, z: 1.15 }, { x: 1, y: 1, z: 1, duration: .6, ease: "elastic.out(1.2, .4)" });
        if (info.meet) info.meet();
        else if (info.act) info.act(g);
        else if (info.text) note(`<b>${info.label}</b>${info.text}`);
        return;
      }
      walkTo(info.stand[0], info.stand[1], () => {
        const p = new T.Vector3();
        g.getWorldPosition(p);
        me.face = Math.atan2(p.x - me.x, p.z - me.z);
        gsap.fromTo(g.scale, { x: 1.15, y: .9, z: 1.15 }, { x: 1, y: 1, z: 1, duration: .6, ease: "elastic.out(1.2, .4)" });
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
      if (e.type === "keydown" && e.key === " ") { e.preventDefault(); if (!busy && mode === "morning") jump(); return; }
      if (e.type === "keydown" && /^[0-9]$/.test(e.key)) { typedDigit(e.key); return; }
      if (mode !== "morning") return;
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
        if (d > .05) { ix = dx / d; iz = dz / d; } else { const cb = intro.done; intro = null; cb(); }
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
      const tx = me.x * .35, tz = me.z * .3 - .2;
      cam.tx += (tx - cam.tx) * Math.min(1, 3 * dt);
      cam.tz += (tz - cam.tz) * Math.min(1, 3 * dt);
      const az = cam.az + cam.px * .05, pol = cam.pol + cam.py * .03;
      camera.position.set(cam.tx + cam.dist * Math.sin(pol) * Math.sin(az), cam.ty + cam.dist * Math.cos(pol), cam.tz + cam.dist * Math.sin(pol) * Math.cos(az));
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
      renderer.render(scene, camera);
      updateLabels();
    }

    function enter(opts = {}) {
      $("day-2d").replaceChildren();
      $("day").classList.add("is-3d");
      if (!init()) { fallback(); return; }
      mode = SCENES[current].slug;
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
      if (mode === "meeting") { if (campus) campus.visible = false; room.visible = true; meetingStart(); }
      else if (mode === "gate") gateStart();
      else deskStart();
      loop();
    }
    function lights(kind) {
      if (kind === "afternoon") {
        keyLight.color.setHex(0xffc58a); keyLight.intensity = 1.25; keyLight.position.set(6, 3.4, -1.5);
        hemiLight.color.setHex(0xffe6cc); hemiLight.intensity = .62;
      } else {
        keyLight.color.setHex(0xffe9c8); keyLight.intensity = 1.15; keyLight.position.set(4.5, 7, -4);
        hemiLight.color.setHex(0xfff8ec); hemiLight.intensity = .75;
      }
    }
    /* ---------- 14:00 開會：同學陸陸續續進來，一位一位坐上鐵椅 ---------- */
    const meet = { queue: [], people: [], n: 0, timer: 0, list: [], letters: [] };
    const CHAIR = { x: 2.0, z: -1.05, face: -1.9 };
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
        from = p;
      }
      tl.call(() => { g.userData.walking = false; });
      return tl;
    }
    function meetingStart() {
      lights("afternoon");
      setClock(14, 0);
      laptopReal.lid.rotation.x = LID_OPEN;
      laptopReal.screen.material.opacity = 1;
      stack.userData.ring.visible = false;
      topSheet.visible = false;
      // 老師坐在辦公椅上，轉向鐵椅
      const faceChair = Math.atan2(CHAIR.x - .75, CHAIR.z + 1.3);
      officeChair.rotation.y = faceChair;          // 椅子面向和老師一樣，椅背在老師身後
      Object.assign(me, { x: .75, z: -1.3, vx: 0, vz: 0, y: .03, vy: 0, face: faceChair, target: null, arrive: null, air: false, sit: true });
      fig.root.rotation.y = faceChair;
      intro = null;
      cam.tx = .5; cam.tz = -.6;
      meet.n = 0;
      meet.list = (D.messages || []).filter((m) => m.quote || m.body);
      card(SCENES[current], "今天第 0 位");
      hint("同學一位一位進來，談完留下一封信；點信可以讀");
      const pile = h("div", { class: "mt-pile", id: "mt-pile", role: "group", "aria-label": "大家留下的信" }, h("p", { class: "mt-count", id: "mt-count" }, "談完的人，會留下一封信"));
      const nextBtn = h("button", { type: "button", class: "mt-next" }, "請下一位");
      nextBtn.addEventListener("click", () => { clearTimeout(meet.timer); seatNext(); });
      $("day-2d").append(pile, nextBtn);
      meet.letters = [];
      spawnQueue();
      meet.timer = setTimeout(seatNext, reducedMotion() ? 200 : 900);
      autoNext(26000);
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
      // 上一位起身離開
      const prev = meet.people.shift();
      if (prev) {
        makeLetter(prev.userData.msg);
        prev.userData.sit = false;
        prev.position.y = 0;
        hideSeatBubble();
        walkPath(prev, [{ x: 1.3, z: -.3 }, { x: -1.2, z: 1.4 }, { x: DOOR.x, z: DOOR.z }], 1.8).call(() => { room.remove(prev); });
      }
      const g = meet.queue.shift();
      if (!g) return;
      gsap.killTweensOf(g.position);
      meet.people.push(g);
      meet.n += 1;
      card(SCENES[current], `今天第 ${meet.n} 位`);
      walkPath(g, [{ x: .2, z: .3 }, { x: 1.45, z: -.55 }, { x: CHAIR.x, z: CHAIR.z }], 1.7).call(() => {
        if (mode !== "meeting") return;
        g.rotation.y = CHAIR.face;
        g.userData.sit = true;
        g.position.y = .17;
        showSeatBubble(g);
        meet.timer = setTimeout(seatNext, 5200);
      });
      spawnQueue();
    }
    function showSeatBubble(g) {
      const m = g.userData.msg;
      if (!m) return;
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
    function makeLetter(m) {
      const pile = $("mt-pile");
      if (!pile || !m || meet.letters.includes(m)) return;
      meet.letters.push(m);
      const k = meet.letters.length;
      const tones = ["#fffaf0", "#eef3f6", "#fbe9e2", "#f3f0dc"];
      const env = h("button", { type: "button", class: "mt-letter", "aria-label": `${m.name} 留下的信，點開來讀` },
        h("span", { class: "to" }, "給宜秀老師"), h("span", { class: "from" }, m.name));
      env.style.background = tones[k % tones.length];
      env.addEventListener("click", (e) => { e.stopPropagation(); readLetter(meet.letters.indexOf(m)); });
      pile.append(env);
      const home = { x: Math.round(Math.random() * 24 - 12), y: -Math.min(k - 1, 16) * 7, rotation: +(Math.random() * 18 - 9).toFixed(1) };
      gsap.set(env, home);
      $("mt-count").textContent = `收到 ${k} 封信`;
      const b = $("day-bubble");
      if (!b.hidden && !reducedMotion()) {
        const from = b.getBoundingClientRect(), to = env.getBoundingClientRect();
        gsap.from(env, { x: home.x + from.left + from.width / 2 - (to.left + to.width / 2), y: home.y + from.top + from.height / 2 - (to.top + to.height / 2),
          scale: .3, rotation: -40, duration: .9, ease: "power2.inOut" });
        gsap.fromTo(pile, { scale: 1 }, { scale: 1.04, duration: .15, yoyo: true, repeat: 1, delay: .85 });
      }
      const all = pile.querySelectorAll(".mt-letter");
      if (all.length > 24) all[0].remove();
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
      for (const g of meet.people.concat(meet.queue)) {
        const u = g.userData;
        const sw = u.walking ? Math.sin(t * 10 + g.id) * .6 : 0;
        if (u.sit) { u.hip.forEach((l) => { l.rotation.x = -1.4; }); u.body.position.y = 0; }
        else { u.hip[0].rotation.x = sw; u.hip[1].rotation.x = -sw; u.body.position.y = u.walking ? Math.abs(Math.sin(t * 10 + g.id)) * .05 : 0; }
      }
    }
    function meetingStop() {
      clearTimeout(meet.timer);
      document.querySelectorAll(".mt-read").forEach((x) => x.remove());
      for (const g of meet.people.concat(meet.queue)) { gsap.killTweensOf(g.position); room.remove(g); }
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
      cancelAnimationFrame(raf);
      keys.clear();
      if (gateTL) { gateTL.kill(); gateTL = null; }
      if (deskTL) { deskTL.kill(); deskTL = null; }
      if (campus) campus.visible = false;
      room.visible = true;
      chase = null;
      me.sit = false;
      if (mode === "meeting") meetingStop();
      $("day").classList.remove("is-3d");
      $("day-labels").hidden = true;
      $("day-bubble").hidden = true;
    }
    function fallback() {
      card(SCENES[current], "老師打開研究大樓 813 的門");
      $("day-2d").innerHTML = `<div class="day-flat"><p>清晨 5 點起床，7 點開車到學校，研究大樓 813 的門打開了。</p><p>白板上寫著今天的行程，桌上放著一疊 321。今天，換我們交給您。</p></div>`;
      hint("按「下一站」出發。");
    }

    return { enter, pause, key, toCoffee, toDesk, dive };
  })();

  /* 換場景時的點擊漣漪 */
  function ripple(x, y) {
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
    let T, r, scene, cam, graph, raf = 0, alive = false, host;
    let topics = [], tNodes = [], pNodes = [], star = null, lineMat = null;
    let yaw = 0, pitch = .28, tyaw = 0, tpitch = .28, lastTouch = 0, tour = 0, sel = -1;
    const COLORS = [0xff6fb5, 0x6fe3ff, 0xffd66b, 0x9dff8a, 0xff9f5a, 0xb592ff, 0x6fffd2, 0xff7a7a, 0x8ab8ff, 0xf6a6ff, 0xc8ff6f, 0xffb3a1, 0x7fffd4];
    const hex = (c) => `#${c.toString(16).padStart(6, "0")}`;
    function glowTexture() {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const x = c.getContext("2d");
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.25, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new T.CanvasTexture(c);
    }
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      $("day-2d").innerHTML = `
        <section class="vr-scene" aria-label="11:00 VR 知識網">
          <div class="vr-gl" id="vr-gl"></div>
          <div class="vr-labels" id="vr-labels"></div>
          <div class="vr-hud" aria-hidden="true"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i><span class="vr-rec">● VR</span></div>
          <aside class="vr-panel" id="vr-panel" aria-live="polite"></aside>
        </section>`;
      card(SCENES[current], `${D.stats.theses_total} 篇論文，連成一張知識網`);
      hint(touch() ? "拖曳轉視角，點議題看論文" : "拖曳轉視角，點議題看論文，每篇都能點開");
      busy = false;
      if (!build()) {
        $("vr-panel").innerHTML = listHTML(0);
        $("vr-panel").classList.add("show");
      }
      if (!reducedMotion()) gsap.from(".vr-scene", { autoAlpha: 0, duration: .8 });
      autoNext(28000);
    }
    function build() {
      if (!window.THREE) return false;
      try {
        T = window.THREE;
        host = $("vr-gl");
        r = new T.WebGLRenderer({ antialias: true, alpha: true });
        r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
        r.setClearColor(0x000000, 0);
        host.append(r.domElement);
        scene = new T.Scene();
        scene.fog = new T.FogExp2(0x0b1026, .035);
        cam = new T.PerspectiveCamera(50, 1, .1, 200);
        const glow = glowTexture();
        // 星空與地面格線
        const sp = new Float32Array(900 * 3);
        for (let i = 0; i < sp.length; i++) sp[i] = (Math.random() - .5) * 90;
        const sg = new T.BufferGeometry();
        sg.setAttribute("position", new T.BufferAttribute(sp, 3));
        scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0x9fc4e8, size: .12, transparent: true, opacity: .8 })));
        const grid = new T.GridHelper(80, 64, 0x3fb6d8, 0x1d3f66);
        grid.position.y = -6;
        grid.material.transparent = true;
        grid.material.opacity = .45;
        scene.add(grid);
        graph = new T.Group();
        scene.add(graph);
        // 議題：放在一顆球面上，越多篇越大
        topics = (D.topics || []).slice();
        const R = 4.4;
        tNodes = topics.map((t, i) => {
          const k = topics.length;
          const y = 1 - (i + .5) / k * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963;
          const pos = new T.Vector3(Math.cos(th) * rad * R, y * R * .8, Math.sin(th) * rad * R);
          const size = .22 + Math.sqrt(t.n) * .09;
          const color = COLORS[i % COLORS.length];
          const m = new T.Mesh(new T.SphereGeometry(size, 24, 16), new T.MeshBasicMaterial({ color }));
          m.position.copy(pos);
          const halo = new T.Sprite(new T.SpriteMaterial({ map: glow, color, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false }));
          halo.scale.setScalar(size * 6);
          m.add(halo);
          m.userData = { i, t, color, halo, size };
          graph.add(m);
          return m;
        });
        // 論文：靠近自己所屬的議題
        const segs = [];
        pNodes = (D.theses || []).map((th) => {
          const owners = tNodes.filter((n) => (th.topics || []).includes(n.userData.t.name));
          const p = new T.Vector3();
          if (owners.length) { owners.forEach((n) => p.add(n.position)); p.multiplyScalar(.78 / owners.length); }
          p.add(new T.Vector3((Math.random() - .5) * 1.4, (Math.random() - .5) * 1.4, (Math.random() - .5) * 1.4));
          const m = new T.Mesh(new T.SphereGeometry(.075, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9 }));
          m.position.copy(p);
          m.userData = { th, owners };
          graph.add(m);
          owners.forEach((n) => segs.push(p.x, p.y, p.z, n.position.x, n.position.y, n.position.z));
          return m;
        });
        const lg = new T.BufferGeometry();
        lg.setAttribute("position", new T.Float32BufferAttribute(segs, 3));
        lineMat = new T.LineBasicMaterial({ color: 0x6fb7ff, transparent: true, opacity: .22, blending: T.AdditiveBlending, depthWrite: false });
        graph.add(new T.LineSegments(lg, lineMat));
        const ts = [];
        for (const l of D.topic_links || []) {
          const a = tNodes.find((n) => n.userData.t.name === l.a), b = tNodes.find((n) => n.userData.t.name === l.b);
          if (a && b) ts.push(a.position.x, a.position.y, a.position.z, b.position.x, b.position.y, b.position.z);
        }
        const tg = new T.BufferGeometry();
        tg.setAttribute("position", new T.Float32BufferAttribute(ts, 3));
        graph.add(new T.LineSegments(tg, new T.LineBasicMaterial({ color: 0xff8ad8, transparent: true, opacity: .4, blending: T.AdditiveBlending, depthWrite: false })));
        // 一顆金色的星：隱藏成就
        star = new T.Mesh(new T.OctahedronGeometry(.28), new T.MeshBasicMaterial({ color: 0xffd66b }));
        star.position.set(0, R * .95 + .9, 0);
        const sh = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xffd66b, transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false }));
        sh.scale.setScalar(1.6);
        star.add(sh);
        graph.add(star);
        // 議題名稱
        const lab = $("vr-labels");
        tNodes.forEach((n) => {
          const b = h("button", { type: "button", class: "vr-label" }, `${n.userData.t.name} ${n.userData.t.n}`);
          b.style.setProperty("--c", hex(n.userData.color));
          b.addEventListener("click", () => { lastTouch = performance.now(); select(n.userData.i); });
          lab.append(b);
          n.userData.el = b;
        });
        bind();
        resize();
        window.addEventListener("resize", resize);
        alive = true;
        tour = 0;
        sel = -1;
        lastTouch = 0;
        loop();
        setTimeout(() => { if (alive && sel < 0) select(order()[0]); }, 1800);
        return true;
      } catch (err) {
        console.warn("VR 知識網載入失敗", err);
        return false;
      }
    }
    const order = () => tNodes.map((n) => n.userData.i).sort((a, b) => topics[b].n - topics[a].n);
    function resize() {
      if (!r || !host) return;
      const w = host.clientWidth, hh = host.clientHeight;
      r.setSize(w, hh, false);
      cam.aspect = w / hh;
      cam.position.set(0, 1.6, 13 * Math.max(1, Math.min(1.9, 1.25 / cam.aspect)));
      cam.lookAt(0, 0, 0);
      // 寬螢幕右邊有論文清單，網往左挪；手機清單在下面，網往上挪
      if (graph) graph.position.set(cam.aspect > 1.15 ? -2.8 : 0, cam.aspect > 1.15 ? 0 : 2.2, 0);
      cam.updateProjectionMatrix();
    }
    function bind() {
      const el = r.domElement;
      let down = null;
      const ray = new T.Raycaster();
      el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, yaw: tyaw, pitch: tpitch }; lastTouch = performance.now(); el.setPointerCapture(e.pointerId); });
      el.addEventListener("pointermove", (e) => {
        if (!down) return;
        tyaw = down.yaw + (e.clientX - down.x) * .006;
        tpitch = Math.max(-.6, Math.min(.9, down.pitch + (e.clientY - down.y) * .004));
        lastTouch = performance.now();
      });
      el.addEventListener("pointerup", (e) => {
        const d = down;
        down = null;
        if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
        const b = el.getBoundingClientRect();
        ray.setFromCamera(new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), cam);
        ray.params.Points = { threshold: .2 };
        if (ray.intersectObject(star, true).length) { achievements(); return; }
        const hitT = ray.intersectObjects(tNodes, false)[0];
        if (hitT) { select(hitT.object.userData.i); return; }
        const hitP = ray.intersectObjects(pNodes, false)[0];
        if (hitP) thesis(hitP.object.userData.th);
      });
    }
    function select(i) {
      sel = i;
      const n = tNodes[i];
      for (const m of tNodes) {
        const on = m === n;
        gsap.to(m.scale, { x: on ? 1.5 : 1, y: on ? 1.5 : 1, z: on ? 1.5 : 1, duration: .4 });
        m.userData.halo.material.opacity = on ? .95 : .35;
        m.userData.el.classList.toggle("on", on);
      }
      for (const p of pNodes) {
        const mine = p.userData.owners.includes(n);
        p.material.color.setHex(mine ? n.userData.color : 0xffffff);
        p.material.opacity = mine ? 1 : .25;
        p.scale.setScalar(mine ? 1.8 : 1);
      }
      lineMat.opacity = .14;
      const panel = $("vr-panel");
      panel.innerHTML = listHTML(i);
      panel.classList.add("show");
      if (/UX/.test(n.userData.t.name)) {
        const E = (D.copy.eggs || {}).intuitive;
        if (E && msgOf(E.name)) egg("intuitive", "人機互動第一課", `「${E.text}」— ${E.name}`);
      }
    }
    function listHTML(i) {
      const t = topics[i];
      if (!t) return "";
      const list = (D.theses || []).filter((x) => (x.topics || []).includes(t.name)).sort((a, b) => (b.year || 0) - (a.year || 0));
      return `<p class="vr-k">${t.years || ""}</p><h3>${t.name}<small>${list.length} 篇</small></h3><ol>${list.map((x) =>
        `<li><a href="${x.url || "#"}" target="_blank" rel="noopener"><span class="y">${x.year_label || ""}</span>${x.title}${/ah\.lib\.nccu\.edu\.tw\/scholar/.test(x.url || "") ? '<span class="wait">（頁面還沒上架）</span>' : ""}</a></li>`).join("")}</ol>`;
    }
    function thesis(th) {
      lastTouch = performance.now();
      const panel = $("vr-panel");
      panel.innerHTML = `<p class="vr-k">${th.year_label || ""}・${(th.topics || []).join("、")}</p><h3>${th.title}</h3>${th.url ? `<p><a class="vr-open" href="${th.url}" target="_blank" rel="noopener">打開論文頁面</a></p>` : ""}`;
      panel.classList.add("show");
    }
    function achievements() {
      lastTouch = performance.now();
      const ach = (D.copy.achievements || []).filter((a) => msgOf(a.name));
      const panel = $("vr-panel");
      panel.innerHTML = `<p class="vr-k">隱藏成就 ${ach.length}／${ach.length}</p><h3>同學頒給老師的成就</h3><ol>${ach.map((a) => `<li><b>★ ${a.title}</b>「${a.text}」— ${a.name}</li>`).join("")}</ol>`;
      panel.classList.add("show");
      egg("achievements", "隱藏成就全解鎖", `${ach.length} 個同學頒給老師的成就，都在那顆金色的星裡。`);
    }
    const v = () => new T.Vector3();
    function loop() {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const t = performance.now() / 1000;
      const idle = performance.now() - lastTouch > 3500;
      if (idle && !reducedMotion()) tyaw += .0025;
      yaw += (tyaw - yaw) * .06;
      pitch += (tpitch - pitch) * .06;
      graph.rotation.set(pitch, yaw, 0);
      star.rotation.y = t * 1.5;
      star.position.y = 4.9 + Math.sin(t * 2) * .15;
      if (sel >= 0) tNodes[sel].userData.halo.scale.setScalar(tNodes[sel].userData.size * (6 + Math.sin(t * 4) * 1.2));
      // 閒著的時候，自己逛到下一個議題
      if (idle && !reducedMotion() && t - tour > 5.5) {
        tour = t;
        const o = order();
        select(o[(o.indexOf(sel) + 1) % o.length]);
      }
      r.render(scene, cam);
      const w = host.clientWidth, hh = host.clientHeight;
      for (const n of tNodes) {
        const p = n.getWorldPosition(v()).add(v().set(0, n.userData.size * 1.6, 0)).project(cam);
        const el = n.userData.el;
        el.hidden = p.z > 1;
        el.style.transform = `translate(${(p.x * .5 + .5) * w}px, ${(-p.y * .5 + .5) * hh}px) translate(-50%, -100%)`;
      }
    }
    /* 摘下 VR 眼鏡：畫面縮成一個圓，接到下午的開會 */
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1, { from: "vr" }); return; }
      const fx = $("day-fx");
      const dark = h("div", { class: "fx-iris" });
      fx.append(dark);
      gsap.fromTo(dark, { "--r": "150vmax" }, { "--r": "0vmax", duration: .8, ease: "power2.in", onComplete: () => {
        go(current + 1, { from: "vr" });
        gsap.to(dark, { autoAlpha: 0, duration: .6, delay: .2, onComplete: () => dark.remove() });
      } });
    }
    function leave() {
      alive = false;
      busy = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      if (r) {
        scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
        r.dispose();
        r.domElement.remove();
        r = null;
      }
    }
    return { enter, out, leave };
  })();

  /* =====================================================================
     16:30 大家拍的照片：自動輪播
     ===================================================================== */
  const Photos = (() => {
    let list = [], idx = 0, timer = 0, playing = true, prog = null;
    const SLIDE = 3800;
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      list = sortedPhotos();
      idx = 0;
      playing = !reducedMotion();
      $("day-2d").innerHTML = `
        <section class="ph-scene" aria-label="16:30 大家拍的照片">
          <div class="ph-grain" aria-hidden="true"></div>
          <figure class="ph-frame" id="ph-frame"><div class="ph-imgs" id="ph-imgs"></div><figcaption id="ph-cap"></figcaption></figure>
          <div class="ph-bar">
            <button type="button" class="ph-btn" id="ph-prev" aria-label="上一張">‹</button>
            <button type="button" class="ph-btn ph-play" id="ph-play" aria-pressed="${playing}">${playing ? "暫停" : "播放"}</button>
            <button type="button" class="ph-btn" id="ph-next" aria-label="下一張">›</button>
            <span class="ph-count" id="ph-count"></span>
          </div>
          <div class="ph-prog" aria-hidden="true"><i id="ph-prog"></i></div>
        </section>`;
      card(SCENES[current], `大家拍下的您，${list.length} 張`);
      hint("點照片暫停；左右鍵換張");
      $("ph-prev").addEventListener("click", () => { show(idx - 1); restart(); });
      $("ph-next").addEventListener("click", () => { show(idx + 1); restart(); });
      $("ph-play").addEventListener("click", toggle);
      $("ph-frame").addEventListener("click", () => {
        const p = list[idx];
        if (p && p.stem === (D.copy.eggs || {}).coffee_photo) egg("coffee", "反戴帽子喝咖啡", "大家都記得這一張。");
        toggle();
      });
      busy = false;
      show(0, true);
      restart();
      autoNext(30000);
    }
    function show(i, first) {
      if (!list.length) return;
      idx = (i + list.length) % list.length;
      const p = list[idx];
      const box = $("ph-imgs");
      const img = h("img", { alt: `${p.date_label || ""} ${p.caption || ""}`, class: "ph-img" });
      box.append(img);
      img.addEventListener("load", () => {
        if (reducedMotion()) { img.style.opacity = "1"; }
        else {
          gsap.fromTo(img, { autoAlpha: 0, scale: 1.08 }, { autoAlpha: 1, duration: first ? .6 : 1, ease: "power2.out" });
          gsap.to(img, { scale: 1, duration: SLIDE / 1000 + 1.2, ease: "none" });
        }
        [...box.children].forEach((c) => { if (c !== img) gsap.to(c, { autoAlpha: 0, duration: .8, onComplete: () => c.remove() }); });
      }, { once: true });
      loadPhoto(img, p);
      $("ph-cap").textContent = `${p.date_label || ""}・${p.caption || ""}`;
      $("ph-count").textContent = `${idx + 1}／${list.length}`;
      // 先偷載下一張
      const nx = list[(idx + 1) % list.length];
      if (nx) loadPhoto(new Image(), nx);
    }
    function restart() {
      clearInterval(timer);
      if (prog) prog.kill();
      const bar = $("ph-prog");
      if (!playing) { if (bar) bar.style.width = "0"; return; }
      prog = gsap.fromTo(bar, { width: "0%" }, { width: "100%", duration: SLIDE / 1000, ease: "none", repeat: -1 });
      timer = setInterval(() => show(idx + 1), SLIDE);
    }
    function toggle() {
      playing = !playing;
      const b = $("ph-play");
      b.textContent = playing ? "暫停" : "播放";
      b.setAttribute("aria-pressed", String(playing));
      restart();
    }
    function key(e) {
      if (e.type !== "keydown") return;
      if (e.key === "ArrowLeft") { show(idx - 1); restart(); }
      if (e.key === "ArrowRight") { show(idx + 1); restart(); }
    }
    /* 快門：黑幕一閉一開，接到常出沒的地點 */
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1); return; }
      const fx = $("day-fx");
      const top = h("div", { class: "fx-shutter top" }), bottom = h("div", { class: "fx-shutter bottom" }), flash = h("div", { class: "fx-flash" });
      fx.append(top, bottom, flash);
      gsap.timeline()
        .to([top, bottom], { scaleY: 1, duration: .18, ease: "power3.in" })
        .set(flash, { autoAlpha: 1 })
        .call(() => go(current + 1, { from: "flash" }))
        .to([top, bottom], { scaleY: 0, duration: .25, ease: "power2.out" }, "+=.05")
        .to(flash, { autoAlpha: 0, duration: .9, ease: "power2.out" }, "<")
        .call(() => { top.remove(); bottom.remove(); flash.remove(); });
    }
    function leave() { clearInterval(timer); if (prog) prog.kill(); busy = false; }
    return { enter, out, leave, key };
  })();

  /* =====================================================================
     17:30 常出沒的地點：躲貓貓，老師躲在哪？
     ===================================================================== */
  const Places = (() => {
    let places = [], round = 0, foundN = 0, slots = [], target = 0, waiting = false, autoPick = 0, tl = null;
    const ART = (p) => /813/.test(p) ? `<svg viewBox="0 0 120 120" aria-hidden="true"><rect x="30" y="14" width="60" height="96" rx="4" fill="#22324a"/><rect x="44" y="30" width="32" height="14" rx="2" fill="#fffdf6"/><text x="60" y="41" text-anchor="middle" font-size="11" font-weight="700" fill="#22324a" font-family="Bricolage Grotesque, sans-serif">813</text><circle cx="80" cy="66" r="4" fill="#f1ce59"/><rect x="10" y="108" width="100" height="6" fill="#c9996a"/></svg>`
      : /車/.test(p) ? `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M14 78h92v14H14z" fill="#f4f1ea"/><path d="M24 78l12-22h46l14 22z" fill="#9fb7d9"/><path d="M14 78h92a6 6 0 0 1 6 6v8H8v-8a6 6 0 0 1 6-6z" fill="#f4f1ea" stroke="#22324a" stroke-width="2"/><circle cx="34" cy="94" r="9" fill="#26242b"/><circle cx="86" cy="94" r="9" fill="#26242b"/><rect x="100" y="82" width="8" height="5" rx="2" fill="#ffd56a"/></svg>`
      : `<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M16 50 60 22l44 28z" fill="#ad4f36"/><rect x="22" y="50" width="76" height="56" fill="#efe2cf"/><rect x="34" y="62" width="14" height="18" fill="#3f4954"/><rect x="72" y="62" width="14" height="18" fill="#3f4954"/><rect x="52" y="78" width="16" height="28" fill="#6b4a2d"/><text x="60" y="46" text-anchor="middle" font-size="13" font-weight="700" fill="#fffdf6" font-family="Noto Sans TC, sans-serif">藝中</text></svg>`;
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      places = (D.copy.places || []).filter((p) => msgOf(p.name)).slice(0, 3);
      round = 0; foundN = 0;
      $("day-2d").innerHTML = `
        <section class="pl-scene" aria-label="17:30 常出沒的地點">
          <p class="pl-q" id="pl-q">老師常出沒在這三個地方，現在躲在哪裡？</p>
          <div class="pl-row" id="pl-row">${places.map((p, i) => `
            <button type="button" class="pl-card" data-i="${i}" aria-label="${p.place}">
              <span class="pl-inner">
                <span class="pl-face pl-front">${ART(p.place)}<b>${p.place}</b></span>
                <span class="pl-face pl-back"><b>${p.place}</b><q>${p.text}</q><small>— ${p.name}</small></span>
              </span>
              <span class="pl-peek">${TEACHER_FACE}</span>
            </button>`).join("")}</div>
          <p class="pl-score" id="pl-score">找到 0／${places.length}</p>
        </section>`;
      card(SCENES[current], "躲貓貓：老師躲在哪？");
      hint("看老師躲進哪一張，洗牌之後點它");
      document.querySelectorAll(".pl-card").forEach((b) => b.addEventListener("click", (e) => { ripple(e.clientX, e.clientY); guess(+b.dataset.i); }));
      busy = false;
      if (!places.length) return;
      if (!reducedMotion()) gsap.from(".pl-card", { y: 40, autoAlpha: 0, stagger: .12, duration: .5, ease: "back.out(1.8)" });
      setTimeout(play, 900);
    }
    const cards = () => [...document.querySelectorAll(".pl-card")];
    function play() {
      if (!document.querySelector(".pl-scene")) return;
      waiting = false;
      target = round % places.length;
      const cs = cards();
      cs.forEach((c) => { c.classList.remove("flip", "miss", "hit"); gsap.set(c, { x: 0 }); });
      slots = cs.map((_, i) => i);
      $("pl-q").textContent = `第 ${round + 1} 回：看好，老師躲進哪裡？`;
      const peek = cs[target].querySelector(".pl-peek");
      if (tl) tl.kill();
      tl = gsap.timeline()
        .fromTo(peek, { y: 30, autoAlpha: 0 }, { y: -10, autoAlpha: 1, duration: .4, ease: "back.out(2)" })
        .to(peek, { rotate: 12, duration: .15, yoyo: true, repeat: 3 })
        .to(peek, { y: 30, autoAlpha: 0, duration: .3, delay: .3 })
        .call(() => { $("pl-q").textContent = "洗牌中……"; });
      // 洗牌：卡片互換位置
      const w = cs[0].getBoundingClientRect().width + 16;
      const swaps = reducedMotion() ? 0 : 4 + round;
      for (let k = 0; k < swaps; k++) {
        const a = Math.floor(Math.random() * cs.length);
        let b = Math.floor(Math.random() * cs.length);
        if (b === a) b = (a + 1) % cs.length;
        const ia = slots.indexOf(a), ib = slots.indexOf(b);
        slots[ia] = b; slots[ib] = a;
        const pos = cs.map((_, ci) => (slots.indexOf(ci) - ci) * w);
        tl.to(cs, { x: (ci) => pos[ci], y: (ci) => (ci === a ? -18 : ci === b ? 18 : 0), duration: .32, ease: "power2.inOut" })
          .to(cs, { y: 0, duration: .08 });
      }
      tl.call(() => {
        waiting = true;
        $("pl-q").textContent = "老師躲在哪一張？點點看";
        clearTimeout(autoPick);
        autoPick = setTimeout(() => { if (waiting) guess(target, true); }, 7000);
      });
    }
    function guess(i, auto) {
      if (!waiting) return;
      waiting = false;
      clearTimeout(autoPick);
      const cs = cards();
      const reveal = () => {
        const c = cs[target];
        c.classList.add("flip", "hit");
        const peek = c.querySelector(".pl-peek");
        gsap.fromTo(peek, { y: 30, autoAlpha: 0 }, { y: -16, autoAlpha: 1, duration: .45, ease: "back.out(2.4)" });
        setTimeout(next, 3600);
      };
      if (i === target) {
        foundN += auto ? 0 : 1;
        $("pl-q").textContent = auto ? "在這裡！" : "找到了！";
        reveal();
      } else {
        cs[i].classList.add("miss");
        gsap.fromTo(cs[i], { rotate: 0 }, { rotate: 6, duration: .08, yoyo: true, repeat: 5 });
        $("pl-q").textContent = "不在這裡……";
        setTimeout(reveal, 700);
      }
      $("pl-score").textContent = `找到 ${foundN}／${places.length}`;
    }
    function next() {
      round += 1;
      if (round < places.length) { play(); return; }
      $("pl-q").textContent = foundN === places.length ? "三個地方都找到了！" : "三個地方，都是老師常出沒的地方";
      cards().forEach((c) => c.classList.add("flip"));
      if (foundN === places.length) egg("places", "躲貓貓高手", "研究大樓 813、藝中、老師的車上，都找到老師了。");
      autoNext(4500);
    }
    function out() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(current + 1); return; }
      gsap.to(".pl-scene", { autoAlpha: 0, scale: .96, duration: .5, onComplete: () => go(current + 1, { from: "places" }) });
    }
    function leave() { clearTimeout(autoPick); if (tl) tl.kill(); busy = false; }
    return { enter, out, leave };
  })();

  /* =====================================================================
     19:00 KTV：電視上播 MV，字幕唱出大家的話；會自己一首接一首
     ===================================================================== */
  const Karaoke = (() => {
    let tl = null, played = new Set(), cur = -1, chain = 0;
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const K = D.copy.ktv || { songs: [] };
      played = new Set(); cur = -1; chain = 0;
      $("day-2d").innerHTML = `
        <section class="k2-scene" aria-label="19:00 KTV">
          <div class="k2-lights" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="k2-ball" aria-hidden="true"></div>
          <div class="k2-tv">
            <div class="k2-mv"><img id="k2-bg" alt=""></div>
            <div class="k2-top"><span class="k2-now" id="k2-now">口袋裡的歌單</span><span class="k2-sing">演唱：宜秀老師</span></div>
            <p class="k2-lyric" id="k2-lyric"></p>
            <p class="k2-who" id="k2-who"></p>
            <div class="k2-prog"><i id="k2-prog"></i></div>
          </div>
          <ol class="k2-list">${K.songs.map((s, i) => `<li><button type="button" class="k2-song" data-i="${i}">${s}</button></li>`).join("")}</ol>
          ${K.message ? `<button type="button" class="k2-note" id="k2-note">「${K.message}」— ${K.from || ""}</button>` : ""}
        </section>`;
      card(SCENES[current], "口袋裡的歌單");
      hint("點歌也可以；七首都唱過有彩蛋");
      document.querySelectorAll(".k2-song").forEach((b) => b.addEventListener("click", (e) => { ripple(e.clientX, e.clientY); chain = 99; sing(+b.dataset.i); }));
      const nt = $("k2-note");
      if (nt) nt.addEventListener("click", () => note(`<b>${K.from}</b>「${K.message}」`, 9000));
      busy = false;
      if (!reducedMotion()) gsap.from(".k2-tv, .k2-list li, .k2-note", { autoAlpha: 0, y: 20, stagger: .05, duration: .5, ease: "power2.out" });
      setTimeout(() => { if (cur < 0 && document.querySelector(".k2-scene")) sing(0); }, 900);
    }
    function sing(i) {
      const K = D.copy.ktv;
      const msgs = (D.messages || []).filter((m) => m.quote);
      const photos = sortedPhotos();
      cur = i;
      played.add(i);
      document.querySelectorAll(".k2-song").forEach((b) => b.classList.toggle("on", +b.dataset.i === i));
      $("k2-now").textContent = `♪ ${K.songs[i]}`;
      const bg = $("k2-bg");
      if (photos.length) { bg.style.opacity = "0"; loadPhoto(bg, photos[(i * 5 + 2) % photos.length]); bg.onload = () => gsap.to(bg, { opacity: .45, duration: .8 }); }
      const lines = [0, 1].map((k) => msgs[(i * 2 + k) % msgs.length]).filter(Boolean);
      const lyric = $("k2-lyric"), who = $("k2-who"), prog = $("k2-prog");
      if (tl) tl.kill();
      const total = lines.reduce((s, m) => s + Math.min(5, 1 + m.quote.length * .09) + 1, 0);
      tl = gsap.timeline({ onComplete: done });
      tl.fromTo(prog, { width: "0%" }, { width: "100%", duration: total, ease: "none" }, 0);
      let at = 0;
      lines.forEach((m) => {
        const d = reducedMotion() ? .1 : Math.min(5, 1 + m.quote.length * .09);
        tl.call(() => { lyric.textContent = m.quote; who.textContent = m.name; lyric.style.setProperty("--p", "0%"); }, null, at)
          .fromTo(lyric, { "--p": "0%" }, { "--p": "100%", duration: d, ease: "none" }, at);
        at += d + 1;
      });
      if (played.size === K.songs.length && K.fact) setTimeout(() => egg("ktv", "七首都唱過了", K.fact), 400);
    }
    function done() {
      const K = D.copy.ktv;
      chain += 1;
      if (chain === 4 && auto) { autoNext(800); return; }
      sing((cur + 1) % K.songs.length);
    }
    /* 熄燈：燈一盞一盞關掉，接到晚上 */
    function out() {
      if (busy) return;
      busy = true;
      if (tl) tl.kill();
      if (reducedMotion()) { go(current + 1); return; }
      const dark = h("div", { class: "fx-dark" });
      $("day-fx").append(dark);
      gsap.timeline()
        .to(".k2-lights i, .k2-ball, .k2-list li, .k2-note, .k2-tv", { autoAlpha: 0, duration: .08, stagger: { each: .1, from: "end" }, ease: "steps(2)" })
        .to(dark, { autoAlpha: 1, duration: .5 })
        .call(() => go(current + 1, { from: "dark" }))
        .to(dark, { autoAlpha: 0, duration: 1, delay: .2, onComplete: () => dark.remove() });
    }
    function leave() { if (tl) tl.kill(); busy = false; }
    return { enter, out, leave };
  })();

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
  const Music = (() => {
    let on = false;
    function sync() {
      const a = $("bgm");
      const tracks = D && D.music && D.music.tracks;
      const btn = $("day-music");
      if (btn) { btn.setAttribute("aria-pressed", String(on)); btn.setAttribute("aria-label", on ? "關閉音樂" : "開啟音樂"); }
      if (!a || !tracks) return;
      if (!on || !active || document.hidden) { a.pause(); return; }
      const src = new URL(tracks[current >= SCENES.length - 1 ? "ending" : "main"], location.href).href;
      if (a.src !== src) a.src = src;
      a.volume = .32;
      a.play().catch(() => { on = false; sync(); });
    }
    document.addEventListener("visibilitychange", sync);
    return { toggle() { on = !on; sync(); }, sync, available: () => !!(D && D.music && D.music.tracks) };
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
    const i = Math.max(0, SCENES.findIndex((s) => s.slug === slug));
    if (i !== current) go(i, { jump: true });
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
