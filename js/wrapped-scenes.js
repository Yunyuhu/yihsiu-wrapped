/* 互動回顧的十個內容場景。
 * 此檔只建立 DOM 與各頁的互動，教師模型、換頁、音樂及版面由主控制器負責。
 * 私人姓名、照片與留言一律從解鎖後的資料讀取，文字使用 textContent 安全插入。
 */
window.WrappedScenes = (() => {
  /* 共用 DOM 工廠處理屬性與純文字，避免把資料內容當成 HTML 執行。 */
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([name, value]) => {
      if (value == null || value === false) return;
      if (name === 'class') node.className = value;
      else node.setAttribute(name, value === true ? '' : String(value));
    });
    children.flat().forEach((child) => {
      if (child == null || child === false) return;
      node.append(child.nodeType ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  /* 所有場景採相同的可讀結構，主控制器可直接取得標題並管理焦點。 */
  function layout(slug, heading, subtitle, first = false) {
    const title = el(first ? 'h1' : 'h2', { class: 'wrap-heading', id: `wrap-title-${slug}` }, heading);
    const copy = el('div', { class: 'wrap-copy' }, title);
    if (subtitle) copy.append(el('p', { class: 'wrap-subtitle' }, subtitle));
    const interaction = el('div', { class: 'wrap-interaction' });
    const root = el('section', {
      class: `wrap-scene wrap-scene-${slug}`,
      'data-scene': slug,
      'aria-labelledby': title.id,
    }, el('div', { class: 'wrap-layout' }, copy, interaction));
    return { root, copy, interaction };
  }

  /* 按鈕皆為原生元素；阻止點擊冒泡，避免抽信、選項等操作觸發外層翻頁。 */
  function action(text, className, handler) {
    const button = el('button', { class: className || 'wrap-action', type: 'button' }, text);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      handler(event, button);
    });
    return button;
  }

  /* 對選用的控制介面保留容錯，單一動作缺少時不阻斷學生內容。 */
  function notify(api, name, ...args) {
    if (typeof api[name] === 'function') return api[name](...args);
    return undefined;
  }

  /* 來源及補充連結只接受完整 HTTP(S) 網址，空白值保留為無連結。 */
  function safeURL(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return null;
    try {
      const url = new URL(value.trim());
      return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }

  /* 引文直接使用資料原文，作者與內容分開顯示，便於追溯及閱讀。 */
  function quotation(quote, className = 'wrap-quote-card') {
    return el('blockquote', { class: className },
      el('p', {}, quote?.text || ''),
      el('cite', {}, quote?.name || ''));
  }

  /* 圖片維持原始長寬比，解密與失敗替代文字交由既有載入器處理。 */
  function photoImage(photo, className = 'wrap-photo-image') {
    const image = el('img', {
      class: className,
      alt: photo.caption || '與老師一起留下的照片',
      width: photo.w,
      height: photo.h,
      decoding: 'async',
      draggable: 'false',
    });
    if (window.Yixiu?.setImage) window.Yixiu.setImage(image, photo);
    else if (safeURL(photo.src) || (typeof photo.src === 'string' && photo.src.startsWith('assets/'))) image.src = photo.src;
    return image;
  }

  /* 回顧首頁與結尾都選用同一張封面照片，形成視覺上的呼應。 */
  function coverPhoto(D) {
    const photos = D.photos || [];
    return photos.find((photo) => photo.stem === D.copy?.cover_photo)
      || photos.find((photo) => photo.year === 2025 && (photo.caption || '').includes('畢業'))
      || photos[0];
  }

  const scenes = [
    {
      slug: 'welcome', label: '打開回顧', theme: 'cream', teacher: 'hero',
      build(D, api) {
        const page = layout('welcome', '宜秀老師的\n政大十年', '2017 至 2026。這一次，換我們把回憶說給您聽。', true);
        const start = action('把十年打開', 'wrap-action wrap-start', () => {
          notify(api, 'pose', 'wave');
          notify(api, 'advance');
        });
        page.interaction.append(start,
          el('p', { class: 'wrap-small-note' }, '每一頁，都可以動手玩一下。'));
        return page.root;
      },
    },
    {
      slug: 'rewind', label: '十年倒帶', theme: 'navy', teacher: 'small',
      build(D, api) {
        const page = layout('rewind', '十年，一起倒帶', '拉動年份，看看我們走到了哪裡。');
        const year = el('output', { class: 'wrap-year-value', for: 'wrap-year-slider', 'aria-live': 'off' }, '2017');
        const input = el('input', {
          class: 'wrap-year-range', id: 'wrap-year-slider', type: 'range',
          min: 2017, max: 2026, step: 1, value: 2017, 'aria-label': '選擇回憶年份',
        });
        const heading = el('h3', { class: 'wrap-year-title' });
        const intro = el('p', { class: 'wrap-year-intro' });
        const events = el('ul', { class: 'wrap-year-events' });
        const finish = el('p', { class: 'wrap-year-finish', role: 'status' });
        const ticks = el('div', { class: 'wrap-range-labels', 'aria-hidden': 'true' }, el('span', {}, '2017'), el('span', {}, '2026'));
        const text = el('div', { class: 'wrap-year-text', 'aria-live': 'polite', 'aria-atomic': 'true' }, heading, intro, events);

        /* 相同年份只顯示該年的既有事件，沒有資料時不補造經歷。 */
        function update() {
          const value = Number(input.value);
          const chapter = (D.chapters?.timeline || []).find((entry) => entry.year === value);
          year.textContent = String(value);
          heading.textContent = chapter?.title || `${value} 年的回憶`;
          intro.textContent = chapter?.intro || '';
          input.setAttribute('aria-valuetext', `${value} 年，${heading.textContent}`);
          events.replaceChildren(...(D.events || []).filter((event) => event.year === value).map((event) => {
            const item = el('li', {}, el('span', {}, event.title));
            const source = safeURL(event.source_url);
            if (source) item.append(el('a', { class: 'wrap-source', href: source, target: '_blank', rel: 'noopener noreferrer' }, '來源'));
            else item.append(el('small', { class: 'wrap-source-status' }, event.confidence === '待確認' ? '待確認' : '來源待補'));
            return item;
          }));
          finish.textContent = value === 2026 ? '十年，都在這裡了。' : '';
          notify(api, 'setProgress', (value - 2017) / 9);
        }
        input.addEventListener('input', update);
        input.addEventListener('change', () => { if (Number(input.value) === 2026) notify(api, 'pose', 'nod'); });
        page.interaction.append(year, input, ticks, text, finish);
        update();
        return page.root;
      },
    },
    {
      slug: 'courses', label: '課堂回顧', theme: 'yellow', teacher: 'side',
      build(D, api) {
        const page = layout('courses', '老師最常開的是哪門課？', '猜猜看，十年的課表裡，哪一門出現最多次。');
        const facts = D.copy?.facts || {};
        const top = Array.isArray(facts.top_courses) ? facts.top_courses.slice(0, 5) : [];
        const correct = top.reduce((best, course) => Number(course[1]) > Number(best?.[1] || 0) ? course : best, null);
        const choices = el('div', { class: 'wrap-course-choices', role: 'group', 'aria-label': '選擇最常開的課程' });
        const reveal = el('div', { class: 'wrap-reveal wrap-course-reveal', hidden: true, 'aria-live': 'polite' });
        const labels = ['創意研討', '人機互動設計', '設計理論與方法'];
        let answered = false;
        labels.forEach((label) => {
          const button = action(label, 'wrap-choice', (_event, selected) => {
            if (answered) return;
            answered = true;
            selected.classList.add('is-picked');
            [...choices.children].forEach((option) => {
              option.setAttribute('aria-pressed', String(option === selected));
              if (option.textContent === correct?.[0]) option.classList.add('is-correct');
            });
            const max = Math.max(1, ...top.map((course) => Number(course[1]) || 0));
            const bars = el('ol', { class: 'wrap-course-bars' }, ...top.map(([name, count]) => {
              const bar = el('i', { 'aria-hidden': 'true' });
              bar.style.setProperty('--bar', `${(Number(count) / max * 100).toFixed(2)}%`);
              return el('li', { class: 'wrap-bar-row' }, el('span', {}, name), bar, el('strong', {}, `${count} 門次`));
            }));
            reveal.replaceChildren(
              el('h3', {}, correct ? `${correct[0]}，${correct[1]} 門次。` : '一起看看老師的課表。'),
              el('p', {}, `在 ${facts.semesters || 0} 個學期裡，一共開了 ${facts.course_records || 0} 門次。`), bars,
              el('p', { class: 'wrap-small-note' }, facts.course_rule || ''));
            reveal.hidden = false;
            notify(api, 'pose', label === correct?.[0] ? 'celebrate' : 'nod');
            notify(api, 'say', correct ? `答案是${correct[0]}，${correct[1]} 門次。` : '課程資料已展開。');
            notify(api, 'setProgress', 1);
          });
          button.setAttribute('aria-pressed', 'false');
          choices.append(button);
        });
        page.interaction.append(choices, reveal);
        return page.root;
      },
    },
    {
      slug: 'class321', label: '321 的記憶', theme: 'blue', teacher: 'small',
      build(D, api) {
        const page = layout('class321', '這三個數字，還記得嗎？', '把 3、2、1 一個一個翻開。');
        const grid = el('div', { class: 'wrap-number-grid' });
        const count = el('p', { class: 'wrap-open-count', role: 'status' }, '已翻開 0 / 3');
        const reveal = el('div', { class: 'wrap-reveal wrap-321-reveal', hidden: true });
        const opened = new Set();
        const items = [[3, '個重點'], [2, '個心得'], [1, '個問題']];
        items.forEach(([number, answer]) => {
          const button = action('', 'wrap-number-card', (_event, selected) => {
            if (opened.has(number)) return;
            opened.add(number);
            selected.classList.add('is-open');
            selected.setAttribute('aria-expanded', 'true');
            selected.setAttribute('aria-label', `${number} ${answer}，已翻開`);
            selected.querySelector('.wrap-number-answer').hidden = false;
            count.textContent = `已翻開 ${opened.size} / 3`;
            notify(api, 'setProgress', opened.size / 3);
            notify(api, 'pose', 'nod');
            if (opened.size === 3) reveal.hidden = false;
          });
          button.setAttribute('aria-label', `翻開 ${number}`);
          button.setAttribute('aria-expanded', 'false');
          button.append(el('span', { class: 'wrap-number' }, number), el('span', { class: 'wrap-number-answer', hidden: true }, answer));
          grid.append(button);
        });

        /* 完成後一次呈現一則原文，可循序讀完全部引文，控制每頁文字量。 */
        const quotes = D.copy?.quotes_321 || [];
        const quoteArea = el('div', { class: 'wrap-321-quote', 'aria-live': 'polite' });
        let quoteIndex = 0;
        const showQuote = () => quoteArea.replaceChildren(...(quotes.length ? [quotation(quotes[quoteIndex])] : []));
        reveal.append(el('p', { class: 'wrap-reading-pages' }, `每週約 ${D.copy?.facts?.pages_per_week || 80} 頁文獻，留下這三種思考。`), quoteArea);
        if (quotes.length > 1) reveal.append(action('再看一句', 'wrap-secondary', () => { quoteIndex = (quoteIndex + 1) % quotes.length; showQuote(); }));
        showQuote();
        page.interaction.append(grid, count, reveal);
        return page.root;
      },
    },
    {
      slug: 'research', label: '研究的足跡', theme: 'sage', teacher: 'small',
      build(D, api) {
        const page = layout('research', '從 VR，到 AI 代理人與信任', '點一個議題，看看老師和學生一起研究過什麼。');
        const total = Number(D.stats?.theses_total ?? D.theses?.length ?? 0);
        page.copy.append(el('p', { class: 'wrap-research-total' }, el('strong', {}, total), el('span', {}, '篇碩士論文')));
        const topics = el('div', { class: 'wrap-topic-list', role: 'group', 'aria-label': '選擇論文議題' });
        const result = el('div', { class: 'wrap-topic-result', 'aria-live': 'polite' });
        const picked = new Set();
        const showTopic = (topic, button) => {
          [...topics.children].forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
          const matches = (D.theses || []).filter((thesis) => (thesis.topics || []).includes(topic.name));
          const list = el('ul', { class: 'wrap-thesis-list' }, ...matches.slice(0, 3).map((thesis) => {
            const title = el('strong', {}, thesis.title);
            const url = safeURL(thesis.url);
            return el('li', {}, url ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, title) : title,
              el('span', {}, [thesis.student, thesis.year_label].filter(Boolean).join('・')));
          }));
          result.replaceChildren(el('h3', {}, `${topic.name}，${matches.length} 篇`), list);
          if (!matches.length) result.append(el('p', {}, '這個議題的論文資料待補充。'));
          picked.add(topic.name);
          notify(api, 'pose', 'think');
          notify(api, 'setProgress', picked.size / Math.max(1, (D.topics || []).length));
        };
        (D.topics || []).forEach((topic) => {
          const button = action(topic.name, 'wrap-topic', (_event, selected) => showTopic(topic, selected));
          button.setAttribute('aria-pressed', 'false');
          topics.append(button);
        });
        page.interaction.append(topics, result,
          el('a', { class: 'wrap-secondary wrap-network-link', href: '#board-net' }, '打開完整議題網'));
        return page.root;
      },
    },
    {
      slug: 'daily', label: '813 的日常', theme: 'peach', teacher: 'side',
      build(D, api) {
        const page = layout('daily', '813，總有一個位子。', '有些回憶，從這幾樣東西開始。');
        const choices = el('div', { class: 'wrap-daily-objects', role: 'group', 'aria-label': '選一段研究室回憶' });
        const content = el('div', { class: 'wrap-daily-card', 'aria-live': 'polite' }, el('p', {}, '選一樣，打開回憶。'));
        const tea = (D.copy?.places || []).find((place) => (place.place || '').includes('813'));
        const tissue = D.copy?.eggs?.tissue;
        const ktv = D.copy?.ktv;
        const visited = new Set();
        [
          { label: '茶杯', id: 'tea', title: '研究大樓 813 的茶', quote: tea, pose: 'nod' },
          { label: '鐵椅', id: 'chair', title: '那張有人坐過的椅子', quote: tissue, pose: 'nod' },
          { label: 'KTV 歌單', id: 'ktv', title: '口袋裡的歌單', pose: 'wave' },
        ].forEach((item) => {
          const button = action(item.label, `wrap-choice wrap-daily-object wrap-object-${item.id}`, (_event, selected) => {
            [...choices.children].forEach((option) => option.setAttribute('aria-pressed', String(option === selected)));
            content.replaceChildren(el('h3', {}, item.title));
            if (item.quote?.text) content.append(quotation(item.quote));
            else if (item.id === 'ktv' && ktv) {
              content.append(quotation({ text: ktv.message, name: ktv.from }),
                el('ol', { class: 'wrap-song-list' }, ...(ktv.songs || []).map((song) => el('li', {}, song))));
            } else content.append(el('p', {}, '這段回憶的文字還在整理中。'));
            visited.add(item.id);
            notify(api, 'pose', item.pose);
            notify(api, 'setProgress', visited.size / 3);
          });
          button.setAttribute('aria-pressed', 'false');
          choices.append(button);
        });
        page.interaction.append(choices, content);
        return page.root;
      },
    },
    {
      slug: 'photos', label: '把照片留下', theme: 'cream', teacher: 'none',
      build(D, api) {
        const page = layout('photos', '這些合照裡，有我們。', '左右翻一翻，把喜歡的照片留到最後。');
        const photos = (D.photos || []).slice();
        if (!photos.length) {
          page.interaction.append(el('p', { class: 'wrap-empty' }, '照片還在整理中。'));
          return page.root;
        }
        const preferred = coverPhoto(D);
        let index = Math.max(0, photos.findIndex((photo) => photo.hash === preferred?.hash));
        let down = null;
        let lastSwipeAt = -Infinity;
        const frame = el('div', { class: 'wrap-photo-frame' });
        const caption = el('p', { class: 'wrap-photo-caption', 'aria-live': 'polite' });
        const position = el('span', { class: 'wrap-photo-position', 'aria-live': 'polite' });
        const deck = el('div', { class: 'wrap-photo-deck', tabindex: 0, role: 'group', 'aria-label': '照片相簿，可用左右方向鍵切換照片' }, frame, caption);
        deck.style.touchAction = 'pan-y';
        // 相簿內的照片與說明維持同一頁，點按不傳給外層的故事翻頁區。
        deck.addEventListener('click', (event) => event.stopPropagation());
        frame.addEventListener('click', (event) => {
          event.stopPropagation();
          // 手機滑動後常會補送 click，短暫抑制以免切照片時同時打開大圖。
          if (performance.now() - lastSwipeAt < 500) {
            event.preventDefault();
            return;
          }
          notify(api, 'openPhoto', photos[index]);
        });
        const previous = action('上一張', 'wrap-secondary wrap-photo-previous', () => move(-1));
        const next = action('下一張', 'wrap-secondary wrap-photo-next', () => move(1));
        const large = action('看大圖', 'wrap-secondary', () => notify(api, 'openPhoto', photos[index]));
        const save = action('把這張留在回顧裡', 'wrap-action wrap-photo-save', () => {
          notify(api, 'savePhoto', photos[index].hash);
          updateSave();
        });

        /* 收藏狀態由主控制器統一管理，切頁後可在最後一頁重新讀取。 */
        function updateSave() {
          const saved = Boolean(api.pickedPhotos?.has(photos[index].hash));
          save.setAttribute('aria-pressed', String(saved));
          save.textContent = saved ? '已留下這張，點一下取消' : '把這張留在回顧裡';
        }
        function render() {
          const photo = photos[index];
          frame.replaceChildren(photoImage(photo));
          caption.replaceChildren(el('strong', {}, photo.caption || '一起留下的照片'), el('span', {}, photo.date_label || '日期待確認'));
          position.textContent = `${index + 1} / ${photos.length}`;
          previous.disabled = index === 0;
          next.disabled = index === photos.length - 1;
          updateSave();
        }
        function move(delta) {
          const target = Math.max(0, Math.min(photos.length - 1, index + delta));
          if (target === index) return;
          index = target;
          render();
        }

        /* 只辨識明確的水平滑動，保留手機垂直捲動及點按操作。 */
        deck.addEventListener('pointerdown', (event) => {
          if (event.button !== 0) return;
          down = { x: event.clientX, y: event.clientY, id: event.pointerId };
        });
        deck.addEventListener('pointerup', (event) => {
          if (!down || down.id !== event.pointerId) return;
          const dx = event.clientX - down.x;
          const dy = event.clientY - down.y;
          down = null;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            event.preventDefault();
            event.stopPropagation();
            lastSwipeAt = performance.now();
            move(dx > 0 ? -1 : 1);
          }
        });
        deck.addEventListener('pointercancel', () => { down = null; });
        deck.addEventListener('keydown', (event) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        });
        page.interaction.append(deck, el('div', { class: 'wrap-photo-controls' }, previous, position, next, large), save);
        render();
        return page.root;
      },
    },
    {
      slug: 'voices', label: '學生們的話', theme: 'navy', teacher: 'small',
      build(D, api) {
        const people = Number(D.stats?.people ?? D.messages?.length ?? 0);
        const chars = Number(D.stats?.chars || 0);
        const page = layout('voices', `${people} 位學生，${chars.toLocaleString('zh-TW')} 個字。`, '每一封裡，都有一個大家記得的老師。');
        const messages = D.messages || [];
        let index = -1;
        const decoration = el('div', { class: 'wrap-envelope-stack', 'aria-hidden': 'true' },
          ...Array.from({ length: 5 }, (_, number) => el('span', { class: `wrap-envelope wrap-envelope-${number}` })));
        const preview = el('div', { class: 'wrap-letter-preview', 'aria-live': 'polite' });
        const full = action('讀全文', 'wrap-secondary wrap-letter-full', () => { if (index >= 0) notify(api, 'openMessage', messages[index]); });
        full.hidden = true;
        const draw = action('抽一封給老師的信', 'wrap-action wrap-draw-letter', () => {
          if (!messages.length) return;
          index = (index + 1) % messages.length;
          const message = messages[index];
          preview.replaceChildren(quotation({ text: message.quote || message.body || '', name: message.name }),
            el('p', { class: 'wrap-small-note' }, `${index + 1} / ${messages.length}`));
          full.hidden = false;
          notify(api, 'pose', 'nod');
        });
        draw.disabled = messages.length === 0;
        if (!messages.length) preview.append(el('p', {}, '留言還在整理中。'));
        page.interaction.append(decoration, draw, preview, full);
        return page.root;
      },
    },
    {
      slug: 'next', label: '老師的下一站', theme: 'yellow', teacher: 'hero',
      build(D, api) {
        const page = layout('next', '接下來，換您去玩。', '想去哪裡，就先把那一站選下來。');
        const hobbies = D.copy?.next_stop?.items || [];
        const selected = new Set([...readHobbies()].filter((hobby) => hobbies.includes(hobby)));
        const list = el('div', { class: 'wrap-hobby-list', role: 'group', 'aria-label': '選擇老師的下一站，可複選' });
        const result = el('p', { class: 'wrap-hobby-result', role: 'status' });
        const update = () => { result.textContent = selected.size ? `這一站，留給${[...selected].join('、')}。` : '還有好多喜歡的事，慢慢選。'; };
        hobbies.forEach((hobby) => {
          const button = action(hobby, 'wrap-hobby', (_event, chosen) => {
            if (selected.has(hobby)) selected.delete(hobby);
            else selected.add(hobby);
            chosen.setAttribute('aria-pressed', String(selected.has(hobby)));
            saveHobbies(selected);
            update();
            notify(api, 'pose', 'celebrate');
          });
          button.setAttribute('aria-pressed', String(selected.has(hobby)));
          list.append(button);
        });
        page.interaction.append(list, result);
        const quote = D.copy?.next_stop?.quotes?.[0];
        if (quote) page.interaction.append(quotation(quote));
        update();
        return page.root;
      },
    },
    {
      slug: 'finale', label: '退休快樂', theme: 'cream', teacher: 'side',
      build(D, api) {
        const page = layout('finale', '宜秀老師，\n退休快樂。', '這些回憶，和我們一起留在這裡。');
        // 依實際收藏順序收集照片，已不在相簿裡的舊紀錄直接略過。
        const byHash = new Map((D.photos || []).map((photo) => [photo.hash, photo]));
        const saved = [...(api.pickedPhotos || [])].map((hash) => byHash.get(hash)).filter(Boolean).slice(0, 3);
        const photos = saved.length ? saved : [coverPhoto(D)].filter(Boolean);
        const memories = el('div', { class: 'wrap-finale-photos' }, ...photos.map((photo) => {
          const button = action('', 'wrap-final-photo', () => notify(api, 'openPhoto', photo));
          button.setAttribute('aria-label', `打開照片：${photo.caption || '一起留下的回憶'}`);
          button.append(photoImage(photo), el('span', {}, photo.caption || '一起留下的回憶'));
          return button;
        }));
        const form = safeURL(D.links?.form);
        const contribute = el('a', { class: 'wrap-action', href: form || '#board', target: form ? '_blank' : null, rel: form ? 'noopener noreferrer' : null }, '再留一句祝福');
        const actions = el('div', { class: 'wrap-final-actions' }, contribute,
          el('a', { class: 'wrap-secondary wrap-replay', href: '#home' }, '再看一次'),
          el('a', { class: 'wrap-secondary', href: '#memories' }, '慢逛照片'),
          el('a', { class: 'wrap-secondary', href: '#letters' }, '讀完整留言'));
        page.interaction.append(memories, actions);
        notify(api, 'pose', 'celebrate');
        return page.root;
      },
    },
  ];

  /* 興趣只記在目前裝置；儲存受限時仍保留本次頁面的複選功能。 */
  function readHobbies() {
    try {
      const value = JSON.parse(localStorage.getItem('yixiu-wrapped-hobbies') || '[]');
      return new Set(Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []);
    } catch { return new Set(); }
  }
  function saveHobbies(selected) {
    try { localStorage.setItem('yixiu-wrapped-hobbies', JSON.stringify([...selected])); }
    catch { /* 無痕模式或儲存滿額時，不影響當頁的操作回饋。 */ }
  }

  return scenes;
})();
