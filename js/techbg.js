/* 簡報每一頁的背景：數位內容會碰到的各種科技，畫成會跟著游標／手指反應的場景。
   constellation：AI 神經網路，節點標著 AR、VR、AI、HCI、Web、Arduino…
   circuit：Arduino 電路板，電流沿著走線跑、LED 依序亮
   browser：Web 瀏覽器視窗與程式碼
   cursor：HCI 眼動追蹤，熱點與凝視路徑跟著游標
   scan：AI 讀文件，掃描線跟著游標上下
   grid3d：VR 透視網格與旋轉的線框立方體
   viewfinder：AR 鏡頭，辨識框追著游標
   pixels：8-bit 像素，游標經過會亮
   audio：音訊頻譜，游標靠近的頻段變高 */
window.TechBG = (() => {
  const RISO = { pink: "#ff48b0", blue: "#0078bf", yellow: "#ffe800", teal: "#00838a", orange: "#ff6c2f", purple: "#765ba7", green: "#00a95c", ink: "#1c1a22", paper: "#fbfaf6" };
  const ACCENTS = {
    "#ff48b0": [RISO.yellow, RISO.blue], "#0078bf": [RISO.yellow, RISO.pink], "#ffe800": [RISO.pink, RISO.blue],
    "#00838a": [RISO.yellow, RISO.pink], "#ff6c2f": [RISO.blue, RISO.yellow], "#765ba7": [RISO.yellow, RISO.pink],
    "#1c1a22": [RISO.yellow, RISO.pink], "#fbfaf6": [RISO.pink, RISO.blue], "#2a1f45": [RISO.pink, RISO.yellow],
    "#00a95c": [RISO.yellow, RISO.pink],
  };
  const active = new Map();
  const pointer = { x: .62, y: .45, has: false, clicks: [] };
  const MONO = '"IBM Plex Mono", ui-monospace, monospace';

  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX / innerWidth;
    pointer.y = e.clientY / innerHeight;
    pointer.has = true;
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    pointer.clicks.push({ x: e.clientX / innerWidth, y: e.clientY / innerHeight, t: performance.now() });
    if (pointer.clicks.length > 6) pointer.clicks.shift();
  }, { passive: true });

  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const rand = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };
  const lerp = (a, b, t) => a + (b - a) * t;

  /* 沒有游標（手機沒在摸）時，讓「虛擬游標」自己慢慢繞 */
  function ptr(st, now) {
    const t = (now - st.t0) / 1000;
    const tx = pointer.has ? pointer.x : .5 + Math.cos(t * .35) * .3;
    const ty = pointer.has ? pointer.y : .5 + Math.sin(t * .5) * .25;
    st.px = lerp(st.px ?? tx, tx, .12);
    st.py = lerp(st.py ?? ty, ty, .12);
    return { x: st.px * st.w, y: st.py * st.h, t };
  }

  function tag(st, text) {
    const { ctx, dpr } = st;
    ctx.font = `500 ${11 * dpr}px ${MONO}`;
    ctx.fillStyle = rgba(st.fg, .55);
    ctx.textBaseline = "top";
    ctx.fillText(text, 18 * dpr, 70 * dpr);
  }

  function rings(st, now, color) {
    const { ctx, dpr } = st;
    for (const c of pointer.clicks) {
      const age = (now - c.t) / 900;
      if (age < 0 || age > 1) continue;
      ctx.strokeStyle = rgba(color, .6 * (1 - age));
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(c.x * st.w, c.y * st.h, (20 + age * 160) * dpr, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const THEMES = {
    /* ---------- AI 神經網路：科技地圖 ---------- */
    constellation: {
      init(st) {
        const r = rand(7);
        const labels = ["AI", "AR", "VR", "HCI", "Web", "Arduino", "IoT", "3D", "UX", "LLM", "Data", "Sensor"];
        const nodes = [];
        for (let i = 0; i < 34; i++) {
          nodes.push({ bx: r(), by: r(), ph: r() * 6.28, sp: .3 + r() * .5, label: labels[i] || null });
        }
        return { nodes };
      },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const pts = st.data.nodes.map((n) => {
          let x = (n.bx + Math.sin(p.t * n.sp + n.ph) * .015) * w;
          let y = (n.by + Math.cos(p.t * n.sp * .8 + n.ph) * .015) * h;
          const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
          const R = 180 * dpr;
          if (d < R) { const k = (1 - d / R) * .25; x += dx * k; y += dy * k; }
          return { x, y, n, d: Math.hypot(p.x - x, p.y - y) };
        });
        const max = 190 * dpr;
        ctx.lineWidth = 1.2 * dpr;
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (d > max) continue;
            const near = Math.min(pts[i].d, pts[j].d) < 160 * dpr;
            ctx.strokeStyle = near ? rgba(a1, .7 * (1 - d / max)) : rgba(st.fg, .22 * (1 - d / max));
            ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
          }
        }
        const nearest = [...pts].sort((a, b) => a.d - b.d).slice(0, 3);
        ctx.strokeStyle = rgba(a2, .8);
        ctx.setLineDash([4 * dpr, 4 * dpr]);
        for (const q of nearest) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        ctx.setLineDash([]);
        for (const q of pts) {
          const hot = q.d < 120 * dpr;
          const s = (q.n.label ? 5 : 3) * dpr * (hot ? 1.6 : 1);
          ctx.fillStyle = hot ? a1 : rgba(st.fg, q.n.label ? .75 : .4);
          if (q.n.label) ctx.fillRect(q.x - s, q.y - s, s * 2, s * 2);
          else { ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, Math.PI * 2); ctx.fill(); }
          if (q.n.label) {
            ctx.font = `${hot ? 600 : 500} ${12 * dpr}px ${MONO}`;
            ctx.fillStyle = hot ? st.fg : rgba(st.fg, .6);
            ctx.textBaseline = "middle";
            ctx.fillText(q.n.label, q.x + 10 * dpr, q.y);
          }
        }
        rings(st, now, a1);
        tag(st, "AI ・ neural graph ・ 點一下送出訊號");
      },
    },

    /* ---------- Arduino 電路板 ---------- */
    circuit: {
      init(st) {
        const r = rand(13);
        const cell = 36 * st.dpr;
        const cols = Math.ceil(st.w / cell), rows = Math.ceil(st.h / cell);
        const traces = [];
        for (let i = 0; i < 16; i++) {
          let cx = Math.floor(r() * cols), cy = Math.floor(r() * rows);
          const pts = [[cx * cell, cy * cell]];
          let dir = Math.floor(r() * 4);
          for (let k = 0; k < 4 + Math.floor(r() * 3); k++) {
            const len = 2 + Math.floor(r() * 5);
            const d = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1]][dir];
            cx += d[0] * len; cy += d[1] * len;
            pts.push([cx * cell, cy * cell]);
            dir = (dir + (r() > .5 ? 1 : 3)) % 4;
            if (r() > .7) dir = 4 + Math.floor(r() * 2);
          }
          let L = 0; const seg = [];
          for (let k = 1; k < pts.length; k++) { const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); seg.push(l); L += l; }
          traces.push({ pts, seg, L, off: r(), sp: .08 + r() * .12, label: ["5V", "GND", "D13", "A0", "D7", "SCL"][i] || null });
        }
        const chip = { x: st.w - 190 * st.dpr, y: st.h - 200 * st.dpr, w: 150 * st.dpr, h: 64 * st.dpr };
        return { traces, chip };
      },
      at(tr, f) {
        let d = f * tr.L;
        for (let k = 0; k < tr.seg.length; k++) {
          if (d <= tr.seg[k]) { const a = tr.pts[k], b = tr.pts[k + 1], t = d / tr.seg[k]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
          d -= tr.seg[k];
        }
        return tr.pts[tr.pts.length - 1];
      },
      draw(st, now) {
        const { ctx, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        for (const tr of st.data.traces) {
          const near = tr.pts.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 130 * dpr);
          ctx.strokeStyle = near ? rgba(a1, .85) : rgba(st.fg, .13);
          ctx.lineWidth = (near ? 3 : 1.5) * dpr;
          ctx.lineJoin = "round";
          ctx.beginPath();
          tr.pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.stroke();
          for (const [x, y] of [tr.pts[0], tr.pts[tr.pts.length - 1]]) {
            ctx.fillStyle = st.bg; ctx.strokeStyle = near ? a1 : rgba(st.fg, .35);
            ctx.beginPath(); ctx.arc(x, y, 5 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          const speed = near ? tr.sp * 4 : tr.sp;
          const [ex, ey] = THEMES.circuit.at(tr, (p.t * speed + tr.off) % 1);
          ctx.fillStyle = near ? a2 : rgba(st.fg, .6);
          ctx.beginPath(); ctx.arc(ex, ey, (near ? 4 : 2.5) * dpr, 0, Math.PI * 2); ctx.fill();
          if (tr.label) {
            ctx.font = `500 ${10 * dpr}px ${MONO}`; ctx.fillStyle = rgba(st.fg, .5); ctx.textBaseline = "bottom";
            ctx.fillText(tr.label, tr.pts[0][0] + 8 * dpr, tr.pts[0][1] - 6 * dpr);
          }
        }
        const c = st.data.chip;
        ctx.fillStyle = rgba(RISO.ink, .85);
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeStyle = rgba(st.fg, .35); ctx.lineWidth = 2 * dpr;
        for (let i = 0; i < 9; i++) {
          const x = c.x + 10 * dpr + i * (c.w - 20 * dpr) / 8;
          ctx.beginPath(); ctx.moveTo(x, c.y); ctx.lineTo(x, c.y - 10 * dpr); ctx.moveTo(x, c.y + c.h); ctx.lineTo(x, c.y + c.h + 10 * dpr); ctx.stroke();
        }
        ctx.font = `500 ${11 * dpr}px ${MONO}`; ctx.fillStyle = RISO.paper; ctx.textBaseline = "middle";
        ctx.fillText("ATmega328P", c.x + 14 * dpr, c.y + c.h / 2);
        for (let i = 0; i < 6; i++) {
          const x = c.x + i * 24 * dpr + 12 * dpr, y = c.y - 44 * dpr;
          const lit = Math.floor(p.t * 4) % 6 === i || Math.hypot(x - p.x, y - p.y) < 60 * dpr;
          ctx.fillStyle = lit ? a1 : rgba(st.fg, .2);
          ctx.beginPath(); ctx.arc(x, y, 6 * dpr, 0, Math.PI * 2); ctx.fill();
        }
        rings(st, now, a1);
        tag(st, "Arduino ・ digitalWrite(13, HIGH)");
      },
    },

    /* ---------- Web 瀏覽器視窗 ---------- */
    browser: {
      init(st) {
        const r = rand(21);
        const urls = ["localhost:813", "dct.nccu.edu.tw", "yunyuhu.github.io/yihsiu-wrapped"];
        const spots = [[.66, .12, .3, .3], [.04, .62, .32, .28], [.72, .56, .24, .32]];
        return {
          wins: spots.map(([x, y, ww, hh], i) => ({
            x, y, ww, hh, url: urls[i], depth: .6 + i * .35,
            lines: Array.from({ length: 9 }, () => [Math.floor(r() * 4), .2 + r() * .6, Math.floor(r() * 3)]),
          })),
        };
      },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const dark = st.fg === RISO.paper;
        for (const win of st.data.wins) {
          const ox = (st.px - .5) * -30 * dpr * win.depth, oy = (st.py - .5) * -20 * dpr * win.depth;
          const x = win.x * w + ox, y = win.y * h + oy, ww = win.ww * w, hh = win.hh * h;
          const hot = p.x > x && p.x < x + ww && p.y > y && p.y < y + hh;
          ctx.fillStyle = dark ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.35)";
          ctx.strokeStyle = hot ? a1 : rgba(st.fg, .3);
          ctx.lineWidth = (hot ? 2.5 : 1.5) * dpr;
          ctx.beginPath(); ctx.roundRect(x, y, ww, hh, 10 * dpr); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x, y + 26 * dpr); ctx.lineTo(x + ww, y + 26 * dpr); ctx.stroke();
          [RISO.pink, RISO.yellow, RISO.teal].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + (14 + i * 14) * dpr, y + 13 * dpr, 4 * dpr, 0, Math.PI * 2); ctx.fill(); });
          ctx.font = `500 ${10 * dpr}px ${MONO}`; ctx.fillStyle = rgba(st.fg, .6); ctx.textBaseline = "middle";
          ctx.fillText(win.url, x + 64 * dpr, y + 13 * dpr);
          win.lines.forEach(([ind, len, col], i) => {
            const ly = y + (40 + i * 16) * dpr;
            if (ly > y + hh - 10 * dpr) return;
            ctx.fillStyle = [rgba(a1, .8), rgba(a2, .7), rgba(st.fg, .35)][col];
            ctx.fillRect(x + (14 + ind * 14) * dpr, ly, (ww - 40 * dpr) * len, 6 * dpr);
          });
          if (hot && Math.floor(p.t * 2) % 2) { ctx.fillStyle = st.fg; ctx.fillRect(x + 14 * dpr, y + hh - 20 * dpr, 2 * dpr, 12 * dpr); }
        }
        rings(st, now, a1);
        tag(st, "Web ・ <html lang=\"zh-Hant\">");
      },
    },

    /* ---------- HCI 眼動追蹤 ---------- */
    cursor: {
      init(st) {
        const r = rand(5);
        return { trail: [], fix: [], still: 0, targets: Array.from({ length: 6 }, () => ({ x: .1 + r() * .8, y: .15 + r() * .7, s: 14 + r() * 26 })) };
      },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const d = st.data;
        const last = d.trail[d.trail.length - 1];
        const moved = !last || Math.hypot(last.x - p.x, last.y - p.y) > 2 * dpr;
        d.trail.push({ x: p.x, y: p.y });
        if (d.trail.length > 60) d.trail.shift();
        d.still = moved ? 0 : d.still + 1;
        if (d.still === 18) { d.fix.push({ x: p.x, y: p.y }); if (d.fix.length > 7) d.fix.shift(); }
        for (const t of d.targets) {
          const x = t.x * w, y = t.y * h, s = t.s * dpr;
          const hot = Math.hypot(x - p.x, y - p.y) < s + 10 * dpr;
          ctx.strokeStyle = hot ? a2 : rgba(st.fg, .25); ctx.lineWidth = 2 * dpr;
          ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.stroke();
          if (hot) { ctx.fillStyle = rgba(a2, .3); ctx.fill(); }
        }
        d.trail.forEach((q, i) => {
          const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 50 * dpr);
          g.addColorStop(0, rgba(a1, .05 + i / d.trail.length * .08));
          g.addColorStop(1, rgba(a1, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, 50 * dpr, 0, Math.PI * 2); ctx.fill();
        });
        ctx.strokeStyle = rgba(st.fg, .55); ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath(); d.fix.forEach((f, i) => (i ? ctx.lineTo(f.x, f.y) : ctx.moveTo(f.x, f.y))); ctx.stroke();
        d.fix.forEach((f, i) => {
          ctx.fillStyle = rgba(a2, .85); ctx.beginPath(); ctx.arc(f.x, f.y, 12 * dpr, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = RISO.ink; ctx.font = `600 ${11 * dpr}px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(String(i + 1), f.x, f.y); ctx.textAlign = "left";
        });
        tag(st, `HCI ・ eye tracking ・ fixation ${d.fix.length}`);
      },
    },

    /* ---------- AI 讀文件（掃描） ---------- */
    scan: {
      init(st) {
        const r = rand(3);
        const lines = [];
        for (const col of [.05, .7]) {
          for (let i = 0; i < 30; i++) lines.push({ x: col, y: .08 + i * .03, len: .12 + r() * .12 });
        }
        return { lines };
      },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1] = st.acc;
        const sy = p.y;
        for (const l of st.data.lines) {
          const x = l.x * w, y = l.y * h, len = l.len * w;
          const hit = Math.abs(y - sy) < 26 * dpr;
          ctx.fillStyle = hit ? rgba(a1, .85) : rgba(st.fg, .14);
          ctx.fillRect(x, y, len, 5 * dpr);
          if (hit) { ctx.strokeStyle = rgba(a1, .9); ctx.lineWidth = 1.5 * dpr; ctx.strokeRect(x - 4 * dpr, y - 5 * dpr, len + 8 * dpr, 15 * dpr); }
        }
        ctx.fillStyle = rgba(a1, .12); ctx.fillRect(0, sy - 26 * dpr, w, 52 * dpr);
        ctx.fillStyle = a1; ctx.fillRect(0, sy, w, 2 * dpr);
        ctx.font = `500 ${10 * dpr}px ${MONO}`; ctx.fillStyle = rgba(st.fg, .7); ctx.textBaseline = "bottom";
        ctx.fillText(`text ${(0.9 + (Math.sin(p.t) + 1) * .045).toFixed(2)}`, w - 110 * dpr, sy - 6 * dpr);
        tag(st, "AI ・ reading 80 pages / week");
      },
    },

    /* ---------- VR 透視網格 ---------- */
    grid3d: {
      init() { return {}; },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const hz = h * (.6 + (st.py - .5) * .12);
        const vx = w * (.5 + (st.px - .5) * .4);
        ctx.strokeStyle = rgba(st.fg, .25); ctx.lineWidth = 1.2 * dpr;
        for (let i = -16; i <= 16; i++) { ctx.beginPath(); ctx.moveTo(vx + i * w * .09, h); ctx.lineTo(vx, hz); ctx.stroke(); }
        const off = (p.t * .25) % 1;
        for (let k = 0; k < 14; k++) {
          const f = Math.pow((k + off) / 14, 2.2);
          const y = hz + (h - hz) * f;
          ctx.strokeStyle = rgba(st.fg, .08 + f * .3);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        ctx.strokeStyle = rgba(a1, .7); ctx.beginPath(); ctx.moveTo(0, hz); ctx.lineTo(w, hz); ctx.stroke();
        const S = 70 * dpr, cx = w * .8, cy = h * .26;
        const ay = p.t * .6 + (st.px - .5) * 2, ax = .5 + (st.py - .5) * 1.5;
        const V = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
        const P = V.map(([x, y, z]) => {
          let X = x * Math.cos(ay) - z * Math.sin(ay); let Z = x * Math.sin(ay) + z * Math.cos(ay);
          const Y = y * Math.cos(ax) - Z * Math.sin(ax); Z = y * Math.sin(ax) + Z * Math.cos(ax);
          const k = 3 / (4 + Z);
          return [cx + X * S * k, cy + Y * S * k];
        });
        ctx.strokeStyle = a2; ctx.lineWidth = 2 * dpr;
        V.forEach((a, i) => V.forEach((b, j) => {
          if (j <= i) return;
          if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) !== 2) return;
          ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); ctx.stroke();
        }));
        rings(st, now, a1);
        tag(st, "VR ・ 6DoF ・ 移動游標換視角");
      },
    },

    /* ---------- AR 鏡頭與辨識框 ---------- */
    viewfinder: {
      init() { return { boxes: [{ lag: .08, s: [150, 110], label: "回憶 99%" }, { lag: .04, s: [90, 90], label: "老師 98%" }, { lag: .02, s: [200, 70], label: "813 ・ 研究室" }], pos: [] }; },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const m = 22 * dpr, L = 36 * dpr;
        ctx.strokeStyle = rgba(st.fg, .7); ctx.lineWidth = 3 * dpr;
        [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]].forEach(([x, y, sx, sy]) => {
          ctx.beginPath(); ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y); ctx.stroke();
        });
        ctx.strokeStyle = rgba(st.fg, .1); ctx.lineWidth = 1 * dpr;
        for (const f of [1 / 3, 2 / 3]) { ctx.beginPath(); ctx.moveTo(w * f, 0); ctx.lineTo(w * f, h); ctx.moveTo(0, h * f); ctx.lineTo(w, h * f); ctx.stroke(); }
        st.data.boxes.forEach((b, i) => {
          const pos = st.data.pos[i] || (st.data.pos[i] = { x: p.x, y: p.y });
          const tx = p.x + [-60, 70, -20][i] * dpr, ty = p.y + [-50, 40, 80][i] * dpr;
          pos.x = lerp(pos.x, tx, b.lag); pos.y = lerp(pos.y, ty, b.lag);
          const bw = b.s[0] * dpr, bh = b.s[1] * dpr;
          ctx.strokeStyle = i === 1 ? a2 : a1; ctx.lineWidth = 2 * dpr;
          ctx.strokeRect(pos.x - bw / 2, pos.y - bh / 2, bw, bh);
          ctx.fillStyle = i === 1 ? a2 : a1;
          ctx.font = `600 ${11 * dpr}px ${MONO}`;
          const tw = ctx.measureText(b.label).width + 10 * dpr;
          ctx.fillRect(pos.x - bw / 2, pos.y - bh / 2 - 18 * dpr, tw, 18 * dpr);
          ctx.fillStyle = RISO.ink; ctx.textBaseline = "middle";
          ctx.fillText(b.label, pos.x - bw / 2 + 5 * dpr, pos.y - bh / 2 - 9 * dpr);
        });
        ctx.strokeStyle = rgba(st.fg, .8); ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath(); ctx.moveTo(p.x - 12 * dpr, p.y); ctx.lineTo(p.x + 12 * dpr, p.y); ctx.moveTo(p.x, p.y - 12 * dpr); ctx.lineTo(p.x, p.y + 12 * dpr); ctx.stroke();
        if (Math.floor(p.t * 1.5) % 2) { ctx.fillStyle = "#ff3b30"; ctx.beginPath(); ctx.arc(w - 90 * dpr, 84 * dpr, 6 * dpr, 0, Math.PI * 2); ctx.fill(); }
        ctx.font = `500 ${11 * dpr}px ${MONO}`; ctx.fillStyle = rgba(st.fg, .7); ctx.textBaseline = "middle";
        const sec = Math.floor(p.t);
        ctx.fillText(`REC ${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`, w - 78 * dpr, 84 * dpr);
        tag(st, "AR ・ object detection");
      },
    },

    /* ---------- 8-bit 像素 ---------- */
    pixels: {
      init(st) {
        const c = 22 * st.dpr;
        const cols = Math.ceil(st.w / c), rows = Math.ceil(st.h / c);
        return { c, cols, rows, e: new Float32Array(cols * rows) };
      },
      draw(st, now) {
        const { ctx, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const d = st.data;
        const pc = Math.floor(p.x / d.c), pr = Math.floor(p.y / d.c);
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
          const cx = pc + x, cy = pr + y;
          if (cx < 0 || cy < 0 || cx >= d.cols || cy >= d.rows) continue;
          const k = 1 - Math.hypot(x, y) / 4.3;
          if (k > 0) d.e[cy * d.cols + cx] = Math.max(d.e[cy * d.cols + cx], k);
        }
        if (Math.random() < .3) d.e[Math.floor(Math.random() * d.e.length)] = .8;
        for (let i = 0; i < d.e.length; i++) {
          const v = d.e[i];
          if (v < .03) continue;
          ctx.fillStyle = rgba((i % 7) ? a1 : a2, v * .75);
          ctx.fillRect((i % d.cols) * d.c + 1, Math.floor(i / d.cols) * d.c + 1, d.c - 2, d.c - 2);
          d.e[i] = v * .93;
        }
        const trophy = ["0111110", "1111111", "0111110", "0011100", "0001000", "0011100", "0111110"];
        const s = 6 * dpr, tx = st.w - 90 * dpr, ty = st.h - 160 * dpr;
        trophy.forEach((row, y) => [...row].forEach((v, x) => { if (v === "1") { ctx.fillStyle = a2; ctx.fillRect(tx + x * s, ty + y * s, s - 1, s - 1); } }));
        tag(st, "8-BIT ・ ACHIEVEMENT UNLOCKED");
      },
    },

    /* ---------- 音訊頻譜 ---------- */
    audio: {
      init() { return {}; },
      draw(st, now) {
        const { ctx, w, h, dpr } = st;
        const p = ptr(st, now);
        const [a1, a2] = st.acc;
        const n = 56, bw = w / n;
        const kick = pointer.clicks.length ? Math.max(0, 1 - (now - pointer.clicks[pointer.clicks.length - 1].t) / 500) : 0;
        for (let i = 0; i < n; i++) {
          const x = i * bw;
          const near = Math.max(0, 1 - Math.abs(x + bw / 2 - p.x) / (w * .2));
          const v = (.25 + .2 * Math.sin(p.t * 3 + i * .5) + .15 * Math.sin(p.t * 7.3 + i * 1.7)) * (1 + near * 1.6 + kick * 1.5);
          const bh = Math.max(4 * dpr, v * h * .22);
          ctx.fillStyle = near > .5 ? a1 : rgba(st.fg, .35);
          ctx.fillRect(x + 2 * dpr, h - bh, bw - 4 * dpr, bh);
        }
        const cx = w * .84, cy = h * .3, R = 70 * dpr;
        ctx.strokeStyle = a2; ctx.lineWidth = 3 * dpr;
        for (let i = 0; i < 48; i++) {
          const a = (i / 48) * Math.PI * 2;
          const len = (8 + 18 * (.5 + .5 * Math.sin(p.t * 4 + i * .9))) * dpr * (1 + kick);
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len)); ctx.stroke();
        }
        ctx.strokeStyle = rgba(st.fg, .3); ctx.lineWidth = 1.5 * dpr; ctx.beginPath();
        for (let x = 0; x <= w; x += 6 * dpr) { const y = h * .5 + Math.sin(x / (40 * dpr) + p.t * 2) * 18 * dpr * (1 + kick); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
        tag(st, "AUDIO ・ FFT ・ 點一下打拍子");
      },
    },
  };

  function size(st) {
    const r = st.card.getBoundingClientRect();
    st.dpr = Math.min(devicePixelRatio || 1, 1.5);
    st.w = Math.max(1, Math.round(r.width * st.dpr));
    st.h = Math.max(1, Math.round(r.height * st.dpr));
    st.canvas.width = st.w;
    st.canvas.height = st.h;
  }

  function frame(st, now) {
    st.ctx.clearRect(0, 0, st.w, st.h);
    THEMES[st.theme].draw(st, now);
  }

  function mount(card, theme, { fg, bg, still } = {}) {
    if (!THEMES[theme]) return;
    const canvas = document.createElement("canvas");
    canvas.className = "techbg";
    canvas.setAttribute("aria-hidden", "true");
    card.prepend(canvas);
    const st = { card, canvas, ctx: canvas.getContext("2d"), theme, fg: fg || RISO.ink, bg: bg || RISO.paper, acc: ACCENTS[bg] || [RISO.pink, RISO.blue], t0: performance.now(), raf: 0, still };
    size(st);
    st.data = THEMES[theme].init(st);
    const loop = (now) => {
      if (!card.isConnected) { unmount(card); return; }
      if (!document.hidden) frame(st, now);
      st.raf = requestAnimationFrame(loop);
    };
    if (still) frame(st, st.t0 + 3000);
    else st.raf = requestAnimationFrame(loop);
    st.ro = new ResizeObserver(() => { size(st); st.data = THEMES[theme].init(st); if (still) frame(st, st.t0 + 3000); });
    st.ro.observe(card);
    active.set(card, st);
  }

  function unmount(card) {
    const st = active.get(card);
    if (!st) return;
    cancelAnimationFrame(st.raf);
    st.ro.disconnect();
    active.delete(card);
  }

  function unmountAll() { [...active.keys()].forEach(unmount); }

  return { mount, unmount, unmountAll };
})();
