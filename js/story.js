/* 回顧簡報：像簡報一樣，點一下（或按 → / 空白鍵）出現下一段；一頁放完再點就換頁。
   ← 回上一頁。裡面藏了 8 顆彩蛋，有的要點，有的要在鍵盤上打字。 */
window.Story = (() => {
  const C = {
    pink: "#ff48b0", blue: "#0078bf", yellow: "#ffe800", teal: "#00838a", green: "#00a95c",
    orange: "#ff6c2f", purple: "#765ba7", ink: "#1c1a22", paper: "#fbfaf6",
  };
  const RISO = [C.pink, C.blue, C.yellow, C.teal, C.orange, C.purple];
  // ?still：每頁直接顯示完整內容（檢查版面用）
  const still = /[?&]still\b/.test(location.search);
  const reduced = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const EGGS = ["password", "intuitive", "meeting", "question", "tea", "tissue", "ktv", "pottery", "cooking", "woodwork", "confetti", "coffee"];
  const EGG_KEY = "yixiu-eggs";

  let D = null;
  let slides = [];
  let idx = 0;
  let steps = [];
  let step = -1;
  let cur = null;          // 正在播的這一段動畫
  let running = false;
  let bound = false;
  let typed = "";
  const found = new Set(loadEggs());

  const $ = (id) => document.getElementById(id);

  /* ---------- 小工具 ---------- */
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.style.cssText = v;
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  const hide = (...els) => gsap.set(els.flat().filter(Boolean), { autoAlpha: 0 });
  const tl = () => gsap.timeline();
  const reveal = (els, vars = {}) => {
    const list = [els].flat().filter(Boolean);
    return list.length ? tl().fromTo(list, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: .55, stagger: .12, ...vars }) : tl();
  };

  function countUp(el, to, duration = 1.4) {
    const o = { v: 0 };
    el.textContent = "0";
    return gsap.to(o, {
      v: to, duration, ease: "power2.out",
      onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString("zh-TW"); },
    });
  }

  /* 以前的圓形色塊已改成科技場景背景（techbg.js），保留這個函式讓各頁的呼叫不用改 */
  function blobs() { return []; }

  /* 可以點的東西：點了不會換頁 */
  function tappable(el, fn, label) {
    el.classList.add("tappable");
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    if (label) el.setAttribute("aria-label", label);
    el.addEventListener("click", (e) => { e.stopPropagation(); ripple(e.clientX, e.clientY); gsap.fromTo(el, { scale: .94 }, { scale: 1, duration: .35, ease: "back.out(3)" }); fn(e); });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(e); }
    });
    return el;
  }

  function msgOf(name) { return D.messages.find((m) => m.name === name); }
  function cite(name) {
    const m = msgOf(name);
    return m && m.subtitle ? `${name}・${m.subtitle}` : name;
  }
  /* 找出留言裡含有這段話的那一句 */
  function sentenceOf(name, text) {
    const m = msgOf(name);
    if (!m) return text;
    const parts = m.body.split(/(?<=[。！？!?\n])/);
    const s = (parts.find((p) => p.includes(text)) || text).trim();
    return s.length > 90 ? `${s.slice(0, 88)}…` : s;
  }

  /* ---------- 彩蛋 ---------- */
  function loadEggs() {
    try { return JSON.parse(localStorage.getItem(EGG_KEY) || "[]"); } catch { return []; }
  }
  function saveEggs() {
    try { localStorage.setItem(EGG_KEY, JSON.stringify([...found])); } catch { /* 無痕模式就不記 */ }
  }
  function updateEggCount() {
    const el = $("egg-count");
    el.hidden = found.size === 0;
    el.textContent = `彩蛋 ${found.size}／${EGGS.length}`;
  }
  function egg(id, title, body) {
    const isNew = !found.has(id);
    found.add(id);
    saveEggs();
    updateEggCount();
    updateNav();
    toast(isNew ? `找到彩蛋：${title}` : title, body);
    if (isNew) gsap.fromTo("#egg-count", { scale: 1.5 }, { scale: 1, duration: .5, ease: "back.out(3)" });
  }

  let toastTimer = null;
  function toast(title, body) {
    const el = $("story-toast");
    el.replaceChildren(h("b", {}, title), body ? h("span", {}, body) : null);
    el.hidden = false;
    gsap.fromTo(el, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: .35 });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => gsap.to(el, { autoAlpha: 0, duration: .4, onComplete: () => { el.hidden = true; } }), 5200);
  }

  /* 一把彩色紙片（或衛生紙）從某個點噴出來 */
  function burst(card, { x = .5, y = .5, n = 60, colors = RISO, up = false, size = [6, 14] } = {}) {
    if (reduced) return;
    const r = card.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const p = h("span", { class: "confetti", "aria-hidden": "true" });
      const w = gsap.utils.random(size[0], size[1]);
      p.style.cssText = `width:${w}px;height:${w * gsap.utils.random(.5, 1.6)}px;background:${gsap.utils.random(colors)};left:${x * r.width}px;top:${y * r.height}px`;
      card.append(p);
      gsap.to(p, {
        x: gsap.utils.random(-r.width * .45, r.width * .45),
        y: up ? gsap.utils.random(-r.height * .6, -r.height * .2) : gsap.utils.random(r.height * .2, r.height * .7),
        rotation: gsap.utils.random(-540, 540),
        duration: gsap.utils.random(1.2, 2.2),
        ease: "power2.out",
        onComplete: () => gsap.to(p, { autoAlpha: 0, duration: .4, onComplete: () => p.remove() }),
      });
    }
  }

  /* ---------- 每一頁：build 回傳一串「段落」，每點一下播下一段 ---------- */
  function defs() {
    const F = D.copy.facts;
    const S = D.stats;
    const E = D.copy.eggs || {};
    const list = [];

    // 封面：左邊標題，右邊是全家福（尾牙合照，維持原比例）
    list.push({ id: "cover", bg: C.pink, fg: C.ink, tech: "constellation", build(card, inner) {
      const bs = blobs(card, [[C.yellow, 40, 55, -15], [C.blue, 22, -8, 65], [C.teal, 14, 70, 70, "sq"]]);
      const title = h("h2", { class: "card-title card-title-xl" }, "宜秀老師的", h("br"), "政大十年");
      const kicker = h("p", { class: "card-kicker" }, "DCT ／ 2017 — 2026");
      const lede = h("p", { class: "card-text" }, `${S.people} 位學生、${S.photos} 張照片、${F.course_records} 次開課，一起倒帶。`);
      const tip = h("p", { class: "card-small" }, `點一下畫面（或按 → 鍵）換下一頁，← 回上一頁。裡面藏了 ${EGGS.length} 顆彩蛋：有的要點，有的要在鍵盤上打字。`);
      const ph = D.photos.find((x) => x.stem === D.copy.cover_photo);
      const fig = ph ? h("figure", { class: "polaroid cover-photo" }, h("img", { alt: ph.caption, width: ph.w, height: ph.h }), h("figcaption", {}, ph.caption)) : null;
      if (fig) Yixiu.setImage(fig.querySelector("img"), ph);
      inner.classList.add("cover");
      inner.append(h("div", { class: "cover-text" }, kicker, title, lede, tip), fig);
      hide(lede, tip, fig);
      return [
        () => tl().from(bs, { scale: 0, duration: .9, stagger: .12, ease: "back.out(1.6)" })
          .fromTo([kicker, title], { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .7, stagger: .15 }, .2),
        () => {
          const t = tl().add(reveal([lede, tip], { stagger: .3 }));
          if (fig) t.fromTo(fig, { autoAlpha: 0, rotate: 14, scale: .7, y: 40 }, { autoAlpha: 1, rotate: 3, scale: 1, y: 0, duration: .8, ease: "back.out(1.5)" }, .1);
          return t;
        },
      ];
    }});

    // 2017：小人從政大校門走進來，研究大樓 813 的燈亮了
    list.push({ id: "2017", bg: C.blue, fg: C.paper, tech: "circuit", mark: "IoT", build(card, inner) {
      const big = h("div", { class: "big-num" }, "2017");
      const kicker = h("p", { class: "card-kicker" }, F.join);
      const text = h("p", { class: "card-text" }, `${F.industry}之後，您回到母校政大。`);
      const sticker = h("p", { class: "sticker" }, "研究大樓 813 開張");
      const scene = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      scene.setAttribute("viewBox", "0 0 560 300");
      scene.setAttribute("class", "campus");
      scene.setAttribute("aria-hidden", "true");
      // 依政大正門實景：研究大樓（白色磁磚、側面直書「研究大樓」）、紅褐色石碑（校徽＋金字）、紅磚警衛亭與平頂雨遮
      const wins = [];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) {
        const x = 104 + c * 34, y = 112 + r * 32;
        wins.push(`<rect x="${x}" y="${y}" width="${c % 3 === 1 ? 22 : 16}" height="20" class="${r === 0 && c === 4 ? "win w813" : r === 2 ? "win-panel" : "win"}"/>`);
      }
      const slits = [];
      for (let r = 0; r < 9; r++) for (let c = 0; c < 3; c++) slits.push(`<rect x="${428 + c * 30}" y="${70 + r * 28}" width="18" height="7" class="slit"/>`);
      scene.setAttribute("viewBox", "0 0 640 380");
      scene.innerHTML = `
        <defs><pattern id="tiles" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M8 0H0V8" fill="none" stroke="#d9d6cf" stroke-width="1"/></pattern></defs>
        <path d="M0 300 Q90 230 200 268 L200 352 L0 352Z" class="hill"/>
        <rect x="400" y="52" width="132" height="300" class="tower"/><rect x="412" y="34" width="84" height="22" class="tower"/>
        <rect x="400" y="96" width="132" height="10" class="trim"/>
        ${slits.join("")}
        <rect x="330" y="88" width="76" height="264" class="wing"/><rect x="330" y="88" width="76" height="12" class="trim"/>
        <rect x="150" y="52" width="170" height="40" class="main-top"/>
        <rect x="90" y="90" width="250" height="262" class="main"/><rect x="90" y="90" width="250" height="262" fill="url(#tiles)"/>
        <rect x="84" y="84" width="262" height="10" class="ledge"/><rect x="144" y="46" width="182" height="8" class="ledge"/>
        ${wins.join("")}
        <text x="248" y="106" text-anchor="middle" class="w813-label">813</text>
        <g class="bldg-name"><text x="322" y="130">研</text><text x="322" y="156">究</text><text x="322" y="182">大</text><text x="322" y="208">樓</text></g>
        <path d="M446 132 L446 120" stroke="#ff48b0" stroke-width="0"/>
        <ellipse cx="150" cy="312" rx="72" ry="56" class="tree"/><ellipse cx="210" cy="300" rx="52" ry="58" class="tree t2"/>
        <ellipse cx="372" cy="306" rx="58" ry="50" class="tree t2"/><ellipse cx="610" cy="298" rx="46" ry="60" class="tree"/>
        <path d="M232 352 L250 296 L268 352Z M256 352 L272 304 L288 352Z" class="shrub"/>
        <rect x="246" y="262" width="5" height="90" class="pole"/><rect x="242" y="250" width="34" height="13" rx="3" class="signal"/>
        <polygon points="276,304 336,304 344,352 268,352" class="obelisk-base"/>
        <polygon points="292,124 320,124 325,352 287,352" class="obelisk"/>
        <circle cx="306" cy="156" r="12" class="emblem"/>
        <g class="plum"><circle cx="306" cy="150" r="3.4"/><circle cx="311.7" cy="154" r="3.4"/><circle cx="309.5" cy="160.8" r="3.4"/><circle cx="302.5" cy="160.8" r="3.4"/><circle cx="300.3" cy="154" r="3.4"/></g>
        <g class="gold"><text x="306" y="192">國</text><text x="306" y="214">立</text><text x="306" y="236">政</text><text x="306" y="258">治</text><text x="306" y="280">大</text><text x="306" y="302">學</text></g>
        <polygon points="392,280 616,280 606,300 402,300" class="roof"/>
        <rect x="420" y="300" width="168" height="52" class="brick"/>
        <rect x="432" y="308" width="16" height="14" class="bwin"/><rect x="456" y="308" width="16" height="14" class="bwin"/><rect x="530" y="308" width="16" height="14" class="bwin"/><rect x="554" y="308" width="16" height="14" class="bwin"/>
        <rect x="490" y="314" width="26" height="38" class="door"/>
        <rect x="0" y="352" width="640" height="14" class="walk"/><rect x="0" y="364" width="640" height="4" class="curb"/><rect x="0" y="368" width="640" height="12" class="road"/>`;
      card.append(scene);
      inner.append(kicker, big, text, sticker);
      hide(text, sticker);
      return [
        () => tl().fromTo([kicker, big], { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: .7, stagger: .15 })
          .fromTo(scene, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .8, ease: "power2.out" }, .1),
        () => reveal(text),
        () => tl().to(scene.querySelector(".w813"), { fill: C.yellow, duration: .3 })
          .fromTo(scene.querySelector(".w813-label"), { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }, "<")
          .fromTo(sticker, { autoAlpha: 0, scale: 2.4, rotate: -20 }, { autoAlpha: 1, scale: 1, rotate: -4, duration: .5, ease: "back.out(2.5)" }, "<.1"),
      ];
    }});

    // 107 次課（彩蛋：連點三下數字）
    list.push({ bg: C.yellow, fg: C.ink, tech: "browser", mark: "WEB", build(card, inner) {
      blobs(card, [[C.orange, 26, -10, -10], [C.teal, 18, 75, 72]]);
      const n = h("span", {}, "0");
      const num = h("div", { class: "big-num" }, n, h("small", {}, "門課"));
      const kicker = h("p", { class: "card-kicker" }, "這十年，您一共開了");
      const text = h("p", { class: "card-text" }, `分布在 ${F.semesters} 個學期。${F.course_rule || ""}。`);
      const extra = h("p", { class: "card-text extra" }, "＋ 數不清的 meeting 後聊天");
      inner.append(kicker, num, text, extra);
      hide(text, num, extra);
      let clicks = 0;
      tappable(num, () => {
        gsap.fromTo(num, { scale: .92 }, { scale: 1, duration: .3, ease: "back.out(3)" });
        if (++clicks >= 3 && E.meeting) {
          gsap.to(extra, { autoAlpha: 1, y: 0, duration: .5 });
          egg("meeting", "這還沒算進去", `「${E.meeting.text}」— ${E.meeting.name}`);
        }
      }, "開課次數");
      return [
        () => tl().fromTo(kicker, { autoAlpha: 0 }, { autoAlpha: 1, duration: .4 })
          .set(num, { autoAlpha: 1 }).add(countUp(n, F.course_records, 1.6)),
        () => reveal(text),
      ];
    }});

    // 最常開的課：每門課是一台科技裝置，點了會動（彩蛋：點「人機互動設計」那支手機）
    list.push({ id: "courses", bg: C.teal, fg: C.paper, tech: "cursor", mark: "HCI", build(card, inner) {
      const top = F.top_courses.slice(0, 5);
      const tiles = top.map(([name, n]) => {
        const kind = deviceKind(name);
        const num = h("b", { class: "dv-n" }, n);
        const tile = h("figure", { class: `device dv-${kind}` },
          h("div", { class: "dv-art" }), h("figcaption", {}, h("span", { class: "dv-count" }, num, h("small", {}, "學期")), h("span", { class: "dv-name" }, name)));
        tile.querySelector(".dv-art").innerHTML = deviceSVG(kind);
        tile._num = num;
        tile._n = n;
        tappable(tile, () => {
          runDevice(tile, kind);
          if (kind === "phone") {
            gsap.fromTo(stamp, { autoAlpha: 0, scale: 3, rotate: -30 }, { autoAlpha: 1, scale: 1, rotate: -8, duration: .45, ease: "back.out(2)" });
            if (E.intuitive) egg("intuitive", "人機互動第一課", `「${sentenceOf(E.intuitive.name, E.intuitive.text)}」— ${E.intuitive.name}`);
          }
        }, `${name}，開過 ${n} 個學期。點一下讓裝置動起來`);
        return tile;
      });
      const [n1, v1] = top[0] || ["", 0];
      const kicker = h("p", { class: "card-kicker" }, "您最常開的課（依開過幾個學期）");
      const title = h("h2", { class: "card-title" }, `第一名是「${n1}」，${v1} 個學期`);
      const grid = h("div", { class: "devices" }, tiles);
      const note = h("p", { class: "card-small" }, "每門課都是一台裝置，點點看");
      const stamp = h("span", { class: "stamp", "aria-hidden": "true" }, "不能說「很直覺」");
      inner.append(kicker, title, grid, note, stamp);
      hide(kicker, title, tiles, note, stamp);
      return [
        () => reveal([kicker, title]),
        () => {
          const t = tl().fromTo(tiles, { autoAlpha: 0, y: 40, rotate: () => gsap.utils.random(-8, 8) },
            { autoAlpha: 1, y: 0, rotate: 0, duration: .5, stagger: .14, ease: "back.out(1.8)" });
          tiles.forEach((tile, i) => t.add(countUp(tile._num, tile._n, .8), i * .14 + .2));
          t.call(() => runDevice(tiles[0], deviceKind(n1)), null, "+=.1").add(reveal(note), "<");
          return t;
        },
      ];
    }});

    // 321（彩蛋：點「1」）
    list.push({ id: "321", bg: C.orange, fg: C.ink, tech: "scan", mark: "80 頁", build(card, inner) {
      blobs(card, [[C.pink, 24, 70, -8], [C.yellow, 30, -12, 70]]);
      const rows = [["3", "個重點"], ["2", "個心得"], ["1", "個問題"]].map(([n, t]) => h("div", {}, h("b", {}, n), t));
      const box = h("div", { class: "three21" }, rows);
      const title = h("h2", { class: "card-title" }, `每週約 ${F.pages_per_week} 頁文獻，換來一份 321`);
      const kicker = h("p", { class: "card-kicker" }, `單曲循環 ${F.design_theory_years} 年：設計理論與方法`);
      const bubble = h("p", { class: "bubble", "aria-hidden": "true" }, E.question || "");
      inner.append(kicker, title, box, bubble);
      hide(rows, bubble);
      tappable(rows[2].querySelector("b"), () => {
        gsap.fromTo(bubble, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .35 });
        egg("question", "第 1 個問題", E.question);
      }, "1 個問題");
      return [
        () => reveal([kicker, title]),
        ...rows.map((r) => () => tl().fromTo(r, { autoAlpha: 0, x: 60 }, { autoAlpha: 1, x: 0, duration: .45, ease: "back.out(2)" })),
      ];
    }});

    // 被 321 洗禮的人
    const q321 = D.copy.quotes_321.filter((q) => msgOf(q.name));
    if (q321.length) list.push({ bg: C.purple, fg: C.paper, gap: .6, tech: "browser", mark: "321", build(card, inner) {
      const quotes = q321.map((q) => h("blockquote", { class: "quote" }, `「${q.text}」`, h("cite", {}, cite(q.name))));
      inner.append(h("p", { class: "card-kicker" }, "被 321 洗禮過的人說"), h("div", { class: "mini-quotes" }, quotes));
      hide(quotes);
      return quotes.map((q) => () => reveal(q));
    }});

    // 指導論文
    if (S.theses_total) list.push({ bg: C.blue, fg: C.paper, tech: "constellation", mark: "AI", build(card, inner) {
      const n = h("span", {}, "0");
      const num = h("div", { class: "big-num" }, n, h("small", {}, "篇以上"));
      const max = Math.max(...S.theses_by_year.map((y) => y.n));
      const bars = h("div", { class: "year-bars", "aria-label": "各學年度畢業篇數" });
      bars.append(...S.theses_by_year.map((y) => h("div", {}, h("i", { style: `height:${Math.max(4, (y.n / max) * 100)}%` }),
        h("b", {}, y.n), h("span", {}, y.label))));
      const note = h("p", { class: "card-small" }, `${S.theses_asof}，包含主指導與共同指導，還在增加中`);
      inner.append(h("p", { class: "card-kicker" }, "您指導過的碩士論文"), num, note, bars);
      hide(bars, note);
      return [
        () => countUp(n, S.theses_floor, 1.6),
        () => tl().fromTo([note, bars], { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 })
          .from(bars.querySelectorAll("i"), { scaleY: 0, duration: .5, stagger: .07, ease: "power2.out" }, 0),
      ];
    }});

    // 研究曲風（點議題看一篇論文）
    if (D.topics && D.topics.length) list.push({ id: "topics", bg: C.ink, fg: C.paper, tech: "grid3d", mark: "VR", build(card, inner) {
      const top = D.topics.slice(0, 9);
      const max = top[0].n;
      const chips = top.map((t, i) => {
        const color = RISO[(i + 0) % RISO.length];
        const chip = h("span", { class: "tag-chip", style: `border-color:${color};color:${color};font-size:${.95 + (t.n / max) * .8}rem` },
          t.name, h("small", {}, `${t.n} 篇・${t.years}`));
        tappable(chip, () => {
          const th = D.theses.filter((x) => x.topics.includes(t.name));
          const pick = th[Math.floor(Math.random() * th.length)];
          toast(`${t.name}：${t.n} 篇`, pick ? `例如〈${pick.title}〉` : "");
        }, `${t.name}，${t.n} 篇`);
        return chip;
      });
      const title = h("h2", { class: "card-title" }, "從 VR 年代，一路走到 AI 代理人與信任");
      const note = h("p", { class: "card-small" }, "點議題看一篇論文；完整的論文議題網在佈告欄");
      inner.append(h("p", { class: "card-kicker" }, "您的研究曲風"), title, h("div", { class: "tags-cloud" }, chips), note);
      hide(chips, note);
      return [
        () => reveal(title),
        () => tl().fromTo(chips, { autoAlpha: 0, scale: .4 }, { autoAlpha: 1, scale: 1, duration: .45, stagger: .1, ease: "back.out(2)" })
          .fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }),
      ];
    }});

    // 常出沒的地點（倒數揭曉；彩蛋：點 813）
    const places = D.copy.places.filter((p) => msgOf(p.name));
    if (places.length) list.push({ id: "places", bg: C.teal, fg: C.paper, gap: .45, tech: "viewfinder", mark: "AR", build(card, inner) {
      const rows = places.map((p, i) => h("li", { style: "grid-template-columns:2.2em 1fr" },
        h("span", { class: "n" }, i + 1),
        h("span", {}, h("span", { class: "place" }, p.place),
          h("span", { class: "place-q" }, `「${p.text}」— ${p.name}`))));
      const ol = h("ol", { class: "rank" }, rows);
      const ph = D.photos.find((x) => x.stem === D.copy.place_photo);
      const fig = ph ? h("figure", { class: "polaroid tilt-r" }, h("img", { alt: ph.caption, width: ph.w, height: ph.h }), h("figcaption", {}, ph.caption)) : null;
      if (fig) Yixiu.setImage(fig.querySelector("img"), ph);
      const cup = h("span", { class: "cup", "aria-hidden": "true" }, h("i"), h("i"), h("i"));
      inner.append(h("p", { class: "card-kicker" }, "您最常出沒的地點"), h("div", { class: "split" }, h("div", {}, ol), fig));
      rows[0].querySelector(".place").append(cup);
      hide(rows, fig, cup);
      tappable(rows[0].querySelector(".place"), () => {
        gsap.set(cup, { autoAlpha: 1 });
        gsap.fromTo(cup.querySelectorAll("i"), { y: 6, autoAlpha: 0 }, { y: -14, autoAlpha: 1, duration: 1.2, stagger: .2, repeat: 2, yoyo: true });
        egg("tea", "813 的茶泡好了", "採光很好的研究室，茶永遠有，聊天也永遠聊不完。");
      }, "研究大樓 813");
      return [
        () => reveal(rows[2] || rows[0]),
        () => {
          const t = tl();
          if (rows[1]) t.add(reveal(rows[1]));
          if (fig) t.fromTo(fig, { autoAlpha: 0, rotate: 20, scale: .6 }, { autoAlpha: 1, rotate: 3, scale: 1, duration: .6, ease: "back.out(1.6)" }, .2);
          return t;
        },
        () => tl().fromTo(rows[0], { autoAlpha: 0, scale: .8 }, { autoAlpha: 1, scale: 1, duration: .55, ease: "back.out(2)" }),
      ];
    }});

    // 稱號（點稱號看原句）
    const nicks = D.copy.nicknames.filter((n) => msgOf(n.name));
    if (nicks.length) list.push({ bg: C.pink, fg: C.ink, tech: "constellation", build(card, inner) {
      const chips = nicks.map((n) => tappable(h("span", { class: "tag-chip" }, n.word, h("small", {}, n.name)),
        () => toast(`「${n.word}」`, `${sentenceOf(n.name, n.text)}　— ${n.name}`), `${n.word}，${n.name}`));
      const title = h("h2", { class: "card-title" }, `${nicks.length} 個稱號，同一個人`);
      const note = h("p", { class: "card-small" }, "點稱號看是誰、在哪一句話裡說的");
      inner.append(h("p", { class: "card-kicker" }, "學生們幫您取的稱號"), title, h("div", { class: "tags-cloud" }, chips), note);
      hide(chips, note);
      return [
        () => reveal(title),
        () => tl().fromTo(chips, { autoAlpha: 0, y: () => gsap.utils.random(-120, 120), x: () => gsap.utils.random(-80, 80), rotate: () => gsap.utils.random(-30, 30) },
          { autoAlpha: 1, y: 0, x: 0, rotate: 0, duration: .6, stagger: .12, ease: "back.out(1.4)" })
          .fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }),
      ];
    }});

    // 年度金句：一下一句
    const gq = D.copy.golden_quotes.filter((q) => msgOf(q.name));
    if (gq.length) list.push({ bg: C.paper, fg: C.ink, gap: 1.9, tech: "scan", mark: "「」", build(card, inner) {
      blobs(card, [[C.yellow, 34, 62, 58], [C.blue, 12, 8, 8]]);
      const quotes = gq.map((q) => h("blockquote", { class: "quote quote-big" }, `「${q.text}」`,
        h("cite", {}, `${q.name} 記得的一句話。${q.note || ""}`)));
      const count = h("p", { class: "card-small" }, `1／${gq.length}`);
      inner.append(h("p", { class: "card-kicker" }, "年度金句"), h("div", { class: "stack" }, quotes), count);
      hide(quotes);
      return quotes.map((q, i) => () => {
        const t = tl().call(() => { count.textContent = `${i + 1}／${gq.length}`; });
        if (i > 0) t.to(quotes[i - 1], { autoAlpha: 0, y: -20, duration: .3 });
        return t.fromTo(q, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: .5 });
      });
    }});

    // 隱藏成就（點卡片翻面；衛生紙那張是彩蛋）
    const ach = D.copy.achievements.filter((a) => msgOf(a.name));
    if (ach.length) list.push({ id: "achievements", bg: C.orange, fg: C.ink, tech: "pixels", mark: "8-BIT", build(card, inner) {
      const badges = ach.map((a) => {
        const b = h("div", { class: "badge" },
          h("div", { class: "badge-face" }, h("b", {}, a.title), h("span", {}, `— ${a.name}`)),
          h("div", { class: "badge-face badge-back" }, h("span", {}, `「${sentenceOf(a.name, a.text)}」`)));
        tappable(b, () => {
          b.classList.toggle("flipped");
          if (a.title.includes("衛生紙") && b.classList.contains("flipped")) {
            const r = b.getBoundingClientRect();
            const cr = card.getBoundingClientRect();
            burst(card, { x: (r.left + r.width / 2 - cr.left) / cr.width, y: (r.top - cr.top) / cr.height, n: 16, colors: ["#ffffff", "#f3f0ea"], up: true, size: [18, 30] });
            if (E.tissue) egg("tissue", "衛生紙補給站", `「${E.tissue.text}」— ${E.tissue.name}`);
          }
        }, a.title);
        return b;
      });
      const title = h("h2", { class: "card-title" }, "隱藏成就解鎖");
      const note = h("p", { class: "card-small" }, "點卡片翻面，看是誰說的");
      inner.append(title, h("div", { class: "badges" }, badges), note);
      hide(badges, note);
      return [
        () => reveal(title),
        () => tl().fromTo(badges, { autoAlpha: 0, scale: .5, rotate: () => gsap.utils.random(-12, 12) },
          { autoAlpha: 1, scale: 1, rotate: 0, duration: .45, stagger: .15, ease: "back.out(2)" })
          .fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }),
      ];
    }});

    // 得獎與紀錄
    list.push({ bg: C.purple, fg: C.paper, tech: "circuit", mark: "4×", build(card, inner) {
      const nums = [];
      const cells = F.honors.map(([n, label, note]) => {
        const b = h("b", {}, "0");
        nums.push([b, n]);
        return h("div", {}, b, h("span", {}, label, h("br"), h("small", {}, note)));
      });
      const award = h("p", { class: "card-text" }, F.award);
      inner.append(h("p", { class: "card-kicker" }, "得獎與紀錄"), h("div", { class: "stat-grid" }, cells), award);
      hide(cells, award);
      return [
        () => {
          const t = tl().fromTo(cells, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: .4, stagger: .15 });
          nums.forEach(([b, n], i) => t.add(countUp(b, n, 1), i * .15));
          return t;
        },
        () => reveal(award),
      ];
    }});

    // 照片牆（照片維持原比例，可以左右滑）
    const shots = D.photos.filter((p) => p.year).slice().sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    if (shots.length) list.push({ bg: C.ink, fg: C.paper, tech: "viewfinder", build(card, inner) {
      const film = h("div", { class: "film" });
      for (const p of shots) {
        const img = h("img", { alt: p.caption, width: p.w, height: p.h, style: `aspect-ratio:${p.w} / ${p.h}` });
        Yixiu.setImage(img, p);
        film.append(h("figure", {}, img, h("figcaption", {}, `${p.year}・${p.caption}`)));
      }
      const wrap = h("div", { class: "film-wrap" }, film);
      const title = h("h2", { class: "card-title" }, `${shots.length} 張合照裡的我們`);
      const note = h("p", { class: "card-small" }, "照片可以左右滑；點畫面其他地方繼續");
      inner.append(h("p", { class: "card-kicker" }, `${shots[0].year} → ${shots[shots.length - 1].year}`), title, wrap, note);
      let scroller = null;
      const stopScroll = () => { if (scroller) scroller.kill(); };
      wrap.addEventListener("pointerdown", stopScroll);
      wrap.addEventListener("wheel", stopScroll, { passive: true });
      hide(wrap, note);
      return [
        () => reveal(title),
        (instant) => {
          const t = reveal([wrap, note]);
          if (!instant && !reduced) {
            t.call(() => {
              const o = { x: 0 };
              scroller = gsap.to(o, { x: 1, duration: shots.length * 1.6, ease: "none", delay: .6,
                onUpdate: () => { wrap.scrollLeft = o.x * (wrap.scrollWidth - wrap.clientWidth); } });
            });
          }
          return t;
        },
      ];
    }});

    // 留言字數
    list.push({ bg: C.blue, fg: C.paper, tech: "scan", mark: "9,446", build(card, inner) {
      const floats = h("div", { class: "float-quotes", "aria-hidden": "true" });
      const picks = D.messages.filter((m) => m.quote).slice().sort(() => Math.random() - .5).slice(0, 10);
      for (const m of picks) floats.append(h("p", {}, m.quote));
      card.prepend(floats);
      const n1 = h("span", {}, "0");
      const n2 = h("span", {}, "0");
      const big = h("div", { class: "big-num big-num-m" }, n2, h("small", {}, "字"));
      const who = h("p", { class: "card-text card-text-strong" }, "來自 ", n1, " 位學生");
      const note = h("p", { class: "card-small" }, "全文都釘在佈告欄上");
      inner.append(h("p", { class: "card-kicker" }, "這次大家寫給您"), big, who, note);
      hide(who, note);
      const ps = [...floats.querySelectorAll("p")];
      ps.forEach((p, i) => gsap.set(p, { left: `${gsap.utils.random(-5, 70)}%`, top: reduced ? `${4 + i * 9}%` : `${110 + i * 9}%`, rotate: gsap.utils.random(-6, 6), opacity: reduced ? .3 : .9 }));
      return [
        () => {
          const t = tl().add(countUp(n2, S.chars, 2));
          if (!reduced) ps.forEach((p, i) => t.to(p, { top: "-30%", duration: 10, ease: "none" }, i * .6));
          return t;
        },
        () => tl().add(reveal([who, note])).add(countUp(n1, S.people, 1), 0),
      ];
    }});

    // KTV：老師口袋裡沒拿出來的歌單（彩蛋：七首全部點播）
    const K = D.copy.ktv;
    if (K) list.push({ id: "ktv", bg: "#2a1f45", fg: C.paper, tech: "audio", mark: "KTV", gap: .35, build(card, inner) {
      const quote = h("blockquote", { class: "quote ktv-quote" }, `「${K.message}」`, h("cite", {}, `— ${K.from}`));
      const played = new Set();
      const rows = K.songs.map((name, i) => {
        const eq = h("span", { class: "eq", "aria-hidden": "true" }, h("i"), h("i"), h("i"));
        const state = h("span", { class: "song-s" }, "點播");
        const row = h("li", { class: "song" }, h("span", { class: "no" }, String(i + 1).padStart(2, "0")), h("span", { class: "song-t" }, name), eq, state);
        tappable(row, () => {
          if (!played.has(i)) { played.add(i); row.classList.add("on"); state.textContent = "已點"; }
          gsap.fromTo(eq.children, { scaleY: .2 }, { scaleY: () => gsap.utils.random(.45, 1), duration: .16, repeat: 9, yoyo: true, stagger: .05, transformOrigin: "50% 100%" });
          if (played.size === K.songs.length) egg("ktv", "老師的整張歌單", K.fact);
          else toast(`點播〈${name}〉`, `已點 ${played.size}／${K.songs.length} 首`);
        }, `點播〈${name}〉`);
        return row;
      });
      const title = h("h2", { class: "card-title" }, "那天 KTV，老師口袋裡的歌單");
      const note = h("p", { class: "card-small" }, "幫老師點歌：點歌名，七首都點完有驚喜");
      inner.append(h("p", { class: "card-kicker" }, "沒拿出來的那張紙"), title,
        h("div", { class: "ktv" }, quote, h("div", { class: "ktv-screen" }, h("p", { class: "ktv-head" }, "老師的點歌單"), h("ol", { class: "songlist" }, rows))), note);
      hide(quote, rows, note);
      return [
        () => reveal(title),
        () => reveal(quote),
        () => tl().fromTo(rows, { autoAlpha: 0, x: -24 }, { autoAlpha: 1, x: 0, duration: .35, stagger: .07 })
          .fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }),
      ];
    }});

    // 下課之後的您：三個 riso 印章風的小場景（拉胚、做菜、木工），點了會動，每個都是彩蛋
    list.push({ id: "hobby", bg: C.paper, fg: C.ink, tech: "circuit", mark: "MAKER", build(card, inner) {
      const svgNS = "http://www.w3.org/2000/svg";
      const art = (markup) => { const el = document.createElementNS(svgNS, "svg"); el.setAttribute("viewBox", "0 0 240 240"); el.setAttribute("aria-hidden", "true"); el.innerHTML = markup; return el; };
      const ring = (color) => `<circle cx="126" cy="126" r="100" fill="${color}"/><circle cx="114" cy="114" r="100" fill="none" stroke="#1c1a22" stroke-width="3"/>`;
      const wood = D.photos.find((x) => x.stem === E.woodwork_photo);
      const stations = [
        { label: "拉胚", verb: "轉一下", art: art(`${ring("#ff48b0")}
            <path class="spin" d="M44 158 q-12 -44 22 -76" stroke="#1c1a22" stroke-width="3" fill="none" stroke-linecap="round" opacity="0"/>
            <path class="spin" d="M196 158 q12 -44 -22 -76" stroke="#1c1a22" stroke-width="3" fill="none" stroke-linecap="round" opacity="0"/>
            <ellipse cx="120" cy="186" rx="74" ry="16" fill="#1c1a22"/>
            <ellipse class="wheel" cx="120" cy="176" rx="70" ry="15" fill="#fbfaf6" stroke="#1c1a22" stroke-width="3" stroke-dasharray="14 10"/>
            <g class="clay"><path d="M88 176 C78 146 96 132 102 110 C104 102 100 96 100 90 L140 90 C140 96 136 102 138 110 C144 132 162 146 152 176 Z" fill="#ff6c2f" stroke="#1c1a22" stroke-width="3"/>
            <ellipse cx="120" cy="90" rx="20" ry="5" fill="#b84a1c" stroke="#1c1a22" stroke-width="2.5"/>
            <path d="M100 128 q20 8 40 0 M96 150 q24 8 48 0" stroke="#1c1a22" stroke-width="2" fill="none" opacity=".35"/></g>`),
          play(svg) {
            const t = tl();
            t.to(svg.querySelector(".wheel"), { strokeDashoffset: -240, duration: 2, ease: "none" }, 0)
              .fromTo(svg.querySelector(".clay"), { scaleY: .35, scaleX: 1.3, transformOrigin: "50% 100%" }, { scaleY: 1, scaleX: 1, duration: 1.8, ease: "power2.out" }, 0)
              .fromTo(svg.querySelectorAll(".spin"), { opacity: 0 }, { opacity: 1, duration: .2, yoyo: true, repeat: 5 }, 0);
            egg("pottery", "拉胚", "轉盤轉起來，土就慢慢長高。");
            return t;
          } },
        { label: "做菜", verb: "翻一下", art: art(`${ring("#ffe800")}
            <g class="flames"><path d="M86 214 q-12 -20 0 -34 q12 14 0 34z" fill="#ff6c2f"/><path d="M116 216 q-14 -24 0 -40 q14 16 0 40z" fill="#ff48b0"/><path d="M146 214 q-12 -20 0 -34 q12 14 0 34z" fill="#ff6c2f"/></g>
            <g class="steam" opacity="0" stroke="#1c1a22" stroke-width="2.5" fill="none" stroke-linecap="round"><path d="M96 104 q-8 -12 0 -24 q8 -12 0 -24"/><path d="M124 100 q-8 -12 0 -24 q8 -12 0 -24"/></g>
            <g class="food"><g class="f1"><ellipse cx="94" cy="156" rx="17" ry="10" fill="#fff" stroke="#1c1a22" stroke-width="2"/><circle cx="96" cy="154" r="5.5" fill="#ff6c2f"/></g>
            <path class="f2" d="M118 158 q12 -24 30 -2" stroke="#ff48b0" stroke-width="10" fill="none" stroke-linecap="round"/>
            <g class="f3"><ellipse cx="150" cy="150" rx="13" ry="6" fill="#00a95c" stroke="#1c1a22" stroke-width="2" transform="rotate(-20 150 150)"/></g></g>
            <g class="pan"><ellipse cx="118" cy="170" rx="74" ry="20" fill="#1c1a22"/><ellipse cx="118" cy="164" rx="62" ry="13" fill="#3a3640"/><rect x="186" y="160" width="48" height="11" rx="5.5" fill="#1c1a22"/></g>`),
          play(svg) {
            const t = tl();
            t.fromTo(svg.querySelectorAll(".flames path"), { scaleY: .6, transformOrigin: "50% 100%" }, { scaleY: 1.25, duration: .15, yoyo: true, repeat: 5, stagger: .05 }, 0)
              .fromTo(svg.querySelector(".pan"), { rotate: -10, transformOrigin: "80% 60%" }, { rotate: 0, duration: .35, ease: "power2.out" }, 0);
            svg.querySelectorAll(".f1, .f2, .f3").forEach((f, i) => {
              t.fromTo(f, { y: 0, rotate: 0, transformOrigin: "50% 50%" }, { y: -86, rotate: 360, duration: .45, ease: "power2.out" }, .05 + i * .08)
                .to(f, { y: 0, duration: .4, ease: "bounce.out" }, .5 + i * .08);
            });
            t.fromTo(svg.querySelector(".steam"), { opacity: 0, y: 10 }, { opacity: 1, y: -6, duration: .6 }, .9).to(svg.querySelector(".steam"), { opacity: 0, duration: .5 }, 1.8);
            egg("cooking", "做菜", "翻鍋成功，今天加菜。");
            return t;
          } },
        { label: "木工", verb: "鋸一下", art: art(`${ring("#0078bf")}
            <rect x="52" y="160" width="12" height="44" fill="#1c1a22"/><rect x="174" y="160" width="12" height="44" fill="#1c1a22"/>
            <rect x="34" y="138" width="170" height="24" rx="2" fill="#d39b5b" stroke="#1c1a22" stroke-width="3"/>
            <path d="M48 150 h44 M110 146 h40 M160 154 h30" stroke="#a86c33" stroke-width="2.5" stroke-linecap="round"/>
            <rect x="136" y="128" width="40" height="8" rx="4" fill="#ffe800" stroke="#1c1a22" stroke-width="2" transform="rotate(-8 156 132)"/>
            <g class="saw"><polygon points="98,80 172,118 162,132 88,94" fill="#e7e3da" stroke="#1c1a22" stroke-width="3"/>
            <path d="M92 96 l6 4 l4 -2 l6 4 l4 -2 l6 4 l4 -2 l6 4 l4 -2 l6 4 l4 -2 l6 4" stroke="#1c1a22" stroke-width="1.5" fill="none"/>
            <rect x="68" y="68" width="32" height="26" rx="7" fill="#ff48b0" stroke="#1c1a22" stroke-width="3"/></g>`),
          play(svg, el) {
            const t = tl();
            t.fromTo(svg.querySelector(".saw"), { x: -12 }, { x: 16, duration: .17, repeat: 7, yoyo: true, ease: "sine.inOut" });
            const r = el.getBoundingClientRect();
            const cr = card.getBoundingClientRect();
            burst(card, { x: (r.left + r.width * .6 - cr.left) / cr.width, y: (r.top + r.height * .55 - cr.top) / cr.height, n: 26, colors: ["#d39b5b", "#ffe800", "#a86c33"], up: true, size: [4, 9] });
            if (wood && !card.querySelector(".polaroid-pop")) {
              setTimeout(() => {
                if (!card.isConnected || card.querySelector(".polaroid-pop")) return;
                const fig = h("figure", { class: "polaroid polaroid-pop" }, h("img", { alt: wood.caption, width: wood.w, height: wood.h }), h("figcaption", {}, wood.caption));
                Yixiu.setImage(fig.querySelector("img"), wood);
                tappable(fig, () => gsap.to(fig, { autoAlpha: 0, scale: .6, duration: .3, onComplete: () => fig.remove() }), "收起照片");
                card.append(fig);
                gsap.fromTo(fig, { autoAlpha: 0, scale: .3, rotate: 20 }, { autoAlpha: 1, scale: 1, rotate: 2, duration: .6, ease: "back.out(1.7)" });
              }, reduced ? 0 : 1100);
            }
            egg("woodwork", "木工", wood ? `${wood.date_label}，帶大學生做木工。點照片可以收起來。` : "鋸子拉一拉，木屑飛起來。");
            return t;
          } },
      ];
      const els = stations.map((st) => {
        const el = h("figure", { class: "hobby" }, st.art, h("figcaption", {}, h("span", { class: "hobby-label" }, st.label), h("span", { class: "hobby-verb" }, st.verb)));
        tappable(el, () => st.play(st.art, el), `${st.label}，點了會動`);
        return el;
      });
      const title = h("h2", { class: "card-title" }, "下課之後的您");
      const note = h("p", { class: "card-small" }, "三個都點點看");
      inner.append(h("p", { class: "card-kicker" }, "研究室外的另一份課表"), title, h("div", { class: "hobbies" }, els), note);
      hide(els, note);
      return [
        () => reveal(title),
        () => tl().fromTo(els, { autoAlpha: 0, y: 40, rotate: () => gsap.utils.random(-8, 8) }, { autoAlpha: 1, y: 0, rotate: 0, duration: .55, stagger: .15, ease: "back.out(1.6)" })
          .fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }),
      ];
    }});

    // 下一站（彩蛋：點「退休快樂！」、找到角落的咖啡杯）
    list.push({ bg: C.pink, fg: C.ink, last: true, tech: "constellation", build(card, inner) {
      blobs(card, [[C.yellow, 36, 58, 52], [C.blue, 18, -6, -6], [C.teal, 12, 80, 8, "sq"]]);
      const items = D.copy.next_stop.items.map((it) => h("span", { class: "tag-chip" }, it));
      const q = D.copy.next_stop.quotes.find((x) => msgOf(x.name));
      const quote = q ? h("blockquote", { class: "quote quote-s" }, `「${q.text}」`, h("cite", {}, q.name)) : null;
      const title = h("h2", { class: "card-title card-title-xl" }, "宜秀老師，", h("br"), "退休快樂！");
      const replay = h("button", { class: "btn btn-paper", type: "button" }, "從頭再看一次");
      const actions = h("div", { class: "card-actions" }, replay, h("a", { class: "btn btn-ink", href: "#board" }, "去佈告欄慢慢看"));
      const remain = h("p", { class: "card-small", id: "eggs-left" });
      inner.append(h("p", { class: "card-kicker" }, "下一站"), h("div", { class: "tags-cloud" }, items), quote, title, actions, remain,
        D.music ? h("p", { class: "card-small credit" }, "音樂：Kevin MacLeod（incompetech.com），CC BY 4.0") : null);
      replay.addEventListener("click", (e) => { e.stopPropagation(); show(0); });
      tappable(title, () => {
        burst(card, { x: .3, y: .55, n: 80 });
        egg("confetti", "灑花", "退休快樂。灑花不用錢，想灑幾次都可以。");
      }, "退休快樂");
      const ph = D.photos.find((x) => x.stem === E.coffee_photo);
      const mug = h("span", { class: "mug" });
      card.append(mug);
      tappable(mug, () => {
        if (ph && !card.querySelector(".polaroid-pop")) {
          const fig = h("figure", { class: "polaroid polaroid-pop" }, h("img", { alt: ph.caption, width: ph.w, height: ph.h }), h("figcaption", {}, ph.caption));
          Yixiu.setImage(fig.querySelector("img"), ph);
          tappable(fig, () => gsap.to(fig, { autoAlpha: 0, scale: .6, duration: .3, onComplete: () => fig.remove() }), "收起照片");
          card.append(fig);
          gsap.fromTo(fig, { autoAlpha: 0, scale: .3, rotate: -25 }, { autoAlpha: 1, scale: 1, rotate: -3, duration: .6, ease: "back.out(1.7)" });
        }
        egg("coffee", "隱藏版照片", "反戴帽子喝咖啡的老師。點照片可以收起來。");
      }, "咖啡杯");
      hide(quote, title, actions, remain);
      return [
        () => tl().fromTo(items, { autoAlpha: 0, y: -40 }, { autoAlpha: 1, y: 0, duration: .5, stagger: .1, ease: "bounce.out" }),
        () => reveal(quote),
        () => tl().fromTo(title, { autoAlpha: 0, scale: .6 }, { autoAlpha: 1, scale: 1, duration: .7, ease: "back.out(1.8)" })
          .call(() => burst(card, { x: .3, y: .6, n: 50 }))
          .add(reveal([actions, remain]), .5),
      ];
    }});

    return list;
  }


  /* ---------- 課程＝科技裝置 ---------- */
  function deviceKind(name) {
    if (/創意/.test(name)) return "printer";
    if (/互動/.test(name)) return "phone";
    if (/理論/.test(name)) return "reader";
    if (/統計|實驗/.test(name)) return "scope";
    if (/人工智慧|AI/i.test(name)) return "robot";
    return "scope";
  }
  function deviceSVG(kind) {
    const S = 'stroke="#1c1a22" stroke-width="2.5" stroke-linejoin="round"';
    if (kind === "printer") {
      const w = [30, 36, 38, 34, 26, 22, 28];
      const layers = w.map((ww, i) => `<rect class="layer" style="--i:${i}" x="${60 - ww / 2}" y="${84 - i * 6}" width="${ww}" height="6" rx="2" fill="${i % 2 ? "#ffe800" : "#ff6c2f"}" stroke="#1c1a22" stroke-width="1.5"/>`).join("");
      return `<svg viewBox="0 0 120 120" aria-hidden="true">
        <rect x="12" y="10" width="96" height="100" rx="8" fill="#fbfaf6" ${S}/>
        <rect x="20" y="20" width="80" height="7" rx="3" fill="#1c1a22"/>
        <rect x="20" y="92" width="80" height="8" rx="2" fill="#1c1a22"/>
        ${layers}
        <g class="dv-head"><rect x="49" y="27" width="22" height="13" rx="3" fill="#ff48b0" ${S}/><path d="M57 40 h6 l-3 6z" fill="#1c1a22"/></g>
      </svg>`;
    }
    if (kind === "phone") {
      return `<svg viewBox="0 0 120 120" aria-hidden="true">
        <rect x="34" y="6" width="52" height="108" rx="10" fill="#1c1a22"/>
        <rect x="39" y="15" width="42" height="88" rx="4" fill="#fbfaf6"/>
        <g class="dv-feed">
          <rect x="44" y="21" width="32" height="7" rx="3.5" fill="#0078bf"/>
          <rect x="44" y="33" width="32" height="18" rx="3" fill="#ffe800" stroke="#1c1a22" stroke-width="1.5"/>
          <rect x="44" y="55" width="32" height="18" rx="3" fill="#d4efd9" stroke="#1c1a22" stroke-width="1.5"/>
          <rect x="44" y="77" width="32" height="18" rx="3" fill="#ffd3e8" stroke="#1c1a22" stroke-width="1.5"/>
        </g>
        <rect class="dv-btn" x="48" y="86" width="24" height="10" rx="5" fill="#ff48b0" stroke="#1c1a22" stroke-width="1.5"/>
        <circle class="dv-tap" cx="60" cy="91" r="6" fill="none" stroke="#1c1a22" stroke-width="2"/>
        <rect x="54" y="9" width="12" height="3" rx="1.5" fill="#3a3640"/>
      </svg>`;
    }
    if (kind === "reader") {
      const lines = Array.from({ length: 8 }, (_, i) => `<rect x="34" y="${26 + i * 8}" width="${i % 3 === 2 ? 34 : 52}" height="3" rx="1.5" fill="#9a97a0"/>`).join("");
      return `<svg viewBox="0 0 120 120" aria-hidden="true">
        <rect x="20" y="8" width="80" height="104" rx="8" fill="#3a3640" ${S}/>
        <rect x="27" y="16" width="66" height="82" rx="2" fill="#ece8dc"/>
        ${lines}
        <rect class="dv-page" x="27" y="16" width="66" height="82" rx="2" fill="#f7f4ea" stroke="#c9c4b5" stroke-width="1"/>
        <text class="dv-pg" x="60" y="107" text-anchor="middle" font-size="8" font-family="IBM Plex Mono, monospace" fill="#fbfaf6">p.1</text>
      </svg>`;
    }
    if (kind === "robot") {
      return `<svg viewBox="0 0 120 120" aria-hidden="true">
        <line x1="60" y1="12" x2="60" y2="26" stroke="#1c1a22" stroke-width="2.5"/>
        <circle class="dv-led" cx="60" cy="10" r="5" fill="#ff48b0" stroke="#1c1a22" stroke-width="2"/>
        <rect x="30" y="26" width="60" height="44" rx="13" fill="#fbfaf6" ${S}/>
        <rect x="38" y="35" width="44" height="22" rx="8" fill="#1c1a22"/>
        <g class="dv-eyes"><circle cx="50" cy="46" r="4.5" fill="#00a95c"/><circle cx="70" cy="46" r="4.5" fill="#00a95c"/></g>
        <rect x="36" y="74" width="48" height="32" rx="7" fill="#0078bf" ${S}/>
        <circle cx="50" cy="90" r="3" fill="#ffe800"/><circle cx="60" cy="90" r="3" fill="#ff6c2f"/><circle cx="70" cy="90" r="3" fill="#ff48b0"/>
        <rect x="22" y="78" width="10" height="22" rx="5" fill="#fbfaf6" ${S}/>
        <rect class="dv-arm" x="88" y="78" width="10" height="22" rx="5" fill="#fbfaf6" ${S}/>
        <g class="dv-think"><circle cx="100" cy="24" r="13" fill="#ffe800" ${S}/><text x="100" y="29" text-anchor="middle" font-size="15" font-weight="800" fill="#1c1a22">!</text></g>
      </svg>`;
    }
    // scope：實驗與統計（螢幕上的長條圖慢慢變成常態分布）
    const H = [.12, .25, .45, .72, .95, .72, .45, .25, .12];
    const bars = H.map((hh, i) => `<rect class="dv-bar" style="--i:${i};--h:${hh};--r:${(.2 + ((i * 37) % 7) / 9).toFixed(2)}" x="${22 + i * 8.6}" y="22" width="6.6" height="46" fill="#ffe800"/>`).join("");
    return `<svg viewBox="0 0 120 120" aria-hidden="true">
      <rect x="10" y="12" width="100" height="70" rx="6" fill="#1c1a22"/>
      <rect x="16" y="18" width="88" height="56" rx="2" fill="#123640"/>
      ${bars}
      <path class="dv-curve" d="M20 66 C36 66 42 22 60 22 C78 22 84 66 100 66" fill="none" stroke="#ff48b0" stroke-width="2.5"/>
      <text class="dv-p" x="100" y="31" text-anchor="end" font-size="8" font-family="IBM Plex Mono, monospace" fill="#fbfaf6">p&lt;.05</text>
      <rect x="54" y="82" width="12" height="14" fill="#1c1a22"/><rect x="38" y="96" width="44" height="7" rx="3.5" fill="#1c1a22"/>
    </svg>`;
  }
  function runDevice(tile, kind) {
    if (!tile) return;
    tile.classList.remove("on");
    void tile.offsetWidth;   // 讓動畫可以重播
    tile.classList.add("on");
    if (kind === "reader") {
      const pg = tile.querySelector(".dv-pg");
      const o = { v: 1 };
      gsap.to(o, { v: (D.copy.facts && D.copy.facts.pages_per_week) || 80, duration: 1.8, ease: "power1.inOut", onUpdate: () => { pg.textContent = `p.${Math.round(o.v)}`; } });
    }
  }

  /* ---------- 宜秀老師小人：Q 版大頭，眼睛跟著游標、會眨眼，換頁時一路跳過去；點他會說一句同學記下的話 ---------- */
  // 每個科技場景換一種載體：卡通、線稿、線框＋VR、像素、羊毛氈、水彩（照同學給的參考圖）
  const AV_STYLE = {
    constellation: ["felt", "bulb"], circuit: ["line"], browser: ["line"], cursor: ["flat"], scan: ["water", "book"],
    grid3d: ["wire", "headset"], viewfinder: ["flat", "box"], pixels: ["pixel"], audio: ["flat", "mic"],
  };
  const PIXEL = [
    "......DDDD......", "...DDHHHHHHDD...", "..DHHHHHHHHHHD..", "..HHHSSSSSSHHH..", ".SHSSSSSSSSSSHS.",
    ".SSGGGGSSGGGGSS.", ".SSGWEGGGGWEGSS.", ".SSGGGGSSGGGGSS.", ".SRRSSSSSSSSRRS.", "..SSSSMMMMSSSS..", "...SSSSMMSSSS...",
    "....NNLLLLNN....", "..NNNNLLLLNNNN..", ".NNNNNNLLNNNNNN.", ".NNNNNNNNNNNNNN.", ".LNNNNNNNNNNNNL.", ".SNNNNNNNNNNNNS.",
    "..NNNNNNNNNNNN..", "...KKKKKKKKKK...", "...KKKK..KKKK...", "...KKKK..KKKK...", "..BBBBB..BBBBB..",
  ];
  const PIXEL_C = { D: "#6e6c73", H: "#8f8d93", S: "#f6cfa8", G: "#1c1a22", W: "#ffffff", E: "#1c1a22", R: "#ff9fb0", M: "#7a2e2e", N: "#24345f", L: "#cfe3f7", K: "#d2b07a", B: "#5b3a26" };
  function avatarMarkup() {
    const px = PIXEL.flatMap((row, y) => [...row].map((c, x) => (PIXEL_C[c] ? `<rect x="${x * 5}" y="${y * 5}" width="5" height="5" fill="${PIXEL_C[c]}"/>` : ""))).join("");
    return `
      <span class="av-shadow"></span>
      <span class="av-body">
        <svg class="av-svg" viewBox="0 0 100 130" aria-hidden="true">
          <defs>
            <pattern id="av-stripe" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#e6f0fb"/><rect width="1.1" height="3" fill="#6f9fd6"/></pattern>
            <filter id="av-felt" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="4" result="n"/>
              <feDisplacementMap in="SourceGraphic" in2="n" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="fuzzy"/>
              <feColorMatrix in="n" type="saturate" values="0" result="g"/>
              <feComponentTransfer in="g" result="g2"><feFuncR type="linear" slope=".35" intercept=".72"/><feFuncG type="linear" slope=".35" intercept=".72"/><feFuncB type="linear" slope=".35" intercept=".72"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer>
              <feComposite in="g2" in2="fuzzy" operator="in" result="tex"/>
              <feBlend in="fuzzy" in2="tex" mode="multiply"/>
            </filter>
            <filter id="av-water" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="7" result="n"/>
              <feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" result="d"/>
              <feGaussianBlur in="d" stdDeviation=".45"/>
            </filter>
          </defs>
          <g class="leg leg-b"><rect x="37" y="94" width="12" height="20" rx="3" class="pants"/><path class="crease" d="M43 98 v13"/><path class="shoe" d="M35 113 h14 a3 3 0 0 1 3 3 v2 a2 2 0 0 1 -2 2 h-16 a3.5 3.5 0 0 1 1 -7z"/></g>
          <g class="leg leg-f"><rect x="51" y="94" width="12" height="20" rx="3" class="pants"/><path class="crease" d="M57 98 v13"/><path class="shoe" d="M51 113 h14 a3.5 3.5 0 0 1 1 7 h-16 a2 2 0 0 1 -2 -2 v-2 a3 3 0 0 1 3 -3z"/></g>
          <g class="arm arm-b"><rect x="21" y="63" width="12" height="24" rx="6" class="sweater"/><rect x="21.5" y="84" width="11" height="5" rx="2" class="cuff"/><circle cx="27" cy="92" r="5" class="skin"/></g>
          <path class="sweater" d="M31 67 C31 61 37 58 43 58 L57 58 C63 58 69 61 69 67 L71 92 C71 95 69 97 66 97 L34 97 C31 97 29 95 29 92 Z"/>
          <rect x="29.5" y="90" width="41" height="7" rx="3" class="hem"/>
          <path class="rib" d="M34 91.5 v4 M38 91.5 v4 M42 91.5 v4 M46 91.5 v4 M50 91.5 v4 M54 91.5 v4 M58 91.5 v4 M62 91.5 v4 M66 91.5 v4"/>
          <path class="cuff" d="M42 58 L50 73 L58 58 Z"/>
          <path class="cuff" d="M42.5 57.5 L37.5 64 L47 62.5 Z"/><path class="cuff" d="M57.5 57.5 L62.5 64 L53 62.5 Z"/>
          <path class="vline" d="M40.5 58.5 L50 75 L59.5 58.5"/>
          <g class="arm arm-f"><rect x="67" y="63" width="12" height="24" rx="6" class="sweater"/><rect x="67.5" y="84" width="11" height="5" rx="2" class="cuff"/><circle cx="73" cy="92" r="5" class="skin"/></g>
          <g class="prop book"><rect x="54" y="68" width="18" height="24" rx="2" fill="#8a5a3a" stroke="#1c1a22" stroke-width="1.6"/><path d="M57 68 v24" stroke="#5e3c26" stroke-width="1.4"/><rect x="60" y="74" width="9" height="3" rx="1" fill="#e6c88f"/></g>
          <g class="prop mic"><rect x="70.5" y="79" width="5" height="17" rx="2.5" fill="#1c1a22"/><circle cx="73" cy="76" r="5.5" fill="#c9c4bb" stroke="#1c1a22" stroke-width="1.6"/><path d="M69 76 h8 M73 71.5 v9" stroke="#8d887f" stroke-width=".8"/></g>
          <g class="head">
            <ellipse cx="26" cy="40" rx="5" ry="7" class="skin"/><ellipse cx="74" cy="40" rx="5" ry="7" class="skin"/>
            <path class="ear-in" d="M27 37 q-2 3 0 6 M73 37 q2 3 0 6"/>
            <ellipse cx="50" cy="38" rx="24" ry="22.5" class="skin"/>
            <path class="hair" d="M26.5 37 C24 19 35 10 50 10 C65 10 76 19 73.5 37 C72 31 70 27.5 67 25.5 C59 28 41 28 33 25.5 C30 27.5 28 31 26.5 37 Z"/>
            <path class="hair-dark" d="M32 21 C37 13.5 63 13.5 68 21 C60 18.5 40 18.5 32 21 Z"/>
            <path class="hair-line" d="M37 17 l2 4 M44 14 l1 4.5 M51 13.5 l0 4.5 M58 14.5 l-1 4.5 M64 17 l-2 3.5"/>
            <path class="brow" d="M36 29.5 q5 -2.2 9.5 0 M54.5 29.5 q5 -2.2 9.5 0"/>
            <g class="eyes"><ellipse class="eye" cx="40.5" cy="38" rx="3.1" ry="3.5"/><ellipse class="eye" cx="59.5" cy="38" rx="3.1" ry="3.5"/><circle class="eye-hi" cx="41.6" cy="36.7" r="1.1"/><circle class="eye-hi" cx="60.6" cy="36.7" r="1.1"/></g>
            <path class="eye-happy" d="M37.5 39 q3 -4 6 0 M56.5 39 q3 -4 6 0"/>
            <g class="glasses"><rect x="33" y="32" width="15" height="11.5" rx="3"/><rect x="52" y="32" width="15" height="11.5" rx="3"/><path d="M48 36 h4 M33 35.5 l-6.5 -1.5 M67 35.5 l6.5 -1.5"/></g>
            <ellipse class="blush" cx="34" cy="48.5" rx="4.5" ry="2.6"/><ellipse class="blush" cx="66" cy="48.5" rx="4.5" ry="2.6"/>
            <path class="nose" d="M48.5 44.5 q1.5 2 3 0"/>
            <path class="mouth" d="M44 50 q6 5.5 12 0"/>
            <g class="mouth-o"><path d="M43 49 q7 0.5 14 0 q-1 9.5 -7 9.5 q-6 0 -7 -9.5z" fill="#7a2e2e" stroke="#1c1a22" stroke-width="1.4"/><ellipse cx="50" cy="55.5" rx="3.6" ry="2" fill="#ff8a9b"/></g>
          </g>
          <g class="prop headset"><rect x="29" y="29" width="42" height="17" rx="7"/><path d="M29 36 h-4 M71 36 h4"/><path class="lens-glow" d="M36 37.5 h28"/></g>
          <g class="prop bulb"><path class="rays" d="M84 4 v-3 M93 9 l3 -2 M75 9 l-3 -2 M96 18 h3 M72 18 h-3"/><circle cx="84" cy="16" r="7" fill="#ffe800" stroke="#1c1a22" stroke-width="1.6"/><rect x="81" y="22" width="6" height="4" rx="1" fill="#c9c4bb" stroke="#1c1a22" stroke-width="1.2"/></g>
        </svg>
        <svg class="av-pixel" viewBox="0 0 80 110" aria-hidden="true" shape-rendering="crispEdges">${px}</svg>
      </span>
      <span class="av-say" hidden></span>
      <span class="av-tag">宜秀老師 99%</span>`;
  }

  let avX = -80, sayIdx = 0, sayTimer = null;
  function avatarLines() {
    return (D.copy.golden_quotes || []).filter((q) => msgOf(q.name)).map((q) => q.text);
  }
  function say(text, ms = 2800) {
    const av = $("avatar");
    if (!av || !text) return;
    const b = av.querySelector(".av-say");
    b.textContent = text;
    b.hidden = false;
    av.classList.toggle("say-left", avX > $("story").clientWidth / 2);
    av.classList.add("talking");
    gsap.fromTo(b, { autoAlpha: 0, y: 8, scale: .9 }, { autoAlpha: 1, y: 0, scale: 1, duration: .3, ease: "back.out(2)" });
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { b.hidden = true; av.classList.remove("talking"); }, ms);
  }
  function pokeAvatar() {
    const av = $("avatar");
    if (!av) return;
    const body = av.querySelector(".av-body");
    const lines = avatarLines();
    if (lines.length) say(`「${lines[sayIdx++ % lines.length]}」`);
    av.classList.add("happy", "waving");
    clearTimeout(pokeAvatar.t);
    pokeAvatar.t = setTimeout(() => av.classList.remove("happy", "waving"), 2600);
    if (reduced) return;
    gsap.timeline({ overwrite: true })
      .to(body, { y: -34, rotation: 360 * (Math.random() < .5 ? 1 : -1), duration: .45, ease: "power2.out" })
      .to(body, { y: 0, duration: .32, ease: "bounce.out" })
      .set(body, { rotation: 0 });
  }
  function lookAt(cx, cy) {
    const av = $("avatar");
    if (!av) return;
    const r = av.getBoundingClientRect();
    const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height * .3);
    const d = Math.hypot(dx, dy) || 1;
    const face = parseFloat(av.style.getPropertyValue("--face")) || 1;
    av.style.setProperty("--ex", ((dx / d) * 2.2 * face).toFixed(2));
    av.style.setProperty("--ey", ((dy / d) * 1.8).toFixed(2));
  }
  function moveAvatar(i, dir, def) {
    const av = $("avatar");
    if (!av) return;
    const [style, prop] = def.id === "hobby" || def.last ? ["flat"] : (AV_STYLE[def.tech] || ["flat"]);
    av.className = `avatar s-${style}${prop ? ` p-${prop}` : ""}`;
    av.style.color = def.fg;
    const W = $("story").clientWidth;
    const x = 16 + (W - 96) * (slides.length > 1 ? i / (slides.length - 1) : 0);
    av.style.setProperty("--face", dir < 0 ? -1 : 1);
    av.querySelector(".av-say").hidden = true;
    const from = avX;
    avX = x;
    if (reduced) { gsap.set(av, { x }); return; }
    // 一路跳過去：距離越遠跳越多下，落地時壓扁一下
    const body = av.querySelector(".av-body");
    const hops = Math.max(2, Math.min(5, Math.round(Math.abs(x - from) / 110)));
    av.classList.add("walking", "happy");
    gsap.to(av, { x, duration: hops * .3, ease: "none", overwrite: true, onComplete: () => av.classList.remove("walking", "happy") });
    const tl = gsap.timeline({ overwrite: true });
    for (let k = 0; k < hops; k++) {
      tl.to(body, { y: -20, scaleY: 1.06, scaleX: .95, duration: .15, ease: "power2.out" })
        .to(body, { y: 0, scaleY: 1, scaleX: 1, duration: .15, ease: "power2.in" });
    }
    tl.to(body, { scaleY: .86, scaleX: 1.12, duration: .08, ease: "power1.out" })
      .to(body, { scaleY: 1, scaleX: 1, duration: .3, ease: "elastic.out(1.2, .4)" });
  }

  /* ---------- 換頁 ---------- */

  /* 內容比畫面高（矮手機、橫放）時，整頁等比例縮小，不讓字被切掉 */
  function fit(card, inner) {
    const cs = getComputedStyle(card);
    const availH = card.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const need = inner.scrollHeight;
    if (need > availH && availH > 0) {
      inner.style.transform = `scale(${Math.max(.5, availH / need)})`;
      inner.style.transformOrigin = "center center";
    }
  }

  /* 點下去的地方泛起一圈漣漪 */
  function ripple(x, y) {
    if (reduced || x == null) return;
    const r = h("span", { class: "ripple", "aria-hidden": "true" });
    r.style.left = `${x}px`;
    r.style.top = `${y}px`;
    $("story").append(r);
    gsap.fromTo(r, { scale: 0, opacity: .6 }, { scale: 1, opacity: 0, duration: .6, ease: "power2.out", onComplete: () => r.remove() });
  }

  /* 視差：色塊和內容跟著游標／手指輕輕移動（每個色塊深度不同） */
  let px = 0;
  let py = 0;
  function setupParallax(card) {
    card.querySelectorAll(".blob").forEach((b, i) => b.style.setProperty("--d", String(.7 + (i % 3) * .45)));
    card.style.setProperty("--px", px * 24);
    card.style.setProperty("--py", py * 24);
  }
  function onPointerMove(e) {
    if (reduced || !running) return;
    px = (e.clientX / innerWidth - .5) * 2;
    py = (e.clientY / innerHeight - .5) * 2;
    const card = $("story-stage").lastElementChild;
    if (card) gsap.to(card, { "--px": px * 24, "--py": py * 24, duration: .8, ease: "power3.out", overwrite: "auto" });
    lookAt(e.clientX, e.clientY);
  }

  function updateNav() {
    if (!slides.length) return;
    const last = idx === slides.length - 1;
    $("story-count").textContent = `${idx + 1}／${slides.length}`;
    $("story-prev").disabled = idx === 0;
    $("story-next").disabled = last;
    $("story-hint").hidden = last;
    gsap.to("#story-progress-fill", { width: `${((idx + 1) / slides.length) * 100}%`, duration: .4 });
    const left = $("eggs-left");
    if (left) {
      const n = EGGS.length - found.size;
      left.textContent = n > 0 ? `還有 ${n} 顆彩蛋沒找到喔` : "彩蛋全部找到了";
    }
  }

  let master = null;
  let busy = false;

  /* 換到第 i 頁：新的一頁從點擊的位置以圓形擴散開來，舊的一頁縮小淡出；
     這一頁的段落會一段接一段自動播完，不用一直點 */
  function show(i, { built = false, dir = 1, at = null } = {}) {
    if (i < 0 || i >= slides.length) return;
    idx = i;
    const stage = $("story-stage");
    const old = stage.lastElementChild;
    const oldMaster = master;
    const def = slides[i];
    const inner = h("div", { class: "card-inner" });
    const card = h("article", { class: "story-card", style: `--card-bg:${def.bg};--card-fg:${def.fg}`, "aria-live": "polite" }, inner);
    if (def.mark) card.prepend(h("span", { class: "mark", "aria-hidden": "true" }, def.mark));
    if (window.TechBG && def.tech) TechBG.mount(card, def.tech, { fg: def.fg, bg: def.bg, still: reduced });
    stage.append(card);
    steps = def.build(card, inner) || [];
    fit(card, inner);
    setupParallax(card);

    master = gsap.timeline({ paused: true });
    steps.forEach((s, k) => {
      const t = s(built || reduced);
      if (t) master.add(t, k === 0 ? 0 : `>${def.gap ?? .2}`);
    });

    const cleanup = () => {
      if (old) { if (window.TechBG) TechBG.unmount(old); old.remove(); }
      if (oldMaster) oldMaster.kill();
    };
    if (old && !reduced) {
      busy = true;
      const W = innerWidth;
      const H = innerHeight;
      const pt = at || (dir > 0 ? { x: W * .82, y: H * .5 } : { x: W * .12, y: H * .5 });
      const R = Math.hypot(Math.max(pt.x, W - pt.x), Math.max(pt.y, H - pt.y)) + 20;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        gsap.killTweensOf(card, "clipPath");
        card.style.clipPath = "";
        cleanup();
        busy = false;
      };
      gsap.fromTo(card, { clipPath: `circle(0px at ${pt.x}px ${pt.y}px)` }, {
        clipPath: `circle(${R}px at ${pt.x}px ${pt.y}px)`, duration: .7, ease: "power3.inOut", onComplete: done,
      });
      // 保險：瀏覽器把動畫降速時（背景分頁、省電模式），時間到也一定完成換頁
      setTimeout(done, 900);
      const oi = old.querySelector(".card-inner");
      if (oi) gsap.to(oi, { scale: .88, autoAlpha: 0, duration: .45, ease: "power2.in" });
      if (built) master.progress(1);
      else gsap.delayedCall(.3, () => master.play());
    } else {
      cleanup();
      if (built || reduced) master.progress(1);
      else master.play();
    }
    updateNav();
    moveAvatar(i, dir, def);
    window.dispatchEvent(new CustomEvent("story:slide", { detail: { index: i, last: !!def.last } }));
  }

  function next(at) {
    if (busy || idx >= slides.length - 1) return;
    show(idx + 1, { at });
  }

  function prev() {
    if (busy || idx <= 0) return;
    show(idx - 1, { built: true, dir: -1 });
  }

  function onKey(e) {
    if (!running || e.metaKey || e.ctrlKey || e.altKey) return;
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) {
      if (e.target.closest && e.target.closest(".tappable, button, a, [role=button]")) return;
      e.preventDefault(); next();
    } else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key === "Home") { e.preventDefault(); show(0); }
    else if (e.key === "Escape") { location.hash = "#home"; }
    else if (/^[0-9]$/.test(e.key)) {
      typed = (typed + e.key).slice(-3);
      const E = D.copy.eggs || {};
      if (typed === "813" && E.password) egg("password", "研究室密碼", `「${E.password.text}」— ${E.password.name}`);
    }
  }

  let resizeTimer = null;
  function start(data, startId) {
    D = data;
    slides = defs();
    if (!bound) {
      bound = true;
      $("story-stage").addEventListener("click", (e) => {
        if (e.target.closest("a, button, .tappable, .film-wrap")) return;
        ripple(e.clientX, e.clientY);
        next({ x: e.clientX, y: e.clientY });
      });
      $("story-next").addEventListener("click", (e) => { e.stopPropagation(); next(); });
      $("story-prev").addEventListener("click", (e) => { e.stopPropagation(); prev(); });
      document.addEventListener("keydown", onKey);
      $("story").addEventListener("pointermove", onPointerMove);
      // 轉向或縮放視窗後，重排這一頁（直接顯示完整內容）
      window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (!running) return;
          $("story-stage").replaceChildren();
          show(idx, { built: true });
        }, 250);
      });
    }
    running = true;
    busy = false;
    if (!$("avatar")) {
      const av = h("div", { class: "avatar", id: "avatar" });
      av.innerHTML = avatarMarkup();
      const body = av.querySelector(".av-body");
      body.setAttribute("role", "button");
      body.setAttribute("tabindex", "0");
      body.setAttribute("aria-label", "宜秀老師小人：點一下，聽他說一句");
      body.addEventListener("click", (e) => { e.stopPropagation(); ripple(e.clientX, e.clientY); pokeAvatar(); });
      body.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); pokeAvatar(); } });
      $("story").append(av);
      gsap.set(av, { x: -80 });
      avX = -80;
    }
    updateEggCount();
    $("story-stage").replaceChildren();
    const at = startId ? slides.findIndex((s) => s.id === startId) : 0;
    show(Math.max(0, at));
  }

  function stop() {
    running = false;
    if (master) master.kill();
    if (window.TechBG) TechBG.unmountAll();
    $("story-stage").replaceChildren();
    $("story-toast").hidden = true;
  }

  return { start, stop };
})();
