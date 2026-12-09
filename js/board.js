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
    if (D.links && (D.links.form || D.links.photos)) list.unshift({ type: "invite", key: "invite", year: null, tags: [], data: D.links });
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
      return h("button", { ...base, class: "pin pin-photo", "aria-label": `照片：${d.caption}，點開看大圖` },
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
    if (it.type === "invite") {
      const acts = [
        d.form ? h("a", { class: "btn btn-pink btn-small", href: d.form, target: "_blank", rel: "noopener" }, "寫一則留言") : null,
        d.photos ? h("a", { class: "btn btn-paper btn-small", href: d.photos, target: "_blank", rel: "noopener" }, "上傳照片") : null,
      ];
      return h("div", { class: "pin pin-invite", style, "data-key": it.key },
        h("span", { class: "inv-t" }, "還想對老師說些什麼？"),
        h("span", { class: "inv-d" }, d.form ? "留言和照片都還在收，整理後會更新到這面牆上。" : "照片還在收，整理後會更新到這面牆上。"),
        h("span", { class: "inv-acts" }, acts),
        d.photo_rule ? h("span", { class: "inv-rule" }, d.photo_rule) : null);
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

  function render() {
    const pins = $("pins");
    const shown = items.filter((it) => {
      if (it.type === "invite") return filter.type === "all" && !filter.tag && !filter.year;
      if (filter.type !== "all" && it.type !== filter.type && !(filter.type === "stat" && it.type === "network")) return false;
      if (filter.tag && !it.tags.includes(filter.tag)) return false;
      if (filter.year && String(it.year) !== filter.year) return false;
      return true;
    });
    pins.replaceChildren(...shown.map((it) => pinFor(it, items.indexOf(it))));
    $("board-empty").hidden = shown.length > 0;
    observeImages(pins);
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

  /* 頁尾：釘在軟木板上的版權頁 */
  function renderFoot() {
    const F = D.copy.facts;
    const S = D.stats;
    const M = D.music && D.music.credit;
    const [y, m, d] = D.generated_at.slice(0, 10).split("-").map(Number);
    const link = (label, url) => h("a", { href: url, target: "_blank", rel: "noopener" }, label);
    const col = (label, ...lines) => h("div", { class: "colo-col" },
      h("h2", { class: "colo-label" }, label), ...lines.filter(Boolean).map((l) => h("p", {}, l)));
    const top = h("button", { class: "colo-top", type: "button" }, "回到最上面");
    top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    $("board-foot").replaceChildren(h("div", { class: "colophon" },
      h("p", { class: "colo-thanks" }, "謝謝您，宜秀老師"),
      h("div", { class: "colo-grid" },
        col("製作", "數位內容碩士學程的學生們", `留言 ${S.people} 則・照片 ${S.photos} 張`, `資料整理到 ${y} 年 ${m} 月 ${d} 日`),
        col("資料來源", ...F.sources.map(([label, url]) => link(label, url))),
        M ? col("音樂",
          M.titles.map((t) => `〈${t}〉`).join(""),
          h("span", {}, `${M.author}（`, link(M.source, M.source_url), "）"),
          link(`授權：${M.license}`, M.license_url)) : null),
      top));
  }

  /* ---------- 拖拉 ---------- */
  let drag = null;
  let suppressClick = false;

  function bindDrag(root) {
    root.addEventListener("pointerdown", (e) => {
      const pin = e.target.closest(".pin");
      if (!pin || e.button > 0) return;
      const key = pin.dataset.key;
      const [ox, oy] = layout[key] || [0, 0];
      drag = { pin, key, x0: e.clientX, y0: e.clientY, ox, oy, active: false, touch: e.pointerType !== "mouse", timer: null, id: e.pointerId };
      if (drag.touch) {
        // 手機：長按 0.35 秒才開始拖，不然就是一般捲動
        drag.timer = setTimeout(() => { if (drag) startDrag(); }, 350);
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (!drag.active) {
        if (drag.touch) { if (Math.hypot(dx, dy) > 8) cancelDrag(); return; }
        if (Math.hypot(dx, dy) < 6) return;
        startDrag();
      }
      drag.pin.style.setProperty("--dx", `${drag.ox + dx}px`);
      drag.pin.style.setProperty("--dy", `${drag.oy + dy}px`);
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
    // 手機拖動中不要讓頁面跟著捲
    root.addEventListener("touchmove", (e) => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
    root.addEventListener("contextmenu", (e) => { if (drag) e.preventDefault(); });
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
    for (const pin of $("pins").querySelectorAll(".pin")) {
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
      openModal([h("h2", {}, d.caption), h("p", { class: "meta" }, `${d.date_label}・${d.collection}`), img]);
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

  /* ---------- 論文議題網 ---------- */
  const NET_COLORS = ["#ff48b0", "#0078bf", "#00838a", "#ff6c2f", "#765ba7", "#c9a800", "#1c1a22"];

  function miniNetwork() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 240 140");
    svg.setAttribute("aria-hidden", "true");
    const top = D.topics.slice(0, 7);
    const pos = top.map((t, i) => {
      const a = (i / top.length) * Math.PI * 2;
      return [120 + Math.cos(a) * 80, 70 + Math.sin(a) * 45];
    });
    for (const l of D.topic_links) {
      const a = top.findIndex((t) => t.name === l.a);
      const b = top.findIndex((t) => t.name === l.b);
      if (a < 0 || b < 0) continue;
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", pos[a][0]); line.setAttribute("y1", pos[a][1]);
      line.setAttribute("x2", pos[b][0]); line.setAttribute("y2", pos[b][1]);
      line.setAttribute("stroke", "#fbfaf6"); line.setAttribute("stroke-opacity", ".35"); line.setAttribute("stroke-width", Math.min(4, l.n));
      svg.append(line);
    }
    top.forEach((t, i) => {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", pos[i][0]); c.setAttribute("cy", pos[i][1]);
      c.setAttribute("r", 5 + Math.sqrt(t.n) * 3);
      c.setAttribute("fill", NET_COLORS[i % NET_COLORS.length]);
      svg.append(c);
    });
    return svg;
  }

  function openNetwork() {
    const list = h("ol", { class: "net-list" });
    const title = h("h2", {}, "論文議題網");
    const hint = h("p", { class: "net-hint" }, "圓越大代表這個議題的論文越多；兩個議題常出現在同一篇論文就會連線。點圓圈看論文，拖曳可以移動。");
    const wrap = h("div", { class: "net-wrap" });
    const sub = h("h3", { class: "net-sub" }, "點一個議題看論文");
    openModal([title, hint, wrap, sub, list], true);
    drawNetwork(wrap, (topic) => {
      const theses = D.theses.filter((t) => t.topics.includes(topic.name)).sort((a, b) => b.year - a.year);
      sub.textContent = `${topic.name}：${theses.length} 篇`;
      list.replaceChildren(...theses.map((t) => h("li", {}, t.title, h("span", {}, [t.year_label, t.student].filter(Boolean).join("・")))));
    });
  }

  function drawNetwork(wrap, onPick) {
    if (!window.d3) { wrap.textContent = "圖表元件沒有載入，請確認網路連線後重新整理。"; return; }
    const W = 900, H = 560;
    const nodes = D.topics.map((t, i) => ({ ...t, color: NET_COLORS[i % NET_COLORS.length] }));
    const links = D.topic_links.map((l) => ({ source: l.a, target: l.b, n: l.n }));
    const svg = d3.select(wrap).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "論文議題網");
    const r = (d) => 14 + Math.sqrt(d.n) * 7;
    // 先在背景算完排版再畫，畫面一出來就是攤開的樣子
    const sim = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id((d) => d.name).distance((l) => 230 - Math.min(90, l.n * 15)).strength(.25))
      .force("charge", d3.forceManyBody().strength(-1400))
      .force("x", d3.forceX(W / 2).strength(.06))
      .force("y", d3.forceY(H / 2).strength(.1))
      .force("collide", d3.forceCollide().radius((d) => r(d) + 44).strength(1))
      .stop();
    const clamp = (d) => { d.x = Math.max(r(d) + 50, Math.min(W - r(d) - 50, d.x)); d.y = Math.max(r(d) + 6, Math.min(H - r(d) - 28, d.y)); };
    for (let i = 0; i < 400; i++) { sim.tick(); nodes.forEach(clamp); }
    const link = svg.append("g").selectAll("line").data(links).join("line")
      .attr("stroke", "#1c1a22").attr("stroke-opacity", (d) => (d.n > 1 ? .3 : .1)).attr("stroke-width", (d) => 1 + d.n * 1.2);
    const node = svg.append("g").selectAll("g").data(nodes).join("g").style("cursor", "pointer")
      .attr("tabindex", 0).attr("role", "button").attr("aria-label", (d) => `${d.name}，${d.n} 篇`)
      .on("click", (e, d) => pick(d))
      .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(d); } })
      .call(d3.drag()
        .on("start", (e, d) => { if (!e.active) sim.alphaTarget(.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; })
        .on("end", (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));
    node.append("circle").attr("r", r).attr("fill", (d) => d.color).attr("fill-opacity", .9).attr("stroke", "#1c1a22").attr("stroke-width", 2);
    node.append("text").text((d) => d.name).attr("text-anchor", "middle").attr("dy", (d) => r(d) + 18)
      .attr("font-size", 17).attr("font-weight", 700).attr("fill", "#1c1a22").attr("font-family", "Noto Sans TC, sans-serif");
    node.append("text").text((d) => d.n).attr("text-anchor", "middle").attr("dy", 6)
      .attr("font-size", 16).attr("font-weight", 800).attr("fill", "#fff").attr("font-family", "Bricolage Grotesque, sans-serif");
    const draw = () => {
      nodes.forEach(clamp);
      link.attr("x1", (d) => d.source.x).attr("y1", (d) => d.source.y).attr("x2", (d) => d.target.x).attr("y2", (d) => d.target.y);
      node.attr("transform", (d) => `translate(${d.x},${d.y})`);
    };
    draw();
    sim.on("tick", draw);
    function pick(d) {
      node.select("circle").attr("stroke-width", (x) => (x === d ? 5 : 2));
      onPick(d);
    }
    pick(nodes[0]);
  }

  function build(data) {
    D = data;
    items = collect();
    renderTypes();
    renderTagPanel();
    renderYears();
    renderFoot();
    const pins = $("pins");
    pins.addEventListener("click", (e) => {
      if (suppressClick) return;
      if (e.target.closest("a")) return;
      const pin = e.target.closest(".pin");
      if (pin && pin.dataset.key !== "invite") open(pin.dataset.key);
    });
    bindDrag(pins);
    $("tag-toggle").addEventListener("click", () => togglePanel());
    $("tidy").addEventListener("click", tidy);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("tag-panel").hidden) togglePanel(false); });
    $("modal-close").addEventListener("click", () => $("modal").close());
    $("modal").addEventListener("click", (e) => { if (e.target === $("modal")) $("modal").close(); });
    $("tidy").hidden = Object.keys(layout).length === 0;
    render();
    built = true;
  }

  function show(data) {
    if (!built) build(data);
  }

  return { show, openNetwork: () => { if (D && D.topics && D.topics.length) openNetwork(); } };
})();
