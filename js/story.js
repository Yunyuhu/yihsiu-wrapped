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

  const EGGS = ["password", "intuitive", "meeting", "question", "tea", "tissue", "pottery", "cooking", "woodwork", "confetti", "coffee"];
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

  function blobs(card, list) {
    for (const [color, size, x, y, shape] of list) {
      const b = h("span", { class: "blob", "aria-hidden": "true" });
      b.style.cssText = `background:${color};width:${size}vmax;height:${size}vmax;left:${x}%;top:${y}%;` +
        (shape === "sq" ? "border-radius:0;" : "");
      card.append(b);
    }
    return [...card.querySelectorAll(".blob")];
  }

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

    // 封面
    list.push({ id: "cover", bg: C.pink, fg: C.ink, build(card, inner) {
      const bs = blobs(card, [[C.yellow, 40, 55, -15], [C.blue, 22, -8, 65], [C.teal, 14, 70, 70, "sq"]]);
      const title = h("h2", { class: "card-title card-title-xl" }, "宜秀老師的", h("br"), "政大十年");
      const kicker = h("p", { class: "card-kicker" }, "DCT ／ 2017 — 2026");
      const lede = h("p", { class: "card-text" }, `${S.people} 位學生、${S.photos} 張照片、${F.course_records} 次開課，一起倒帶。`);
      const tip = h("p", { class: "card-small" }, `點一下畫面（或按 → 鍵）換下一頁，← 回上一頁。裡面藏了 ${EGGS.length} 顆彩蛋：有的要點，有的要在鍵盤上打字。`);
      inner.append(kicker, title, lede, tip);
      hide(lede, tip);
      return [
        () => tl().from(bs, { scale: 0, duration: .9, stagger: .12, ease: "back.out(1.6)" })
          .fromTo([kicker, title], { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .7, stagger: .15 }, .2),
        () => reveal([lede, tip], { stagger: .3 }),
      ];
    }});

    // 2017
    list.push({ bg: C.blue, fg: C.paper, build(card, inner) {
      const [b] = blobs(card, [[C.pink, 30, 60, 55]]);
      const big = h("div", { class: "big-num" }, "2017");
      const kicker = h("p", { class: "card-kicker" }, F.join);
      const text = h("p", { class: "card-text" }, `${F.industry}之後，您回到母校政大。`);
      const sticker = h("p", { class: "sticker" }, "研究大樓 813 開張");
      inner.append(kicker, big, text, sticker);
      hide(text, sticker);
      return [
        () => tl().fromTo([kicker, big], { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: .7, stagger: .15 })
          .from(b, { x: 200, duration: 1, ease: "power2.out" }, 0),
        () => reveal(text),
        () => tl().fromTo(sticker, { autoAlpha: 0, scale: 2.4, rotate: -20 }, { autoAlpha: 1, scale: 1, rotate: -4, duration: .5, ease: "back.out(2.5)" }),
      ];
    }});

    // 107 次課（彩蛋：連點三下數字）
    list.push({ bg: C.yellow, fg: C.ink, build(card, inner) {
      blobs(card, [[C.orange, 26, -10, -10], [C.teal, 18, 75, 72]]);
      const n = h("span", {}, "0");
      const num = h("div", { class: "big-num" }, n, h("small", {}, "次課"));
      const kicker = h("p", { class: "card-kicker" }, "這十年，您一共開了");
      const text = h("p", { class: "card-text" }, `橫跨 ${F.semesters} 個學期。同一門課跨學程合開的，各算一次。`);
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

    // 最常開的課（彩蛋：點「人機互動設計」）
    list.push({ bg: C.teal, fg: C.paper, build(card, inner) {
      const max = Math.max(...F.top_courses.map((c) => c[1]));
      const rows = F.top_courses.map(([name, n], i) => h("li", {},
        h("span", { class: "n" }, i + 1), h("span", {}, name), h("span", { class: "v" }, `${n} 次`),
        h("span", { class: "bar", style: `width:${(n / max) * 100}%` })));
      const ol = h("ol", { class: "rank" }, rows);
      const title = h("h2", { class: "card-title" }, "人機互動設計");
      const stamp = h("span", { class: "stamp", "aria-hidden": "true" }, "不能說「很直覺」");
      const kicker = h("p", { class: "card-kicker" }, "您最常開的課，第一名是…");
      inner.append(kicker, title, ol, stamp);
      hide(title, rows, stamp);
      tappable(title, () => {
        gsap.fromTo(stamp, { autoAlpha: 0, scale: 3, rotate: -30 }, { autoAlpha: 1, scale: 1, rotate: -8, duration: .45, ease: "back.out(2)" });
        if (E.intuitive) egg("intuitive", "人機互動第一課", `「${sentenceOf(E.intuitive.name, E.intuitive.text)}」— ${E.intuitive.name}`);
      }, "人機互動設計");
      return [
        () => reveal(kicker),
        () => reveal(rows.slice(1).reverse(), { stagger: .25 }),
        () => tl().fromTo([rows[0], title], { autoAlpha: 0, scale: .7 }, { autoAlpha: 1, scale: 1, duration: .6, ease: "back.out(2)" }),
      ];
    }});

    // 321（彩蛋：點「1」）
    list.push({ id: "321", bg: C.orange, fg: C.ink, build(card, inner) {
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
    if (q321.length) list.push({ bg: C.purple, fg: C.paper, gap: .6, build(card, inner) {
      const quotes = q321.map((q) => h("blockquote", { class: "quote" }, `「${q.text}」`, h("cite", {}, cite(q.name))));
      inner.append(h("p", { class: "card-kicker" }, "被 321 洗禮過的人說"), h("div", { class: "mini-quotes" }, quotes));
      hide(quotes);
      return quotes.map((q) => () => reveal(q));
    }});

    // 指導論文
    if (S.theses_total) list.push({ bg: C.blue, fg: C.paper, build(card, inner) {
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
    if (D.topics && D.topics.length) list.push({ bg: C.ink, fg: C.paper, build(card, inner) {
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
    if (places.length) list.push({ id: "places", bg: C.teal, fg: C.paper, gap: .45, build(card, inner) {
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
    if (nicks.length) list.push({ bg: C.pink, fg: C.ink, build(card, inner) {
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
    if (gq.length) list.push({ bg: C.paper, fg: C.ink, gap: 1.9, build(card, inner) {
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
    if (ach.length) list.push({ bg: C.orange, fg: C.ink, build(card, inner) {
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
    list.push({ bg: C.purple, fg: C.paper, build(card, inner) {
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
    if (shots.length) list.push({ bg: C.ink, fg: C.paper, build(card, inner) {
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
    list.push({ bg: C.blue, fg: C.paper, build(card, inner) {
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

    // 世界各地
    const world = D.copy.world.filter((w) => msgOf(w.name));
    if (world.length) list.push({ bg: C.yellow, fg: C.ink, build(card, inner) {
      const places = [...new Set(world.map((w) => w.place))];
      const quotes = world.slice(0, 4).map((w) => h("blockquote", { class: "quote" }, `「${w.text}」`, h("cite", {}, `${w.name}・${w.place}`)));
      const title = h("h2", { class: "card-title" }, places.join("、"));
      inner.append(h("p", { class: "card-kicker" }, "您的學生現在散在"), title, h("div", { class: "mini-quotes" }, quotes));
      hide(quotes);
      return [
        () => reveal(title),
        () => reveal(quotes, { stagger: .3 }),
      ];
    }});

    // 下班後的您：三個可以點的小場景（拉胚、做菜、木工），每個都是彩蛋
    list.push({ id: "hobby", bg: C.green, fg: C.ink, build(card, inner) {
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = (markup) => { const el = document.createElementNS(svgNS, "svg"); el.setAttribute("viewBox", "0 0 200 160"); el.setAttribute("aria-hidden", "true"); el.innerHTML = markup; return el; };
      const wood = D.photos.find((x) => x.stem === E.woodwork_photo);
      const stations = [
        { id: "pottery", label: "拉胚", art: svg(`
            <ellipse cx="100" cy="136" rx="74" ry="14" fill="#1c1a22"/>
            <ellipse class="wheel" cx="100" cy="122" rx="64" ry="13" fill="#00838a" stroke="#1c1a22" stroke-width="3" stroke-dasharray="12 9"/>
            <g class="clay"><path d="M70 122 C64 96 80 82 86 64 L114 64 C120 82 136 96 130 122 Z" fill="#ff6c2f" stroke="#1c1a22" stroke-width="3"/>
            <ellipse cx="100" cy="64" rx="14" ry="4" fill="#b84a1c" stroke="#1c1a22" stroke-width="2"/></g>`),
          play(el) {
            const t = tl();
            t.to(el.querySelector(".wheel"), { strokeDashoffset: -210, duration: 2, ease: "none" }, 0)
              .fromTo(el.querySelector(".clay"), { scaleY: .35, scaleX: 1.25, transformOrigin: "50% 100%" }, { scaleY: 1, scaleX: 1, duration: 1.8, ease: "power2.out" }, 0);
            egg("pottery", "拉胚", "轉盤轉起來，土就慢慢長高。");
            return t;
          } },
        { id: "cooking", label: "做菜", art: svg(`
            <g class="food"><g class="f1"><circle cx="70" cy="106" r="13" fill="#fff" stroke="#1c1a22" stroke-width="2"/><circle cx="70" cy="106" r="5" fill="#ffe800"/></g>
            <path class="f2" d="M92 110 q12 -20 26 0" stroke="#ff48b0" stroke-width="9" fill="none" stroke-linecap="round"/>
            <ellipse class="f3" cx="128" cy="104" rx="10" ry="5" fill="#00838a" stroke="#1c1a22" stroke-width="2"/></g>
            <g class="pan"><ellipse cx="96" cy="118" rx="66" ry="18" fill="#1c1a22"/><rect x="158" y="112" width="40" height="10" rx="5" fill="#1c1a22"/></g>`),
          play(el) {
            const t = tl();
            t.fromTo(el.querySelector(".pan"), { rotate: -10, transformOrigin: "80% 60%" }, { rotate: 0, duration: .3, ease: "power2.out" }, 0);
            el.querySelectorAll(".f1, .f2, .f3").forEach((f, i) => {
              t.fromTo(f, { y: 0, rotate: 0, transformOrigin: "50% 50%" }, { y: -78, rotate: 360, duration: .45, ease: "power2.out" }, .05 + i * .08)
                .to(f, { y: 0, duration: .4, ease: "bounce.out" }, .5 + i * .08);
            });
            egg("cooking", "做菜", "翻鍋成功，今天加菜。");
            return t;
          } },
        { id: "woodwork", label: "木工", art: svg(`
            <rect x="30" y="120" width="10" height="32" fill="#1c1a22"/><rect x="160" y="120" width="10" height="32" fill="#1c1a22"/>
            <rect x="18" y="104" width="164" height="18" fill="#d39b5b" stroke="#1c1a22" stroke-width="3"/>
            <path d="M40 113 h40 M100 111 h50" stroke="#a86c33" stroke-width="2"/>
            <g class="saw"><polygon points="86,58 156,92 146,104 76,72" fill="#e7e3da" stroke="#1c1a22" stroke-width="3"/>
            <rect x="60" y="48" width="28" height="22" rx="6" fill="#ff48b0" stroke="#1c1a22" stroke-width="3"/></g>`),
          play(el, btn) {
            const t = tl();
            t.fromTo(el.querySelector(".saw"), { x: -10 }, { x: 14, duration: .18, repeat: 7, yoyo: true, ease: "sine.inOut" });
            const r = btn.getBoundingClientRect();
            const cr = card.getBoundingClientRect();
            t.call(() => burst(card, { x: (r.left + r.width * .7 - cr.left) / cr.width, y: (r.top + r.height * .6 - cr.top) / cr.height, n: 24, colors: ["#d39b5b", "#ffe800", "#a86c33"], up: true, size: [4, 8] }), null, .2);
            if (wood && !card.querySelector(".polaroid-pop")) {
              // 照片晚一點跳出來（不綁在動畫時間軸上，背景分頁也一定會出現）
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
      const btns = stations.map((st) => {
        const b = h("div", { class: "hobby" }, st.art, h("span", { class: "hobby-label" }, st.label));
        tappable(b, () => st.play(st.art, b), `${st.label}，點了會動`);
        return b;
      });
      const title = h("h2", { class: "card-title" }, "下課之後的您");
      const note = h("p", { class: "card-small" }, "三樣東西都可以點點看");
      inner.append(h("p", { class: "card-kicker" }, "研究室外的另一份課表"), title, h("div", { class: "hobbies" }, btns), note);
      hide(btns, note);
      return [
        () => reveal(title),
        () => tl().fromTo(btns, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .5, stagger: .15, ease: "back.out(1.6)" })
          .fromTo(note, { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }),
      ];
    }});

    // 下一站（彩蛋：點「退休快樂！」、找到角落的咖啡杯）
    list.push({ bg: C.pink, fg: C.ink, last: true, build(card, inner) {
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
    stage.append(card);
    steps = def.build(card, inner) || [];
    fit(card, inner);
    setupParallax(card);

    master = gsap.timeline({ paused: true });
    steps.forEach((s, k) => {
      const t = s(built || reduced);
      if (t) master.add(t, k === 0 ? 0 : `>${def.gap ?? .2}`);
    });

    const cleanup = () => { if (old) old.remove(); if (oldMaster) oldMaster.kill(); };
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
      if (e.target.closest && e.target.closest(".tappable, button, a")) return;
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
    updateEggCount();
    $("story-stage").replaceChildren();
    const at = startId ? slides.findIndex((s) => s.id === startId) : 0;
    show(Math.max(0, at));
  }

  function stop() {
    running = false;
    if (master) master.kill();
    $("story-stage").replaceChildren();
    $("story-toast").hidden = true;
  }

  return { start, stop };
})();
