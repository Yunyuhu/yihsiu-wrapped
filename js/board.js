/* 佈告欄：留言、照片、年表、數字釘在軟木板上。
   點卡片打開全文；卡片可以拖著換位置（滑鼠直接拖，手機長按再拖），位置記在這台裝置上。 */
window.Board = (() => {
  const TYPES = [
    ["all", "全部"], ["message", "留言"], ["photo", "照片"], ["event", "年表"], ["stat", "數字"],
  ];
  const NOTE_COLORS = ["var(--note-yellow)", "var(--note-pink)", "var(--note-blue)", "var(--note-green)"];
  const PIN_COLORS = ["var(--pink)", "var(--blue)", "var(--teal)", "var(--orange)", "var(--purple)"];
  const EVT_COLORS = { 教學: "var(--blue)", 研究: "var(--teal)", 指導: "var(--purple)", 行政: "var(--ink)", 獲獎: "var(--pink)", 出版: "var(--orange)", 演講: "var(--orange)", 生活: "var(--yellow)" };
  const LAYOUT_KEY = "yixiu-board-layout";

  let D = null;
  let items = [];
  const filter = { type: "all", tag: null, year: "" };
  let built = false;
  let layout = loadLayout();

  const $ = (id) => document.getElementById(id);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  };

  /* 固定的亂數：同一張卡每次的顏色、角度都一樣 */
  function seeded(n) {
    const x = Math.sin(n * 9301 + 49297) * 233280;
    return x - Math.floor(x);
  }

  function loadLayout() {
    try { return JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}"); } catch { return {}; }
  }
  function saveLayout() {
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* 無痕模式就不記 */ }
    $("tidy").hidden = Object.keys(layout).length === 0;
  }

  function collect() {
    const list = [];
    for (const m of D.messages) list.push({ type: "message", key: `m${m.id}`, year: Number(m.at.slice(0, 4)), tags: m.tags, data: m });
    for (const p of D.photos) list.push({ type: "photo", key: `p${p.id}`, year: p.year, tags: [], data: p });
    for (const e of D.events) list.push({ type: "event", key: `e${e.id}`, year: e.year, tags: [], data: e });
    for (const s of D.board_stats) list.push({ type: "stat", key: `s${s.label}`, year: null, tags: [], data: s });
    // 依固定亂數洗牌，像真的佈告欄一樣混著釘
    list.forEach((it, i) => { it.order = seeded(i + 7); });
    list.sort((a, b) => a.order - b.order);
    if (D.topics && D.topics.length) list.splice(2, 0, { type: "network", key: "net", year: null, tags: [], data: null });
    return list;
  }

  /* 每張卡最下面的「點開」提示，讓人知道可以點 */
  const more = (text) => h("span", { class: "pin-more" }, text, h("span", { class: "arrow", "aria-hidden": "true" }, "›"));

  function pinFor(it, i) {
    const tilt = ((seeded(i + 3) - .5) * 3).toFixed(2);
    const pinColor = PIN_COLORS[Math.floor(seeded(i + 11) * PIN_COLORS.length)];
    const pos = layout[it.key] || [0, 0];
    const style = `--tilt:${tilt}deg;--pin:${pinColor};--dx:${pos[0]}px;--dy:${pos[1]}px`;
    const base = { type: "button", style, "data-key": it.key };
    const d = it.data;
    if (it.type === "message") {
      const note = NOTE_COLORS[Math.floor(seeded(i + 5) * NOTE_COLORS.length)];
      return h("button", { ...base, class: "pin pin-note", style: `${style};--note:${note}`, "aria-label": `${d.name} 的留言，點開讀全文` },
        h("p", { class: "q" }, d.quote || d.body.slice(0, 60)),
        h("span", { class: "pin-foot" },
          h("span", { class: "pin-who" }, h("b", {}, d.name), d.subtitle ? h("span", {}, d.subtitle) : null),
          more(`全文 ${d.chars} 字`)));
    }
    if (it.type === "photo") {
      const img = h("img", { class: "ph", loading: "lazy", width: d.w, height: d.h, alt: d.caption, style: `aspect-ratio:${d.w} / ${d.h}`, draggable: "false" });
      img.dataset.photo = d.id;
      return h("button", { ...base, class: `pin pin-photo${d.h > d.w * 1.05 ? " portrait" : ""}`, "aria-label": `照片：${d.caption}，點開看大圖` },
        img,
        h("span", { class: "pin-foot" },
          h("span", { class: "pin-cap" }, h("span", { class: "cap" }, d.caption), h("span", { class: "date" }, d.date_label)),
          more("大圖")));
    }
    if (it.type === "event") {
      return h("button", { ...base, class: "pin pin-event", style: `${style};--evt:${EVT_COLORS[d.category] || "var(--blue)"}` },
        h("span", { class: "cat" }, `${d.category}・${d.date_text || d.year}`),
        h("span", { class: "yr" }, d.year),
        h("span", { class: "t" }, d.title),
        d.detail ? h("span", { class: "d" }, d.detail) : null,
        d.source_url ? more("來源") : null);
    }
    if (it.type === "stat") {
      return h("button", { ...base, class: "pin pin-stat" },
        h("b", {}, d.value), h("span", {}, d.label));
    }
    return h("button", { ...base, class: "pin pin-net" },
      h("span", { class: "net-t" }, "論文議題網"),
      h("span", { class: "net-d" }, `老師指導的 ${D.stats.theses_floor} 篇以上碩士論文，都在研究什麼？`),
      miniNetwork(),
      more("打開議題網"));
  }

  /* ---------- 照片延遲載入 ---------- */
  let io = null;
  function observeImages(root) {
    const imgs = root.querySelectorAll("img[data-photo]");
    const load = (img) => {
      const p = D.photos.find((x) => String(x.id) === img.dataset.photo);
      if (p) Yixiu.setImage(img, p);
      img.removeAttribute("data-photo");
    };
    if (!("IntersectionObserver" in window)) { imgs.forEach(load); return; }
    io = io || new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); load(e.target); }
    }, { rootMargin: "400px" });
    imgs.forEach((img) => io.observe(img));
  }

  function filtered() {
    return items.filter((it) => {
      if (filter.type !== "all" && it.type !== filter.type && !(filter.type === "stat" && it.type === "network")) return false;
      if (filter.tag && !it.tags.includes(filter.tag)) return false;
      if (filter.year && String(it.year) !== filter.year) return false;
      return true;
    });
  }

  const TIPS = {
    wall: "拖曳空白處移動整面牆，滾輪或兩指縮放。點卡片打開全文，卡片也能拖著換位置；左下角可以貼便利貼和貼圖。",
    timeline: "依年代排列的年表和照片，左右滑動看不同年份；點卡片看詳細。留言請到「牆面」或「清單」看。",
    list: "點卡片打開全文。卡片也可以拖著換位置，手機請先長按再拖。",
  };

  function render() {
    const shown = filtered();
    $("pins").hidden = view !== "list";
    $("wall").hidden = view !== "wall";
    $("timeline").hidden = view !== "timeline";
    $("board-tip").textContent = TIPS[view];
    $("board-empty").hidden = shown.length > 0;
    if (view === "list") {
      const pins = $("pins");
      pins.replaceChildren(...shown.map((it) => pinFor(it, items.indexOf(it))));
      observeImages(pins);
    } else if (view === "wall") {
      renderWall(shown);
    } else {
      renderTimeline(shown);
    }
  }

  /* ---------- 看法：牆面／時間軸／清單 ---------- */
  const VIEWS = [["wall", "牆面"], ["timeline", "時間軸"], ["list", "清單"]];
  let view = (() => { try { return localStorage.getItem("yixiu-board-view"); } catch { return null; } })()
    || (matchMedia("(max-width: 720px)").matches ? "timeline" : "wall");
  function renderViews() {
    $("view-chips").replaceChildren(...VIEWS.map(([k, label]) => {
      const b = h("button", { class: "seg-btn", type: "button", "aria-pressed": String(view === k) }, label);
      b.addEventListener("click", () => {
        view = k;
        try { localStorage.setItem("yixiu-board-view", k); } catch { /* 不記也沒關係 */ }
        renderViews();
        render();
      });
      return b;
    }));
  }

  /* ---------- 牆面：可以平移、縮放的一整面軟木板 ---------- */
  const wall = { s: .8, x: 0, y: 0, w: 0, h: 0, inited: false, placing: null };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function applyWall() {
    $("wall-world").style.transform = `translate(${wall.x}px, ${wall.y}px) scale(${wall.s})`;
    $("wall-zoom").textContent = `${Math.round(wall.s * 100)}%`;
  }
  function zoomAt(ns, cx, cy, base) {
    const r = $("wall").getBoundingClientRect();
    const b = base || { s: wall.s, ox: wall.x, oy: wall.y };
    const px = cx - r.left;
    const py = cy - r.top;
    const wx = (px - b.ox) / b.s;
    const wy = (py - b.oy) / b.s;
    wall.s = clamp(ns, .2, 1.6);
    wall.x = px - wx * wall.s;
    wall.y = py - wy * wall.s;
    applyWall();
  }
  function fitWall(all) {
    const r = $("wall").getBoundingClientRect();
    if (all) {
      wall.s = clamp(Math.min(r.width / wall.w, r.height / wall.h), .2, 1);
      wall.x = (r.width - wall.w * wall.s) / 2;
      wall.y = (r.height - wall.h * wall.s) / 2;
    } else {
      // 一開始：差不多看得到三欄，從中間上方開始
      wall.s = clamp(r.width / (340 * 3.2), .45, .95);
      wall.x = (r.width - wall.w * wall.s) / 2;
      wall.y = 12;
    }
    applyWall();
  }

  function renderWall(shown) {
    const world = $("wall-world");
    const COLW = 300;
    const GAP = 40;
    const cols = clamp(Math.ceil(Math.sqrt(shown.length * 1.4)), 3, 10);
    world.replaceChildren();
    const els = shown.map((it) => {
      const el = pinFor(it, items.indexOf(it));
      el.classList.add("wall-pin");
      const portrait = it.type === "photo" && it.data.h > it.data.w * 1.05;
      el.style.width = `${portrait ? COLW * .7 : COLW}px`;
      world.append(el);
      return el;
    });
    // 牆的外圍只留一點邊，下方多留一條給工具列
    const M = 28, MB = 72;
    const colH = Array(cols).fill(M);
    for (const el of els) {
      const c = colH.indexOf(Math.min(...colH));
      el.style.left = `${M + c * (COLW + GAP) + (COLW - el.offsetWidth) / 2}px`;
      el.style.top = `${colH[c]}px`;
      colH[c] += el.offsetHeight + GAP;
    }
    wall.w = M * 2 + cols * (COLW + GAP) - GAP;
    wall.h = Math.max(...colH) - GAP + MB;
    world.style.width = `${wall.w}px`;
    world.style.height = `${wall.h}px`;
    renderGuest();
    observeImages(world);
    if (!wall.inited) { wall.inited = true; fitWall(false); } else applyWall();
  }

  function bindWall() {
    const el = $("wall");
    const pts = new Map();
    let pan = null;
    let pinch = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".pin, .guest, .wall-tools, .guest-panel") || wall.placing) return;
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) pan = { x: e.clientX, y: e.clientY, ox: wall.x, oy: wall.y };
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: wall.s, ox: wall.x, oy: wall.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
        pan = null;
      }
      el.classList.add("panning");
    });
    el.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const [a, b] = [...pts.values()];
        zoomAt(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, pinch.cx, pinch.cy, pinch);
      } else if (pan) {
        wall.x = pan.ox + e.clientX - pan.x;
        wall.y = pan.oy + e.clientY - pan.y;
        applyWall();
      }
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (!pts.size) { pan = null; el.classList.remove("panning"); }
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(wall.s * Math.exp(-e.deltaY * .01), e.clientX, e.clientY);
      else { wall.x -= e.deltaX; wall.y -= e.deltaY; applyWall(); }
    }, { passive: false });
    el.addEventListener("click", (e) => {
      if (wall.placing && !e.target.closest(".wall-tools, .guest-panel")) placeGuest(e);
    });
    $("wall-in").addEventListener("click", () => { const r = el.getBoundingClientRect(); zoomAt(wall.s * 1.25, r.left + r.width / 2, r.top + r.height / 2); });
    $("wall-out").addEventListener("click", () => { const r = el.getBoundingClientRect(); zoomAt(wall.s / 1.25, r.left + r.width / 2, r.top + r.height / 2); });
    $("wall-fit").addEventListener("click", () => fitWall(true));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && wall.placing) stopPlacing(); });
  }

  /* ---------- 留言與貼圖：大家留下的足跡 ---------- */
  const GB_LOCAL = "yixiu-guest-local";
  const GB_KEYS = "yixiu-guest-keys";
  const NOTE_COLORS_G = ["#fff3a6", "#ffd3e8", "#cfe6f5", "#d4efd9", "#ffffff"];
  const STICKERS = {
    s813: { label: "813", svg: '<circle cx="50" cy="50" r="42" fill="#ff48b0"/><text x="50" y="60" text-anchor="middle" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="30" fill="#1c1a22">813</text>' },
    s321: { label: "321", svg: '<rect x="10" y="18" width="80" height="64" rx="10" fill="#ffe800"/><text x="50" y="62" text-anchor="middle" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="32" fill="#1c1a22">321</text>' },
    thanks: { label: "謝謝老師", svg: '<rect x="4" y="28" width="92" height="44" rx="22" fill="#0078bf"/><text x="50" y="57" text-anchor="middle" font-family="Noto Sans TC, sans-serif" font-weight="900" font-size="17" fill="#fbfaf6">謝謝老師</text>' },
    retire: { label: "退休快樂", svg: '<polygon points="50,4 61,30 90,22 74,46 96,62 66,66 66,96 50,74 34,96 34,66 4,62 26,46 10,22 39,30" fill="#ff6c2f"/><text x="50" y="56" text-anchor="middle" font-family="Noto Sans TC, sans-serif" font-weight="900" font-size="13" fill="#1c1a22">退休快樂</text>' },
    heart: { label: "愛心", svg: '<path d="M50 86 C14 62 6 40 18 26 C30 12 46 18 50 30 C54 18 70 12 82 26 C94 40 86 62 50 86Z" fill="#ff48b0"/>' },
    star: { label: "星星", svg: '<polygon points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38" fill="#ffe800"/>' },
    cap: { label: "畢業帽", svg: '<polygon points="50,20 96,40 50,60 4,40" fill="#1c1a22"/><path d="M26 50 v18 q24 14 48 0 v-18 l-24 10z" fill="#1c1a22"/><path d="M90 42 v26" stroke="#ffe800" stroke-width="4"/><circle cx="90" cy="72" r="5" fill="#ffe800"/>' },
    tea: { label: "一杯茶", svg: '<path d="M22 40 h48 v26 q0 18 -24 18 q-24 0 -24 -18z" fill="#fbfaf6" stroke="#1c1a22" stroke-width="4"/><path d="M70 46 q16 0 14 12 q-2 10 -14 8" fill="none" stroke="#1c1a22" stroke-width="4"/><path d="M36 30 q-6 -8 0 -16 M50 30 q-6 -8 0 -16" stroke="#00838a" stroke-width="4" fill="none" stroke-linecap="round"/>' },
  };
  let guest = [];
  let sentThisVisit = 0;
  let remoteOK = false;
  let editing = null;
  let noteColor = NOTE_COLORS_G[0];
  const gbUrl = () => (D.links && D.links.guestbook) || "";
  const shared = () => !!gbUrl() && remoteOK;
  const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? d; } catch { return d; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式存不了 */ } };
  const myKeys = () => readJSON(GB_KEYS, {});
  const localList = () => readJSON(GB_LOCAL, []);

  /* 每一筆都有一把只有貼的人知道的鑰匙，存在這台裝置；拿著鑰匙才能修改或刪除 */
  function newKey() {
    const a = new Uint8Array(18);
    crypto.getRandomValues(a);
    return btoa(String.fromCharCode(...a)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]));
  }

  async function api(body) {
    const r = await fetch(gbUrl(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "沒有成功");
    return j;
  }

  function statusIdle() {
    $("gb-status").textContent = shared() ? "大家貼的都會同步顯示；維護者會檢查內容"
      : gbUrl() ? "共享暫時連不上：你貼的東西先存在這台裝置" : "共享還沒開啟：你貼的東西目前只存在這台裝置";
  }

  async function loadGuest() {
    remoteOK = false;
    if (gbUrl()) {
      try {
        const r = await fetch(`${gbUrl()}?action=list`, { cache: "no-store" });
        const j = await r.json();
        if (!j.ok) throw new Error("list");
        guest = Array.isArray(j.items) ? j.items : [];
        remoteOK = true;
      } catch {
        guest = localList();
      }
    } else {
      guest = localList();
    }
    statusIdle();
    if (view === "wall") renderGuest();
  }

  async function addGuest(item) {
    if (shared()) {
      const key = newKey();
      const j = await api({ action: "add", item: { ...item, key } });
      writeJSON(GB_KEYS, { ...myKeys(), [j.item.id]: key });
      return j.item;
    }
    const it = { ...item, id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` };
    writeJSON(GB_LOCAL, [...localList(), it]);
    writeJSON(GB_KEYS, { ...myKeys(), [it.id]: "local" });
    return it;
  }
  async function updateGuest(id, patch) {
    if (shared() && !String(id).startsWith("local-")) return (await api({ action: "update", id, key: myKeys()[id], item: patch })).item;
    const list = localList();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) throw new Error("找不到這一筆");
    list[i] = { ...list[i], ...patch };
    writeJSON(GB_LOCAL, list);
    return list[i];
  }
  async function deleteGuest(id) {
    if (shared() && !String(id).startsWith("local-")) await api({ action: "delete", id, key: myKeys()[id] });
    else writeJSON(GB_LOCAL, localList().filter((x) => x.id !== id));
    const k = myKeys();
    delete k[id];
    writeJSON(GB_KEYS, k);
  }

  function stickerSvg(id) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = (STICKERS[id] || STICKERS.star).svg;
    return svg;
  }

  const smallBtn = (label, fn) => {
    const b = h("button", { type: "button", class: "mine-btn" }, label);
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); fn(b); });
    return b;
  };

  function guestEl(g) {
    const mine = !!myKeys()[g.id];
    const when = g.ts ? new Date(g.ts) : null;
    const el = g.type === "sticker"
      ? h("div", { class: "guest guest-sticker", style: `left:${g.x}px;top:${g.y}px;--rot:${g.rot || 0}deg`, title: g.name ? `${g.name} 貼的` : "有人貼的" }, stickerSvg(g.sticker))
      : h("div", { class: "guest guest-note", style: `left:${g.x}px;top:${g.y}px;--rot:${g.rot || 0}deg;--note:${g.color || NOTE_COLORS_G[0]}` },
        h("p", {}, g.text),
        h("span", { class: "by" }, `— ${g.name || "匿名"}${when && !isNaN(when) ? `・${when.getMonth() + 1}/${when.getDate()}` : ""}`));
    el.dataset.id = g.id;
    if (mine) {
      el.classList.add("mine");
      el.setAttribute("tabindex", "0");
      const bar = h("div", { class: "mine-bar" }, h("span", { class: "mine-tag" }, "你貼的"));
      if (g.type === "note") bar.append(smallBtn("編輯", () => startEdit(g)));
      bar.append(smallBtn("移動", () => startPlacing({ move: g })));
      bar.append(smallBtn("刪除", async (b) => {
        if (!b.dataset.sure) {
          b.dataset.sure = "1";
          b.textContent = "確定刪除？";
          setTimeout(() => { b.dataset.sure = ""; b.textContent = "刪除"; }, 3000);
          return;
        }
        try {
          await deleteGuest(g.id);
          guest = guest.filter((x) => x.id !== g.id);
          el.remove();
          $("gb-status").textContent = "已刪除";
        } catch (err) {
          $("gb-status").textContent = `沒有刪除成功：${err.message}`;
        }
      }));
      el.append(bar);
    }
    return el;
  }

  function renderGuest() {
    const world = $("wall-world");
    world.querySelectorAll(".guest").forEach((n) => n.remove());
    for (const g of guest) world.append(guestEl(g));
  }

  function setColor(c) {
    noteColor = c;
    $("gb-colors").querySelectorAll(".gb-color").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.c === c)));
  }

  function openPanel(kind) {
    $("gb-panel").hidden = false;
    $("gb-note-form").hidden = kind !== "note";
    $("gb-stickers").hidden = kind !== "sticker";
    $("gb-submit").textContent = editing ? "儲存修改" : "選位置貼上";
    if (kind === "note") $("gb-text").focus();
  }
  function closePanel() { $("gb-panel").hidden = true; editing = null; }

  function startEdit(g) {
    editing = g;
    $("gb-text").value = g.text || "";
    $("gb-name").value = g.name || "";
    setColor(g.color || NOTE_COLORS_G[0]);
    openPanel("note");
  }

  function startPlacing(item) {
    if (!item.move && sentThisVisit >= 12) { $("gb-status").textContent = "這次已經貼很多了，謝謝你"; return; }
    wall.placing = item;
    $("gb-panel").hidden = true;
    $("wall").classList.add("placing");
    $("gb-status").textContent = item.move ? "點牆上新的位置（按 Esc 取消）" : "點牆上任一處貼上去（按 Esc 取消）";
  }
  function stopPlacing() {
    wall.placing = null;
    $("wall").classList.remove("placing");
    statusIdle();
  }

  async function placeGuest(e) {
    const r = $("wall").getBoundingClientRect();
    const p = wall.placing;
    const isSticker = p.move ? p.move.type === "sticker" : p.type === "sticker";
    const x = Math.round((e.clientX - r.left - wall.x) / wall.s - (isSticker ? 45 : 110));
    const y = Math.round((e.clientY - r.top - wall.y) / wall.s - 40);
    stopPlacing();
    if (p.move) {
      try {
        const saved = await updateGuest(p.move.id, { x, y });
        Object.assign(p.move, saved || { x, y });
        renderGuest();
        $("gb-status").textContent = "移好了";
      } catch (err) {
        $("gb-status").textContent = `沒有移成功：${err.message}`;
      }
      return;
    }
    const item = { ...p, x, y, rot: Math.round((Math.random() - .5) * 10), ts: new Date().toISOString() };
    const temp = guestEl(item);
    $("wall-world").append(temp);
    if (window.gsap) gsap.fromTo(temp, { scale: 1.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .35, ease: "back.out(2)" });
    $("gb-status").textContent = "貼上去中…";
    try {
      const saved = await addGuest(item);
      guest.push(saved);
      sentThisVisit++;
      temp.replaceWith(guestEl(saved));
      $("gb-status").textContent = shared() ? "貼好了，大家都看得到。之後可以在這台裝置上修改或刪除" : "貼好了（目前只存在這台裝置）";
    } catch (err) {
      temp.remove();
      $("gb-status").textContent = `沒有貼成功：${err.message}。請稍後再試。`;
    }
  }

  function bindGuest() {
    $("gb-add-note").addEventListener("click", () => { editing = null; $("gb-text").value = ""; openPanel("note"); });
    $("gb-add-sticker").addEventListener("click", () => { editing = null; openPanel("sticker"); });
    $("gb-cancel").addEventListener("click", closePanel);
    $("gb-cancel-2").addEventListener("click", closePanel);
    $("gb-colors").replaceChildren(...NOTE_COLORS_G.map((c, i) => {
      const b = h("button", { class: "gb-color", type: "button", style: `--c:${c}`, "aria-label": `便利貼顏色 ${i + 1}`, "aria-pressed": String(i === 0) });
      b.dataset.c = c;
      b.addEventListener("click", () => setColor(c));
      return b;
    }));
    $("gb-note-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = $("gb-text").value.trim();
      if (!text) { $("gb-text").focus(); return; }
      const name = $("gb-name").value.trim();
      if (editing) {
        const g = editing;
        closePanel();
        try {
          const saved = await updateGuest(g.id, { text, name, color: noteColor });
          Object.assign(g, saved || { text, name, color: noteColor });
          renderGuest();
          $("gb-status").textContent = "改好了";
        } catch (err) {
          $("gb-status").textContent = `沒有改成功：${err.message}`;
        }
        return;
      }
      startPlacing({ type: "note", text, name, color: noteColor });
      $("gb-text").value = "";
    });
    $("gb-stickers-list").replaceChildren(...Object.entries(STICKERS).map(([id, st]) => {
      const b = h("button", { class: "gb-sticker", type: "button", "aria-label": `貼上「${st.label}」` }, stickerSvg(id));
      b.addEventListener("click", () => startPlacing({ type: "sticker", sticker: id, name: $("gb-name").value.trim() }));
      return b;
    }));
  }

  /* ---------- 時間軸：依年代排列的年表與照片 ---------- */
  function renderTimeline(shown) {
    const el = $("timeline");
    const byYear = new Map();
    for (const it of shown) {
      if (it.type !== "event" && it.type !== "photo") continue;
      if (!it.year) continue;
      if (!byYear.has(it.year)) byYear.set(it.year, { events: [], photos: [] });
      byYear.get(it.year)[it.type === "event" ? "events" : "photos"].push(it);
    }
    const years = [...byYear.keys()].sort((a, b) => a - b);
    el.replaceChildren(...years.map((y) => {
      const g = byYear.get(y);
      g.events.sort((a, b) => String(a.data.date_text).localeCompare(String(b.data.date_text)));
      g.photos.sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)));
      return h("section", { class: "tl-year" },
        h("h2", { class: "tl-y" }, y, y < 2017 ? h("small", {}, "來政大之前") : null),
        h("div", { class: "tl-items" },
          ...g.events.map((it) => h("button", { class: "tl-card", type: "button", "data-key": it.key, style: `--evt:${EVT_COLORS[it.data.category] || "var(--blue)"}` },
            h("span", { class: "cat" }, `${it.data.category}・${it.data.date_text || y}`),
            h("span", { class: "t" }, it.data.title))),
          g.photos.length ? h("div", { class: "tl-photos" }, ...g.photos.map((it) => {
            const img = h("img", { alt: it.data.caption, width: it.data.w, height: it.data.h, loading: "lazy", style: `aspect-ratio:${it.data.w} / ${it.data.h}` });
            img.dataset.photo = it.data.id;
            return h("button", { class: "tl-photo", type: "button", "data-key": it.key, "aria-label": `照片：${it.data.caption}` }, img);
          })) : null));
    }));
    observeImages(el);
  }

  /* ---------- 篩選 ---------- */
  function renderTypes() {
    $("type-chips").replaceChildren(...TYPES.map(([k, label]) => {
      const b = h("button", { class: "seg-btn", type: "button", "aria-pressed": String(filter.type === k) }, label);
      b.addEventListener("click", () => {
        filter.type = k;
        if (k !== "all" && k !== "message") setTag(null);
        renderTypes();
        render();
      });
      return b;
    }));
  }

  function setTag(tag) {
    filter.tag = tag;
    $("tag-current").textContent = tag ? `：${tag}` : "";
    $("tag-toggle").classList.toggle("on", !!tag);
  }

  function renderTagPanel() {
    const counts = {};
    for (const m of D.messages) for (const t of m.tags) counts[t] = (counts[t] || 0) + 1;
    const tags = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const panel = $("tag-panel");
    const pick = (tag) => {
      setTag(tag);
      if (tag && filter.type !== "all" && filter.type !== "message") { filter.type = "message"; renderTypes(); }
      togglePanel(false);
      renderTagPanel();
      render();
    };
    const all = h("button", { class: "tag-opt", type: "button", "aria-pressed": String(!filter.tag) }, "全部主題");
    all.addEventListener("click", () => pick(null));
    panel.replaceChildren(
      h("p", { class: "tag-help" }, "依留言內容分的主題"),
      h("div", { class: "tag-list" }, all, ...tags.map(([t, n]) => {
        const b = h("button", { class: "tag-opt", type: "button", "aria-pressed": String(filter.tag === t) }, t, h("span", { class: "n" }, n));
        b.addEventListener("click", () => pick(t));
        return b;
      })));
  }

  function togglePanel(force) {
    const open = force ?? $("tag-panel").hidden;
    $("tag-panel").hidden = !open;
    $("tag-toggle").setAttribute("aria-expanded", String(open));
  }

  function renderYears() {
    const sel = $("year-select");
    const years = [...new Set(items.map((it) => it.year).filter(Boolean))].sort();
    sel.replaceChildren(h("option", { value: "" }, "全部"), ...years.map((y) => h("option", { value: String(y) }, y)));
    sel.value = filter.year;
    sel.addEventListener("change", () => { filter.year = sel.value; render(); });
  }

  /* 最上面的邀請橫幅：還想對老師說什麼 */
  function renderInvite() {
    const L = D.links || {};
    const el = $("board-invite");
    const acts = [
      L.form ? h("a", { class: "btn btn-ink btn-small", href: L.form, target: "_blank", rel: "noopener" }, "寫一則留言") : null,
      L.photos ? h("a", { class: "btn btn-paper btn-small", href: L.photos, target: "_blank", rel: "noopener" }, "上傳照片") : null,
    ].filter(Boolean);
    if (!acts.length) { el.hidden = true; return; }
    el.replaceChildren(h("div", { class: "invite-inner" },
      h("div", { class: "invite-text" },
        h("p", { class: "invite-q" }, "還想對老師說些什麼？"),
        h("p", { class: "invite-d" }, L.photo_rule ? `留言和照片都還在收，整理後會更新到牆上。${L.photo_rule}` : "留言和照片都還在收，整理後會更新到牆上。")),
      h("div", { class: "invite-acts" }, acts)));
    el.hidden = false;
  }

  /* 頁尾：滿版的一條，製作與來源收在「展開」裡 */
  function renderFoot() {
    const F = D.copy.facts;
    const S = D.stats;
    const M = D.music && D.music.credit;
    const [y, m, d] = D.generated_at.slice(0, 10).split("-").map(Number);
    const link = (label, url) => h("a", { href: url, target: "_blank", rel: "noopener" }, label);
    const col = (label, ...lines) => h("div", { class: "foot-col" },
      h("h2", { class: "foot-label" }, label), ...lines.filter(Boolean).map((l) => h("p", {}, l)));
    const more = h("div", { class: "foot-more", id: "foot-more", hidden: "" },
      col("製作", "數位內容碩士學程的學生們", `留言 ${S.people} 則・照片 ${S.photos} 張`, `資料整理到 ${y} 年 ${m} 月 ${d} 日`),
      col("資料來源", ...F.sources.map(([label, url]) => link(label, url))),
      M ? col("音樂", M.titles.map((t) => `〈${t}〉`).join(""), h("span", {}, `${M.author}（`, link(M.source, M.source_url), "）"), link(`授權：${M.license}`, M.license_url)) : null);
    const toggle = h("button", { class: "foot-btn", type: "button", "aria-expanded": "false", "aria-controls": "foot-more" }, "製作與來源", h("span", { class: "caret", "aria-hidden": "true" }));
    toggle.addEventListener("click", () => {
      const open = more.hidden;
      more.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) more.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    const top = h("button", { class: "foot-btn", type: "button" }, "回到最上面");
    top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    $("board-foot").replaceChildren(
      h("div", { class: "foot-bar" },
        h("p", { class: "foot-thanks" }, "謝謝您，宜秀老師"),
        h("p", { class: "foot-meta" }, `DCT 學生們・留言 ${S.people} 則・照片 ${S.photos} 張`),
        h("div", { class: "foot-acts" }, toggle, top)),
      more);
  }

  /* ---------- 拖拉 ---------- */
  let drag = null;
  let suppressClick = false;

  let dragBound = false;
  function bindDrag(root) {
    root.addEventListener("pointerdown", (e) => {
      const pin = e.target.closest(".pin");
      if (!pin || e.button > 0 || wall.placing) return;
      const key = pin.dataset.key;
      const [ox, oy] = layout[key] || [0, 0];
      drag = { pin, key, x0: e.clientX, y0: e.clientY, ox, oy, active: false, touch: e.pointerType !== "mouse", timer: null, id: e.pointerId, scale: root.id === "wall-world" ? wall.s : 1 };
      if (drag.touch) {
        // 手機：長按 0.35 秒才開始拖，不然就是一般捲動
        drag.timer = setTimeout(() => { if (drag) startDrag(); }, 350);
      }
      if (root.id === "wall-world") e.stopPropagation();
    });
    // 手機拖動中不要讓頁面跟著捲
    root.addEventListener("touchmove", (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
    root.addEventListener("contextmenu", (e) => { if (drag) e.preventDefault(); });
    if (dragBound) return;
    dragBound = true;
    window.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (!drag.active) {
        if (drag.touch) { if (Math.hypot(dx, dy) > 8) cancelDrag(); return; }
        if (Math.hypot(dx, dy) < 6) return;
        startDrag();
      }
      drag.pin.style.setProperty("--dx", `${drag.ox + dx / drag.scale}px`);
      drag.pin.style.setProperty("--dy", `${drag.oy + dy / drag.scale}px`);
    });
    const end = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      clearTimeout(drag.timer);
      if (drag.active) {
        const nx = parseFloat(drag.pin.style.getPropertyValue("--dx")) || 0;
        const ny = parseFloat(drag.pin.style.getPropertyValue("--dy")) || 0;
        layout[drag.key] = [Math.round(nx), Math.round(ny)];
        saveLayout();
        drag.pin.classList.remove("dragging");
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 0);
      }
      drag = null;
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", () => cancelDrag());
  }

  function startDrag() {
    drag.active = true;
    drag.pin.classList.add("dragging");
    if (navigator.vibrate) navigator.vibrate(10);
  }
  function cancelDrag() {
    if (!drag) return;
    clearTimeout(drag.timer);
    drag.pin.classList.remove("dragging");
    drag = null;
  }

  function tidy() {
    layout = {};
    saveLayout();
    for (const pin of document.querySelectorAll("#pins .pin, #wall-world .pin")) {
      pin.style.setProperty("--dx", "0px");
      pin.style.setProperty("--dy", "0px");
    }
  }

  /* ---------- 詳細內容 ---------- */
  function openModal(content, wide = false) {
    const dlg = $("modal");
    dlg.classList.toggle("modal-net", wide);
    $("modal-body").replaceChildren(...content);
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }

  function highlight(body, quote) {
    const p = h("p", { class: "letter" });
    const i = quote ? body.indexOf(quote) : -1;
    if (i < 0) { p.textContent = body; return p; }
    p.append(body.slice(0, i), h("mark", {}, quote), body.slice(i + quote.length));
    return p;
  }

  function open(key) {
    const it = items.find((x) => x.key === key);
    if (!it) return;
    const d = it.data;
    if (it.type === "message") {
      openModal([
        h("h2", {}, `${d.name} 寫給老師`),
        h("p", { class: "meta" }, [d.subtitle, d.cohort ? `數位碩第 ${d.cohort} 屆` : null, `${d.chars} 字`].filter(Boolean).join("・")),
        highlight(d.body, d.quote),
        d.tags.length ? h("div", { class: "tags" }, d.tags.map((t) => h("span", {}, t))) : null,
      ]);
    } else if (it.type === "photo") {
      const img = h("img", { alt: d.caption, width: d.w, height: d.h });
      Yixiu.setImage(img, d);
      openModal([h("h2", {}, d.caption), h("p", { class: "meta" }, d.date_label), img]);
    } else if (it.type === "event") {
      openModal([
        h("h2", {}, d.title),
        h("p", { class: "meta" }, [d.year, d.date_text, d.category, d.confidence === "待確認" ? "待確認" : null].filter(Boolean).join("・")),
        d.detail ? h("p", {}, d.detail) : null,
        d.source_url ? h("a", { class: "src", href: d.source_url, target: "_blank", rel: "noopener" }, `來源：${d.source_url}`) : null,
      ]);
    } else if (it.type === "stat") {
      openModal([h("h2", {}, `${d.value} ${d.label}`), d.note ? h("p", {}, d.note) : null]);
    } else if (it.type === "network") {
      openNetwork();
    }
  }

  /* ---------- 論文議題網：議題排成一圈，弧線代表兩個議題出現在同一篇論文 ---------- */
  const SVGNS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs = {}) => { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };

  function radialLayout(size, pad) {
    const topics = D.topics;
    const c = size / 2;
    const R = c - pad;
    return topics.map((t, i) => {
      const a = -Math.PI / 2 + (i / topics.length) * Math.PI * 2;
      return { t, a, x: c + Math.cos(a) * R, y: c + Math.sin(a) * R, c };
    });
  }
  function arcPath(p, q, c) {
    // 控制點往圓心拉，弧線就會彎進圓裡
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    const k = .18;
    return `M${p.x},${p.y} Q${c + (mx - c) * k},${c + (my - c) * k} ${q.x},${q.y}`;
  }

  /* 佈告欄上那張預覽卡的小圖 */
  function miniNetwork() {
    const svg = sv("svg", { viewBox: "0 0 240 240", "aria-hidden": "true" });
    const pos = radialLayout(240, 28);
    const at = Object.fromEntries(pos.map((p) => [p.t.name, p]));
    for (const l of D.topic_links) {
      const p = at[l.a], q = at[l.b];
      if (!p || !q) continue;
      svg.append(sv("path", { d: arcPath(p, q, 120), fill: "none", stroke: "#fbfaf6", "stroke-opacity": l.n > 1 ? .45 : .18, "stroke-width": .6 + l.n * .5 }));
    }
    pos.forEach((p, i) => svg.append(sv("circle", { cx: p.x, cy: p.y, r: 3 + Math.sqrt(p.t.n) * 1.6, fill: i === 0 ? "#ff48b0" : "#fbfaf6" })));
    return svg;
  }

  function openNetwork(startTopic) {
    const topics = D.topics;
    const links = D.topic_links;
    const max = topics[0].n;
    const pair = [...links].sort((x, y) => y.n - x.n)[0];
    let sel = startTopic || topics[0].name;

    // 左：議題排行（也是這張圖的文字版）
    const rows = topics.map((t) => {
      const b = h("button", { class: "net-row", type: "button", "aria-pressed": "false", "data-topic": t.name },
        h("span", { class: "net-name" }, t.name),
        h("span", { class: "net-bar", "aria-hidden": "true" }, h("i", { style: `width:${(t.n / max) * 100}%` })),
        h("span", { class: "net-n" }, `${t.n} 篇`));
      b.addEventListener("click", () => select(t.name));
      return b;
    });

    // 右：圓形議題網
    const size = 560;
    const svg = sv("svg", { viewBox: `0 0 ${size} ${size}`, role: "img", "aria-label": "議題共現圖：議題排成一圈，兩個議題出現在同一篇論文就以弧線相連，線越粗代表越多篇" });
    const pos = radialLayout(size, 120);
    const at = Object.fromEntries(pos.map((p) => [p.t.name, p]));
    svg.append(sv("circle", { cx: size / 2, cy: size / 2, r: size / 2 - 120, fill: "none", stroke: "#1c1a22", "stroke-opacity": .08, "stroke-dasharray": "2 6" }));
    const arcG = sv("g");
    const arcs = links.map((l) => {
      const p = at[l.a], q = at[l.b];
      const path = sv("path", { d: arcPath(p, q, size / 2), fill: "none", "stroke-linecap": "round", "stroke-width": 1 + l.n * 1.6 });
      path.dataset.a = l.a; path.dataset.b = l.b; path.dataset.n = l.n;
      arcG.append(path);
      return path;
    });
    svg.append(arcG);
    const nodeG = sv("g");
    const nodes = pos.map((p) => {
      const g = sv("g", { class: "net-node", tabindex: "0", role: "button", "aria-label": `${p.t.name}，${p.t.n} 篇` });
      const r = 6 + Math.sqrt(p.t.n) * 2.6;
      g.append(sv("circle", { cx: p.x, cy: p.y, r: r + 10, fill: "transparent" }));
      g.append(sv("circle", { class: "dot", cx: p.x, cy: p.y, r }));
      const cos = Math.cos(p.a), sin = Math.sin(p.a);
      const lx = p.x + cos * (r + 10), ly = p.y + sin * (r + 10);
      const anchor = cos > .2 ? "start" : cos < -.2 ? "end" : "middle";
      const label = sv("text", { x: lx, y: ly + (Math.abs(cos) <= .2 ? (sin > 0 ? 16 : -8) : 5), "text-anchor": anchor, class: "lbl" });
      label.textContent = p.t.name;
      const cnt = sv("tspan", { class: "cnt", dx: "6" });
      cnt.textContent = p.t.n;
      label.append(cnt);
      g.append(label);
      g.addEventListener("click", () => select(p.t.name));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(p.t.name); } });
      g.dataset.topic = p.t.name;
      nodeG.append(g);
      return g;
    });
    svg.append(nodeG);

    const detail = h("div", { class: "net-detail", "aria-live": "polite" });
    openModal([
      h("h2", {}, "論文議題網"),
      h("p", { class: "net-lede" }, `老師指導的 ${D.stats.theses_total} 篇碩士論文，分成 ${topics.length} 個議題（一篇可以同時屬於好幾個）。最多論文和「${topics[0].name}」有關；最常一起出現的是「${pair.a}」×「${pair.b}」，共 ${pair.n} 篇。`),
      h("div", { class: "net-grid" },
        h("div", { class: "net-list", role: "group", "aria-label": "選擇議題" }, rows),
        h("div", { class: "net-chart" }, svg, h("p", { class: "net-hint" }, "點議題看論文。線越粗，代表兩個議題一起出現在越多篇論文裡。"))),
      detail,
    ], true);

    function select(name) {
      sel = name;
      const related = new Map();
      for (const l of links) {
        if (l.a === name) related.set(l.b, l.n);
        if (l.b === name) related.set(l.a, l.n);
      }
      rows.forEach((r) => r.setAttribute("aria-pressed", String(r.dataset.topic === name)));
      nodes.forEach((g) => {
        const t = g.dataset.topic;
        g.classList.toggle("on", t === name);
        g.classList.toggle("rel", related.has(t));
        g.classList.toggle("dim", t !== name && !related.has(t));
      });
      arcs.forEach((p) => {
        const hit = p.dataset.a === name || p.dataset.b === name;
        p.setAttribute("stroke", hit ? "#ff48b0" : "#1c1a22");
        p.setAttribute("stroke-opacity", hit ? .85 : (Number(p.dataset.n) > 1 ? .12 : .06));
        if (hit) arcG.append(p);
      });
      const theses = D.theses.filter((t) => t.topics.includes(name)).sort((x, y) => (y.year || 0) - (x.year || 0));
      const rel = [...related.entries()].sort((x, y) => y[1] - x[1]);
      detail.replaceChildren(
        h("h3", { class: "net-sub" }, `${name}・${theses.length} 篇`),
        rel.length ? h("div", { class: "net-rel" }, h("span", {}, "常一起出現："),
          ...rel.slice(0, 6).map(([t, n]) => { const b = h("button", { class: "net-chip", type: "button" }, `${t} ${n}`); b.addEventListener("click", () => select(t)); return b; })) : null,
        h("ol", { class: "net-theses" }, theses.map((t) => h("li", {}, h("span", { class: "tt" }, t.title),
          h("span", { class: "tm" }, [t.year_label, t.student].filter(Boolean).join("・"))))));
    }
    select(sel);
  }

  function build(data) {
    D = data;
    items = collect();
    renderViews();
    renderTypes();
    renderTagPanel();
    renderYears();
    renderFoot();
    renderInvite();
    const openFrom = (e) => {
      if (suppressClick || wall.placing) return;
      if (e.target.closest("a")) return;
      const pin = e.target.closest("[data-key]");
      if (pin) open(pin.dataset.key);
    };
    $("pins").addEventListener("click", openFrom);
    $("wall-world").addEventListener("click", openFrom);
    $("timeline").addEventListener("click", openFrom);
    $("timeline").addEventListener("wheel", (e) => {
      // 桌機：滾輪直接左右捲動時間軸
      if (getComputedStyle($("timeline")).flexDirection !== "row") return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $("timeline").scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    bindDrag($("pins"));
    bindDrag($("wall-world"));
    bindWall();
    bindGuest();
    $("tag-toggle").addEventListener("click", () => togglePanel());
    $("tidy").addEventListener("click", tidy);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("tag-panel").hidden) togglePanel(false); });
    $("modal-close").addEventListener("click", () => $("modal").close());
    $("modal").addEventListener("click", (e) => { if (e.target === $("modal")) $("modal").close(); });
    $("tidy").hidden = Object.keys(layout).length === 0;
    render();
    loadGuest();
    built = true;
  }

  function show(data) {
    if (!built) build(data);
  }

  return { show, openNetwork: () => { if (D && D.topics && D.topics.length) openNetwork(); } };
})();
