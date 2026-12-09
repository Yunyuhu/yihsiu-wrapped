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
    cup.position.set(1.45, 1.1, -3.5);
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
    g.add(target(cup, "813 的茶", "#story-places", [1.75, 1.5, -3.2]));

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

    // 椅子
    g.add(box(.7, .08, .7, C.teal, .45, .55, -2.95));
    g.add(box(.7, .75, .07, C.teal, .45, .95, -2.62));
    for (const [x, z] of [[.15, -3.25], [.75, -3.25], [.15, -2.65], [.75, -2.65]]) g.add(box(.05, .55, .05, C.ink, x, .275, z));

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
    const dist = wide ? 15 : (aspect > 1 ? 20 : Math.min(38, 15 / aspect));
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
    if (info.zoom && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // 鏡頭推近筆電螢幕，再接到簡報（簡報封面和螢幕同一個顏色）
      zooming = true;
      controls.enabled = false;
      const look = new THREE.Vector3(...info.look);
      const end = look.clone().add(new THREE.Vector3(0, .12, 1.0));
      gsap.to(controls.target, { x: look.x, y: look.y, z: look.z, duration: 1.1, ease: "power2.inOut" });
      gsap.to(view, { fx: 1, fy: 1, duration: 1.1, ease: "power2.inOut", onUpdate: applyView });
      gsap.to(camera.position, { x: end.x, y: end.y, z: end.z, duration: 1.1, ease: "power2.inOut", onUpdate: () => camera.lookAt(controls.target) });
      gsap.to("#room-fade", { autoAlpha: 1, duration: .35, delay: .85, onComplete: () => { location.hash = info.href; } });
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
    controls.update();
    renderer.render(scene, camera);
    updateLabels();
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
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(C.blue);
      holder.append(renderer.domElement);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
      scene.add(new THREE.HemisphereLight(0xffffff, 0xd3a877, .65));
      const sun = new THREE.DirectionalLight(0xfff1d6, 1.0);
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
      el.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; el.style.cursor = "grabbing"; });
      el.addEventListener("pointerup", (e) => {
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

  return { start, stop };
})();
