/* 十年回顧的內容與互動控制。
 * 資料只從解鎖後的 Yixiu.data 取得，避免公開程式碼包含姓名或私人留言。
 * 照片、年表及留言各自保留原始識別碼，畫面重排不改寫原資料。
 */
window.Experience = (() => {
  const $ = (id) => document.getElementById(id);
  const state = { data: null, built: false, active: false, year: '', photoLimit: 12, letterLimit: 9, search: '', scenes: [], photo: null, photoGroup: [], motion: null };
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let motionChoice = readPreference('yixiu-motion');
  let imageObserver = null;
  let chapterObserver = null;
  let yearObserver = null;
  let motionContext = null;
  let scrollBeforeDialog = '';

  /* 統一建立文字節點；私人資料不用 innerHTML 插入，防止把留言當成程式執行。 */
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null) continue;
      if (key === 'class') node.className = value;
      else node.setAttribute(key, String(value));
    }
    children.flat().forEach((child) => {
      if (child != null && child !== false) node.append(child.nodeType ? child : document.createTextNode(String(child)));
    });
    return node;
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  }
  function readPreference(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function writePreference(key, value) { try { localStorage.setItem(key, value); } catch { /* 儲存不可用時，本次選擇仍有效。 */ } }
  const reduced = () => motionChoice ? motionChoice === 'reduced' : media.matches;
  function safeLink(url) {
    // 空欄位保留為待補，避免 URL 把 null 或空字串解析成本站路徑。
    if (typeof url !== 'string' || !url.trim()) return null;
    try { const parsed = new URL(url, location.href); return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : null; }
    catch { return null; }
  }

  /* 解密照片也延遲到靠近畫面才載入，避免一次下載完整相簿。 */
  function photoImage(photo, eager = false) {
    const image = el('img', { alt: photo.caption || '共同回憶', width: photo.w, height: photo.h, loading: eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false' });
    image.addEventListener('error', () => {
      image.classList.add('image-failed');
      image.alt = `${photo.caption || '照片'}，暫時讀取不到，請重新開啟`;
    });
    if (eager || !('IntersectionObserver' in window)) Yixiu.setImage(image, photo);
    else {
      image.dataset.memoryPhoto = String(photo.id);
      imageObserver ||= new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          imageObserver.unobserve(entry.target);
          const item = state.data.photos.find((p) => String(p.id) === entry.target.dataset.memoryPhoto);
          if (item) Yixiu.setImage(entry.target, item);
          delete entry.target.dataset.memoryPhoto;
        });
      }, { rootMargin: '400px' });
      imageObserver.observe(image);
    }
    return image;
  }
  function photoButton(photo, className, group) {
    const button = el('button', { class: className, type: 'button', 'aria-label': `打開照片：${photo.caption}` }, photoImage(photo), el('span', {}, photo.caption));
    button.addEventListener('click', () => openPhoto(photo, group || state.data.photos));
    return button;
  }

  /* 原生 dialog 管理焦點與 Esc；圖片之間切換時保留同一組相簿及目前位置。 */
  function openDialog(content) {
    const dialog = $('experience-dialog');
    $('experience-dialog-body').replaceChildren(...content);
    if (!dialog.open) {
      scrollBeforeDialog = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      dialog.showModal();
    }
  }
  function openPhoto(photo, group = state.data.photos) {
    state.photo = photo;
    state.photoGroup = group;
    const at = group.findIndex((p) => p.id === photo.id);
    const title = el('h2', { id: 'dialog-title' }, photo.caption || '一起留下的回憶');
    const people = photo.people_confirmed && photo.people?.length ? photo.people.join('、') : '同框人物待補充';
    const info = el('div', { class: 'dialog-meta' }, title,
      el('p', {}, [photo.date_label, photo.cohort ? `數位碩第 ${photo.cohort} 屆` : photo.collection].filter(Boolean).join('・')),
      el('p', {}, people));
    if (photo.people_confirmed && photo.people_source) info.append(el('p', { class: 'dialog-source' }, `人物資料：${photo.people_source}`));
    const image = photoImage(photo, true);
    image.className = 'dialog-photo';
    const previous = el('button', { type: 'button', disabled: at <= 0 ? '' : null }, '上一張');
    const next = el('button', { type: 'button', disabled: at >= group.length - 1 ? '' : null }, '下一張');
    previous.addEventListener('click', () => { openPhoto(group[at - 1], group); $('experience-dialog-close').focus(); });
    next.addEventListener('click', () => { openPhoto(group[at + 1], group); $('experience-dialog-close').focus(); });
    const navigation = el('div', { class: 'dialog-navigation' }, previous, el('span', { 'aria-live': 'polite' }, `${at + 1} / ${group.length}`), next);
    openDialog([image, info, navigation]);
  }
  function closeDialog() { if ($('experience-dialog').open) $('experience-dialog').close(); }

  /* 首頁的三張真實照片與同一個老師角色，共同構成第一個場景。 */
  function buildHero() {
    const photos = state.data.photos;
    const picks = {
      graduation: photos.find((p) => p.stem.includes('20250525') && p.stem.includes('1')) || photos.find((p) => p.stem.includes('畢業')),
      coffee: photos.find((p) => p.stem.includes('反戴帽子')),
      party: photos.find((p) => p.stem.includes('尾牙')) || photos.find((p) => p.stem.includes('聖誕')),
    };
    document.querySelectorAll('[data-hero-photo]').forEach((button) => {
      const photo = picks[button.dataset.heroPhoto];
      if (!photo) { button.hidden = true; return; }
      const image = photoImage(photo, true);
      button.querySelector('img').replaceWith(image);
      button.setAttribute('aria-label', `打開照片：${photo.caption}`);
      button.addEventListener('click', () => openPhoto(photo));
    });
    const fallback = () => {
      $('teacher-hero').classList.add('no-webgl');
      $('teacher-hero').querySelector('.teacher-fallback').hidden = false;
      ['teacher-wave', 'teacher-turn', 'teacher-reset'].forEach((id) => { $(id).disabled = true; });
    };
    if (!window.TeacherScene) fallback();
    else {
      const hero = TeacherScene.mount($('teacher-hero'), { reducedMotion: reduced(), onError: fallback });
      state.scenes.push(hero);
      $('teacher-wave').addEventListener('click', () => { hero.wave(); $('teacher-status').textContent = '老師向您揮了揮手。'; });
      $('teacher-turn').addEventListener('click', () => hero.turn(Math.PI / 3));
      $('teacher-reset').addEventListener('click', () => hero.reset());
      const finale = TeacherScene.mount($('teacher-finale'), { reducedMotion: reduced(), onError: () => { $('teacher-finale').hidden = true; } });
      state.scenes.push(finale);
    }
  }

  /* 事件按年放入相同章節；無日期照片只放總相簿，學年度與西元年份各自標示。 */
  function buildTimeline() {
    const D = state.data;
    const timeline = D.chapters?.timeline || Array.from({ length: 10 }, (_, i) => ({ year: 2017 + i, title: '', intro: '' }));
    const links = [];
    const sections = timeline.map((chapter) => {
      const year = chapter.year;
      const link = el('a', { class: 'year-link', href: `#year-${year}` }, year);
      links.push(link);
      const photos = D.photos.filter((p) => p.year === year);
      const events = D.events.filter((e) => e.year === year);
      const content = el('div', { class: 'year-content' }, chapter.intro ? el('p', { class: 'year-intro' }, chapter.intro) : null);
      if (events.length) {
        content.append(el('ul', { class: 'event-list' }, events.map((event) => {
          const source = safeLink(event.source_url);
          const entry = el('li', {}, el('h4', {}, event.title));
          // 主要敘事採已整理的年度說明；事件原文可在完整佈告欄查閱。
          if (source) entry.append(el('a', { class: 'source-link', href: source, target: '_blank', rel: 'noopener noreferrer' }, '資料來源', icon('arrow')));
          else entry.append(el('span', { class: 'source-link source-pending' }, event.confidence === '待確認' ? '細節待確認' : '照片與活動紀錄'));
          return entry;
        })));
      }
      if (photos.length) content.append(el('div', { class: 'year-photos' }, photos.slice(0, 2).map((photo) => photoButton(photo, 'memory-photo', photos))));
      if (year === 2018 && D.copy.quotes_321?.length) {
        const quote = D.copy.quotes_321[0];
        content.append(el('blockquote', { class: 'timeline-quote' }, `「${quote.text}」`, el('cite', {}, `${quote.name}，回頭記得的 321`)));
      }
      const heading = el('div', { class: 'year-heading' }, el('span', { class: 'year-number' }, year), el('h3', {}, chapter.title || `${year} 年的回憶`));
      return el('article', { class: 'year-entry', id: `year-${year}`, 'aria-label': `${year} 年` }, heading, content);
    });
    $('year-rail').replaceChildren(...links);
    $('timeline-list').replaceChildren(...sections);
    const facts = D.copy.facts;
    const courses = el('details', { class: 'course-details' }, el('summary', {}, '那些一起上過的課'), el('p', {}, `${facts.semesters} 個學期，${facts.course_records} 門次。`),
      el('ul', { class: 'course-list' }, facts.top_courses.map(([name, times]) => el('li', {}, el('span', {}, name), el('span', {}, `${times} 門次`)))),
      el('p', { class: 'source-note' }, facts.course_rule));
    const theses = el('details', { class: 'thesis-details' }, el('summary', {}, `一起完成的 ${D.stats.theses_total} 篇論文`),
      el('p', {}, '從虛擬實境，到 AI 代理人與信任。這些題目裡，也有一屆又一屆學生的好奇。'),
      el('ol', { class: 'thesis-list' }, D.theses.map((thesis) => {
        const url = safeLink(thesis.url);
        return el('li', {}, el('span', {}, `${thesis.year_label}・${thesis.student}`), url ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, thesis.title) : el('span', {}, thesis.title));
      })), el('a', { class: 'contribute-link', href: '#board-net' }, '探索論文議題網', icon('arrow')));
    const earlier = D.events.filter((event) => event.year < 2017);
    const prehistory = earlier.length ? el('details', {}, el('summary', {}, '來政大之前'), earlier.map((event) => el('p', {}, `${event.year}・${event.title}`))) : null;
    $('timeline-extra').replaceChildren(courses, theses, ...(prehistory ? [prehistory] : []));
    if ('IntersectionObserver' in window) {
      yearObserver = new IntersectionObserver((entries) => {
        const hit = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!hit) return;
        links.forEach((link) => {
          const current = link.hash === `#${hit.target.id}`;
          link.classList.toggle('is-active', current);
          if (current) link.setAttribute('aria-current', 'date'); else link.removeAttribute('aria-current');
        });
      }, { rootMargin: '-15% 0px -55% 0px', threshold: 0 });
      sections.forEach((section) => yearObserver.observe(section));
    }
  }

  /* 照片牆保留散落角度，篩選與分批顯示均使用確定性的順序。 */
  function buildPhotos() {
    const years = [...new Set(state.data.photos.filter((p) => p.year).map((p) => p.year))].sort((a, b) => a - b);
    const choices = [['', '全部回憶'], ...years.map((year) => [String(year), String(year)]), ['unknown', '日期待確認']];
    $('photo-filters').replaceChildren(...choices.map(([value, label]) => {
      const button = el('button', { type: 'button', class: 'filter-chip', 'aria-pressed': String(state.year === value) }, label);
      button.addEventListener('click', () => {
        state.year = value;
        state.photoLimit = 12;
        $('photo-filters').querySelectorAll('button').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        renderPhotos();
      });
      return button;
    }));
    $('photos-more').addEventListener('click', () => { state.photoLimit += 12; renderPhotos(true); });
    renderPhotos();
    // 老師親自提供的歌單保留為可展開的回憶，照片瀏覽不會被音樂打斷。
    const playlist = state.data.copy.ktv;
    if (playlist) {
      const note = el('details', { class: 'memory-notes' }, el('summary', {}, '還有老師口袋裡的那張歌單'),
        el('blockquote', {}, `「${playlist.message}」`, el('cite', {}, playlist.from)),
        el('ol', {}, playlist.songs.map((song) => el('li', {}, song))),
        el('p', { class: 'source-note' }, '資料來自老師提供的歌單。'));
      note.addEventListener('toggle', refreshMotion);
      $('memories').append(note);
    }
  }
  function renderPhotos(keepFocus = false) {
    const photos = state.data.photos.filter((p) => !state.year || (state.year === 'unknown' ? !p.year : String(p.year) === state.year));
    const ordered = photos.slice().sort((a, b) => (b.year || 0) - (a.year || 0) || a.id - b.id);
    const oldCount = $('memory-grid').children.length;
    const shown = ordered.slice(0, state.photoLimit);
    const cards = shown.map((photo, index) => {
      const button = photoButton(photo, 'photo-open', ordered);
      button.lastElementChild.remove();
      const caption = el('div', { class: 'memory-caption' }, el('strong', {}, photo.caption), el('span', {}, photo.date_label));
      button.append(caption);
      const card = el('article', { class: 'memory-card' }, button);
      card.style.setProperty('--photo-tilt', `${[-1.5, 1.2, -.5, .8][index % 4]}deg`);
      return card;
    });
    $('memory-grid').replaceChildren(...cards);
    $('photo-count').textContent = `${photos.length} 張照片${state.year ? '・' + (state.year === 'unknown' ? '日期待確認' : state.year + ' 年') : '，每一張都有它的位置。'}`;
    $('photos-more').hidden = shown.length >= photos.length;
    $('photos-more').textContent = `看更多照片（還有 ${Math.max(0, photos.length - shown.length)} 張）`;
    if (!cards.length) $('memory-grid').append(el('p', { class: 'empty-state' }, '這個年份還沒有照片，可以從下方補上一張回憶。'));
    if (keepFocus && cards[oldCount]) cards[oldCount].querySelector('button').focus({ preventScroll: true });
    refreshMotion();
  }

  /* 卡片翻面只由明確按鈕觸發，長文及文字選取不會意外收起。 */
  function letterCard(message, index) {
    const front = el('div', { class: 'letter-front' }, el('span', { class: 'letter-symbol' }, icon('letter')),
      el('p', { class: 'letter-quote' }, message.quote || message.body.slice(0, 90)),
      el('div', { class: 'letter-author' }, el('strong', {}, message.name), el('span', {}, message.cohort ? `數位碩第 ${message.cohort} 屆` : message.subtitle || '寫給老師')),
      el('span', { class: 'letter-hint' }, '翻開這封信', icon('arrow')));
    const toggle = el('button', { class: 'letter-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': `letter-body-${message.id}`, 'aria-label': `翻開 ${message.name} 的信` }, front);
    const body = el('div', { class: 'letter-full' }, message.body.split(/\n+/).filter(Boolean).map((paragraph) => el('p', {}, paragraph)));
    const close = el('button', { class: 'letter-close', type: 'button' }, '收起這封信');
    const back = el('div', { class: 'letter-back', id: `letter-body-${message.id}`, hidden: '' }, el('h3', {}, `${message.name} 寫給老師`), body,
      el('p', { class: 'letter-signature' }, message.subtitle || (message.cohort ? `數位碩第 ${message.cohort} 屆` : message.name)), close);
    const card = el('article', { class: 'letter-card' }, toggle, back);
    card.style.setProperty('--letter-tilt', `${[-.7, .5, -.3][index % 3]}deg`);
    let switching = false;
    function flip(open) {
      if (switching) return;
      switching = true;
      const swap = () => {
        card.classList.toggle('is-open', open);
        toggle.hidden = open;
        back.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        if (open) { back.setAttribute('tabindex', '-1'); back.focus({ preventScroll: true }); } else toggle.focus({ preventScroll: true });
      };
      if (window.gsap && !reduced()) {
        gsap.to(card, { rotationY: 90, duration: .16, ease: 'power1.in', onComplete: () => {
          swap();
          gsap.fromTo(card, { rotationY: -90 }, { rotationY: 0, duration: .23, ease: 'power2.out', onComplete: () => { switching = false; } });
        } });
      } else { swap(); switching = false; }
    }
    toggle.addEventListener('click', () => flip(true));
    close.addEventListener('click', () => flip(false));
    return card;
  }
  function buildLetters() {
    $('letters-intro').textContent = `${state.data.stats.people} 位學生，${state.data.stats.chars.toLocaleString('zh-TW')} 個字。把一直記得的事，寫在這裡。`;
    $('letters-search').addEventListener('input', (event) => { state.search = event.target.value.trim(); state.letterLimit = 9; renderLetters(); });
    $('letters-more').addEventListener('click', () => { const old = $('letters-grid').children.length; state.letterLimit += 9; renderLetters(); $('letters-grid').children[old]?.querySelector('button')?.focus({ preventScroll: true }); });
    renderLetters();
  }
  function renderLetters() {
    const query = state.search.toLocaleLowerCase('zh-TW');
    const messages = state.data.messages.filter((message) => !query || [message.name, message.body, message.subtitle, message.cohort ? `第${message.cohort}屆` : ''].join(' ').toLocaleLowerCase('zh-TW').includes(query));
    const shown = messages.slice(0, state.letterLimit);
    $('letters-grid').replaceChildren(...shown.map(letterCard));
    $('letter-count').textContent = `${messages.length} 封信`;
    $('letters-more').hidden = shown.length >= messages.length;
    $('letters-more').textContent = `再讀幾封（還有 ${Math.max(0, messages.length - shown.length)} 封）`;
    if (!shown.length) $('letters-grid').append(el('p', { class: 'empty-state' }, '找不到這個名字或句子，換個關鍵字看看。'));
    refreshMotion();
  }

  /* 保留原補充表單、照片資料夾與佈告欄入口，新增內容沿用原本的收集流程。 */
  function buildEnding() {
    const D = state.data;
    $('hobby-list').replaceChildren(...D.copy.next_stop.items.map((item) => el('span', {}, item)));
    const quote = D.copy.next_stop.quotes[0];
    if (quote) $('next-quote').append(document.createTextNode(`「${quote.text}」`), el('cite', {}, quote.name));
    $('collection-summary').textContent = `${D.stats.people} 位學生的文字・${D.stats.photos} 張共同回憶`;
    document.querySelectorAll('[data-contribute]').forEach((link) => {
      const url = safeLink(D.links?.[link.dataset.contribute]);
      if (url) { link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    });
    const sources = (D.copy.facts.sources || []).map(([name, url]) => el('li', {}, el('a', { href: safeLink(url), target: '_blank', rel: 'noopener noreferrer' }, name)));
    $('experience-sources').replaceChildren(el('p', {}, `整理日期 ${D.generated_at.slice(0, 10)}。事件各附來源，日期不明的照片保留待確認標記。`), el('ul', {}, sources),
      el('p', {}, '照片與留言由參與同學提供。音樂為 Kevin MacLeod〈Life of Riley〉與〈Reawakening〉，CC BY 4.0。'),
      el('a', { href: 'https://incompetech.com/', target: '_blank', rel: 'noopener noreferrer' }, '音樂來源與作者'));
  }

  /* 捲動動畫維持可中斷，預設內容可見；關閉動態時立即回復完整閱讀狀態。 */
  function setupMotion() {
    if (motionContext) motionContext.revert();
    const isReduced = reduced();
    document.documentElement.classList.toggle('motion-muted', isReduced);
    const control = $('motion-toggle');
    control.setAttribute('aria-pressed', String(isReduced));
    control.setAttribute('aria-label', isReduced ? '開啟完整動態' : '減少動態');
    control.querySelector('span').textContent = isReduced ? '靜態' : '動態';
    state.scenes.forEach((scene) => scene?.setReducedMotion?.(isReduced));
    if (!window.gsap || !window.ScrollTrigger || isReduced) return;
    gsap.registerPlugin(ScrollTrigger);
    motionContext = gsap.context(() => {
      gsap.to('.hero-photo', { y: -42, rotation: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: .8 } });
      document.querySelectorAll('.year-photos').forEach((photos) => {
        gsap.fromTo(photos, { clipPath: 'inset(0 0 8% 0)', y: 22 }, { clipPath: 'inset(0 0 0% 0)', y: 0, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: photos, start: 'top 90%', once: true } });
      });
      gsap.fromTo('.closing-line', { opacity: .45 }, { opacity: 1, ease: 'none', scrollTrigger: { trigger: '.closing-line', start: 'top 93%', end: 'top 65%', scrub: true } });
    }, $('experience'));
  }
  function refreshMotion() { if (state.built && window.ScrollTrigger) requestAnimationFrame(() => ScrollTrigger.refresh()); }

  /* 顯示與隱藏沿用相同的場景實例，跨頁返回時不重建人偶或丟失篩選條件。 */
  function init(data) {
    if (state.built) return;
    state.data = data;
    $('experience-dialog-close').addEventListener('click', closeDialog);
    $('experience-dialog').addEventListener('click', (event) => {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.target === event.currentTarget && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) closeDialog();
    });
    $('experience-dialog').addEventListener('close', () => { document.body.style.overflow = scrollBeforeDialog; state.photo = null; });
    $('experience-dialog').addEventListener('keydown', (event) => {
      if (!state.photo || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const at = state.photoGroup.findIndex((photo) => photo.id === state.photo.id);
      const next = at + (event.key === 'ArrowRight' ? 1 : -1);
      if (state.photoGroup[next]) { event.preventDefault(); openPhoto(state.photoGroup[next], state.photoGroup); }
    });
    buildTimeline(); buildPhotos(); buildLetters(); buildEnding();
    // 內容先就緒，再建立 WebGL；不支援 3D 時仍可閱讀全部資料。
    buildHero();
    $('motion-toggle').addEventListener('click', () => { motionChoice = reduced() ? 'full' : 'reduced'; writePreference('yixiu-motion', motionChoice); setupMotion(); });
    media.addEventListener('change', setupMotion);
    document.querySelectorAll('.timeline-extra details').forEach((details) => details.addEventListener('toggle', refreshMotion));
    state.built = true;
    setupMotion();
    if ('IntersectionObserver' in window) {
      chapterObserver = new IntersectionObserver((entries) => {
        entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
          document.querySelectorAll('.site-nav a').forEach((link) => {
            if (link.hash === `#${entry.target.id}`) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
          });
          if (entry.target.id === 'next' && !entry.target.dataset.greeted) { entry.target.dataset.greeted = 'true'; state.scenes[1]?.wave(); }
        });
      }, { rootMargin: '-10% 0px -60% 0px' });
      document.querySelectorAll('#experience > section').forEach((section) => chapterObserver.observe(section));
    }
  }
  function setActive(active) {
    state.active = active;
    state.scenes.forEach((scene) => scene?.setVisible(active));
    if (active) refreshMotion();
  }
  // 全螢幕回顧與慢逛相簿共用同一份動態偏好。
  function setMotion(value) {
    motionChoice = value ? 'reduced' : 'full';
    writePreference('yixiu-motion', motionChoice);
    if (state.built) setupMotion();
  }
  return { init, setActive, closeDialog, reduced, setMotion };
})();
