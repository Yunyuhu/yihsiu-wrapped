/* 首頁：3D 的 813 研究室。拖曳轉視角，點房間裡的東西跳到對應的內容。
   需要 three.js r128 與 OrbitControls（index.html 先載入）；瀏覽器不支援 WebGL 時，首頁維持原本的平面版。 */
window.Room = (() => {
  const $ = (id) => document.getElementById(id);
  const C = {
    ink: 0x1c1a22, paper: 0xfbfaf6, wall: 0xf3ede1, wall2: 0xe7dfcf, floor: 0xd3a877, wood: 0xd39b5b, woodDark: 0x9c6431,
    pink: 0xff48b0, blue: 0x0078bf, yellow: 0xffe800, teal: 0x00838a, orange: 0xff6c2f, purple: 0x765ba7, green: 0x00a95c,
    cork: 0xb98d5f, steel: 0xcfcac0, dark: 0x2b2b33,
  };
  let D = null;
  let renderer, scene, camera, controls, raycaster, roomGroup, clock;
  let state = "idle";        // idle | building | ready | failed
  let running = false;
  let raf = 0;
  let hovered = null;
  let down = null;
  let zooming = false;
  let nx = 0;
  let ny = 0;
  const targets = [];
  const anim = { spin: null, steam: [], led: null };
  let home0 = null;          // 初始鏡頭，回到首頁時復原
  let sunLight = null;
  let hemi = null;
  const tickers = new Set();   // 片頭動畫每一格要更新的東西
  const view = { fx: 1, fy: 1 };   // 畫面偏移：寬螢幕房間偏右、直式偏下，左上留給標題

  function supported() {
    if (!window.THREE || !THREE.OrbitControls) return false;
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch { return false; }
  }

  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, metalness: 0, ...o });
  function mesh(geo, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  const box = (w, h, d, color, x, y, z, o) => mesh(new THREE.BoxGeometry(w, h, d), mat(color, o), x, y, z);
  const cyl = (rt, rb, h, color, x, y, z, seg = 28, o) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, o), x, y, z);

  function canvasTexture(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  const FONT = '"Noto Sans TC", "PingFang TC", sans-serif';
  const HAND = '"LXGW WenKai TC", "Kaiti TC", serif';
  const MONO = '"IBM Plex Mono", monospace';

  /* 註冊一個可以點的物件 */
  function target(group, label, href, anchor, opts = {}) {
    group.traverse((o) => { if (o.isMesh) o.userData.target = group; });
    group.userData.info = { label, href, anchor: new THREE.Vector3(...anchor), ...opts };
    targets.push(group);
    return group;
  }

  function buildRoom() {
    const g = new THREE.Group();
    roomGroup = g;
    scene.add(g);

    // 地板（木紋）、牆
    const floorTex = canvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = "#d3a877"; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? "#cf9f6c" : "#d8b083";
        ctx.fillRect(0, i * 64, w, 62);
        ctx.fillStyle = "rgba(90,50,20,.25)"; ctx.fillRect(0, i * 64 + 62, w, 2);
        ctx.fillRect(((i * 197) % 400) + 40, i * 64, 2, 62);
      }
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3, 3);
    const floor = mesh(new THREE.BoxGeometry(9, .2, 9), mat(0xffffff, { map: floorTex }), 0, -.1, 0);
    g.add(floor);
    g.add(box(9, 4.6, .2, C.wall, 0, 2.3, -4.6));
    g.add(box(.2, 4.6, 9, C.wall2, -4.6, 2.3, 0));
    g.add(box(9, .18, .06, C.woodDark, 0, .09, -4.47));
    g.add(box(.06, .18, 9, C.woodDark, -4.47, .09, 0));

    // 窗（陽光從這裡進來）
    g.add(box(1.9, 1.5, .12, C.ink, 2.7, 2.6, -4.47));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.3), new THREE.MeshBasicMaterial({ color: 0xcfe9f7 }));
    glass.position.set(2.7, 2.6, -4.4);
    g.add(glass);
    g.add(box(.05, 1.3, .05, C.paper, 2.7, 2.6, -4.38));
    g.add(box(1.7, .05, .05, C.paper, 2.7, 2.6, -4.38));

    // 地毯
    g.add(cyl(1.8, 1.8, .02, 0xe98cbb, .3, .01, -1.3, 48));

    // 書桌
    g.add(box(2.9, .1, 1.1, C.wood, .5, 1.05, -3.85));
    for (const [x, z] of [[-.9, -3.4], [1.9, -3.4], [-.9, -4.3], [1.9, -4.3]]) g.add(box(.08, 1, .08, C.ink, x, .5, z));

    // 筆電 → 回顧簡報（Web）
    const laptop = new THREE.Group();
    laptop.position.set(.35, 1.1, -3.75);
    laptop.add(box(.95, .04, .62, C.dark, 0, .02, 0));
    const hinge = new THREE.Group();
    hinge.position.set(0, .04, -.3);
    hinge.rotation.x = -.26;
    hinge.add(box(.95, .62, .03, C.dark, 0, .31, 0));
    const screenTex = canvasTexture(1024, 660, (ctx, w, h) => {
      ctx.fillStyle = "#ff48b0"; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffe800"; ctx.beginPath(); ctx.arc(w * .82, h * .22, 150, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1c1a22";
      ctx.font = `900 120px ${FONT}`; ctx.textBaseline = "top";
      ctx.fillText("宜秀老師的", 70, 120); ctx.fillText("政大十年", 70, 260);
      ctx.font = `500 44px ${MONO}`; ctx.fillText("▶ 點一下開始回顧", 74, 470);
      ctx.font = `500 30px ${MONO}`; ctx.fillStyle = "rgba(28,26,34,.6)"; ctx.fillText("localhost:813", 74, 560);
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.88, .56), new THREE.MeshBasicMaterial({ map: screenTex }));
    screen.position.set(0, .31, .017);
    hinge.add(screen);
    laptop.add(hinge);
    g.add(target(laptop, "回顧簡報", "#story", [.45, 2.05, -3.7], { zoom: true, look: [.35, 1.42, -4.02] }));

    // 茶杯 → 常出沒的地點
    const cup = new THREE.Group();
    cup.position.set(1.25, 1.1, -3.5);
    cup.add(cyl(.17, .17, .02, C.paper, 0, .01, 0));
    cup.add(cyl(.1, .08, .16, C.paper, 0, .1, 0));
    cup.add(cyl(.09, .09, .01, 0x8a5a2b, 0, .175, 0));
    const handle = mesh(new THREE.TorusGeometry(.045, .013, 8, 18), mat(C.paper), .11, .1, 0);
    cup.add(handle);
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 }));
      puff.position.set(0, .25, 0);
      cup.add(puff);
      anim.steam.push({ m: puff, off: i / 3 });
    }
    g.add(target(cup, "813 的茶", "#story-places", [1.3, 1.6, -3.3]));

    // Arduino 板子（LED 會閃）
    const ard = new THREE.Group();
    ard.position.set(1.2, 1.11, -4.05);
    ard.add(box(.42, .02, .3, C.teal, 0, 0, 0));
    ard.add(box(.16, .03, .06, C.ink, .02, .025, .02));
    ard.add(box(.3, .025, .03, C.ink, 0, .02, -.12));
    ard.add(box(.08, .05, .09, C.steel, -.17, .035, .08));
    const led = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: C.yellow }));
    led.position.set(.14, .04, .1);
    ard.add(led);
    anim.led = led;
    g.add(ard);

    // 麥克風 → KTV
    const mic = new THREE.Group();
    mic.position.set(-.55, 1.1, -3.45);
    mic.rotation.z = .5;
    mic.add(cyl(.035, .025, .28, C.ink, 0, .14, 0));
    mic.add(mesh(new THREE.SphereGeometry(.06, 16, 12), mat(C.steel, { metalness: .4, roughness: .4 }), 0, .32, 0));
    g.add(target(mic, "KTV 歌單", "#story-ktv", [-1.15, 1.5, -3.3]));

    // VR 頭盔 → 研究曲風
    const vr = new THREE.Group();
    vr.position.set(-.35, 1.18, -4.0);
    vr.rotation.y = .4;
    vr.add(box(.36, .18, .2, C.paper, 0, 0, 0));
    vr.add(box(.32, .14, .02, C.ink, 0, 0, .105));
    vr.add(mesh(new THREE.TorusGeometry(.2, .02, 8, 24, Math.PI), mat(C.ink), 0, 0, -.1));
    g.add(target(vr, "VR → AI", "#story-topics", [-.45, 2.4, -4.0]));

    // 底片相機（裝飾）
    const cam = new THREE.Group();
    cam.position.set(-.95, 1.1, -3.95);
    cam.add(box(.3, .17, .11, C.ink, 0, .085, 0));
    cam.add(box(.3, .03, .11, C.steel, 0, .18, 0));
    const lens = mesh(new THREE.CylinderGeometry(.05, .05, .08, 20), mat(0x555555), 0, .085, .09);
    lens.rotation.x = Math.PI / 2;
    cam.add(lens);
    g.add(cam);

    // 老師的黑色辦公椅（五爪滾輪、高椅背、扶手）
    const office = new THREE.Group();
    office.position.set(.45, 0, -2.85);
    office.rotation.y = -.25;
    const blk = 0x26242b, blk2 = 0x3a3842;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(.42, .05, .06, blk2, Math.cos(a) * .2, .09, Math.sin(a) * .2);
      leg.rotation.y = -a;
      office.add(leg);
      office.add(mesh(new THREE.SphereGeometry(.05, 10, 8), mat(0x111014), Math.cos(a) * .4, .05, Math.sin(a) * .4));
    }
    office.add(cyl(.04, .04, .42, C.steel, 0, .3, 0));
    office.add(box(.64, .1, .6, blk, 0, .56, 0));
    office.add(box(.6, .05, .56, blk2, 0, .63, 0));
    const back = box(.6, .82, .09, blk, 0, 1.06, .3);
    back.rotation.x = -.12;
    office.add(back);
    office.add(box(.36, .14, .08, blk2, 0, 1.55, .37));
    for (const x of [-.34, .34]) {
      office.add(box(.04, .2, .04, blk2, x, .72, .02));
      office.add(box(.08, .04, .34, blk, x, .83, 0));
    }
    g.add(office);

    // 可以收起來的鐵椅子：很多人坐在這張椅子上哭過（彩蛋「衛生紙補給站」）
    const steel = new THREE.Group();
    steel.position.set(2.55, 0, -1.75);
    steel.rotation.y = Math.PI / 2 - .75;
    const metal = 0x9aa1a8, seat = 0xb9c0c7;
    for (const x of [-.2, .2]) {
      const front = box(.035, .5, .035, metal, x, .25, -.2);
      front.rotation.x = -.1;
      steel.add(front);
      const rear = box(.035, 1.02, .035, metal, x, .51, .2);
      rear.rotation.x = .1;
      steel.add(rear);
      const brace = box(.03, .03, .4, metal, x, .14, 0);
      steel.add(brace);
    }
    steel.add(box(.44, .035, .42, seat, 0, .5, 0));
    steel.add(box(.44, .035, .03, metal, 0, .48, -.2));
    steel.add(box(.42, .2, .03, seat, 0, .88, .25));
    steel.add(box(.4, .03, .03, metal, 0, .12, -.21));
    g.add(target(steel, "那張鐵椅子", "#story-achievements", [2.55, 1.35, -1.75]));

    // 衛生紙（放在書桌靠鐵椅子那一角）
    const tissue = new THREE.Group();
    tissue.position.set(1.75, 1.1, -3.45);
    tissue.rotation.y = -.4;
    tissue.add(box(.3, .12, .16, C.paper, 0, .06, 0));
    tissue.add(box(.3, .02, .16, C.blue, 0, .03, 0));
    const sheet = box(.1, .1, .005, 0xffffff, 0, .17, 0);
    sheet.rotation.z = .2;
    tissue.add(sheet);
    g.add(tissue);

    // 白板 → 321
    const wb = new THREE.Group();
    wb.position.set(-2.2, 2.45, -4.47);
    wb.add(box(2.2, 1.3, .05, C.paper, 0, 0, 0));
    const wbTex = canvasTexture(1100, 650, (ctx, w, h) => {
      ctx.fillStyle = "#fdfdfb"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#1c1a22"; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.font = `700 64px ${HAND}`; ctx.fillStyle = "#0078bf"; ctx.textBaseline = "top";
      ctx.fillText("設計理論與方法", 60, 50);
      ctx.font = `700 90px ${HAND}`;
      ctx.fillStyle = "#ff48b0"; ctx.fillText("3", 70, 170); ctx.fillStyle = "#1c1a22"; ctx.font = `700 60px ${HAND}`; ctx.fillText("個重點", 140, 190);
      ctx.font = `700 90px ${HAND}`; ctx.fillStyle = "#ff48b0"; ctx.fillText("2", 70, 290); ctx.fillStyle = "#1c1a22"; ctx.font = `700 60px ${HAND}`; ctx.fillText("個心得", 140, 310);
      ctx.font = `700 90px ${HAND}`; ctx.fillStyle = "#ff48b0"; ctx.fillText("1", 70, 410); ctx.fillStyle = "#1c1a22"; ctx.font = `700 60px ${HAND}`; ctx.fillText("個問題", 140, 430);
      ctx.strokeStyle = "#00838a"; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(780, 330, 200, 120, -.1, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#00838a"; ctx.font = `700 52px ${HAND}`; ctx.fillText("每週 80 頁", 650, 300);
    });
    const wbFace = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.2), new THREE.MeshBasicMaterial({ map: wbTex }));
    wbFace.position.z = .03;
    wb.add(wbFace);
    wb.add(box(1.2, .05, .12, C.steel, 0, -.7, .06));
    g.add(target(wb, "321", "#story-321", [-2.2, 3.3, -4.4]));

    // 軟木板 → 佈告欄
    const cork = new THREE.Group();
    cork.position.set(-4.47, 2.3, -1.4);
    cork.rotation.y = Math.PI / 2;
    cork.add(box(2.4, 1.5, .06, C.cork, 0, 0, 0));
    const corkTex = canvasTexture(1200, 750, (ctx, w, h) => {
      ctx.fillStyle = "#b98d5f"; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(${i % 2 ? "0,0,0" : "255,255,255"},.08)`; ctx.fillRect((i * 97) % w, (i * 57) % h, 3, 3); }
      const notes = [["#fff3a6", 60, 140, -4], ["#ffd3e8", 330, 120, 3], ["#cfe6f5", 620, 160, -2], ["#d4efd9", 880, 110, 4], ["#fff3a6", 160, 420, 2], ["#ffd3e8", 480, 440, -3], ["#ffffff", 800, 400, 2]];
      for (const [c, x, y, r] of notes) {
        ctx.save(); ctx.translate(x + 110, y + 110); ctx.rotate(r * Math.PI / 180);
        ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(-104, -100, 220, 220);
        ctx.fillStyle = c; ctx.fillRect(-110, -110, 220, 220);
        ctx.fillStyle = "rgba(28,26,34,.45)"; for (let k = 0; k < 4; k++) ctx.fillRect(-85, -60 + k * 36, 150 - k * 18, 8);
        ctx.fillStyle = "#ff48b0"; ctx.beginPath(); ctx.arc(0, -100, 12, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#fbfaf6"; ctx.fillRect(w / 2 - 190, 18, 380, 80);
      ctx.fillStyle = "#1c1a22"; ctx.font = `900 56px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("813 佈告欄", w / 2, 58);
    });
    const corkFace = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.42), new THREE.MeshBasicMaterial({ map: corkTex }));
    corkFace.position.z = .035;
    cork.add(corkFace);
    g.add(target(cork, "佈告欄", "#board", [-4.4, 3.2, -1.4]));

    // 書架 → 論文議題網
    const shelf = new THREE.Group();
    shelf.position.set(-4.1, 0, 1.4);
    shelf.add(box(.7, 2.4, .05, C.woodDark, 0, 1.2, -.62));
    shelf.add(box(.7, 2.4, .05, C.woodDark, 0, 1.2, .62));
    shelf.add(box(.04, 2.4, 1.28, C.woodDark, -.33, 1.2, 0));
    const colors = [C.pink, C.blue, C.yellow, C.teal, C.orange, C.purple, C.green, C.paper, C.ink];
    let seed = 3;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let row = 0; row < 4; row++) {
      const y = .05 + row * .6;
      shelf.add(box(.7, .04, 1.24, C.woodDark, 0, y, 0));
      let z = -.56;
      while (z < .52) {
        const bw = .05 + rnd() * .06, bh = .32 + rnd() * .18;
        const b = box(.45, bh, bw, colors[Math.floor(rnd() * colors.length)], .02, y + .02 + bh / 2, z + bw / 2);
        if (rnd() > .85) b.rotation.x = .12;
        shelf.add(b);
        z += bw + .005;
      }
    }
    shelf.add(box(.7, .04, 1.24, C.woodDark, 0, 2.42, 0));
    g.add(target(shelf, "論文書架", "#board-net", [-4.1, 2.85, 1.4]));

    // 拉胚機 → 下課之後的您
    const wheel = new THREE.Group();
    wheel.position.set(2.3, 0, .9);
    wheel.add(cyl(.45, .55, .45, 0x3a3640, 0, .225, 0));
    wheel.add(cyl(.62, .56, .1, C.teal, 0, .5, 0, 40));
    const spin = new THREE.Group();
    spin.position.y = .56;
    spin.add(cyl(.32, .32, .04, C.steel, 0, 0, 0, 40));
    const profile = [[0, 0], [.17, 0], [.21, .07], [.23, .2], [.18, .33], [.12, .41], [.14, .5], [.13, .52]].map(([r, y]) => new THREE.Vector2(r, y));
    spin.add(mesh(new THREE.LatheGeometry(profile, 36), mat(C.orange, { side: THREE.DoubleSide }), 0, .02, 0));
    wheel.add(spin);
    anim.spin = spin;
    wheel.add(box(.5, .4, .5, C.ink, .95, .2, .1));
    g.add(target(wheel, "下課之後", "#story-hobby", [2.3, 1.45, .9]));

    // 盆栽
    g.add(cyl(.25, .2, .45, 0xc4552f, 3.7, .225, -3.8));
    for (let i = 0; i < 7; i++) {
      const leaf = mesh(new THREE.SphereGeometry(.2, 12, 8), mat(C.green), 3.7 + Math.cos(i) * .18, .7 + (i % 3) * .14, -3.8 + Math.sin(i) * .18);
      leaf.scale.set(.5, 1.3, .35);
      leaf.rotation.set(Math.sin(i) * .6, i, Math.cos(i) * .6);
      g.add(leaf);
    }
  }

  function buildLabels() {
    const layer = $("room-labels");
    layer.replaceChildren();
    for (const t of targets) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "room-label";
      b.textContent = t.userData.info.label;
      b.addEventListener("click", () => activate(t));
      b.addEventListener("pointerenter", () => setHover(t));
      b.addEventListener("pointerleave", () => setHover(null));
      layer.append(b);
      t.userData.el = b;
    }
  }

  function applyView() {
    const w = $("room").clientWidth;
    const h = $("room").clientHeight;
    camera.setViewOffset(w * view.fx, h * view.fy, 0, 0, w, h);
    camera.updateProjectionMatrix();
  }

  function frame() {
    const w = $("room").clientWidth;
    const h = $("room").clientHeight;
    const aspect = w / Math.max(1, h);
    renderer.setSize(w, h, false);
    const wide = aspect > 1.5;
    // 寬螢幕：房間在右半邊；直式手機：房間在下半部，鏡頭拉遠一點
    view.fx = wide ? 1.5 : 1;
    view.fy = wide ? 1 : 1.45;
    camera.aspect = (w * view.fx) / (h * view.fy);
    const tgt = aspect < 1 ? new THREE.Vector3(-.9, 1.3, -1.1) : new THREE.Vector3(-.5, 1.3, -1.3);
    // 直式畫面水平視角窄，鏡頭要跟著寬度拉遠，整間房間才放得進來
    const dist = wide ? 19 : (aspect > 1 ? 24 : Math.min(44, 18 / aspect));
    const az = .72, pol = 1.05;
    camera.position.set(
      tgt.x + dist * Math.sin(pol) * Math.sin(az),
      tgt.y + dist * Math.cos(pol),
      tgt.z + dist * Math.sin(pol) * Math.cos(az));
    controls.target.copy(tgt);
    controls.minDistance = dist * .6;
    controls.maxDistance = dist * 1.25;
    camera.far = dist * 4;
    controls.update();
    applyView();
    home0 = { pos: camera.position.clone(), tgt: tgt.clone(), fx: view.fx, fy: view.fy };
  }

  function setHover(t) {
    if (hovered === t) return;
    if (hovered) {
      gsap.to(hovered.scale, { x: 1, y: 1, z: 1, duration: .25 });
      hovered.userData.el.classList.remove("hot");
    }
    hovered = t;
    renderer.domElement.style.cursor = t ? "pointer" : "grab";
    if (t) {
      gsap.to(t.scale, { x: 1.06, y: 1.06, z: 1.06, duration: .25, ease: "back.out(3)" });
      t.userData.el.classList.add("hot");
    }
  }

  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(v, camera);
    const hit = raycaster.intersectObjects(targets, true)[0];
    return hit ? hit.object.userData.target : null;
  }

  function activate(t) {
    if (zooming) return;
    const info = t.userData.info;
    gsap.fromTo(t.scale, { x: 1.12, y: 1.12, z: 1.12 }, { x: 1, y: 1, z: 1, duration: .4, ease: "back.out(3)" });
    if (info.zoom && canIntro()) {
      playIntro(() => { location.hash = info.href; });
      return;
    }
    setTimeout(() => { location.hash = info.href; }, 260);
  }

  function updateLabels() {
    const w = $("room").clientWidth;
    const h = $("room").clientHeight;
    for (const t of targets) {
      const p = t.userData.info.anchor.clone();
      roomGroup.localToWorld(p);
      p.project(camera);
      const el = t.userData.el;
      const visible = p.z < 1 && p.x > -1.1 && p.x < 1.1 && p.y > -1.1 && p.y < 1.1;
      el.hidden = !visible;
      if (visible) el.style.transform = `translate(${(p.x * .5 + .5) * w}px, ${(-p.y * .5 + .5) * h}px) translate(-50%, -100%)`;
    }
  }

  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    const t = clock.getElapsedTime();
    if (anim.spin) anim.spin.rotation.y = t * 1.4;
    for (const s of anim.steam) {
      const k = (t * .35 + s.off) % 1;
      s.m.position.y = .22 + k * .4;
      s.m.position.x = Math.sin(k * 6 + s.off * 9) * .03;
      s.m.material.opacity = .55 * (1 - k);
      s.m.scale.setScalar(.6 + k);
    }
    if (anim.led) anim.led.material.color.setHex(Math.floor(t * 2) % 2 ? C.yellow : 0x555555);
    if (!zooming && !down) {
      roomGroup.rotation.y += (nx * .05 - roomGroup.rotation.y) * .05;
      roomGroup.rotation.x += (ny * .015 - roomGroup.rotation.x) * .05;
    }
    const dt = Math.min(.05, t - (loop.last || t));
    loop.last = t;
    for (const f of tickers) f(t, dt);
    if (!zooming) controls.update();
    renderer.render(scene, camera);
    if (!zooming) updateLabels();
  }

  async function build() {
    state = "building";
    try {
      // 先等字型，3D 貼圖上的中文才不會用到預設字
      await Promise.race([
        Promise.all([
          document.fonts.load(`900 64px "Noto Sans TC"`, "宜秀老師的政大十年佈告欄"),
          document.fonts.load(`700 64px "LXGW WenKai TC"`, "設計理論與方法個重點心得問題每週頁"),
          document.fonts.load(`500 40px "IBM Plex Mono"`, "localhost:813"),
        ]),
        new Promise((r) => setTimeout(r, 2500)),
      ]);
      const holder = $("room");
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(C.blue);
      holder.append(renderer.domElement);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
      hemi = new THREE.HemisphereLight(0xffffff, 0xd3a877, .65);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff1d6, 1.0);
      sunLight = sun;
      sun.position.set(5, 8, 4);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
      sun.shadow.bias = -.0005;
      scene.add(sun);
      scene.add(new THREE.AmbientLight(0xffffff, .2));
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      Object.assign(controls, { enableDamping: true, dampingFactor: .08, enablePan: false, rotateSpeed: .6, minPolarAngle: .65, maxPolarAngle: 1.32, minAzimuthAngle: -.1, maxAzimuthAngle: 1.45 });
      raycaster = new THREE.Raycaster();
      clock = new THREE.Clock();
      buildRoom();
      buildLabels();
      frame();
      new ResizeObserver(() => { if (!zooming) frame(); }).observe(holder);

      const el = renderer.domElement;
      el.style.cursor = "grab";
      el.addEventListener("pointermove", (e) => {
        nx = (e.clientX / innerWidth - .5) * 2;
        ny = (e.clientY / innerHeight - .5) * 2;
        if (!down) setHover(pick(e));
      });
      el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; if (!zooming) el.style.cursor = "grabbing"; });
      el.addEventListener("pointerup", (e) => {
        if (zooming) { down = null; introTap(); return; }
        const d = down;
        down = null;
        el.style.cursor = hovered ? "pointer" : "grab";
        if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return;
        const t = pick(e);
        if (t) activate(t);
      });
      el.addEventListener("pointerleave", () => setHover(null));
      state = "ready";
      $("home").classList.add("has-room");
    } catch (err) {
      console.warn("3D 研究室載入失敗，改用平面首頁", err);
      state = "failed";
      $("room").replaceChildren();
      $("room-labels").replaceChildren();
    }
  }

  async function start(data) {
    D = data;
    if (state === "failed" || !supported()) return;
    if (state === "idle") await build();
    if (state !== "ready") return;
    // 從簡報回來時，鏡頭回到原位
    resetIntro();
    zooming = false;
    controls.enabled = true;
    gsap.set("#room-fade", { autoAlpha: 0 });
    if (home0) { camera.position.copy(home0.pos); controls.target.copy(home0.tgt); view.fx = home0.fx; view.fy = home0.fy; applyView(); controls.update(); }
    if (!running) { running = true; loop(); }
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }


  /* =====================================================================
     片頭：從 813 往後吸 → 政大像積木一樣掉下來組好 → 飛機飛過、老師掉下來摸屁股
     → 下雨，老師跑進學校 → 接到回顧簡報。隨時可以略過。
     ===================================================================== */
  let campus = null;
  let hero = null;          // 3D 的宜秀老師
  let plane = null;
  let rain = null;
  let introTL = null;
  let introDone = null;
  const SKY = 0x0078bf;
  const SKY_RAIN = 0x4b5d7a;

  function canIntro() {
    return state === "ready" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function texFacade() {
    return canvasTexture(1024, 96, (ctx, w, h) => {
      ctx.fillStyle = "#f4f2ed"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#dcd8d0"; ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      for (let i = 0; i < 8; i++) {
        const x = 40 + i * 124;
        ctx.fillStyle = i % 3 === 1 ? "#d7a27e" : "#3f4954";
        ctx.fillRect(x, 22, i % 3 === 1 ? 70 : 54, 52);
        ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x + 4, 26, 8, 44);
      }
    });
  }

  function vText(chars, color, bg, w = 128, h = 512, font = 900) {
    return canvasTexture(w, h, (ctx) => {
      if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); } else ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.font = `${font} ${Math.floor(h / chars.length * .78)}px ${FONT}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      [...chars].forEach((ch, i) => ctx.fillText(ch, w / 2, (i + .5) * (h / chars.length)));
    });
  }

  function buildCampus() {
    const g = new THREE.Group();
    g.visible = false;
    scene.add(g);
    const parts = [];   // 每一塊積木：{ obj, y }
    const add = (obj, delay = 0) => { g.add(obj); parts.push({ obj, y: obj.position.y, delay }); return obj; };

    // 地面：草地、人行道、紅色路緣、馬路
    const ground = new THREE.Group();
    ground.add(mesh(new THREE.BoxGeometry(80, .2, 60), mat(0x79b562), 0, -.1, -6));
    ground.add(mesh(new THREE.BoxGeometry(80, .22, 3), mat(0xe5ded0), 0, -.09, 8));
    ground.add(mesh(new THREE.BoxGeometry(80, .26, .3), mat(0xd0392b), 0, -.07, 9.6));
    ground.add(mesh(new THREE.BoxGeometry(80, .2, 8), mat(0x6b6b72), 0, -.1, 13.8));
    g.add(ground);
    // 遠山
    for (const [x, z, r, c] of [[-22, -30, 12, 0x2f6e44], [-4, -34, 15, 0x387d4d], [18, -31, 13, 0x2f6e44]]) {
      const m = mesh(new THREE.SphereGeometry(r, 18, 12), mat(c), x, -r * .35, z);
      m.scale.y = .7;
      g.add(m);
    }

    // 研究大樓：9 層，一層一層疊上去
    const face = texFacade();
    face.wrapS = THREE.RepeatWrapping;
    const side = face.clone(); side.needsUpdate = true; side.repeat.set(.5, 1); side.wrapS = THREE.RepeatWrapping;
    const plain = mat(0xf4f2ed);
    for (let i = 0; i < 9; i++) {
      const mats = [mat(0xffffff, { map: side }), plain, plain, plain, mat(0xffffff, { map: face }), plain];
      const floor = mesh(new THREE.BoxGeometry(12, 1.06, 6), mats, -2, .53 + i * 1.08, -7);
      add(floor, .9 + i * .1);
    }
    add(box(12.4, .22, 6.4, 0xc9c4ba, -2, 9.8, -7), 1.95);
    add(box(7, 1.4, 4.2, 0xece9e2, -1.4, 10.6, -7.4), 2.05);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(.9, 3.8), new THREE.MeshBasicMaterial({ map: vText("研究大樓", "#33363c", "#f4f2ed"), transparent: true }));
    sign.position.set(4.02, 7.4, -5.2);
    sign.rotation.y = Math.PI / 2;
    add(sign, 2.1);
    // 中間的側翼與後面的高塔
    add(box(3, 9, 5, 0xddd2c2, 5.5, 4.5, -8.4), 1.3);
    for (let i = 0; i < 3; i++) add(box(5, 4.3, 5, 0xece6da, 9.6, 2.15 + i * 4.3, -11), 1.1 + i * .2);
    add(box(5.2, .3, 5.2, 0x8b4a4a, 9.6, 13, -11), 1.8);

    // 石碑：紅褐色、校徽、金色直書「國立政治大學」
    const obelisk = new THREE.Group();
    obelisk.position.set(2.6, 0, 2.2);
    obelisk.add(box(1.9, 1.2, 1.5, 0x642323, 0, .6, 0));
    const shaft = mesh(new THREE.CylinderGeometry(.42, .62, 7.4, 4, 1), mat(0x7b2d2d), 0, 4.8, 0);
    shaft.rotation.y = Math.PI / 4;
    obelisk.add(shaft);
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(.3, 32), new THREE.MeshBasicMaterial({
      map: canvasTexture(128, 128, (ctx) => {
        ctx.fillStyle = "#fbfaf6"; ctx.beginPath(); ctx.arc(64, 64, 62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1f4f9a"; ctx.beginPath(); ctx.arc(64, 64, 54, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fbfaf6";
        for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; ctx.beginPath(); ctx.arc(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16, 13, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = "#1f4f9a"; ctx.beginPath(); ctx.arc(64, 64, 6, 0, Math.PI * 2); ctx.fill();
      }),
    }));
    emblem.position.set(0, 7.1, .41);
    obelisk.add(emblem);
    const gold = new THREE.Mesh(new THREE.PlaneGeometry(.42, 3.4), new THREE.MeshBasicMaterial({ map: vText("國立政治大學", "#e8c35a", null, 96, 768), transparent: true }));
    gold.position.set(0, 4.6, .43);
    obelisk.add(gold);
    add(obelisk, 1.6);

    // 警衛亭：紅磚、平頂雨遮
    const brick = canvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = "#c35a3e"; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(90,30,20,.45)"; ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); for (let x = (y / 12) % 2 ? 0 : 12; x < w; x += 24) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 12); ctx.stroke(); } }
      ctx.fillStyle = "#6f2a1d"; for (const x of [20, 70, 160, 210]) ctx.fillRect(x, 28, 28, 30);
    });
    add(mesh(new THREE.BoxGeometry(5, 2.2, 3.2), mat(0xffffff, { map: brick }), 9.2, 1.1, 2.4), 1.7);
    add(box(6.8, .45, 4.6, 0xa9a59d, 9.2, 2.55, 2.4), 1.85);

    // 樹：從地上長出來
    const trees = [];
    for (const [x, z, s] of [[-7, 1.5, 1.5], [-3.5, 2.5, 1.2], [6, 4, 1.1], [13.5, 0, 1.4], [-9.5, -2, 1.3], [4.6, -2.5, 1.2]]) {
      const t = new THREE.Group();
      t.position.set(x, 0, z);
      t.add(cyl(.18 * s, .22 * s, 1.6 * s, 0x8a5a2b, 0, .8 * s, 0, 10));
      t.add(mesh(new THREE.SphereGeometry(1.1 * s, 14, 10), mat(0x3f9a45), 0, 2.1 * s, 0));
      t.add(mesh(new THREE.SphereGeometry(.8 * s, 14, 10), mat(0x2f8a3d), .6 * s, 2.6 * s, .2 * s));
      g.add(t);
      trees.push(t);
    }
    return { g, parts, trees };
  }

  /* 3D 的宜秀老師：大頭、灰頭髮、圓眼鏡、淺藍襯衫 */
  function buildHero() {
    const g = new THREE.Group();
    const skin = 0xf3c7a0, navy = 0x22325c, khaki = 0xcdb083, shirt = 0xbfd8f2, brown = 0x5b3a26, grey = 0x8c8a90, ink = 0x1c1a22;
    const limb = (len, r, color) => {
      const pivot = new THREE.Group();
      pivot.add(mesh(new THREE.CylinderGeometry(r, r * .95, len, 12), mat(color), 0, -len / 2, 0));
      return pivot;
    };
    // 腿：卡其褲＋咖啡色鞋
    const legL = limb(.5, .13, khaki); legL.position.set(-.17, .58, 0);
    const legR = limb(.5, .13, khaki); legR.position.set(.17, .58, 0);
    for (const leg of [legL, legR]) {
      const shoe = mesh(new THREE.SphereGeometry(.15, 12, 8), mat(brown), 0, -.55, .06);
      shoe.scale.set(1.1, .6, 1.5);
      leg.add(shoe);
    }
    // 身體：圓圓的深藍毛衣，下襬一圈羅紋，V 領露出條紋襯衫
    const body = mesh(new THREE.CylinderGeometry(.36, .42, .72, 20), mat(navy), 0, .98, 0);
    const hem = mesh(new THREE.CylinderGeometry(.425, .43, .09, 20), mat(0x1b2849), 0, .66, 0);
    const collar = new THREE.Group();
    collar.position.set(0, 1.33, .2);
    for (const x of [-1, 1]) {
      const flap = box(.17, .1, .05, shirt, x * .1, 0, .12);
      flap.rotation.z = x * .5;
      collar.add(flap);
    }
    const vneck = mesh(new THREE.ConeGeometry(.12, .2, 3), mat(shirt), 0, -.08, .17);
    vneck.rotation.x = Math.PI;
    collar.add(vneck);
    // 手臂：毛衣袖＋條紋襯衫袖口
    const armL = limb(.46, .1, navy); armL.position.set(-.45, 1.28, 0);
    const armR = limb(.46, .1, navy); armR.position.set(.45, 1.28, 0);
    for (const arm of [armL, armR]) {
      arm.add(mesh(new THREE.CylinderGeometry(.105, .105, .07, 12), mat(shirt), 0, -.47, 0));
      arm.add(mesh(new THREE.SphereGeometry(.1, 10, 8), mat(skin), 0, -.56, 0));
    }
    // 頭：圓臉、大耳朵、灰色短髮、黑色方框眼鏡、瞇眼笑
    const head = new THREE.Group();
    head.position.set(0, 1.86, 0);
    const face = mesh(new THREE.SphereGeometry(.52, 28, 20), mat(skin), 0, 0, 0);
    face.scale.set(1.05, .98, 1);
    head.add(face);
    for (const x of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(.12, 12, 8), mat(skin), x * .53, -.02, -.02);
      ear.scale.set(.6, 1, .8);
      head.add(ear);
    }
    const hairMat = mat(grey);
    const hair = mesh(new THREE.SphereGeometry(.555, 28, 18, 0, Math.PI * 2, 0, Math.PI * .4), hairMat, 0, .04, -.03);
    hair.rotation.x = -.12;
    hair.scale.set(1.04, 1, 1);
    head.add(hair);
    const top = mesh(new THREE.SphereGeometry(.36, 16, 10), mat(0x77757c), 0, .4, -.02);
    top.scale.set(1.2, .45, 1.1);
    head.add(top);
    for (const x of [-1, 1]) {
      const side = mesh(new THREE.SphereGeometry(.14, 10, 8), hairMat, x * .47, .14, -.08);
      side.scale.set(.6, 1.1, 1);
      head.add(side);
    }
    const frame = mat(ink);
    for (const x of [-1, 1]) {
      const cx = x * .2;
      head.add(box(.3, .035, .03, ink, cx, .05, .48));   // 上框
      head.add(box(.3, .035, .03, ink, cx, -.12, .48));  // 下框
      head.add(box(.035, .2, .03, ink, cx - .15, -.035, .48));
      head.add(box(.035, .2, .03, ink, cx + .15, -.035, .48));
      head.add(box(.035, .03, .4, ink, x * .37, .03, .28));  // 鏡腳
      const eye = mesh(new THREE.TorusGeometry(.055, .016, 6, 12, Math.PI), frame, cx, -.05, .49);
      head.add(eye);                                        // 瞇瞇眼
      head.add(box(.15, .03, .02, 0x6c6a72, cx, .15, .48)); // 眉毛
      const blush = mesh(new THREE.SphereGeometry(.07, 10, 8), mat(0xff9fb0), x * .32, -.22, .42);
      blush.scale.set(1.2, .6, .3);
      head.add(blush);
    }
    head.add(box(.1, .03, .03, ink, 0, -.03, .5));          // 鼻樑
    const smile = mesh(new THREE.TorusGeometry(.11, .022, 6, 14, Math.PI), mat(0x8a3d3d), 0, -.24, .46);
    smile.rotation.z = Math.PI;
    head.add(smile);
    g.add(legL, legR, body, hem, collar, armL, armR, head);
    g.userData = { legL, legR, armL, armR, head };
    g.scale.setScalar(1.25);
    g.visible = false;
    scene.add(g);
    return g;
  }

  function buildPlane() {
    const g = new THREE.Group();
    const body = mesh(new THREE.CylinderGeometry(.42, .3, 3.4, 14), mat(0xfbfaf6), 0, 0, 0);
    body.rotation.z = Math.PI / 2;
    g.add(body);
    g.add(mesh(new THREE.SphereGeometry(.42, 14, 10), mat(0xff48b0), 1.7, 0, 0));
    g.add(box(.9, .08, 4.4, 0xff48b0, .1, 0, 0));
    g.add(box(.5, .9, .08, 0x0078bf, -1.5, .5, 0));
    g.add(box(.5, .06, 1.6, 0x0078bf, -1.5, .1, 0));
    const prop = box(.06, 1.2, .14, 0x1c1a22, 2.1, 0, 0);
    g.add(prop);
    g.userData.prop = prop;
    g.visible = false;
    scene.add(g);
    return g;
  }

  function buildRain() {
    const N = 1400;
    const pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = (Math.random() - .5) * 50, y = Math.random() * 22, z = (Math.random() - .5) * 36;
      pos.set([x, y, z, x - .08, y - .7, z], i * 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0 }));
    lines.visible = false;
    scene.add(lines);
    return lines;
  }

  function caption(text) {
    const el = $("intro-caption");
    if (!el) return;
    el.textContent = text;
    gsap.fromTo(el, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: .35 });
  }

  function walkCycle(on, speed = 10, amp = .7) {
    const u = hero.userData;
    if (walkCycle.f) tickers.delete(walkCycle.f);
    walkCycle.f = null;
    if (!on) { u.legL.rotation.x = u.legR.rotation.x = u.armL.rotation.x = u.armR.rotation.x = 0; return; }
    walkCycle.f = (t) => {
      const a = Math.sin(t * speed) * amp;
      u.legL.rotation.x = a; u.legR.rotation.x = -a; u.armL.rotation.x = -a * .8; u.armR.rotation.x = a * .8;
      hero.position.y = Math.abs(Math.sin(t * speed)) * .12;
    };
    tickers.add(walkCycle.f);
  }

  function resetIntro() {
    gsap.ticker.lagSmoothing(500, 33);
    if (introTL) { introTL.kill(); introTL = null; }
    if (stage) { clearTimeout(stage.timer); stage = null; }
    prompt();
    tickers.clear();
    $("home").classList.remove("intro");
    if (!campus) return;
    campus.g.visible = false;
    hero.visible = false;
    plane.visible = false;
    rain.visible = false;
    rain.material.opacity = 0;
    renderer.setClearColor(SKY);
    if (hemi) hemi.intensity = .65;
    roomGroup.visible = true;
    roomGroup.position.set(0, 0, 0);
    roomGroup.scale.setScalar(1);
    roomGroup.rotation.set(0, 0, 0);
    camera.far = 300;
    applyView();
  }

  function finishIntro() {
    gsap.ticker.lagSmoothing(500, 33);
    const done = introDone;
    introDone = null;
    let fired = false;
    const go = () => { if (fired) return; fired = true; if (done) done(); };
    gsap.to("#room-fade", { autoAlpha: 1, duration: .35, onComplete: go });
    setTimeout(go, 700);
  }

  /* 片頭自己播：每一段停一下就往下走；點畫面可以快轉到下一段 */
  let stage = null;     // { name, go(), timer }
  const PAUSE = { build: 650, jump: 1300, rub: 2000, rain: 900 };
  function prompt() { const el = $("intro-prompt"); if (el) el.hidden = true; }
  function waitTap(name, _text, go) {
    stage = { name, go, timer: setTimeout(() => advance(), PAUSE[name] || 1000) };
  }
  function advance() {
    if (!stage) return;
    const s = stage;
    stage = null;
    clearTimeout(s.timer);
    s.go();
  }
  function introTap() { advance(); }

  function playIntro(done) {
    if (!canIntro()) { done(); return; }
    if (!campus) { campus = buildCampus(); hero = buildHero(); plane = buildPlane(); rain = buildRain(); }
    resetIntro();
    introDone = done;
    zooming = true;
    controls.enabled = false;
    setHover(null);
    $("home").classList.add("intro");
    gsap.ticker.lagSmoothing(0);
    camera.far = 300;
    Object.assign(sunLight.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 80 });
    sunLight.shadow.camera.updateProjectionMatrix();
    sunLight.position.set(14, 22, 12);
    const lookAt = { x: controls.target.x, y: controls.target.y, z: controls.target.z };
    const look = () => camera.lookAt(lookAt.x, lookAt.y, lookAt.z);
    const run = (build) => { const tl = gsap.timeline(); introTL = tl; build(tl); return tl; };

    // 1. 從 813 往後吸：房間縮進研究大樓 8 樓的窗，鏡頭快速拉遠
    run((tl) => tl.call(() => caption("倒帶到 2017 年……"), null, 0)
      .to(view, { fx: 1, fy: 1, duration: 1.3, ease: "power3.inOut", onUpdate: applyView }, 0)
      .to(roomGroup.scale, { x: .07, y: .07, z: .07, duration: 1.4, ease: "power4.in" }, 0)
      .to(roomGroup.position, { x: 0, y: 8.1, z: -3.6, duration: 1.4, ease: "power4.in" }, 0)
      .to(camera.position, { x: 17, y: 9.5, z: 25, duration: 1.5, ease: "power4.in", onUpdate: look }, 0)
      .to(lookAt, { x: 1.5, y: 4.6, z: -2, duration: 1.5, ease: "power3.inOut" }, 0)
      .call(() => {
        campus.g.visible = true;
        for (const p of campus.parts) p.obj.position.y = p.y + 24;
        for (const t of campus.trees) t.scale.setScalar(.001);
        roomGroup.visible = false;
        caption("2017 年，國立政治大學");
        buildStep(0);
      }, null, 1.55));

    // 2. 點一下，把政大一塊一塊蓋起來（四批積木）
    const batches = [[], [], [], []];
    campus.parts.forEach((p) => batches[p.delay < 1.2 ? 0 : p.delay < 1.6 ? 1 : p.delay < 1.9 ? 2 : 3].push(p));
    function buildStep(i) {
      if (i >= batches.length) {
        run((tl) => campus.trees.forEach((t, k) => tl.to(t.scale, { x: 1, y: 1, z: 1, duration: .45, ease: "back.out(2)" }, k * .07)));
        setTimeout(planeIn, 700);
        return;
      }
      waitTap("build", "", () => {
        run((tl) => batches[i].forEach((p, k) => tl.to(p.obj.position, { y: p.y, duration: .7, ease: "bounce.out" }, k * .06)));
        setTimeout(() => buildStep(i + 1), 450);
      });
    }

    // 3. 飛機飛到上空盤旋；點一下，老師跳下來
    function planeIn() {
      caption("咻——有人來了");
      plane.visible = true;
      plane.position.set(-32, 15, 3);
      plane.rotation.set(0, 0, 0);
      tickers.add(spinProp);
      run((tl) => tl.to(plane.position, { x: 0, duration: 1.8, ease: "power2.out" }));
      const hover = (t) => { if (plane.userData.hovering) { plane.position.y = 15 + Math.sin(t * 2.4) * .35; plane.rotation.z = Math.sin(t * 2.4) * .06; } };
      plane.userData.hovering = true;
      tickers.add(hover);
      setTimeout(() => waitTap("jump", "", () => {
        plane.userData.hovering = false;
        tickers.delete(hover);
        drop();
      }), 1500);
    }

    // 4. 老師掉下來、跌坐在地上摸屁股
    const stars = [];
    function drop() {
      caption("啊——");
      hero.visible = true;
      hero.position.set(plane.position.x, plane.position.y - .6, plane.position.z);
      hero.rotation.set(0, .35, 0);
      hero.scale.setScalar(1.25);
      run((tl) => tl.to(plane.position, { x: 36, duration: 2.6, ease: "power1.in" }, 0)
        .to(hero.position, { x: .8, y: 0, z: 5, duration: 1.05, ease: "power2.in" }, 0)
        .to(hero.rotation, { z: Math.PI * 4, duration: 1.05, ease: "power1.in" }, 0)
        .set(hero.rotation, { z: 0, x: -.25, y: .35 }, 1.06)
        .to(hero.scale, { y: .62, x: 1.6, z: 1.6, duration: .08 }, 1.06)
        .to(hero.scale, { x: 1.25, y: 1.0, z: 1.25, duration: .5, ease: "elastic.out(1.2, .4)" }, 1.14)
        .to(camera.position, { x: 8, y: 5, z: 15, duration: 1.2, ease: "power2.inOut", onUpdate: look }, .9)
        .to(lookAt, { x: .8, y: 1.4, z: 4, duration: 1.2, ease: "power2.inOut" }, .9)
        .call(sitAndRub, null, 1.3));
    }
    function sitAndRub() {
      caption("唉唷……（摸摸屁股）");
      const u = hero.userData;
      u.legL.rotation.x = u.legR.rotation.x = -1.2;
      hero.position.y = -.35;
      const rub = (t) => { u.armR.rotation.x = 2.4 + Math.sin(t * 16) * .35; u.armR.rotation.z = .3; };
      rub.isRub = true;
      tickers.add(rub);
      for (let i = 0; i < 3; i++) {
        const st = new THREE.Mesh(new THREE.OctahedronGeometry(.16), new THREE.MeshBasicMaterial({ color: C.yellow }));
        scene.add(st);
        stars.push(st);
      }
      const orbit = (t) => stars.forEach((st, i) => {
        const a = t * 4 + i * 2.1;
        st.position.set(hero.position.x + Math.cos(a) * .7, 2.7 + Math.sin(t * 6 + i) * .08, hero.position.z + Math.sin(a) * .7);
        st.rotation.y = t * 5;
      });
      orbit.isOrbit = true;
      tickers.add(orbit);
      waitTap("rub", "", standUp);
    }
    function standUp() {
      for (const f of [...tickers]) if (f.isRub || f.isOrbit) tickers.delete(f);
      stars.forEach((st) => scene.remove(st));
      stars.length = 0;
      const u = hero.userData;
      u.armR.rotation.set(0, 0, 0);
      u.legL.rotation.x = u.legR.rotation.x = 0;
      caption("好多了，謝謝");
      run((tl) => tl.to(hero.position, { y: .9, duration: .22, ease: "power2.out" })
        .to(hero.position, { y: 0, duration: .25, ease: "bounce.out" })
        .to(hero.scale, { y: 1.25, duration: .2 }, 0)
        .set(hero.rotation, { x: 0 }, 0)
        .call(() => waitTap("rain", "", rainAndRun), null, .7));
    }

    // 5. 下雨了，老師跑進學校
    function rainAndRun() {
      caption("下雨了，快跑！");
      rain.visible = true;
      tickers.add(fallRain);
      run((tl) => tl.to(rain.material, { opacity: .7, duration: .6 }, 0)
        .to({ k: 0 }, { k: 1, duration: .8, onUpdate() { const k = this.targets()[0].k; renderer.setClearColor(new THREE.Color(SKY).lerp(new THREE.Color(SKY_RAIN), k)); if (hemi) hemi.intensity = .65 - .25 * k; } }, 0)
        .call(() => { hero.lookAt(-1.5, 0, -3.4); walkCycle(true, 14, .8); }, null, .5)
        .to(hero.position, { x: -1.5, z: -3.4, duration: 1.6, ease: "power1.in" }, .5)
        .to(lookAt, { x: -1, y: 2, z: -2, duration: 1.6, ease: "power1.inOut" }, .5)
        .to(hero.scale, { x: .001, y: .001, z: .001, duration: .25 }, 2.0)
        .call(() => { walkCycle(false); caption(""); finishIntro(); }, null, 2.35));
    }
  }

  function spinProp(t) { if (plane) plane.userData.prop.rotation.x = t * 30; }
  function fallRain(t, dt) {
    const a = rain.geometry.attributes.position;
    const arr = a.array;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 1] -= 24 * dt; arr[i + 4] -= 24 * dt;
      if (arr[i + 4] < 0) { arr[i + 1] += 22; arr[i + 4] += 22; }
    }
    a.needsUpdate = true;
  }

  function skipIntro() {
    if (stage) { clearTimeout(stage.timer); stage = null; }
    prompt();
    if (introTL) { introTL.kill(); introTL = null; }
    if (introDone) finishIntro();
  }

  return { start, stop, canIntro, playIntro, skipIntro, tap: () => introTap() };
})();
