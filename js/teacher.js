/* 老師收藏公仔。
   這個模組只管理 Three.js 畫布與人物動作，文字、按鈕及路由由頁面負責。
   使用既有 Three.js r128，不需要模型檔、外部材質或額外套件。 */
window.TeacherScene = (() => {
  "use strict";

  /* 失敗時仍回傳完整介面，讓沒有 WebGL 的裝置可以繼續閱讀網站。 */
  function emptyAction(name, status = "unavailable") {
    return { cancel() {}, status, finished: Promise.resolve({ name, status }) };
  }
  const emptyController = () => ({
    wave() { return emptyAction("wave"); },
    pose(name) { return emptyAction(name); },
    turn() {}, reset() {}, destroy() {}, setVisible() {}, setReducedMotion() {},
  });

  function mount(host, options = {}) {
    if (!host) return emptyController();
    const fail = (error) => {
      host.dataset.teacherState = "fallback";
      if (typeof options.onError === "function") options.onError(error);
    };
    if (!window.THREE) {
      fail(new Error("3D 公仔暫時無法載入"));
      return emptyController();
    }

    const T = window.THREE;
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    const cleanups = [];
    let renderer;
    let frame = 0;
    let destroyed = false;
    let unavailable = false;
    let visible = true;
    let intersecting = true;
    let lastTime = 0;
    let elapsed = 0;
    let lastPaint = -1;
    let yaw = 0;
    let targetYaw = yaw;
    let gazeX = 0;
    let gazeY = 0;
    let dragging = null;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = options.reducedMotion == null ? media.matches : !!options.reducedMotion;

    /* 將生命週期需要的事件收在同一處，destroy 時全部解除。 */
    function listen(target, event, handler, settings) {
      target.addEventListener(event, handler, settings);
      cleanups.push(() => target.removeEventListener(event, handler, settings));
    }

    function material(color, extra = {}) {
      const m = new T.MeshStandardMaterial({ color, roughness: .78, metalness: 0, ...extra });
      /* r128 的十六進位色值需要明確轉成線性空間。
         輸出再轉 sRGB，才能保留毛衣、膚色與陶土本來的色彩。 */
      m.color.convertSRGBToLinear();
      materials.add(m);
      return m;
    }

    function shape(geometry, surface, parent, position = [0, 0, 0], scale = null) {
      geometries.add(geometry);
      const mesh = new T.Mesh(geometry, surface);
      mesh.position.set(...position);
      if (scale) mesh.scale.set(...scale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    /* 球面與圓柱構成連續圓角，讓四肢保有柔和的實體公仔輪廓。 */
    function oval(parent, surface, position, scale) {
      return shape(new T.SphereGeometry(1, 36, 24), surface, parent, position, scale);
    }

    function capsule(parent, surface, length, radius, position = [0, 0, 0]) {
      const group = new T.Group();
      group.position.set(...position);
      parent.add(group);
      shape(new T.CylinderGeometry(radius, radius, length, 28), surface, group, [0, -length / 2, 0]);
      oval(group, surface, [0, 0, 0], [radius, radius, radius]);
      oval(group, surface, [0, -length, 0], [radius, radius, radius]);
      return group;
    }

    /* 用管狀曲線畫眼鏡、笑容和衣服邊緣，旋轉時仍保有立體厚度。 */
    function tube(parent, surface, points, radius = .02, closed = false) {
      const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), closed, "centripetal");
      return shape(new T.TubeGeometry(curve, Math.max(32, points.length * 9), radius, 8, closed), surface, parent);
    }

    function roundedFrame(parent, surface, x) {
      const outline = new T.Shape();
      const w = .43, h = .31, r = .078;
      outline.moveTo(-w / 2 + r, -h / 2);
      outline.lineTo(w / 2 - r, -h / 2);
      outline.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
      outline.lineTo(w / 2, h / 2 - r);
      outline.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
      outline.lineTo(-w / 2 + r, h / 2);
      outline.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
      outline.lineTo(-w / 2, -h / 2 + r);
      outline.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
      const points = outline.getPoints(7).map((p) => [p.x + x, p.y + .015, .559]);
      tube(parent, surface, points, .023, true);
      const lens = material(0xdce4df, { transparent: true, opacity: .075, roughness: .12, depthWrite: false });
      const glass = shape(new T.ShapeGeometry(outline), lens, parent, [x, .015, .555]);
      glass.castShadow = false;
    }

    /* 小尺寸凹凸紋理只提供毛衣的光線細節，不載入任何外部圖片。 */
    function woolTexture() {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#999999";
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = "#b5b5b5";
      ctx.lineWidth = 1.2;
      for (let y = 0; y < 68; y += 8) {
        for (let x = -4; x < 68; x += 8) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 3, y + 5);
          ctx.lineTo(x + 6, y);
          ctx.stroke();
        }
      }
      const texture = new T.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.repeat.set(6, 4);
      textures.add(texture);
      return texture;
    }

    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
      renderer.setClearColor(0x000000, 0);
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      /* 以柔和接觸陰影表現桌面，避免直射投影跨過照片與文字。 */
      renderer.shadowMap.enabled = false;
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;";
      host.append(renderer.domElement);

      const scene = new T.Scene();
      const camera = new T.OrthographicCamera(-2.3, 2.3, 2.3, -2.3, .1, 60);
      camera.position.set(0, 2.95, 7);
      camera.lookAt(0, 1.77, 0);

      /* 大面積柔光配合地面陰影，接近收藏公仔的棚拍觀感。 */
      scene.add(new T.HemisphereLight(0xfffcf2, 0xa1a994, .80));
      const key = new T.DirectionalLight(0xfff6e8, 1.0);
      key.position.set(-3.8, 7, 5.5);
      scene.add(key);
      const fill = new T.DirectionalLight(0xdce8ef, .25);
      fill.position.set(3, 3, 2);
      scene.add(fill);
      const rim = new T.DirectionalLight(0xffffff, .35);
      rim.position.set(1, 5, -3);
      scene.add(rim);

      const skin = material(0xe9b999, { roughness: .68 });
      const skinInner = material(0xcf957e);
      /* 依使用者確認的衣著改為深藍色，造型與已驗收的材質表現保持一致。 */
      const knit = material(0x203954, { roughness: .94, bumpMap: woolTexture(), bumpScale: .014 });
      const knitTrim = material(0x172c43, { roughness: .96 });
      const shirt = material(0xe8e5d9);
      const trousers = material(0xc4b599, { roughness: .92 });
      const shoeSurface = material(0x3b3e36, { roughness: .66 });
      const sole = material(0x66665a);
      const hairSurface = material(0xbbbcb4, { roughness: .88 });
      const hairLight = material(0xd7d7cd, { roughness: .88 });
      const frameSurface = material(0x30382f, { roughness: .38 });
      const eyeWhite = material(0xfaf5e8);
      const eyeDark = material(0x353a31, { roughness: .35 });

      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = shadowCanvas.height = 128;
      const shadowContext = shadowCanvas.getContext("2d");
      if (shadowContext) {
        const gradient = shadowContext.createRadialGradient(64, 64, 8, 64, 64, 62);
        gradient.addColorStop(0, "rgba(55, 45, 32, 0.22)");
        gradient.addColorStop(.45, "rgba(55, 45, 32, 0.12)");
        gradient.addColorStop(1, "rgba(55, 45, 32, 0)");
        shadowContext.fillStyle = gradient;
        shadowContext.fillRect(0, 0, 128, 128);
      }
      const shadowTexture = new T.CanvasTexture(shadowCanvas);
      textures.add(shadowTexture);
      const floorSurface = new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false });
      materials.add(floorSurface);
      const floor = shape(new T.PlaneGeometry(3.3, 2.4), floorSurface, scene, [0, .002, 0]);
      floor.rotation.x = -Math.PI / 2;
      floor.castShadow = false;

      const pedestal = new T.Group();
      scene.add(pedestal);
      const clay = material(0xd9b39a, { roughness: .92 });
      const topClay = material(0xe5c7ad, { roughness: .92 });
      shape(new T.CylinderGeometry(1.02, 1.04, .16, 80), clay, pedestal, [0, .085, 0]);
      shape(new T.CylinderGeometry(1.01, 1.01, .025, 80), topClay, pedestal, [0, .177, 0]);

      const figure = new T.Group();
      figure.position.y = .19;
      figure.rotation.y = yaw;
      scene.add(figure);

      /* 鞋與褲管的比例略為加大，讓小人放在手機畫面仍有清楚輪廓。 */
      for (const x of [-.22, .22]) {
        oval(figure, sole, [x, .105, .055], [.208, .09, .315]);
        oval(figure, shoeSurface, [x, .17, .065], [.20, .145, .30]);
        const leg = capsule(figure, trousers, .75, .175, [x, 1.08, -.015]);
        oval(leg, trousers, [0, -.60, .015], [.177, .25, .18]);
        tube(figure, material(0xa89b83), [[x + .10, .36, .16], [x + .10, .67, .16], [x + .10, .96, .13]], .006);
      }

      const profile = [[0, 0], [.31, 0], [.40, .05], [.435, .18], [.445, .43], [.425, .75], [.37, .98], [.26, 1.08], [.17, 1.105], [0, 1.105]];
      const body = shape(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 64), knit, figure, [0, 1.02, 0], [1, 1, .79]);
      body.rotation.y = .08;
      shape(new T.CylinderGeometry(.405, .399, .095, 64), knitTrim, figure, [0, 1.10, 0], [1, 1, .79]);
      capsule(figure, skin, .13, .16, [0, 2.23, 0]);
      const neckRim = shape(new T.TorusGeometry(.20, .035, 10, 48), knitTrim, figure, [0, 2.095, .015], [1, .79, 1]);
      neckRim.rotation.x = Math.PI / 2;

      /* 淺色襯衫領以有厚度的三角摺面露出，輪廓保持乾淨。 */
      for (const side of [-1, 1]) {
        const collarShape = new T.Shape();
        collarShape.moveTo(0, 0);
        collarShape.lineTo(side * .18, -.035);
        collarShape.lineTo(side * .105, -.17);
        collarShape.closePath();
        const collar = shape(new T.ExtrudeGeometry(collarShape, { depth: .016, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .012, bevelThickness: .01 }), shirt, figure, [side * .012, 2.11, .18]);
        collar.rotation.x = -.20;
      }

      const arms = [];
      const hands = [];
      for (const side of [-1, 1]) {
        const shoulder = new T.Group();
        shoulder.position.set(side * .43, 1.96, -.015);
        shoulder.rotation.z = side * .12;
        figure.add(shoulder);
        capsule(shoulder, knit, .47, .145);
        const elbow = new T.Group();
        elbow.position.set(0, -.47, 0);
        elbow.rotation.x = -.09;
        shoulder.add(elbow);
        capsule(elbow, knit, .34, .128);
        shape(new T.CylinderGeometry(.129, .129, .09, 32), knitTrim, elbow, [0, -.345, 0]);
        const hand = new T.Group();
        hand.position.set(0, -.46, .018);
        elbow.add(hand);
        oval(hand, skin, [0, 0, 0], [.125, .16, .095]);
        oval(hand, skin, [side * .092, .015, .065], [.048, .08, .052]);
        /* 手指只有細微分界，避免小尺寸時出現過多突起。 */
        for (const fx of [-.045, .005, .055]) {
          tube(hand, skinInner, [[fx, -.07, .082], [fx, -.11, .068]], .004);
        }
        arms.push({ shoulder, elbow, side });
        hands.push(hand);
      }

      const head = new T.Group();
      head.position.set(0, 2.65, .005);
      figure.add(head);
      oval(head, skin, [0, -.025, 0], [.585, .635, .535]);
      /* 耳廓與小鼻子保留老師的親切表情，眼睛可獨立眨動。 */
      for (const side of [-1, 1]) {
        oval(head, skin, [side * .58, -.045, -.025], [.12, .18, .11]);
        oval(head, skinInner, [side * .655, -.04, .011], [.021, .10, .055]);
      }
      oval(head, skin, [0, -.078, .528], [.091, .112, .103]);
      const eyes = new T.Group();
      head.add(eyes);
      for (const side of [-1, 1]) {
        const eye = new T.Group();
        eye.position.set(side * .225, .008, .503);
        eyes.add(eye);
        oval(eye, eyeWhite, [0, 0, .007], [.085, .051, .037]);
        oval(eye, eyeDark, [0, -.002, .037], [.036, .040, .019]);
        oval(eye, eyeWhite, [-.009, .012, .054], [.010, .010, .006]);
        tube(head, hairSurface, [[side * .10, .207, .46], [side * .22, .223, .48], [side * .35, .194, .425]], .021);
        roundedFrame(head, frameSurface, side * .243);
        tube(head, frameSurface, [[side * .455, .06, .55], [side * .57, .055, .26], [side * .585, .015, .035]], .018);
      }
      tube(head, frameSurface, [[-.035, .065, .563], [0, .084, .58], [.035, .065, .563]], .020);
      tube(head, material(0x9d6251), [[-.12, -.27, .463], [0, -.312, .48], [.12, -.27, .463]], .014);
      const cheek = material(0xd99b86, { transparent: true, opacity: .28, roughness: .95 });
      for (const side of [-1, 1]) oval(head, cheek, [side * .385, -.185, .39], [.095, .047, .02]);

      /* 灰白短髮由大片弧面及少量側分髮束構成，旋轉到背面也有完整造型。 */
      shape(new T.SphereGeometry(.61, 48, 24, 0, Math.PI * 2, 0, Math.PI * .515), hairSurface, head, [0, .075, -.025], [1, 1, .94]);
      for (const side of [-1, 1]) {
        oval(head, hairSurface, [side * .51, .14, -.13], [.105, .265, .28]);
        oval(head, hairLight, [side * .535, .12, -.045], [.046, .18, .12]);
      }
      const sweep = oval(head, hairLight, [-.12, .433, .275], [.43, .17, .225]);
      sweep.rotation.z = -.17;
      const part = oval(head, hairSurface, [.28, .421, .245], [.24, .175, .21]);
      part.rotation.z = .23;
      tube(head, hairSurface, [[-.46, .375, .30], [-.20, .49, .416], [.09, .515, .35], [.23, .48, .29]], .012);
      tube(head, hairLight, [[-.37, .48, .22], [-.13, .59, .22], [.13, .56, .17]], .011);

      /* 臺旁一只陶杯呼應研究室喝茶的日常，屬於安靜的場景道具。 */
      const cup = new T.Group();
      cup.position.set(-1.16, .025, .26);
      scene.add(cup);
      shape(new T.CylinderGeometry(.19, .15, .30, 40, 1, true), material(0xa86144, { side: T.DoubleSide }), cup, [0, .15, 0]);
      shape(new T.CylinderGeometry(.155, .155, .012, 40), material(0x5c4b33), cup, [0, .25, 0]);
      const lip = shape(new T.TorusGeometry(.19, .018, 10, 48), material(0xbc7756), cup, [0, .30, 0]);
      lip.rotation.x = Math.PI / 2;
      shape(new T.TorusGeometry(.112, .025, 10, 36), material(0xa86144), cup, [-.23, .17, 0]);

      const active = () => !destroyed && !unavailable && visible && intersecting && !document.hidden;

      /* 敘事頁共用單一角色時，所有表情與手勢使用同一條動作軌。
         保存上一個姿態的偏移量，切頁或連續點擊會從當前姿態平滑接續。 */
      const restPose = () => ({
        headX: 0, headZ: 0,
        leftLift: 0, rightLift: 0,
        leftElbow: 0, rightElbow: 0,
        leftForward: 0, rightForward: 0,
        leftWrist: 0, rightWrist: 0,
      });
      const appliedPose = restPose();
      const poseKeys = Object.keys(appliedPose);
      const durations = { wave: 1.65, nod: 1.35, celebrate: 1.8, think: 1.65, idle: .28 };
      let motion = null;

      function completeMotion(action, status) {
        if (!action || action.status !== "playing") return;
        action.status = status;
        action.resolve({ name: action.name, status });
      }

      function poseAt(name, progress, gentle) {
        const result = restPose();
        const edge = Math.max(0, Math.min(1, progress / .22, (1 - progress) / .22));
        const blend = edge * edge * (3 - 2 * edge);
        const strength = gentle ? .23 : 1;
        if (name === "wave") {
          result.leftLift = -1.97 * blend * strength;
          result.leftElbow = -.26 * blend * strength;
          result.leftForward = -.16 * blend * strength;
          result.leftWrist = gentle ? 0 : Math.sin(progress * Math.PI * 8) * .27 * blend;
          result.headZ = .035 * blend * strength;
        } else if (name === "nod") {
          /* 兩次輕點頭回應閱讀節點，減少動態時縮成一次小幅點頭。 */
          const count = gentle ? 1 : 2;
          result.headX = .21 * Math.pow(Math.sin(progress * Math.PI * count), 2) * strength;
        } else if (name === "celebrate") {
          /* 開心張開雙臂並輕擺手腕，腳和身體維持穩定。 */
          result.leftLift = -1.25 * blend * strength;
          result.rightLift = 1.25 * blend * strength;
          result.leftElbow = -.18 * blend * strength;
          result.rightElbow = .18 * blend * strength;
          result.leftForward = result.rightForward = -.15 * blend * strength;
          result.leftWrist = gentle ? 0 : Math.sin(progress * Math.PI * 6) * .14 * blend;
          result.rightWrist = -result.leftWrist;
          result.headX = -.045 * blend * strength;
        } else if (name === "think") {
          result.headX = -.15 * blend * strength;
          result.headZ = .07 * blend * strength;
        }
        return result;
      }

      function pose(name = "idle") {
        if (destroyed || unavailable) return emptyAction(name);
        if (!Object.prototype.hasOwnProperty.call(durations, name)) return emptyAction(name, "ignored");
        completeMotion(motion, "cancelled");
        let resolve;
        const finished = new Promise((done) => { resolve = done; });
        const action = {
          name, start: elapsed,
          duration: reduced ? Math.min(durations[name], .5) : durations[name],
          gentle: reduced, from: { ...appliedPose }, status: "playing", resolve,
        };
        motion = action;
        if (typeof options.onAction === "function" && name !== "idle") options.onAction(name);
        requestPaint();
        return {
          cancel() {
            if (motion !== action || action.status !== "playing") return;
            completeMotion(action, "cancelled");
            /* 取消同樣帶有短暫回復，手臂不會突然跳回身側。 */
            motion = null;
            pose("idle");
          },
          finished,
          get status() { return action.status; },
        };
      }

      function stop() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        lastTime = 0;
      }

      function requestPaint() {
        if (active() && !frame) frame = requestAnimationFrame(tick);
      }

      function tick(now) {
        frame = 0;
        if (!active()) { lastTime = 0; return; }
        const dt = lastTime ? Math.min((now - lastTime) / 1000, .08) : 1 / 60;
        lastTime = now;
        elapsed += dt;
        const lerp = 1 - Math.exp(-dt * 9);
        yaw += (targetYaw - yaw) * lerp;
        figure.rotation.y = yaw;

        /* 眨眼只在可見且允許動態時發生，眼鏡與眉毛保持穩定。 */
        const phase = elapsed % 5.8;
        const blink = !reduced && phase > 5.52 ? 1 - Math.sin((phase - 5.52) / .28 * Math.PI) * .92 : 1;
        for (const eye of eyes.children) eye.scale.y = Math.max(.08, blink);

        let targetPose = restPose();
        if (motion) {
          const progress = Math.min(1, (elapsed - motion.start) / motion.duration);
          targetPose = poseAt(motion.name, progress, motion.gentle);
          const entering = Math.min(1, progress / .16);
          const smooth = entering * entering * (3 - 2 * entering);
          for (const key of poseKeys) targetPose[key] = motion.from[key] * (1 - smooth) + targetPose[key] * smooth;
          if (progress >= 1) {
            completeMotion(motion, "finished");
            motion = null;
          }
        }
        for (const key of poseKeys) appliedPose[key] += (targetPose[key] - appliedPose[key]) * lerp;
        head.rotation.y += ((reduced ? 0 : gazeX * .12) - head.rotation.y) * lerp;
        head.rotation.x += ((reduced ? 0 : gazeY * .075) + appliedPose.headX - head.rotation.x) * lerp;
        head.rotation.z += (appliedPose.headZ - head.rotation.z) * lerp;
        arms[0].shoulder.rotation.z = -.12 + appliedPose.leftLift;
        arms[1].shoulder.rotation.z = .12 + appliedPose.rightLift;
        arms[0].elbow.rotation.z = appliedPose.leftElbow;
        arms[1].elbow.rotation.z = appliedPose.rightElbow;
        arms[0].elbow.rotation.x = -.09 + appliedPose.leftForward;
        arms[1].elbow.rotation.x = -.09 + appliedPose.rightForward;
        hands[0].rotation.z = appliedPose.leftWrist;
        hands[1].rotation.z = appliedPose.rightWrist;

        /* 閒置限制為每秒約三十次繪製，減少動態模式只在狀態改變時更新。 */
        const settling = Math.abs(yaw - targetYaw) > .001 || Math.abs(head.rotation.x) > .001 || Math.abs(head.rotation.y) > .001 || poseKeys.some((key) => Math.abs(appliedPose[key]) > .001);
        if (now - lastPaint >= 30 || reduced || motion) {
          renderer.render(scene, camera);
          lastPaint = now;
        }
        if (!reduced || motion || settling) requestPaint();
      }

      function resize() {
        if (destroyed) return;
        const rect = host.getBoundingClientRect();
        const width = Math.max(1, rect.width);
        const height = Math.max(1, rect.height || 440);
        const aspect = width / height;
        /* 直式畫布增加上下餘裕，橫式畫布仍讓人物佔滿主要高度。 */
        const halfHeight = aspect < .7 ? 2.2 : 2.06;
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        renderer.render(scene, camera);
        requestPaint();
      }

      function wave() {
        return pose("wave");
      }

      function turn(delta = Math.PI / 5) {
        targetYaw += Number.isFinite(delta) ? delta : Math.PI / 5;
        if (reduced) yaw = targetYaw;
        requestPaint();
      }

      function reset() {
        pose("idle");
        targetYaw = 0;
        gazeX = gazeY = 0;
        if (reduced) yaw = targetYaw;
        requestPaint();
      }

      const canvas = renderer.domElement;
      const region = host.closest("[data-teacher-region], .hero, .experience-hero") || host;
      listen(region, "pointermove", (event) => {
        if (event.pointerType === "touch" || reduced || dragging) return;
        const rect = region.getBoundingClientRect();
        gazeX = Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1));
        gazeY = Math.max(-1, Math.min(1, (event.clientY - rect.top) / rect.height * 2 - 1));
      }, { passive: true });
      listen(region, "pointerleave", () => { gazeX = gazeY = 0; });
      listen(canvas, "pointerdown", (event) => {
        if (event.button != null && event.button !== 0) return;
        dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: targetYaw, moved: false, horizontal: false, vertical: false };
      });
      listen(canvas, "pointermove", (event) => {
        if (!dragging || event.pointerId !== dragging.id) return;
        const dx = event.clientX - dragging.x;
        const dy = event.clientY - dragging.y;
        if (Math.hypot(dx, dy) > 6) dragging.moved = true;
        if (Math.abs(dy) > 7 && Math.abs(dy) > Math.abs(dx) * 1.2 && !dragging.horizontal) dragging.vertical = true;
        if (dragging.vertical) return;
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.12) dragging.horizontal = true;
        if (dragging.horizontal) {
          if (event.cancelable) event.preventDefault();
          if (!canvas.hasPointerCapture(event.pointerId)) canvas.setPointerCapture(event.pointerId);
          canvas.style.cursor = "grabbing";
          targetYaw = dragging.yaw + dx * .012;
          if (reduced) yaw = targetYaw;
          requestPaint();
        }
      }, { passive: false });
      const release = (event) => {
        if (!dragging || event.pointerId !== dragging.id) return;
        const tap = event.type === "pointerup" && !dragging.moved && !dragging.vertical;
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        dragging = null;
        canvas.style.cursor = "grab";
        if (tap) wave();
      };
      listen(canvas, "pointerup", release);
      listen(canvas, "pointercancel", release);
      listen(canvas, "lostpointercapture", () => { dragging = null; canvas.style.cursor = "grab"; });

      function setReducedMotion(value) {
        reduced = !!value;
        if (reduced) gazeX = gazeY = 0;
        if (motion) pose("idle");
        stop();
        requestPaint();
      }
      const mediaChange = (event) => setReducedMotion(event.matches);
      if (media.addEventListener) listen(media, "change", mediaChange);
      else {
        media.addListener(mediaChange);
        cleanups.push(() => media.removeListener(mediaChange));
      }
      listen(document, "visibilitychange", () => document.hidden ? stop() : requestPaint());
      listen(canvas, "webglcontextlost", (event) => {
        event.preventDefault();
        unavailable = true;
        completeMotion(motion, "cancelled");
        motion = null;
        stop();
        fail(new Error("3D 畫面已暫停，仍可閱讀照片與故事"));
      });

      const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
      if (resizeObserver) { resizeObserver.observe(host); cleanups.push(() => resizeObserver.disconnect()); }
      else listen(window, "resize", resize, { passive: true });
      if (typeof IntersectionObserver !== "undefined") {
        const observer = new IntersectionObserver((entries) => {
          intersecting = entries[0].isIntersecting;
          intersecting ? requestPaint() : stop();
        }, { rootMargin: "80px", threshold: 0 });
        observer.observe(host);
        cleanups.push(() => observer.disconnect());
      }

      function destroy() {
        if (destroyed) return;
        completeMotion(motion, "cancelled");
        motion = null;
        destroyed = true;
        stop();
        cleanups.forEach((cleanup) => cleanup());
        geometries.forEach((geometry) => geometry.dispose());
        materials.forEach((surface) => surface.dispose());
        textures.forEach((texture) => texture.dispose());
        renderer.dispose();
        canvas.remove();
        host.dataset.teacherState = "stopped";
      }

      host.dataset.teacherState = "ready";
      resize();
      if (typeof options.onReady === "function") options.onReady();
      return {
        wave, pose, turn, reset, destroy, setReducedMotion,
        setVisible(value) { visible = !!value; visible ? requestPaint() : stop(); },
      };
    } catch (error) {
      if (frame) cancelAnimationFrame(frame);
      cleanups.forEach((cleanup) => cleanup());
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((surface) => surface.dispose());
      textures.forEach((texture) => texture.dispose());
      if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
      fail(error);
      return emptyController();
    }
  }

  return { mount };
})();
