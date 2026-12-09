/* 老師公仔的模型（給「813 的一天」等需要把老師放進自己場景的地方用）。
   造型與 teacher.js 的收藏公仔一致：灰白短髮、黑方框眼鏡、深藍毛衣、淺色襯衫領、卡其褲。
   差別是腿和手都有關節，可以走路、跳、揮手。只用 three.js r128 的基本幾何，不載入外部檔案。 */
window.TeacherFigure = (() => {
  "use strict";

  function build(T) {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    function material(color, extra = {}) {
      const m = new T.MeshStandardMaterial({ color, roughness: .78, metalness: 0, ...extra });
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
    const oval = (parent, surface, position, scale) => shape(new T.SphereGeometry(1, 28, 18), surface, parent, position, scale);
    function capsule(parent, surface, length, radius, position = [0, 0, 0]) {
      const group = new T.Group();
      group.position.set(...position);
      parent.add(group);
      shape(new T.CylinderGeometry(radius, radius, length, 24), surface, group, [0, -length / 2, 0]);
      oval(group, surface, [0, 0, 0], [radius, radius, radius]);
      oval(group, surface, [0, -length, 0], [radius, radius, radius]);
      return group;
    }
    function tube(parent, surface, points, radius = .02, closed = false) {
      const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), closed, "centripetal");
      return shape(new T.TubeGeometry(curve, Math.max(24, points.length * 8), radius, 7, closed), surface, parent);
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
      tube(parent, surface, outline.getPoints(7).map((p) => [p.x + x, p.y + .015, .559]), .023, true);
    }
    function woolTexture() {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#999999";
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = "#b5b5b5";
      ctx.lineWidth = 1.2;
      for (let y = 0; y < 68; y += 8) for (let x = -4; x < 68; x += 8) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 5); ctx.lineTo(x + 6, y); ctx.stroke();
      }
      const texture = new T.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.repeat.set(6, 4);
      textures.add(texture);
      return texture;
    }

    const skin = material(0xe9b999, { roughness: .68 });
    const skinInner = material(0xcf957e);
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

    const root = new T.Group();       // 站在地上的位置（移動、轉向用這個）
    const body = new T.Group();       // 跳、壓扁用這個
    root.add(body);

    // 腿：從髖關節往下，鞋子跟著腿一起擺
    const legs = [];
    for (const x of [-.22, .22]) {
      const hip = new T.Group();
      hip.position.set(x, 1.08, -.015);
      body.add(hip);
      capsule(hip, trousers, .75, .175);
      oval(hip, trousers, [0, -.60, .015], [.177, .25, .18]);
      oval(hip, sole, [0, -.975, .07], [.208, .09, .315]);
      oval(hip, shoeSurface, [0, -.91, .08], [.20, .145, .30]);
      legs.push(hip);
    }

    const torso = new T.Group();
    body.add(torso);
    const profile = [[0, 0], [.31, 0], [.40, .05], [.435, .18], [.445, .43], [.425, .75], [.37, .98], [.26, 1.08], [.17, 1.105], [0, 1.105]];
    const sweater = shape(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 48), knit, torso, [0, 1.02, 0], [1, 1, .79]);
    sweater.rotation.y = .08;
    shape(new T.CylinderGeometry(.405, .399, .095, 48), knitTrim, torso, [0, 1.10, 0], [1, 1, .79]);
    capsule(torso, skin, .13, .16, [0, 2.23, 0]);
    const neckRim = shape(new T.TorusGeometry(.20, .035, 10, 40), knitTrim, torso, [0, 2.095, .015], [1, .79, 1]);
    neckRim.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const collarShape = new T.Shape();
      collarShape.moveTo(0, 0);
      collarShape.lineTo(side * .18, -.035);
      collarShape.lineTo(side * .105, -.17);
      collarShape.closePath();
      const collar = shape(new T.ExtrudeGeometry(collarShape, { depth: .016, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .012, bevelThickness: .01 }), shirt, torso, [side * .012, 2.11, .18]);
      collar.rotation.x = -.20;
    }

    const arms = [];
    for (const side of [-1, 1]) {
      const shoulder = new T.Group();
      shoulder.position.set(side * .43, 1.96, -.015);
      shoulder.rotation.z = side * .12;
      torso.add(shoulder);
      capsule(shoulder, knit, .47, .145);
      const elbow = new T.Group();
      elbow.position.set(0, -.47, 0);
      elbow.rotation.x = -.09;
      shoulder.add(elbow);
      capsule(elbow, knit, .34, .128);
      shape(new T.CylinderGeometry(.129, .129, .09, 24), knitTrim, elbow, [0, -.345, 0]);
      const hand = new T.Group();
      hand.position.set(0, -.46, .018);
      elbow.add(hand);
      oval(hand, skin, [0, 0, 0], [.125, .16, .095]);
      oval(hand, skin, [side * .092, .015, .065], [.048, .08, .052]);
      arms.push({ shoulder, elbow, hand, side });
    }

    const head = new T.Group();
    head.position.set(0, 2.65, .005);
    torso.add(head);
    oval(head, skin, [0, -.025, 0], [.585, .635, .535]);
    for (const side of [-1, 1]) {
      oval(head, skin, [side * .58, -.045, -.025], [.12, .18, .11]);
      oval(head, skinInner, [side * .655, -.04, .011], [.021, .10, .055]);
    }
    oval(head, skin, [0, -.078, .528], [.091, .112, .103]);
    const eyes = [];
    for (const side of [-1, 1]) {
      const eye = new T.Group();
      eye.position.set(side * .225, .008, .503);
      head.add(eye);
      oval(eye, eyeWhite, [0, 0, .007], [.085, .051, .037]);
      oval(eye, eyeDark, [0, -.002, .037], [.036, .040, .019]);
      oval(eye, eyeWhite, [-.009, .012, .054], [.010, .010, .006]);
      eyes.push(eye);
      tube(head, hairSurface, [[side * .10, .207, .46], [side * .22, .223, .48], [side * .35, .194, .425]], .021);
      roundedFrame(head, frameSurface, side * .243);
      tube(head, frameSurface, [[side * .455, .06, .55], [side * .57, .055, .26], [side * .585, .015, .035]], .018);
    }
    tube(head, frameSurface, [[-.035, .065, .563], [0, .084, .58], [.035, .065, .563]], .020);
    tube(head, material(0x9d6251), [[-.12, -.27, .463], [0, -.312, .48], [.12, -.27, .463]], .014);
    const cheek = material(0xd99b86, { transparent: true, opacity: .28, roughness: .95 });
    for (const side of [-1, 1]) oval(head, cheek, [side * .385, -.185, .39], [.095, .047, .02]);
    shape(new T.SphereGeometry(.61, 40, 20, 0, Math.PI * 2, 0, Math.PI * .515), hairSurface, head, [0, .075, -.025], [1, 1, .94]);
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

    /* 動作：走路擺腿擺手、待機呼吸、眨眼。由外部每一格呼叫 update(t, dt, speed) */
    let blinkAt = 2;
    function update(t, dt, speed = 0, air = false) {
      const k = Math.min(1, speed / 2.2);
      const swing = Math.sin(t * 11) * .75 * k;
      if (air) {
        legs[0].rotation.x = -.5; legs[1].rotation.x = .3;
        arms[0].shoulder.rotation.x = -2.4; arms[1].shoulder.rotation.x = -2.4;
      } else {
        legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
        if (!arms.waving) {
          arms[0].shoulder.rotation.x = -swing * .8;
          arms[1].shoulder.rotation.x = swing * .8;
        }
      }
      body.position.y = air ? body.position.y : Math.abs(Math.sin(t * 11)) * .09 * k + Math.sin(t * 2.2) * .012 * (1 - k);
      head.rotation.z = Math.sin(t * 1.7) * .03 * (1 - k);
      if (t > blinkAt) {
        const p = (t - blinkAt) / .14;
        const s = p < 1 ? Math.max(.08, Math.abs(1 - p * 2)) : 1;
        for (const e of eyes) e.scale.y = s;
        if (p >= 1) blinkAt = t + 2.2 + Math.random() * 3;
      }
    }

    function dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((x) => x.dispose());
    }

    return { root, body, torso, head, eyes, arms, legs, update, dispose, height: 3.3 };
  }

  return { build };
})();
