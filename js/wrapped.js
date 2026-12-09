/* 全螢幕互動回顧的導演。
 * 一份角色畫布跨章節共用，每個內容場景自行管理互動，切頁統一清除事件與動畫。
 * 故事進度由真實操作揭曉，前後導覽始終可用，音樂另由 app.js 管理。
 */
window.Wrapped = (() => {
  const $ = (id) => document.getElementById(id);
  const state = { data: null, built: false, active: false, index: 0, generation: 0, teacher: null, transition: null, cleanups: [], auto: false, timer: 0, frame: 0, reduced: false, picked: new Set(), progress: 0 };
  const hints = ['先和老師打個招呼，再把十年打開。', '拖動年份，把回憶帶到眼前。', '猜猜最常開的課，再看答案。', '把 3、2、1 一張張翻開。', '選一個題目，看看學生的好奇。', '點一件物品，打開研究室的日常。', '左右滑照片，留下你喜歡的那張。', '抽一封信，聽一位學生慢慢說。', '替老師選一個喜歡的下一站。', '這些回憶，都在這裡。'];
  let suppressClickUntil = 0;
  let keyboardInput = false;

  /* 收藏只保存在目前裝置，不送往後端，也不改動原始照片。 */
  function readPicked() { try { return new Set(JSON.parse(localStorage.getItem('yixiu-wrapped-photos') || '[]')); } catch { return new Set(); } }
  function savePhoto(hash) {
    if (state.picked.has(hash)) state.picked.delete(hash); else state.picked.add(hash);
    try { localStorage.setItem('yixiu-wrapped-photos', JSON.stringify([...state.picked])); } catch { /* 儲存不可用時保留本次選擇。 */ }
    pose('nod');
    return state.picked.has(hash);
  }
  function say(text) { $('wrap-status').textContent = text; }
  function pose(name) { return state.teacher?.pose?.(name); }
  function clearScene() {
    clearTimeout(state.timer);
    state.timer = 0;
    state.resetGesture?.();
    state.cleanups.splice(0).forEach((cleanup) => { try { cleanup(); } catch { /* 某項已清理時繼續處理其他項目。 */ } });
    if (state.transition) {
      const transition = state.transition;
      state.transition = null;
      transition.progress(1);
      transition.kill();
    }
    if (window.gsap) gsap.killTweensOf($('wrap-stage').querySelectorAll('*'));
  }

  /* 自動播放可隨時關閉，操作時延後計時；手動閱讀不會被計時器推走。 */
  function scheduleAuto(delay = 12000) {
    clearTimeout(state.timer);
    if (!state.active || !state.auto || document.hidden || state.index >= WrappedScenes.length - 1 || $('wrapped-dialog').open) return;
    const generation = state.generation;
    state.timer = setTimeout(() => { if (generation === state.generation && state.active) go(state.index + 1); }, delay);
  }
  function setProgress(value) {
    state.progress = Math.max(.08, Math.min(1, value));
    const current = $('wrap-progress').children[state.index];
    if (current) current.querySelector('i').style.transform = `scaleX(${state.progress})`;
    scheduleAuto(state.progress >= 1 ? 5500 : 18000);
  }
  function updateNavigation() {
    $('wrap-progress').querySelectorAll('button').forEach((button, index) => {
      button.classList.toggle('is-current', index === state.index);
      if (index === state.index) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
      button.querySelector('i').style.transform = `scaleX(${index < state.index ? 1 : index === state.index ? state.progress : 0})`;
    });
    $('wrap-count').textContent = `${String(state.index + 1).padStart(2, '0')} / ${String(WrappedScenes.length).padStart(2, '0')}`;
    $('wrap-hint').textContent = hints[state.index];
    $('wrap-prev').disabled = state.index === 0;
    $('wrap-next').hidden = state.index === WrappedScenes.length - 1;
  }

  /* 揭幕、文字與同一個公仔形成連續的轉場；減少動態時直接顯示完整場景。 */
  function go(index, updateUrl = true) {
    if (!state.active || index < 0 || index >= WrappedScenes.length) return;
    const direction = index >= state.index ? 1 : -1;
    clearScene();
    const old = $('wrap-stage').firstElementChild;
    const moveFocus = keyboardInput || (old && old.contains(document.activeElement));
    if (old) { old.inert = true; old.setAttribute('aria-hidden', 'true'); }
    state.index = index;
    const generation = ++state.generation;
    state.progress = .08;
    const def = WrappedScenes[index];
    const api = { advance: () => { if (generation === state.generation) go(index + 1); }, pose, say, setProgress,
      reduced: () => state.reduced, openPhoto, openMessage, pickedPhotos: state.picked, savePhoto,
      addCleanup: (cleanup) => state.cleanups.push(cleanup) };
    const scene = def.build(state.data, api);
    scene.classList.add('wrap-scene');
    scene.setAttribute('aria-label', def.label);
    $('wrapped').className = `wrapped theme-${def.theme}${state.reduced ? ' wrap-reduced' : ''}`;
    $('wrapped').dataset.scene = def.slug;
    $('wrapped').dataset.teacher = def.teacher;
    $('wrap-stage').append(scene);
    if (moveFocus) {
      const title = scene.querySelector('.wrap-heading');
      if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    }
    state.teacher?.reset();
    state.teacher?.setVisible(def.teacher !== 'none');
    updateNavigation();
    if (updateUrl) history.replaceState(null, '', `${location.pathname}${location.search}#story-${def.slug}`);
    window.dispatchEvent(new CustomEvent('wrapped:slide', { detail: { index, last: index >= 8 } }));
    if (window.gsap && !state.reduced) {
      const axis = index % 2 ? 'x' : 'y';
      state.transition = gsap.timeline({ onComplete: () => { old?.remove(); state.transition = null; } });
      if (old) state.transition.to(old, { opacity: 0, [axis]: -direction * 70, duration: .25, ease: 'power2.in' }, 0);
      state.transition.fromTo(scene, { opacity: 0, clipPath: index % 2 ? 'inset(0 0 0 15%)' : 'inset(10% 0 0 0)' }, { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: .6, ease: 'power3.out' }, .05);
      const heading = scene.querySelector('.wrap-heading');
      if (heading) state.transition.fromTo(heading, { [axis]: direction * 48, rotation: direction * -1.5 }, { [axis]: 0, rotation: 0, duration: .65, ease: 'power3.out' }, .08);
      const objects = scene.querySelectorAll('.wrap-number-card, .wrap-choice, .wrap-daily-card, .wrap-envelope-stack, .wrap-photo-frame');
      if (objects.length) state.transition.fromTo(objects, { y: 40, rotation: index === 6 ? 6 : 0, opacity: .25 }, { y: 0, rotation: 0, opacity: 1, stagger: .07, duration: .5, ease: 'power3.out' }, .13);
    } else old?.remove();
    // 每次新場景可立即操作，不要求等完動畫，也不鎖住未完成的互動。
    if (index === 0 || index === 9) pose(index === 9 ? 'celebrate' : 'wave');
    scheduleAuto();
  }

  /* 圖片和原文用原生 dialog 保留焦點、長文捲動及 Esc 關閉能力。 */
  function dialog(content, title) {
    const body = $('wrapped-dialog-body');
    body.replaceChildren();
    const heading = document.createElement('h2');
    heading.id = 'wrapped-dialog-title';
    heading.textContent = title;
    body.append(heading, ...content);
    if (!$('wrapped-dialog').open) $('wrapped-dialog').showModal();
    clearTimeout(state.timer);
  }
  function openPhoto(photo) {
    const image = document.createElement('img');
    image.className = 'wrap-dialog-photo'; image.width = photo.w; image.height = photo.h;
    Yixiu.setImage(image, photo);
    const caption = document.createElement('p');
    caption.textContent = `${photo.date_label}・${photo.people_confirmed && photo.people?.length ? photo.people.join('、') : '同框人物待補充'}`;
    dialog([image, caption], photo.caption || '一起留下的回憶');
  }
  function openMessage(message) {
    const content = document.createElement('div'); content.className = 'wrap-dialog-message';
    message.body.split(/\n+/).filter(Boolean).forEach((text) => { const p = document.createElement('p'); p.textContent = text; content.append(p); });
    dialog([content], `${message.name} 寫給老師`);
  }
  function setReduced(value) {
    state.reduced = !!value;
    state.teacher?.setReducedMotion(state.reduced);
    if (state.transition) { state.transition.progress(1); state.transition = null; }
    $('wrapped').classList.toggle('wrap-reduced', state.reduced);
    $('wrapped-motion').setAttribute('aria-pressed', String(state.reduced));
    $('wrapped-motion').setAttribute('aria-label', state.reduced ? '開啟完整動態' : '減少動態');
  }

  /* 綁定一次的控制器，後續只替換場景內容。 */
  function init(data) {
    state.data = data;
    state.picked = readPicked();
    $('wrap-progress').replaceChildren(...WrappedScenes.map((def, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'wrap-progress-step'; button.setAttribute('aria-label', `第 ${index + 1} 段，${def.label}`);
      button.append(document.createElement('i'));
      button.addEventListener('click', () => go(index));
      return button;
    }));
    state.teacher = window.TeacherScene?.mount($('wrapped-teacher'), {
      reducedMotion: state.reduced,
      onError: () => { $('wrapped-teacher').hidden = true; },
    });
    $('wrap-prev').addEventListener('click', () => go(state.index - 1));
    $('wrap-next').addEventListener('click', () => go(state.index + 1));
    $('wrap-auto').addEventListener('click', () => {
      state.auto = !state.auto;
      $('wrap-auto').setAttribute('aria-pressed', String(state.auto));
      $('wrap-auto').setAttribute('aria-label', state.auto ? '關閉自動播放' : '開啟自動播放');
      $('wrap-auto').textContent = state.auto ? '自動開' : '自動';
      scheduleAuto();
    });
    $('wrap-stage').addEventListener('pointerdown', () => scheduleAuto(18000), { passive: true });
    $('wrap-stage').addEventListener('keydown', () => scheduleAuto(18000));
    $('wrap-stage').addEventListener('input', () => scheduleAuto(18000));
    $('wrap-stage').addEventListener('click', (event) => {
      if (performance.now() < suppressClickUntil || event.target.closest('button,a,input,select,textarea,label,summary,details,.wrap-photo-deck') || String(window.getSelection()).trim()) return;
      const region = $('wrap-stage').getBoundingClientRect();
      go(state.index + (event.clientX < region.left + region.width * .23 ? -1 : 1));
    });
    // 手勢只在空白區判斷，不搶相片、年份拉桿或文字選取的操作。
    let down = null;
    state.resetGesture = () => { down = null; };
    $('wrap-stage').addEventListener('pointerdown', (event) => { if (!event.target.closest('button,a,input,select,textarea,.wrap-photo-deck')) down = { x: event.clientX, y: event.clientY, id: event.pointerId }; }, { passive: true });
    $('wrap-stage').addEventListener('pointerup', (event) => {
      if (!down || down.id !== event.pointerId) return;
      const dx = event.clientX - down.x, dy = event.clientY - down.y;
      down = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { suppressClickUntil = performance.now() + 500; go(state.index + (dx < 0 ? 1 : -1)); }
    });
    $('wrap-stage').addEventListener('pointercancel', () => { down = null; });
    document.addEventListener('keydown', (event) => {
      keyboardInput = true;
      if (!state.active || $('wrapped-dialog').open || event.target.closest('input,textarea,select,button,a')) return;
      if (event.key === 'ArrowRight' || event.key === ' ') { event.preventDefault(); go(state.index + 1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); go(state.index - 1); }
    });
    document.addEventListener('pointerdown', () => { keyboardInput = false; }, { passive: true });
    $('wrapped-dialog-close').addEventListener('click', () => $('wrapped-dialog').close());
    $('wrapped-dialog').addEventListener('close', () => scheduleAuto());
    $('wrapped-dialog').addEventListener('click', (event) => {
      const r = event.currentTarget.getBoundingClientRect();
      if (event.target === event.currentTarget && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) event.currentTarget.close();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(state.timer); else scheduleAuto(); });
    state.built = true;
  }
  function show(data, slug) {
    state.active = true;
    if (!state.built) init(data);
    const index = slug ? WrappedScenes.findIndex((def) => def.slug === slug) : state.index;
    go(index >= 0 ? index : 0);
  }
  function hide() {
    state.active = false;
    state.generation += 1;
    clearScene();
    state.teacher?.setVisible(false);
    if ($('wrapped-dialog').open) $('wrapped-dialog').close();
  }
  return { show, hide, setReduced, isEnding: () => state.active && state.index >= 8 };
})();
