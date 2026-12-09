/* 「813 的一天」：早上走進研究大樓 813 研究室，照白板上的行程走一遍，就是全班交給老師的最後一份 321。
   每個場景由一個物件帶到下一個（紙飛機、電腦、對話框、咖啡…），畫風也跟著換。
   07:00 研究室（3D）→ 紙飛機 → 09:00 上課（蠟筆）→ 被電腦吸進去 → 11:00 電腦裡（像素）→ 對話框
   → 14:00 開會（3D）→ 掉進咖啡 → 16:30 茶與咖啡（底片）→ 快門閃光 → 19:00 KTV（霓虹）→ 熄燈 → 22:00 一個問題（羊毛氈）。 */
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
    { slug: "morning", time: "07:00", label: "到研究室", part: "開場", icon: "paper" },
    { slug: "class", time: "09:00", label: "上課", part: "重點一", icon: "plane" },
    { slug: "computer", time: "11:00", label: "論文", part: "重點二", icon: "laptop" },
    { slug: "meeting", time: "14:00", label: "開會", part: "重點三", icon: "chair" },
    { slug: "coffee", time: "16:30", label: "茶與咖啡", part: "心得一", icon: "cup" },
    { slug: "ktv", time: "19:00", label: "KTV", part: "心得二", icon: "mic" },
    { slug: "question", time: "22:00", label: "一個問題", part: "問題", icon: "lamp" },
  ];
  const ICONS = {
    paper: '<path d="M7 3h8l4 4v14H7z"/><path d="M10 11h6M10 15h6"/>',
    plane: '<path d="M3 12 21 4l-6 17-3-7z"/><path d="m12 14 9-10"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1"/><path d="M3 19h18"/>',
    chair: '<path d="M7 3v18M17 3v18M7 12h10M7 4h10"/>',
    cup: '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11h2a2 2 0 0 1 0 4h-2M9 3v3M12 3v3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>',
    lamp: '<path d="M8 3h8l3 7H5z"/><path d="M12 10v8M8 21h8"/>',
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
  const EGG_IDS = ["password", "clock", "tissue", "intuitive", "question", "homework", "achievements", "meeting", "coffee", "ktv", "woodwork", "confetti"];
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
    if (pop && !reducedMotion()) gsap.fromTo(el, { scale: 1.6, backgroundColor: "#f1ce59" }, { scale: 1, backgroundColor: "rgba(255,253,247,.78)", duration: .8, ease: "elastic.out(1.2, .4)" });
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
    el.innerHTML = `<span class="k">${scene.time}・${scene.part}</span><span class="v">${title}</span>`;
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
    if (s.slug === "morning") World.key(e);
    else if (s.slug === "computer") Pixel.key(e);
    if (e.type === "keydown" && e.key === "Enter" && !e.target.closest("a, button, input")) { e.preventDefault(); if (!busy) next(); }
  }
  document.addEventListener("keyup", (e) => {
    if (!active) return;
    const s = SCENES[current];
    if (s && s.slug === "morning") World.key(e);
    if (s && s.slug === "computer") Pixel.key(e);
  });

  /* ---------- 換場景 ---------- */
  function next() {
    const s = SCENES[current];
    if (!s) return;
    if (s.slug === "morning") World.throwPlane();
    else if (s.slug === "class") Crayon.toComputer();
    else if (s.slug === "computer") Pixel.toMeeting();
    else if (s.slug === "meeting") World.toCoffee();
    else if (s.slug === "coffee") Film.toKtv();
    else if (s.slug === "ktv") Ktv.toQuestion();
    else if (s.slug === "question") Felt.finale();
  }
  function go(i, opts = {}) {
    const leaving = SCENES[current];
    if (leaving) {
      leave(leaving);
    }
    current = i;
    const s = SCENES[i];
    setPlan();
    $("day").dataset.scene = s.slug;
    if (history.replaceState && location.hash !== `#day-${s.slug}`) history.replaceState(null, "", `#day-${s.slug}`);
    $("day-fx").querySelectorAll(".fx-paper, .fx-screen, .fx-dialog").forEach((el) => { if (!gsap.isTweening(el)) el.remove(); });
    if (s.slug === "morning" || s.slug === "meeting") World.enter(opts);
    else if (s.slug === "class") Crayon.enter(opts);
    else if (s.slug === "computer") Pixel.enter(opts);
    else if (s.slug === "coffee") Film.enter(opts);
    else if (s.slug === "ktv") Ktv.enter(opts);
    else if (s.slug === "question") Felt.enter(opts);
    else Soon.enter(s);
    Music.sync();
  }
  function leave(s) {
    if (s.slug === "morning" || s.slug === "meeting") World.pause();
    if (s.slug === "class") Crayon.leave();
    if (s.slug === "computer") Pixel.leave();
    if (s.slug === "coffee") Film.leave();
    if (s.slug === "ktv") Ktv.leave();
    if (s.slug === "question") Felt.leave();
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
      // 筆電
      const laptop = new T.Group();
      laptop.position.set(.75, .8, -2.2);
      laptop.rotation.y = -.15;
      rb(laptop, .62, .03, .42, 0x3a3f47, 0, .015, 0, .015);
      const lid = new T.Group();
      lid.position.set(0, .03, -.2);
      lid.rotation.x = -.28;
      rb(lid, .62, .42, .025, 0x3a3f47, 0, .21, 0, .015);
      const screenTex = tex(640, 420, (ctx, w, hh) => {
        ctx.fillStyle = "#22324a"; ctx.fillRect(0, 0, w, hh);
        ctx.fillStyle = "#f1ce59"; ctx.font = `700 64px "Bricolage Grotesque", sans-serif`; ctx.fillText("813", 40, 110);
        ctx.fillStyle = "#fff5db"; ctx.font = `500 34px "Noto Sans TC", sans-serif`; ctx.fillText("11:00 論文資料夾", 40, 190);
        ctx.fillStyle = "rgba(255,245,219,.5)"; for (let i = 0; i < 4; i++) ctx.fillRect(40, 240 + i * 36, 420 - i * 60, 12);
      });
      face(lid, .56, .37, screenTex, 0, .21, .014);
      room.add(hotspot(laptop, { label: "筆電", stand: [.8, -1.42], text: "11:00 要用它打開大家的論文。先去上課。" }));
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
      room.add(hotspot(stack, { label: "大家交來的 321", stand: [-.05, -1.4], main: true, act: () => throwPlane() }));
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
          ctx.fillStyle = "rgba(48,60,51,.5)"; ctx.font = `500 30px "Noto Sans TC", sans-serif`; ctx.fillText(s.part, 520, y - 2);
          ctx.font = `700 40px "LXGW WenKai TC", serif`;
        });
        ctx.strokeStyle = "#f1ce59"; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(780, 300, 150, 90, -.1, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#303c33"; ctx.font = `700 44px "LXGW WenKai TC", serif`; ctx.fillText("收 321", 700, 315);
      });
      face(board, 1.92, 1.17, planTex, 0, 0, .035);
      rb(board, 1.0, .05, .1, COL.steel, 0, -.66, .05, .02);
      room.add(hotspot(board, { label: "今天的行程", stand: [-2.35, -.75], text: "今天的行程排滿了：上課、論文、開會、喝茶、KTV，最後還有一個問題。" }));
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
    let campus = null, car = null, openTL = null, opening = false;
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
      buildGate(g, 2.6, 2.2, 1);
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

    /* 開場：老師 7 點開車穿過正門，鏡頭沿著研究大樓往上，鑽進 8 樓的 813 */
    function openingStart() {
      if (!campus) campus = buildCampus();
      opening = true;
      busy = true;
      campus.visible = true;
      room.visible = false;
      card(SCENES[0], "清晨 5 點起床，7 點開車進政大");
      hint("點車子可以按喇叭。");
      const skip = h("button", { type: "button", class: "day-skip", id: "day-skip" }, "略過 ›");
      skip.addEventListener("click", () => finishOpening());
      $("day-2d").append(skip);
      const C = (x, y, z) => v3().set(CAMPUS_X + x, y, z);
      car.position.set(-26, 0, 13.8);
      car.rotation.y = 0;
      const f = Math.max(1, Math.min(1.9, 1.35 / camera.aspect));   // 直式手機鏡頭再拉遠一點
      const camPos = C(-10, 5.5, 8 + 26 * f), look = C(1, 3.4, 4);
      camera.position.copy(camPos);
      chase = () => camera.lookAt(look);
      const o = { k: 0 };
      openTL = gsap.timeline({ onComplete: finishOpening })
        .to(car.position, { x: 5.8, duration: 2.4, ease: "power2.out" }, 0)
        .to(camPos, { x: CAMPUS_X - 5, y: 5, z: 8 + 20 * f, duration: 2.6, ease: "sine.inOut", onUpdate: () => camera.position.copy(camPos) }, 0)
        .to(look, { x: CAMPUS_X + 4, y: 2.6, z: 6, duration: 2.6, ease: "sine.inOut" }, 0)
        .to(car.rotation, { y: Math.PI / 2, duration: .4, ease: "power1.inOut" }, 2.4)
        .to(car.position, { z: 3.2, duration: 1, ease: "power1.in" }, 2.6)
        .to(car.position, { x: 1.5, z: -2.6, duration: .9, ease: "power1.out" }, 3.6)
        .to(car.rotation, { y: Math.PI * .75, duration: .9 }, 3.6)
        // 鏡頭沿著研究大樓往上，對準 8 樓亮著的那扇窗
        .to(camPos, { x: CAMPUS_X - 2, y: 8.3, z: 4 + 3 * f, duration: 1.4, ease: "power2.inOut", onUpdate: () => camera.position.copy(camPos) }, 3.8)
        .to(look, { x: CAMPUS_X - 2, y: 8.12, z: -4, duration: 1.4, ease: "power2.inOut" }, 3.8)
        .to(camPos, { z: -3.2, duration: .7, ease: "power2.in", onUpdate: () => camera.position.copy(camPos) }, 5.2)
        .to(o, { k: 1, duration: .01 }, 5.85);
    }
    function honk(e) {
      const tag = h("span", { class: "day-honk" }, "叭叭！");
      tag.style.left = `${e.clientX}px`; tag.style.top = `${e.clientY}px`;
      $("day").append(tag);
      gsap.fromTo(tag, { y: 0, autoAlpha: 1, scale: .6 }, { y: -50, scale: 1.2, autoAlpha: 0, duration: .9, ease: "power2.out", onComplete: () => tag.remove() });
      gsap.fromTo(car.scale, { x: 1.15, y: .85, z: 1.15 }, { x: 1, y: 1, z: 1, duration: .5, ease: "elastic.out(1.2, .4)" });
    }
    function finishOpening() {
      if (!opening) return;
      opening = false;
      if (openTL) { openTL.kill(); openTL = null; }
      const skip = $("day-skip");
      if (skip) skip.remove();
      const flash = h("div", { class: "fx-flash" });
      $("day-fx").append(flash);
      gsap.fromTo(flash, { autoAlpha: 1 }, { autoAlpha: 0, duration: .8, ease: "power2.out", onComplete: () => flash.remove() });
      campus.visible = false;
      room.visible = true;
      chase = null;
      busy = false;
      card(SCENES[0], "研究大樓 813，早安");
      hint(touch() ? "點地板，老師會走過去；點房間裡的東西看看會怎樣。桌上是大家交來的 321，點它就出發。" : "方向鍵或 WASD 走動，空白鍵跳；點房間裡的東西看看會怎樣。桌上是大家交來的 321，點它就出發。");
      intro = { x: .1, z: .4, done: () => { me.face = Math.PI * .1; wave(); } };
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
        if (opening) {
          raycaster.setFromCamera(ndc(e), camera);
          if (raycaster.intersectObject(car, true).length) honk(e);
          return;
        }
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
      if (mode === "meeting") {
        gsap.fromTo(g.scale, { x: 1.15, y: .9, z: 1.15 }, { x: 1, y: 1, z: 1, duration: .6, ease: "elastic.out(1.2, .4)" });
        if (info.meet) info.meet();
        else if (info.act && info.act !== throwPlane) info.act(g);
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
      if (opening || mode !== "morning") return;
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
      if (mode === "meeting") meetingStart();
      else { morningStart(); if (!reducedMotion() && !opts.noOpening) { intro = null; openingStart(); } }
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
    function morningStart() {
      lights("morning");
      setClock(7, 0);
      officeChair.rotation.y = Math.PI - .2;
      card(SCENES[0], "清晨 5 點起床，7 點就開車到學校");
      hint(touch() ? "點地板，老師會走過去；點老師會跳。點桌上的 321，就出發。" : "方向鍵或 WASD 走動，空白鍵跳；點地板，老師會走過去。把桌上的 321 交出去，就出發。");
      Object.assign(me, { x: -2.45, z: 1.6, vx: 0, vz: 0, y: 0, vy: 0, face: Math.PI / 2, target: null, arrive: null, air: false, sit: false });
      fig.legs.forEach((l) => { l.rotation.x = 0; });
      topSheet.visible = true;
      topSheet.position.set(0, .11, 0);
      topSheet.rotation.set(-Math.PI / 2, 0, 0);
      topSheet.scale.set(1, 1, 1);
      stack.userData.ring.visible = true;
      cam.tx = 0; cam.tz = -.2;
      if (reducedMotion()) { me.x = .1; me.z = .4; }
      else intro = { x: .1, z: .4, done: () => { me.face = Math.PI * .1; wave(); } };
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
      card(SCENES[3], "今天第 0 位");
      hint("同學一位一位進來坐上鐵椅，談完會留下一封信，疊在房間旁邊。點信可以打開來讀；按「下一站」去喝咖啡。");
      const pile = h("div", { class: "mt-pile", id: "mt-pile", role: "group", "aria-label": "大家留下的信" }, h("p", { class: "mt-count", id: "mt-count" }, "談完的人，會留下一封信"));
      const nextBtn = h("button", { type: "button", class: "mt-next" }, "請下一位");
      nextBtn.addEventListener("click", () => { clearTimeout(meet.timer); seatNext(); });
      $("day-2d").append(pile, nextBtn);
      meet.letters = [];
      spawnQueue();
      meet.timer = setTimeout(seatNext, reducedMotion() ? 200 : 900);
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
      card(SCENES[3], `今天第 ${meet.n} 位`);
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
      if (!ok || reducedMotion()) { go(4, { from: "coffee" }); return; }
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
            onComplete: () => { go(4, { from: "coffee" }); gsap.to(swirl, { autoAlpha: 0, duration: .7, delay: .2, onComplete: () => swirl.remove() }); } });
        }
      };
      gsap.to(o, { k: 1, duration: 1.9, ease: "power1.inOut" });
    }

    function pause() {
      running = false;
      cancelAnimationFrame(raf);
      keys.clear();
      if (opening) {
        opening = false;
        if (openTL) { openTL.kill(); openTL = null; }
        if (campus) campus.visible = false;
        room.visible = true;
        chase = null;
      }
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

    /* 紙飛機：321 摺成紙飛機，鏡頭跟著飛出窗外，落進蠟筆教室 */
    function throwPlane() {
      if (busy) return;
      if (!ok) { go(1, { from: null }); return; }
      busy = true;
      keys.clear();
      setHover(null);
      hint("");
      const stand = { x: -.05, z: -1.4 };
      const fold = () => {
        me.face = Math.PI;
        stack.userData.ring.visible = false;
        const wp = v3();
        const tl = gsap.timeline();
        // 1) 拿起最上面那張 321，摺起來
        tl.to(topSheet.position, { y: .5, duration: .35, ease: "power2.out" })
          .to(topSheet.rotation, { x: -Math.PI / 2 + .3, z: .4, duration: .35 }, "<")
          .to(topSheet.scale, { x: .05, duration: .3, ease: "power2.in" })
          .call(() => {
            topSheet.visible = false;
            topSheet.getWorldPosition(wp);
            planeMesh.position.copy(wp);
            planeMesh.scale.setScalar(.01);
            planeMesh.visible = true;
            say("「321 摺成紙飛機——」", 1800);
          })
          .to(planeMesh.scale, { x: 1, y: 1, z: 1, duration: .35, ease: "back.out(3)" })
          .call(() => { wave(); })
          .to({}, { duration: .25 })
          .call(fly);
      };
      if (Math.hypot(me.x - stand.x, me.z - stand.z) > .2 && !reducedMotion()) walkTo(stand.x, stand.z, fold);
      else { me.x = stand.x; me.z = stand.z; fold(); }
    }
    function fly() {
      if (outsideWorld) outsideWorld.visible = true;
      const start = planeMesh.position.clone();
      const pts = [start, v3().set(.6, 1.5, -2.2), v3().set(1.3, 1.55, -2.9), v3().set(1.7, 2.3, -5), v3().set(.8, 3.0, -9), v3().set(.3, 2.6, -13)];
      const curve = new T.CatmullRomCurve3(pts);
      const o = { u: 0 };
      let wiped = false;
      const camPos = camera.position.clone();
      chase = () => {
        const p = curve.getPointAt(Math.min(1, o.u));
        const ahead = curve.getPointAt(Math.min(1, o.u + .02));
        planeMesh.position.copy(p);
        planeMesh.lookAt(ahead);
        planeMesh.rotateZ(Math.sin(o.u * 14) * .25);
        // 鏡頭從原本的位置，慢慢換到紙飛機後上方
        const k = Math.min(1, o.u * 1.6);
        const behind = p.clone().add(v3().set(.4, .9, 2.6));
        camera.position.lerpVectors(camPos, behind, k * k * (3 - 2 * k));
        camera.lookAt(p);
        if (!wiped && o.u > .72) {
          wiped = true;
          const s = project(p);
          Crayon.arrive(s.x, s.y);
        }
      };
      gsap.to(o, { u: 1, duration: reducedMotion() ? .6 : 3.0, ease: "power1.inOut" });
    }

    return { enter, pause, key, throwPlane, toCoffee };
  })();

  /* 換場景時的點擊漣漪 */
  function ripple(x, y) {
    if (reducedMotion()) return;
    const r = h("span", { class: "day-ripple" });
    r.style.left = `${x}px`; r.style.top = `${y}px`;
    $("day").append(r);
    setTimeout(() => r.remove(), 700);
  }

  /* =====================================================================
     很像真的筆電（3D）：放在蠟筆教室的講桌上，點它，鏡頭會鑽進螢幕
     ===================================================================== */
  const Laptop3D = (() => {
    let T, r, scene, cam, lap, lid, raf = 0, host = null, alive = false, px = 0, py = 0, zooming = false, hover = false;
    const disposables = [];
    function rbox(w, hh, d, rr) {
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
      disposables.push(g);
      return g;
    }
    const M = (o) => { const m = new T.MeshStandardMaterial(o); if (o.color != null) m.color.convertSRGBToLinear(); disposables.push(m); return m; };
    function screenTexture() {
      const c = document.createElement("canvas");
      c.width = 1024; c.height = 640;
      const x = c.getContext("2d");
      x.fillStyle = "#192d48"; x.fillRect(0, 0, 1024, 640);
      x.fillStyle = "#22406a";
      for (let y = 0; y < 640; y += 8) for (let i = (y / 8) % 2 ? 4 : 0; i < 1024; i += 8) x.fillRect(i, y, 2, 2);
      x.fillStyle = "#f3efe6"; x.fillRect(0, 0, 1024, 44);
      x.fillStyle = "#192d48"; x.font = `600 24px "Bricolage Grotesque", sans-serif`; x.fillText("813 OS", 20, 30); x.fillText("11:00", 930, 30);
      const colors = ["#f1ce59", "#e9c0aa", "#a9bb9c", "#9fc4e8", "#f3efe6"];
      (D.topics || []).slice(0, 12).forEach((t, i) => {
        const cx = 70 + (i % 6) * 160, cy = 110 + Math.floor(i / 6) * 170;
        x.fillStyle = "#0e1a2b"; x.fillRect(cx + 6, cy + 6, 84, 62);
        x.fillStyle = colors[i % colors.length]; x.fillRect(cx, cy + 12, 84, 56); x.fillRect(cx, cy, 34, 14);
        x.fillStyle = "#fff5db"; x.font = `500 20px "Noto Sans TC", sans-serif`; x.textAlign = "center"; x.fillText(t.name, cx + 42, cy + 100); x.textAlign = "left";
      });
      x.fillStyle = "#f1ce59"; x.font = `700 34px "Noto Sans TC", sans-serif`; x.fillText(`${D.stats.theses_total} 篇論文`, 70, 590);
      const t = new T.CanvasTexture(c);
      t.encoding = T.sRGBEncoding;
      t.anisotropy = 8;
      disposables.push(t);
      return t;
    }
    function build() {
      const g = new T.Group();
      const alu = M({ color: 0xc9ccd1, metalness: .92, roughness: .3 });
      const aluDark = M({ color: 0xb4b8be, metalness: .9, roughness: .24 });
      const keyM = M({ color: 0x1b1c20, metalness: .1, roughness: .55 });
      const glass = M({ color: 0x0b0c0f, metalness: .2, roughness: .08 });
      const base = new T.Mesh(rbox(3.0, .11, 2.05, .07), alu);
      base.position.y = .055;
      g.add(base);
      const well = new T.Mesh(rbox(2.66, .012, 1.0, .03), M({ color: 0x2a2c31, metalness: .3, roughness: .6 }));
      well.position.set(0, .112, -.32);
      g.add(well);
      const keyGeo = new T.BoxGeometry(.16, .026, .155);
      disposables.push(keyGeo);
      const rows = 6, cols = 13;
      const keys = new T.InstancedMesh(keyGeo, keyM, rows * cols);
      const m4 = new T.Matrix4();
      let n = 0;
      for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
        const wide = rI === 5 && cI >= 4 && cI <= 8;
        if (wide && cI !== 6) { m4.makeScale(0, 0, 0); }
        else m4.compose(new T.Vector3(-1.2 + cI * .2, .125, -.76 + rI * .175), new T.Quaternion(), new T.Vector3(wide ? 5.8 : 1, 1, 1));
        keys.setMatrixAt(n++, m4);
      }
      g.add(keys);
      const pad = new T.Mesh(rbox(1.15, .008, .7, .04), aluDark);
      pad.position.set(0, .112, .57);
      g.add(pad);
      const hinge = new T.Mesh(new T.CylinderGeometry(.05, .05, 2.5, 16), M({ color: 0x3a3c42, metalness: .6, roughness: .4 }));
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(0, .12, -1.0);
      g.add(hinge);
      lid = new T.Group();
      lid.position.set(0, .12, -1.02);
      lid.rotation.x = -.3;
      g.add(lid);
      const back = new T.Mesh(rbox(3.0, 2.02, .06, .07), alu);
      back.position.set(0, 1.01, -.01);
      lid.add(back);
      const front = new T.Mesh(new T.PlaneGeometry(2.9, 1.94), glass);
      front.position.set(0, 1.01, .021);
      lid.add(front);
      const screen = new T.Mesh(new T.PlaneGeometry(2.74, 1.71), new T.MeshBasicMaterial({ map: screenTexture(), toneMapped: false }));
      screen.position.set(0, 1.04, .023);
      lid.add(screen);
      const cam1 = new T.Mesh(new T.CircleGeometry(.018, 16), new T.MeshBasicMaterial({ color: 0x222831 }));
      cam1.position.set(0, 1.94, .024);
      lid.add(cam1);
      // 桌上的接觸陰影
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const x = c.getContext("2d");
      const gr = x.createRadialGradient(64, 64, 6, 64, 64, 62);
      gr.addColorStop(0, "rgba(40,30,20,.45)"); gr.addColorStop(1, "rgba(40,30,20,0)");
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      const st = new T.CanvasTexture(c);
      disposables.push(st);
      const sh = new T.Mesh(new T.PlaneGeometry(4.6, 3.4), new T.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = .001;
      g.add(sh);
      return g;
    }
    function mount(el) {
      destroy();
      if (!window.THREE) return false;
      try {
        T = window.THREE;
        host = el;
        r = new T.WebGLRenderer({ antialias: true, alpha: true });
        r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        r.outputEncoding = T.sRGBEncoding;
        r.toneMapping = T.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.1;
        r.setClearColor(0x000000, 0);
        el.append(r.domElement);
        scene = new T.Scene();
        // 金屬需要環境反射：做一個簡單的攝影棚（上亮下暗＋兩塊柔光板）
        const pm = new T.PMREMGenerator(r);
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
        const sph = new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.MeshBasicMaterial({ map: et, side: T.BackSide }));
        envScene.add(sph);
        scene.environment = pm.fromScene(envScene, .02).texture;
        disposables.push(et, sph.geometry, sph.material, scene.environment);
        pm.dispose();
        scene.add(new T.HemisphereLight(0xffffff, 0x9a948a, .5));
        const key = new T.DirectionalLight(0xffffff, 1.3);
        key.position.set(4, 6, 5);
        scene.add(key);
        cam = new T.PerspectiveCamera(28, 1, .1, 60);
        cam.position.set(3.4, 3.6, 6.4);
        cam.lookAt(0, .75, -.3);
        lap = build();
        lap.rotation.y = -.35;
        scene.add(lap);
        resize();
        el.addEventListener("pointerenter", () => { hover = true; });
        el.addEventListener("pointerleave", () => { hover = false; });
        window.addEventListener("pointermove", onMove);
        alive = true;
        loop();
        return true;
      } catch (err) {
        console.warn("3D 筆電載入失敗", err);
        destroy();
        return false;
      }
    }
    function onMove(e) { px = (e.clientX / innerWidth - .5) * 2; py = (e.clientY / innerHeight - .5) * 2; }
    function resize() {
      if (!r || !host) return;
      const w = host.clientWidth || 300, hh = host.clientHeight || 220;
      r.setSize(w, hh, false);
      cam.aspect = w / hh;
      cam.updateProjectionMatrix();
    }
    function loop() {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const t = performance.now() / 1000;
      if (!zooming) {
        lap.rotation.y += ((-.35 + px * .35) - lap.rotation.y) * .06;
        lap.rotation.x += ((py * .08) - lap.rotation.x) * .06;
        lap.position.y = Math.sin(t * 1.6) * .03 + (hover ? .12 : 0);
        lid.rotation.x += ((hover ? -.42 : -.3) - lid.rotation.x) * .1;
      }
      r.render(scene, cam);
    }
    /* 鏡頭鑽進螢幕，完成後交給外面接手（像素場景） */
    function zoom(done) {
      if (!alive || reducedMotion()) { done(); return; }
      zooming = true;
      const look = new T.Vector3(0, .75, -.3);
      const end = { x: 0, y: 1.25, z: -.05, lx: 0, ly: 1.08, lz: -1.32, fov: 26 };
      const st = { x: cam.position.x, y: cam.position.y, z: cam.position.z, lx: look.x, ly: look.y, lz: look.z, fov: cam.fov };
      gsap.timeline({ onComplete: done })
        .to(lap.rotation, { x: 0, y: 0, duration: .5, ease: "power2.inOut" }, 0)
        .to(lap.position, { y: 0, duration: .5 }, 0)
        .to(lid.rotation, { x: -.3, duration: .4 }, 0)
        .to(st, { ...end, duration: .9, ease: "power3.in", onUpdate: () => {
          cam.position.set(st.x, st.y, st.z); cam.fov = st.fov; cam.updateProjectionMatrix(); cam.lookAt(st.lx, st.ly, st.lz);
        } }, .15);
    }
    function destroy() {
      alive = false;
      zooming = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      disposables.splice(0).forEach((d) => { try { d.dispose(); } catch { /* 已釋放 */ } });
      if (r) { r.dispose(); r.domElement.remove(); r = null; }
      host = null;
    }
    return { mount, zoom, destroy, resize };
  })();

  /* =====================================================================
     09:00 上課（蠟筆）：學生筆記本上的塗鴉
     ===================================================================== */
  const Crayon = (() => {
    const DOODLE = {
      printer: '<rect x="10" y="12" width="60" height="50" rx="6"/><path d="M14 24h52M30 24v8h20v-8"/><path class="a-print" d="M28 52h24M34 46h12M36 40h8"/><path class="a-head" d="M32 30h16"/>',
      phone: '<rect x="24" y="6" width="32" height="62" rx="7"/><g class="a-scroll"><path d="M30 18h20M30 28h20M30 38h14M30 48h18"/></g><path d="M36 60h8"/>',
      book: '<path d="M8 16c12-6 22-6 32 2v48c-10-8-20-8-32-2z"/><path class="a-page" d="M72 16c-12-6-22-6-32 2v48c10-8 20-8 32-2z"/>',
      chart: '<path d="M10 64h60M16 64V50M28 64V34M40 64V20M52 64V34M64 64V50"/><path class="a-curve" d="M12 58c10 0 14-40 28-40s18 40 28 40"/>',
      robot: '<rect x="16" y="22" width="48" height="34" rx="10"/><g class="a-ant"><path d="M40 22v-10"/><circle cx="40" cy="10" r="4"/></g><circle class="a-eye" cx="30" cy="38" r="4"/><circle class="a-eye" cx="50" cy="38" r="4"/><path d="M32 48h16M24 56v10M56 56v10"/>',
    };
    const kindOf = (n) => /創意/.test(n) ? "printer" : /互動/.test(n) ? "phone" : /理論/.test(n) ? "book" : /統計|實驗/.test(n) ? "chart" : "robot";
    const TEACHER = `<svg class="cr-teacher" viewBox="0 0 120 170" aria-hidden="true">
      <g filter="url(#crayon)" stroke-linecap="round" stroke-linejoin="round">
        <path d="M44 150v-34M76 150v-34" stroke="#c4b599" stroke-width="16"/>
        <path d="M36 156h18M66 156h18" stroke="#3b3e36" stroke-width="10"/>
        <path d="M30 122c0-30 8-46 30-46s30 16 30 46z" fill="#203954" stroke="#203954" stroke-width="6"/>
        <path d="M52 78l8 12 8-12" stroke="#e8e5d9" stroke-width="6" fill="none"/>
        <path d="M30 86c-10 12-12 24-10 34M90 86c10 12 12 24 10 34" stroke="#203954" stroke-width="12"/>
        <circle cx="60" cy="44" r="30" fill="#e9b999" stroke="#cf957e" stroke-width="3"/>
        <path d="M30 40c0-22 14-30 30-30s32 8 30 30c-6-8-14-12-30-12s-24 4-30 12z" fill="#bbbcb4" stroke="#9a9b94" stroke-width="3"/>
        <rect x="38" y="38" width="18" height="13" rx="4" fill="none" stroke="#30382f" stroke-width="3.5"/>
        <rect x="64" y="38" width="18" height="13" rx="4" fill="none" stroke="#30382f" stroke-width="3.5"/>
        <path d="M56 44h8" stroke="#30382f" stroke-width="3"/>
        <circle cx="47" cy="45" r="2.6" fill="#30382f"/><circle cx="73" cy="45" r="2.6" fill="#30382f"/>
        <path d="M50 60q10 7 20 0" stroke="#9d6251" stroke-width="3.5" fill="none"/>
      </g></svg>`;

    function enter(opts = {}) {
      const F = D.copy.facts;
      const host = $("day-2d");
      $("day-3d").style.opacity = "0";
      const quotes = (D.copy.quotes_321 || []).filter((q) => msgOf(q.name));
      const top = (F.top_courses || []).slice(0, 5);
      host.innerHTML = `
        <section class="cr-scene" aria-label="09:00 上課">
          <div class="cr-board">
            <svg class="cr-board-frame" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><rect class="fill" x="2" y="2" width="96" height="56" rx="3"/><rect class="edge" x="2" y="2" width="96" height="56" rx="3" filter="url(#crayon)" vector-effect="non-scaling-stroke"/></svg>
            <p class="cr-kicker">您在政大開過的課</p>
            <h2 class="cr-title"><b>${F.semesters}</b> 個學期，<b>${F.course_records}</b> 門次的課</h2>
            <p class="cr-rule">${F.course_rule || ""}</p>
          </div>
          <ul class="cr-courses">${top.map(([n, c]) => `
            <li><button class="cr-doodle" type="button" data-name="${n}" aria-label="${n}，${c} 個學期">
              <svg viewBox="0 0 80 72" aria-hidden="true"><g filter="url(#crayon)">${DOODLE[kindOf(n)]}</g></svg>
              <span class="n">${c}<small>學期</small></span><span class="name">${n}</span></button></li>`).join("")}
          </ul>
          <div class="cr-321">
            <div class="cr-sheet" id="cr-sheet" tabindex="0" role="button" aria-label="這週的 321：拖到老師的收件匣交作業，或按 Enter">
              <p class="cr-sheet-title">321 <small id="cr-week">第 1 週</small></p>
              <p>讀完約 <b>${F.pages_per_week}</b> 頁文獻，寫好交給老師：</p>
              <p class="cr-321-row"><span>3</span>個重點<span>2</span>個心得<button type="button" class="cr-q" aria-label="1 個問題">1</button>個問題</p>
              <p class="cr-drag">拖到老師的收件匣，交作業 →</p>
            </div>
            <div class="cr-desk">
              <button class="cr-figure" type="button" aria-label="老師（點一下）">${TEACHER}</button>
            <div class="cr-tray" id="cr-tray" aria-label="老師的收件匣">
              <svg viewBox="0 0 140 70" aria-hidden="true"><g filter="url(#crayon)"><path d="M8 24h124l-10 40H18z" fill="#c9996a" stroke="#8f6340" stroke-width="4" stroke-linejoin="round"/><path d="M24 24l6-14h80l6 14" fill="#fffdf6" stroke="#8f6340" stroke-width="3"/></g></svg>
              <span class="cr-tray-k">老師的收件匣</span>
              <span class="cr-count" id="cr-count">已收 0 份</span>
              <span class="cr-got" id="cr-got" aria-hidden="true">已閱</span>
            </div>
            </div>
            <p class="cr-321-k">交過 321 的人，後來這樣說</p>
            ${quotes.map((q, i) => `<figure class="cr-sticky s${i}"><blockquote>「${q.text}」</blockquote><figcaption>${q.name}</figcaption></figure>`).join("")}
          </div>
          <div class="cr-front">
            <button class="cr-laptop" id="cr-laptop" type="button" aria-label="點筆電，11:00 打開大家的論文">
              <span class="cr-laptop3d" id="cr-laptop3d"></span>
              <span class="cr-laptop-k">11:00 要用的筆電</span>
            </button>
          </div>
          <p class="cr-stamp" id="cr-stamp" aria-hidden="true">不能說「很直覺」</p>
          <svg class="cr-plane" id="cr-plane" viewBox="0 0 60 40" aria-hidden="true"><path d="M2 20 58 4 40 36 30 24z" fill="#fffdf6" stroke="#303c33" stroke-width="2" stroke-linejoin="round"/><path d="M30 24 58 4" stroke="#303c33" stroke-width="2"/></svg>
        </section>`;
      card(SCENES[1], "上課：您每週要大家交的 321");
      hint("點塗鴉玩玩看；點筆電，11:00 打開論文。");
      host.querySelectorAll(".cr-doodle").forEach((b) => b.addEventListener("click", (e) => {
        ripple(e.clientX, e.clientY);
        b.classList.remove("wiggle"); void b.offsetWidth; b.classList.add("wiggle");
        if (/互動/.test(b.dataset.name)) {
          const st = $("cr-stamp");
          gsap.fromTo(st, { autoAlpha: 0, scale: 2.6, rotate: -30 }, { autoAlpha: 1, scale: 1, rotate: -8, duration: .45, ease: "back.out(2)" });
          const E = D.copy.eggs && D.copy.eggs.intuitive;
          if (E && msgOf(E.name)) egg("intuitive", "人機互動第一課", `「${E.text}」— ${E.name}`);
        }
      }));
      // 1 個問題
      host.querySelector(".cr-q").addEventListener("click", (e) => {
        e.stopPropagation();
        const Q = (D.copy.eggs || {}).question;
        if (Q) egg("question", "第 1 個問題", Q);
      });
      bindHomework();
      // 很像真的筆電
      if (!Laptop3D.mount($("cr-laptop3d"))) $("cr-laptop3d").innerHTML = '<svg viewBox="0 0 120 80" aria-hidden="true"><rect x="18" y="8" width="84" height="54" rx="5" fill="#22324a"/><rect class="glow" x="24" y="14" width="72" height="42" rx="3"/><path d="M8 70h104" stroke="#3a3f47" stroke-width="8" stroke-linecap="round"/></svg>';
      host.querySelector(".cr-figure").addEventListener("click", (e) => {
        ripple(e.clientX, e.clientY);
        const f = e.currentTarget;
        gsap.fromTo(f, { y: 0 }, { y: -28, duration: .22, yoyo: true, repeat: 1, ease: "power2.out" });
        const lines = goldenLines();
        if (lines.length) note(`<b>老師常說</b>「${lines[enter.i++ % lines.length]}」`, 3200);
      });
      $("cr-laptop").addEventListener("click", (e) => { ripple(e.clientX, e.clientY); toComputer(); });
      busy = false;
      if (!reducedMotion()) {
        const items = host.querySelectorAll(".cr-board, .cr-courses li, .cr-321 > *, .cr-front > *");
        gsap.from(items, { autoAlpha: 0, y: 26, rotate: () => gsap.utils.random(-6, 6), duration: .5, stagger: .07, ease: "back.out(1.8)", delay: opts.from ? .5 : 0 });
      }
    }
    enter.i = 0;

    /* 交作業：把 321 拖進老師的收件匣（或按 Enter），老師蓋一個「已閱」 */
    let handed = 0;
    function bindHomework() {
      const sheet = $("cr-sheet"), tray = $("cr-tray");
      handed = 0;
      let drag = null;
      sheet.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".cr-q")) return;
        drag = { x: e.clientX, y: e.clientY, moved: false };
        sheet.setPointerCapture(e.pointerId);
        sheet.classList.add("dragging");
      });
      sheet.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        gsap.set(sheet, { x: dx, y: dy, rotate: dx * .03 });
        const a = sheet.getBoundingClientRect(), b = tray.getBoundingClientRect();
        tray.classList.toggle("ready", !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom));
      });
      const end = () => {
        if (!drag) return;
        const over = tray.classList.contains("ready");
        drag = null;
        sheet.classList.remove("dragging");
        tray.classList.remove("ready");
        if (over) handIn();
        else gsap.to(sheet, { x: 0, y: 0, rotate: 0, duration: .5, ease: "elastic.out(1, .5)" });
      };
      sheet.addEventListener("pointerup", end);
      sheet.addEventListener("pointercancel", end);
      sheet.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); handIn(); } });
    }
    function handIn() {
      const sheet = $("cr-sheet"), tray = $("cr-tray");
      const a = sheet.getBoundingClientRect(), b = tray.getBoundingClientRect();
      const cur = gsap.getProperty(sheet, "x"), curY = gsap.getProperty(sheet, "y");
      handed += 1;
      gsap.timeline()
        .to(sheet, { x: cur + (b.left + b.width / 2) - (a.left + a.width / 2), y: curY + (b.top + b.height * .3) - (a.top + a.height / 2), scale: .2, rotate: 20, autoAlpha: 0, duration: .45, ease: "power2.in" })
        .call(() => {
          $("cr-count").textContent = `已收 ${handed} 份`;
          $("cr-week").textContent = `第 ${handed + 1} 週`;
          gsap.fromTo(tray, { scaleY: .85 }, { scaleY: 1, duration: .5, ease: "elastic.out(1.2, .4)" });
          gsap.fromTo($("cr-got"), { autoAlpha: 0, scale: 2.4, rotate: -25 }, { autoAlpha: 1, scale: 1, rotate: -10, duration: .35, ease: "back.out(2)" });
          gsap.to($("cr-got"), { autoAlpha: 0, duration: .4, delay: 1.4 });
          const fig = document.querySelector(".cr-figure");
          if (fig) gsap.fromTo(fig, { y: 0 }, { y: -20, duration: .18, yoyo: true, repeat: 1 });
          if (handed === 1) egg("homework", "交作業", `每週讀約 ${D.copy.facts.pages_per_week} 頁文獻，交一份 321。老師一份一份收，也一份一份看。`);
          else note(`<b>已收 ${handed} 份</b>${handed >= 18 ? "18 個學期的 321，都收齊了。" : "下一週的 321 又來了。"}`, 1800);
        })
        .set(sheet, { x: 0, y: -40, scale: 1, rotate: -2 })
        .to(sheet, { y: 0, autoAlpha: 1, duration: .45, ease: "back.out(2)" });
    }

    /* 紙飛機從 3D 的位置接過來，落在 321 那張紙上 */
    function arrive(sx, sy) {
      const fx = $("day-fx");
      const paper = h("div", { class: "fx-paper" });
      fx.append(paper);
      const r = Math.hypot(innerWidth, innerHeight);
      gsap.fromTo(paper, { clipPath: `circle(0px at ${sx}px ${sy}px)` }, {
        clipPath: `circle(${r}px at ${sx}px ${sy}px)`, duration: .7, ease: "power2.in",
        onComplete: () => {
          go(1, { from: "plane" });
          const plane = $("cr-plane");
          const sheet = $("cr-sheet");
          gsap.to(paper, { autoAlpha: 0, duration: .45, delay: .1, onComplete: () => paper.remove() });
          if (!plane || !sheet) return;
          const to = sheet.getBoundingClientRect();
          gsap.set(plane, { x: sx - 30, y: sy - 20, rotate: -10, autoAlpha: 1 });
          gsap.timeline()
            .to(plane, { x: (sx + to.left) / 2, y: Math.min(sy, to.top) - 120, rotate: 12, duration: .6, ease: "sine.out" })
            .to(plane, { x: to.left + to.width / 2 - 30, y: to.top + 10, rotate: 30, scale: .6, duration: .55, ease: "sine.in" })
            .to(plane, { autoAlpha: 0, duration: .15 })
            .fromTo(sheet, { scale: .2, rotate: -20 }, { scale: 1, rotate: -2, duration: .5, ease: "back.out(2)" }, "-=.1");
        },
      });
    }

    /* 被電腦吸進去：整個教室往筆電螢幕縮進去，螢幕放大成下一個場景 */
    function toComputer() {
      if (busy) return;
      busy = true;
      const lap = $("cr-laptop");
      const scene = document.querySelector(".cr-scene");
      if (!lap || !scene || reducedMotion()) { go(2, { from: "computer" }); return; }
      Laptop3D.zoom(() => suck(lap, scene));
    }
    function suck(lap, scene) {
      const r = $("cr-laptop3d").getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const fx = $("day-fx");
      const screen = h("div", { class: "fx-screen" });
      Object.assign(screen.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      fx.append(screen);
      scene.style.transformOrigin = `${cx}px ${cy}px`;
      gsap.timeline()
        .to(scene, { scale: .92, duration: .25, ease: "power2.out" })
        .to(scene, { scale: 7, rotate: 14, filter: "blur(6px)", duration: .8, ease: "power3.in" })
        .to(screen, { left: 0, top: 0, width: innerWidth, height: innerHeight, borderRadius: 0, duration: .8, ease: "power3.in" }, "<")
        .call(() => { go(2, { from: "computer" }); })
        .to(screen, { autoAlpha: 0, duration: .5, delay: .9, onComplete: () => screen.remove() });
    }
    function leave() { busy = false; Laptop3D.destroy(); }
    return { enter, arrive, toComputer, leave };
  })();

  /* =====================================================================
     11:00 電腦裡（像素）：論文是一個個資料夾，像素老師走過去打開
     ===================================================================== */
  const Pixel = (() => {
    const SPRITE = [
      "......DDDD......", "...DDHHHHHHDD...", "..DHHHHHHHHHHD..", "..HHHSSSSSSHHH..", ".SHSSSSSSSSSSHS.",
      ".SSGGGGSSGGGGSS.", ".SSGWEGGGGWEGSS.", ".SSGGGGSSGGGGSS.", ".SRRSSSSSSSSRRS.", "..SSSSMMMMSSSS..", "...SSSSMMSSSS...",
      "....NNLLLLNN....", "..NNNNLLLLNNNN..", ".NNNNNNLLNNNNNN.", ".NNNNNNNNNNNNNN.", ".LNNNNNNNNNNNNL.", ".SNNNNNNNNNNNNS.",
      "..NNNNNNNNNNNN..", "...KKKKKKKKKK...", "...KKKK..KKKK...", "...KKKK..KKKK...", "..BBBBB..BBBBB..",
    ];
    const PC = { D: "#9a9b94", H: "#bbbcb4", S: "#e9b999", G: "#1c1a22", W: "#ffffff", E: "#1c1a22", R: "#e8a08c", M: "#9d6251", N: "#203954", L: "#e8e5d9", K: "#c4b599", B: "#3b3e36" };
    const FOLDER = ["#f1ce59", "#e9c0aa", "#a9bb9c", "#9fc4e8", "#f3efe6"];
    let cv, ctx, W, H, S, raf = 0, running = false, folders = [], me, keys = new Set(), opened = false, pinged = false, pingTimer = 0, last = 0;

    function enter() {
      const host = $("day-2d");
      $("day-3d").style.opacity = "0";
      host.innerHTML = `
        <section class="px-scene" aria-label="11:00 電腦裡">
          <canvas class="px-canvas" id="px-canvas"></canvas>
          <div class="px-labels" id="px-labels"></div>
          <div class="px-task"><span class="px-start">813 OS</span><span class="px-clock">11:00</span></div>
          <div class="px-boot" id="px-boot"><p>813 OS 開機中…</p><p>載入 ${D.stats.theses_total} 篇論文</p><p>整理成 ${(D.topics || []).length} 個議題資料夾</p></div>
        </section>`;
      card(SCENES[2], `電腦裡：${D.stats.theses_floor} 篇以上的論文`);
      hint(touch() ? "點資料夾，像素老師會走過去打開；每一篇都可以點開論文頁面。" : "方向鍵走到資料夾前按 Enter，或直接點資料夾；每一篇都可以點開論文頁面。");
      cv = $("px-canvas");
      ctx = cv.getContext("2d");
      layout();
      me = { x: Math.round(W / 2 - 8), y: Math.min(layout.bottom, layout.floor + 6), tx: null, ty: null, then: null, frame: 0, face: 1 };
      opened = false; pinged = false;
      clearTimeout(pingTimer);
      pingTimer = setTimeout(ping, 12000);
      window.addEventListener("resize", layout);
      cv.addEventListener("click", onClick);
      running = true;
      busy = false;
      last = performance.now();
      cancelAnimationFrame(raf);
      loop();
      const boot = $("px-boot");
      if (reducedMotion()) boot.remove();
      else gsap.timeline().from(boot.children, { autoAlpha: 0, x: -8, stagger: .25, duration: .1 }).to(boot, { autoAlpha: 0, duration: .3, delay: .6, onComplete: () => boot.remove() });
    }

    function layout() {
      if (!cv) return;
      const vw = innerWidth, vh = innerHeight;
      W = vw >= 900 ? 320 : vw >= 600 ? 260 : 200;
      H = Math.round(W * vh / vw);
      S = vw / W;
      cv.width = W; cv.height = H;
      const topPad = Math.ceil(150 / S), bottomPad = Math.ceil(120 / S);
      layout.top = topPad; layout.bottom = H - bottomPad - 22;
      const topics = D.topics || [];
      const items = topics.map((t, i) => ({ kind: "topic", t, color: FOLDER[i % FOLDER.length] }));
      items.push({ kind: "ach", color: "#f1ce59" });
      const cw = 44, ch = 40;
      const cols = Math.max(3, Math.floor((W - 12) / cw));
      const x0 = Math.round((W - cols * cw) / 2);
      folders = items.map((it, i) => ({ ...it, x: x0 + (i % cols) * cw + 15, y: topPad + Math.floor(i / cols) * ch }));
      const maxY = folders.reduce((m, f) => Math.max(m, f.y), 0);
      if (me) me.y = Math.min(Math.max(me.y, topPad), layout.bottom);
      // 資料夾名字用 DOM 文字（中文像素字不好讀）
      const lab = $("px-labels");
      lab.replaceChildren(...folders.map((f, i) => {
        const b = h("button", { type: "button", class: "px-label", "data-i": i }, f.kind === "ach" ? "隱藏成就" : `${f.t.name}・${f.t.n}`);
        b.style.left = `${(f.x + 7) * S}px`;
        b.style.maxWidth = `${Math.max(64, cw * S - 6)}px`;
        b.style.top = `${(f.y + 13) * S}px`;
        b.addEventListener("click", () => walkToFolder(i));
        return b;
      }));
      layout.floor = Math.min(H - bottomPad, maxY + 34);
    }

    function draw() {
      // 桌布：深藍底＋點點
      ctx.fillStyle = "#192d48";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#22406a";
      for (let y = 0; y < H; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < W; x += 4) ctx.fillRect(x, y, 1, 1);
      // 資料夾
      for (const f of folders) {
        ctx.fillStyle = "#0e1a2b";
        ctx.fillRect(f.x + 1, f.y + 1, 14, 11);
        ctx.fillStyle = f.color;
        ctx.fillRect(f.x, f.y + 2, 14, 9);
        ctx.fillRect(f.x, f.y, 6, 2);
        ctx.fillStyle = "rgba(0,0,0,.18)";
        ctx.fillRect(f.x, f.y + 9, 14, 2);
        if (f.kind === "ach") { ctx.fillStyle = "#ad4f36"; ctx.fillRect(f.x + 5, f.y + 4, 4, 4); }
      }
      // 像素老師
      const bob = me.tx != null || keys.size ? (Math.floor(me.frame) % 2) : 0;
      if (me.jump) { me.jump += .08; if (me.jump > Math.PI + 1) me.jump = 0; }
      const hop = me.jump ? Math.round(Math.sin(me.jump - 1) * 10) : 0;
      const sx = Math.round(me.x), sy = Math.round(me.y) - bob - Math.max(0, hop);
      for (let r = 0; r < SPRITE.length; r++) {
        const row = SPRITE[r];
        for (let c = 0; c < 16; c++) {
          const ch = row[me.face < 0 ? 15 - c : c];
          if (PC[ch]) { ctx.fillStyle = PC[ch]; ctx.fillRect(sx + c, sy + r, 1, 1); }
        }
      }
    }

    function loop() {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      const sp = 70;
      let dx = 0, dy = 0;
      if (keys.size) {
        if (keys.has("l")) dx -= 1; if (keys.has("r")) dx += 1; if (keys.has("u")) dy -= 1; if (keys.has("d")) dy += 1;
      } else if (me.tx != null) {
        const ex = me.tx - me.x, ey = me.ty - me.y, d = Math.hypot(ex, ey);
        if (d < 1.5) { me.tx = null; const cb = me.then; me.then = null; if (cb) cb(); }
        else { dx = ex / d; dy = ey / d; }
      }
      if (dx || dy) {
        const n = Math.hypot(dx, dy);
        me.x = Math.max(0, Math.min(W - 16, me.x + dx / n * sp * dt));
        me.y = Math.max(layout.top - 14, Math.min(layout.bottom, me.y + dy / n * sp * dt));
        me.frame += dt * 8;
        if (dx) me.face = dx > 0 ? 1 : -1;
      }
      draw();
    }

    function nearest() {
      let best = -1, bd = 1e9;
      folders.forEach((f, i) => { const d = Math.hypot(f.x - me.x, f.y + 6 - (me.y + 10)); if (d < bd) { bd = d; best = i; } });
      return bd < 26 ? best : -1;
    }
    function walkToFolder(i) {
      const f = folders[i];
      me.tx = f.x - 1; me.ty = f.y + 14; me.then = () => open(i);
    }
    function onClick(e) {
      const r = cv.getBoundingClientRect();
      const x = (e.clientX - r.left) / S, y = (e.clientY - r.top) / S;
      const i = folders.findIndex((f) => x >= f.x - 3 && x <= f.x + 17 && y >= f.y - 3 && y <= f.y + 16);
      ripple(e.clientX, e.clientY);
      if (i >= 0) walkToFolder(i);
      else { me.tx = Math.max(0, Math.min(W - 16, x - 8)); me.ty = Math.max(layout.top - 14, Math.min(layout.bottom, y - 20)); me.then = null; }
    }

    function open(i) {
      const f = folders[i];
      document.querySelectorAll(".px-win").forEach((w) => w.remove());
      const win = h("div", { class: "px-win", role: "dialog", "aria-label": f.kind === "ach" ? "隱藏成就" : f.t.name });
      let title, body;
      if (f.kind === "ach") {
        const ach = (D.copy.achievements || []).filter((a) => msgOf(a.name));
        title = `隱藏成就 ${ach.length}／${ach.length}`;
        setTimeout(() => egg("achievements", "隱藏成就全解鎖", `${ach.length} 個同學頒給老師的隱藏成就，都在這個資料夾裡。`), 300);
        body = h("ul", { class: "px-list" }, ach.map((a) => h("li", {}, h("b", {}, `★ ${a.title}`), h("span", {}, `「${a.text}」— ${a.name}`))));
      } else {
        const list = (D.theses || []).filter((t) => (t.topics || []).includes(f.t.name)).sort((a, b) => (b.year || 0) - (a.year || 0));
        title = `${f.t.name}・${list.length} 篇`;
        body = h("ul", { class: "px-list" }, list.map((t) => h("li", {},
          t.url ? h("a", { href: t.url, target: "_blank", rel: "noopener" }, h("span", { class: "y" }, t.year_label || ""), t.title,
            /ah\.lib\.nccu\.edu\.tw\/scholar/.test(t.url) ? h("span", { class: "wait" }, "（論文頁面還沒上架，先連到老師的學術集成清單）") : null) : h("span", {}, t.title))));
      }
      const close = h("button", { type: "button", class: "px-close", "aria-label": "關閉" }, "×");
      close.addEventListener("click", () => win.remove());
      win.append(h("div", { class: "px-bar" }, h("span", {}, title), close), body);
      document.querySelector(".px-scene").append(win);
      if (!reducedMotion()) gsap.from(win, { scale: .2, autoAlpha: 0, duration: .25, ease: "steps(5)" });
      close.focus();
      if (!opened) { opened = true; clearTimeout(pingTimer); pingTimer = setTimeout(ping, 3500); }
    }

    /* 右下角跳出一則訊息：下午要開會 */
    function ping() {
      if (pinged || !running) return;
      pinged = true;
      const n = h("div", { class: "px-ping", role: "status" },
        h("p", { class: "px-ping-k" }, "新訊息"),
        h("p", {}, "老師，下午可以約 meeting 嗎？"),
        h("button", { type: "button", class: "px-ping-btn" }, "好，14:00 見"));
      n.querySelector("button").addEventListener("click", () => toMeeting());
      document.querySelector(".px-scene").append(n);
      if (!reducedMotion()) gsap.from(n, { y: 40, autoAlpha: 0, duration: .35, ease: "steps(6)" });
    }

    /* 對話框跳出：訊息框放大成下一個場景 */
    function toMeeting() {
      if (busy) return;
      if (!pinged) ping();
      busy = true;
      const n = document.querySelector(".px-ping");
      if (!n || reducedMotion()) { go(3, { from: "dialog" }); return; }
      const r = n.getBoundingClientRect();
      const fx = $("day-fx");
      const box = h("div", { class: "fx-dialog" });
      Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      fx.append(box);
      gsap.timeline()
        .to(box, { left: 0, top: 0, width: innerWidth, height: innerHeight, borderRadius: 0, duration: .7, ease: "back.in(1.4)" })
        .call(() => go(3, { from: "dialog" }))
        .to(box, { autoAlpha: 0, duration: .4, delay: .2, onComplete: () => box.remove() });
    }

    function key(e) {
      const map = { ArrowUp: "u", w: "u", W: "u", ArrowDown: "d", s: "d", S: "d", ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r" };
      if (e.target.closest && e.target.closest(".px-win a, input")) return;
      if (e.type === "keydown" && (e.key === " " || e.key === "Enter")) {
        const i = nearest();
        if (i >= 0) { e.preventDefault(); e.stopPropagation(); open(i); }
        else if (e.key === " ") { e.preventDefault(); me.jump = me.jump || 1; }
        return;
      }
      const k = map[e.key];
      if (!k) return;
      e.preventDefault();
      if (e.type === "keydown") { keys.add(k); me.tx = null; } else keys.delete(k);
    }
    function leave() {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(pingTimer);
      keys.clear();
      window.removeEventListener("resize", layout);
    }
    return { enter, leave, key, toMeeting };
  })();

  /* 照片：開發版直接讀檔，加密版要先解密 */
  function loadPhoto(img, photo) {
    if (!photo) return;
    if (window.Yixiu && Yixiu.photoURL) Yixiu.photoURL(photo).then((url) => { img.src = url; }).catch(() => { img.closest("figure")?.classList.add("missing"); });
    else img.src = photo.src;
  }
  const photoByStem = (stem) => (D.photos || []).find((p) => p.stem === stem);

  /* =====================================================================
     16:30 茶與咖啡（文青・底片）：照片一張張沖洗出來，掛在晾衣繩上
     ===================================================================== */
  const Film = (() => {
    let io = null;
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const photos = (D.photos || []).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
      const places = (D.copy.places || []).filter((p) => msgOf(p.name));
      const coffeeStem = (D.copy.eggs || {}).coffee_photo;
      const host = $("day-2d");
      host.innerHTML = `
        <section class="fm-scene" aria-label="16:30 茶與咖啡">
          <div class="fm-grain" aria-hidden="true"></div>
          <header class="fm-head">
            <p class="fm-k">16:30・心得一</p>
            <h2>泡一杯茶，<br>把這十年的照片沖洗出來</h2>
            <p class="fm-sub">${photos.length} 張大家拍下的您。往旁邊滑，點一張看大圖。</p>
          </header>
          <div class="fm-line" id="fm-line" tabindex="0" aria-label="照片晾衣繩，可以左右捲動">
            ${photos.map((p, i) => `
              <figure class="fm-print${p.stem === coffeeStem ? " coffee" : ""}" style="--r:${((i * 37) % 9) - 4}deg" data-i="${i}">
                <span class="fm-pin" aria-hidden="true"></span>
                <button type="button" aria-label="${p.date_label || ""} ${p.caption || ""}，看大圖"><img alt="" ${p.w && p.h ? `width="${p.w}" height="${p.h}"` : ""}></button>
                <figcaption><b>${p.date_label || ""}</b>${p.caption || ""}</figcaption>
              </figure>`).join("")}
          </div>
          <div class="fm-places">
            ${places.map((p) => `<figure class="fm-place"><p class="fm-place-k">常出沒的地點</p><p class="fm-place-v">${p.place}</p><blockquote>「${p.text}」</blockquote><figcaption>${p.name}</figcaption></figure>`).join("")}
          </div>
          <div class="fm-view" id="fm-view" hidden><button type="button" class="fm-close" aria-label="關閉大圖">×</button><img alt=""><p></p></div>
        </section>`;
      card(SCENES[4], "茶與咖啡");
      hint("往旁邊滑看更多照片；按「下一站」按下快門，天就黑了。");
      const prints = [...host.querySelectorAll(".fm-print")];
      // 照片進到畫面才載入，載好之後慢慢「顯影」
      io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const fig = e.target;
          io.unobserve(fig);
          const img = fig.querySelector("img");
          img.addEventListener("load", () => fig.classList.add("dev"), { once: true });
          loadPhoto(img, photos[+fig.dataset.i]);
        }
      }, { root: $("fm-line"), rootMargin: "0px 300px" });
      prints.forEach((f) => io.observe(f));
      prints.forEach((f) => f.querySelector("button").addEventListener("click", (e) => {
        ripple(e.clientX, e.clientY);
        const p = photos[+f.dataset.i];
        const v = $("fm-view");
        v.querySelector("img").src = f.querySelector("img").src || "";
        v.querySelector("p").textContent = `${p.date_label || ""}・${p.caption || ""}`;
        if (p.stem === coffeeStem) egg("coffee", "反戴帽子喝咖啡", "大家都記得這一張。");
        v.hidden = false;
        v.querySelector(".fm-close").focus();
        if (!reducedMotion()) gsap.fromTo(v.querySelector("img"), { scale: .7, rotate: -4, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: .4, ease: "back.out(1.8)" });
      }));
      $("fm-view").addEventListener("click", (e) => { if (e.target === e.currentTarget || e.target.closest(".fm-close")) $("fm-view").hidden = true; });
      busy = false;
      if (!reducedMotion()) {
        gsap.from(".fm-head > *", { autoAlpha: 0, y: 18, stagger: .1, duration: .6, ease: "power2.out", delay: opts.from ? .4 : 0 });
        gsap.from(prints.slice(0, 8), { y: -80, rotate: 0, autoAlpha: 0, stagger: .08, duration: .7, ease: "back.out(1.6)", delay: opts.from ? .6 : .2 });
      }
    }
    /* 快門：上下兩片黑幕一閉一開，白光一閃，天就黑了 */
    function toKtv() {
      if (busy) return;
      busy = true;
      if (reducedMotion()) { go(5, { from: "flash" }); return; }
      const fx = $("day-fx");
      const top = h("div", { class: "fx-shutter top" }), bottom = h("div", { class: "fx-shutter bottom" }), flash = h("div", { class: "fx-flash" });
      fx.append(top, bottom, flash);
      gsap.timeline()
        .to([top, bottom], { scaleY: 1, duration: .18, ease: "power3.in" })
        .set(flash, { autoAlpha: 1 })
        .call(() => go(5, { from: "flash" }))
        .to([top, bottom], { scaleY: 0, duration: .25, ease: "power2.out" }, "+=.05")
        .to(flash, { autoAlpha: 0, duration: .9, ease: "power2.out" }, "<")
        .call(() => { top.remove(); bottom.remove(); flash.remove(); });
    }
    function leave() { if (io) io.disconnect(); io = null; busy = false; }
    return { enter, toKtv, leave };
  })();

  /* =====================================================================
     19:00 KTV（霓虹）：點一首歌，大家的話像卡拉 OK 字幕一個字一個字亮起
     ===================================================================== */
  const Ktv = (() => {
    let played = new Set(), tl = null;
    const NEON_T = `<svg class="kv-teacher" viewBox="0 0 120 180" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="60" cy="46" r="30" stroke="#ffd36e" stroke-width="3"/>
      <path d="M31 40c0-22 14-30 29-30s32 8 30 30" stroke="#c9d1ff" stroke-width="3"/>
      <rect x="38" y="40" width="18" height="13" rx="4" stroke="#ffd36e" stroke-width="3"/><rect x="64" y="40" width="18" height="13" rx="4" stroke="#ffd36e" stroke-width="3"/>
      <path d="M50 62q10 8 20 0" stroke="#ff7ac0" stroke-width="3"/>
      <path d="M28 168v-60c0-20 12-30 32-30s32 10 32 30v60" stroke="#7fd8ff" stroke-width="3"/>
      <path d="M52 80l8 12 8-12" stroke="#7fd8ff" stroke-width="3"/>
      <path d="M92 100c8 6 10 16 4 28M84 124l10-16" stroke="#7fd8ff" stroke-width="3"/>
      <rect x="86" y="96" width="10" height="26" rx="5" stroke="#ff7ac0" stroke-width="3" transform="rotate(25 91 109)"/>
      <circle cx="98" cy="92" r="8" stroke="#ff7ac0" stroke-width="3"/></g></svg>`;
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const K = D.copy.ktv || { songs: [] };
      played = new Set();
      $("day-2d").innerHTML = `
        <section class="kv-scene" aria-label="19:00 KTV">
          <div class="kv-beams" aria-hidden="true"><i></i><i></i><i></i></div>
          <header class="kv-head"><p class="kv-k">19:00・心得二</p><h2 class="kv-title">KTV：<span>口袋裡的歌單</span></h2></header>
          <div class="kv-screen" id="kv-screen" aria-live="polite">
            <p class="kv-now" id="kv-now">點一首老師想唱的歌</p>
            <p class="kv-lyric" id="kv-lyric"></p>
            <p class="kv-who" id="kv-who"></p>
          </div>
          <ol class="kv-list">${K.songs.map((s, i) => `<li><button type="button" class="kv-song" data-i="${i}"><span class="no">${String(i + 1).padStart(2, "0")}</span>${s}</button></li>`).join("")}</ol>
          ${K.message ? `<blockquote class="kv-note">「${K.message}」<cite>— ${K.from || ""}</cite></blockquote>` : ""}
          ${NEON_T}
          <div class="kv-floor" aria-hidden="true"></div>
        </section>`;
      card(SCENES[5], "KTV：口袋裡的歌單");
      hint("點一首歌，字幕會唱出大家的話。七首都點完，有彩蛋。");
      document.querySelectorAll(".kv-song").forEach((b) => b.addEventListener("click", (e) => { ripple(e.clientX, e.clientY); sing(+b.dataset.i, b); }));
      // 點空白的地方揮螢光棒
      document.querySelector(".kv-scene").addEventListener("pointerdown", (e) => {
        if (e.target.closest("button, a, blockquote")) return;
        const colors = ["#ff4fa8", "#7fd8ff", "#ffd36e", "#9dff8a"];
        const stick = h("span", { class: "kv-stick" });
        stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`;
        stick.style.setProperty("--c", colors[Math.floor(Math.random() * colors.length)]);
        $("day").append(stick);
        gsap.timeline({ onComplete: () => stick.remove() })
          .fromTo(stick, { rotate: -30, autoAlpha: 1 }, { rotate: 30, duration: .25, repeat: 5, yoyo: true, ease: "sine.inOut" })
          .to(stick, { autoAlpha: 0, y: 30, duration: .4 });
      });
      const nt = document.querySelector(".kv-teacher");
      nt.addEventListener("click", () => {
        for (let i = 0; i < 4; i++) {
          const n = h("span", { class: "kv-note-fly" }, i % 2 ? "♫" : "♪");
          const r = nt.getBoundingClientRect();
          n.style.left = `${r.left + r.width * .7}px`; n.style.top = `${r.top + r.height * .45}px`;
          $("day").append(n);
          gsap.to(n, { x: (Math.random() - .3) * 120, y: -120 - Math.random() * 80, autoAlpha: 0, rotate: Math.random() * 60 - 30, duration: 1.4 + Math.random() * .6, delay: i * .12, ease: "power1.out", onComplete: () => n.remove() });
        }
        gsap.fromTo(nt, { scale: 1.1 }, { scale: 1, duration: .5, ease: "elastic.out(1.2, .4)" });
      });
      busy = false;
      if (!reducedMotion()) {
        gsap.from(".kv-head > *, .kv-screen, .kv-list li, .kv-note, .kv-teacher", { autoAlpha: 0, y: 16, stagger: .06, duration: .5, ease: "power2.out", delay: opts.from ? .3 : 0 });
      }
    }
    function sing(i, btn) {
      const K = D.copy.ktv;
      const list = (D.messages || []).filter((m) => m.quote);
      document.querySelectorAll(".kv-song").forEach((b) => b.classList.toggle("on", b === btn));
      played.add(i);
      const lines = [0, 1, 2].map((k) => list[(i * 3 + k) % list.length]).filter(Boolean);
      const now = $("kv-now"), lyric = $("kv-lyric"), who = $("kv-who");
      now.textContent = `♪ ${K.songs[i]}`;
      if (tl) tl.kill();
      tl = gsap.timeline();
      lines.forEach((m) => {
        tl.call(() => { lyric.textContent = m.quote; who.textContent = `— ${m.name}`; lyric.style.setProperty("--p", "0%"); })
          .fromTo(lyric, { "--p": "0%" }, { "--p": "100%", duration: reducedMotion() ? .1 : Math.min(6, 1.2 + m.quote.length * .12), ease: "none" })
          .to({}, { duration: 1.2 });
      });
      if (played.size === K.songs.length && K.fact) setTimeout(() => egg("ktv", "七首都點完了", K.fact), 600);
    }
    /* 熄燈：霓虹一盞一盞關掉，只剩一盞桌燈 */
    function toQuestion() {
      if (busy) return;
      busy = true;
      if (tl) tl.kill();
      if (reducedMotion()) { go(6, { from: "lamp" }); return; }
      const parts = [...document.querySelectorAll(".kv-beams i, .kv-list li, .kv-note, .kv-teacher, .kv-screen, .kv-head")];
      const fx = $("day-fx");
      const dark = h("div", { class: "fx-dark" });
      fx.append(dark);
      gsap.timeline()
        .to(parts, { autoAlpha: 0, duration: .08, stagger: { each: .12, from: "end" }, ease: "steps(2)" })
        .to(dark, { autoAlpha: 1, duration: .5 })
        .call(() => go(6, { from: "lamp" }))
        .to(dark, { autoAlpha: 0, duration: .9, delay: .2, onComplete: () => dark.remove() });
    }
    function leave() { if (tl) tl.kill(); busy = false; }
    return { enter, toQuestion, leave };
  })();

  /* =====================================================================
     22:00 一個問題（羊毛氈）：老師，接下來要去哪裡玩？
     ===================================================================== */
  const Felt = (() => {
    const ART = {
      拉胚: { c: "#ad4f36", svg: '<ellipse cx="50" cy="78" rx="34" ry="9" fill="#6f8a6a"/><path class="mv spin" d="M36 74c-4-14 8-18 6-30-1-6-4-8-4-12h24c0 4-3 6-4 12-2 12 10 16 6 30z" fill="#c9774f"/><ellipse cx="50" cy="32" rx="12" ry="3" fill="#8c4a31"/>' },
      做菜: { c: "#d8bf83", svg: '<path d="M18 52h64v14c0 10-8 16-18 16H36c-10 0-18-6-18-16z" fill="#22324a"/><rect class="mv lid" x="22" y="42" width="56" height="10" rx="5" fill="#526b67"/><path class="mv steam" d="M38 34c-4-6 4-8 0-14M50 34c-4-6 4-8 0-14M62 34c-4-6 4-8 0-14" stroke="#fffdf6" stroke-width="4" fill="none" stroke-linecap="round"/>' },
      木工: { c: "#8f6340", svg: '<rect x="12" y="58" width="76" height="16" rx="3" fill="#c9996a"/><path d="M12 64h76" stroke="#a87a4f" stroke-width="2"/><g class="mv saw"><path d="M30 30h44v14H34z" fill="#b8bec2"/><path d="M34 44l4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6 4 6 4-6" stroke="#6b7177" stroke-width="2" fill="none"/><rect x="70" y="26" width="16" height="22" rx="5" fill="#ad4f36"/></g>' },
      種植: { c: "#6f8a6a", svg: '<path d="M30 60h40l-5 26H35z" fill="#ad4f36"/><rect x="27" y="56" width="46" height="8" rx="4" fill="#c4573a"/><g class="mv grow"><path d="M50 58V30" stroke="#4f7a46" stroke-width="5" stroke-linecap="round"/><ellipse cx="38" cy="36" rx="12" ry="7" fill="#7fa36f" transform="rotate(-25 38 36)"/><ellipse cx="62" cy="30" rx="12" ry="7" fill="#7fa36f" transform="rotate(25 62 30)"/></g>' },
      底片相機: { c: "#22324a", svg: '<rect x="16" y="34" width="68" height="44" rx="8" fill="#303c33"/><rect x="22" y="28" width="22" height="10" rx="3" fill="#303c33"/><circle cx="50" cy="56" r="15" fill="#9fc4e8" stroke="#1c1a22" stroke-width="5"/><rect class="mv flash" x="66" y="38" width="12" height="8" rx="2" fill="#f1ce59"/>' },
      和師母去玩: { c: "#e9c0aa", svg: '<circle cx="36" cy="40" r="10" fill="#e9b999"/><path d="M24 80V62c0-8 6-12 12-12s12 4 12 12v18z" fill="#203954"/><circle cx="64" cy="40" r="10" fill="#e9b999"/><path d="M52 80V62c0-8 6-12 12-12s12 4 12 12v18z" fill="#c1806b"/><path class="mv heart" d="M50 30c-3-6-12-4-10 3 2 5 10 9 10 9s8-4 10-9c2-7-7-9-10-3z" fill="#ad4f36"/>' },
    };
    function enter(opts = {}) {
      $("day-3d").style.opacity = "0";
      const N = D.copy.next_stop || { items: [], quotes: [] };
      const quotes = (N.quotes || []).filter((q) => msgOf(q.name));
      $("day-2d").innerHTML = `
        <section class="ft-scene" aria-label="22:00 一個問題">
          <div class="ft-lamp" aria-hidden="true"></div>
          <header class="ft-head">
            <p class="ft-k">22:00・1 個問題</p>
            <h2>老師，<br>接下來要去哪裡玩？</h2>
            <p>這是我們交給您的 321 裡，最後的那 1 個問題。</p>
          </header>
          <ul class="ft-hobbies">${N.items.map((n) => `<li><button type="button" class="ft-patch" data-n="${n}" style="--c:${(ART[n] || {}).c || "#a9bb9c"}">
              <svg viewBox="0 0 100 100" aria-hidden="true"><g filter="url(#felt)">${(ART[n] || ART.種植).svg}</g><rect class="stitch" x="5" y="5" width="90" height="90" rx="18"/></svg>
              <span>${n}</span></button></li>`).join("")}</ul>
          <div class="ft-quotes">${quotes.map((q) => `<figure><blockquote>「${q.text}」</blockquote><figcaption>${q.name}</figcaption></figure>`).join("")}</div>
          <div class="ft-final" id="ft-final" hidden>
            <p class="ft-final-k">2017 — 2026</p>
            <h2><button type="button" class="ft-hooray" id="ft-hooray">宜秀老師，退休快樂。</button></h2>
            <p>謝謝您，這十年。<br>數位內容碩士學程的學生們</p>
            <div class="ft-acts"><button type="button" class="day-btn" id="ft-again">從頭再走一次</button><a class="day-btn ghost" href="#board">去佈告欄留言</a></div>
          </div>
          <svg class="ft-plane" id="ft-plane" viewBox="0 0 60 40" aria-hidden="true"><path d="M2 20 58 4 40 36 30 24z" fill="#fffdf6" stroke="#22324a" stroke-width="2" stroke-linejoin="round"/><path d="M30 24 58 4" stroke="#22324a" stroke-width="2"/></svg>
        </section>`;
      card(SCENES[6], "一個問題");
      hint("點每一個興趣玩玩看；按「交出最後一題」，把問題摺成紙飛機送給老師。");
      $("day-next").textContent = "交出最後一題";
      document.querySelectorAll(".ft-patch").forEach((b) => b.addEventListener("click", (e) => {
        ripple(e.clientX, e.clientY);
        b.classList.remove("play"); void b.offsetWidth; b.classList.add("play");
        if (b.dataset.n === "木工") {
          const p = photoByStem((D.copy.eggs || {}).woodwork_photo);
          if (p) {
            egg("woodwork", "木工老師", `<img class="note-img" alt="帶大學生做木工的老師">${p.caption || ""}`);
            loadPhoto($("day-note").querySelector("img"), p);
          }
        }
      }));
      $("ft-again").addEventListener("click", () => go(0, { jump: true }));
      $("ft-hooray").addEventListener("click", () => { confetti(); egg("confetti", "退休快樂", "謝謝您，這十年。", 4000); });
      busy = false;
      if (!reducedMotion()) {
        gsap.from(".ft-head > *", { autoAlpha: 0, y: 20, stagger: .12, duration: .6, ease: "power2.out", delay: opts.from ? .5 : 0 });
        gsap.from(".ft-hobbies li", { autoAlpha: 0, scale: .6, rotate: () => gsap.utils.random(-12, 12), stagger: .08, duration: .5, ease: "back.out(2)", delay: opts.from ? .9 : .3 });
      }
    }
    /* 最後一架紙飛機飛向星空，接著是退休快樂 */
    function finale() {
      if (busy) return;
      busy = true;
      const plane = $("ft-plane");
      const done = () => {
        const f = $("ft-final");
        f.hidden = false;
        document.querySelector(".ft-scene").classList.add("done");
        $("day-next").hidden = true;
        hint("點「宜秀老師，退休快樂。」");
        if (!reducedMotion()) gsap.from(f.children, { autoAlpha: 0, y: 24, stagger: .15, duration: .7, ease: "power2.out" });
        busy = false;
      };
      if (reducedMotion() || !plane) { done(); return; }
      gsap.timeline()
        .to(".ft-head, .ft-hobbies, .ft-quotes", { autoAlpha: 0, y: -20, duration: .5, stagger: .1 })
        .set(plane, { autoAlpha: 1, x: -80, y: innerHeight * .8, rotate: -20 })
        .to(plane, { x: innerWidth * .45, y: innerHeight * .35, rotate: -8, duration: 1.2, ease: "sine.out" })
        .to(plane, { x: innerWidth + 80, y: -60, rotate: -30, scale: .5, duration: 1.1, ease: "sine.in" })
        .call(done);
    }
    function confetti() {
      if (reducedMotion()) return;
      const fx = $("day-fx");
      const colors = ["#ad4f36", "#f1ce59", "#325bcc", "#a9bb9c", "#e9c0aa", "#fffdf6"];
      for (let i = 0; i < 70; i++) {
        const c = h("i", { class: "fx-confetti" });
        c.style.background = colors[i % colors.length];
        c.style.left = `${50 + (Math.random() - .5) * 20}%`;
        fx.append(c);
        gsap.fromTo(c, { y: innerHeight * .45, x: 0, rotate: 0 }, {
          y: innerHeight * (.05 + Math.random() * .3), x: (Math.random() - .5) * innerWidth * .9, rotate: Math.random() * 720,
          duration: .9 + Math.random() * .6, ease: "power2.out",
          onComplete: () => gsap.to(c, { y: innerHeight + 40, duration: 1.6 + Math.random(), ease: "power1.in", onComplete: () => c.remove() }),
        });
      }
    }
    function leave() { busy = false; $("day-next").hidden = false; $("day-next").textContent = "下一站"; }
    return { enter, finale, leave };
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
      const src = new URL(tracks[current >= 6 ? "ending" : "main"], location.href).href;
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
