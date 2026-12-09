/* 載入資料。
   開發版：data.js 直接定義 window.YIXIU_DATA，照片在 assets/photos/。
   發布版：沒有 data.js，內容和照片都用通關密語加密在 enc/ 底下，解鎖後才在瀏覽器裡解密。 */
window.Yixiu = (() => {
  const STORE_KEY = "yixiu-pass";
  const state = { data: null, encrypted: false, key: null, meta: null };
  const photoCache = new Map();

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function b64ToBytes(s) {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveKey(password, meta) {
    const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64ToBytes(meta.salt), iterations: meta.iterations, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
  }

  async function decryptBuffer(buf) {
    const bytes = new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, state.key, bytes.slice(12));
  }

  async function fetchBuffer(url) {
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok) throw new Error(`讀不到 ${url}（${res.status}）`);
    return res.arrayBuffer();
  }

  function readStored() {
    try { return localStorage.getItem(STORE_KEY); } catch { return null; }
  }
  function store(pw) {
    try { localStorage.setItem(STORE_KEY, pw); } catch { /* 無痕模式之類的情況，下次再輸入就好 */ }
  }
  function forget() {
    try { localStorage.removeItem(STORE_KEY); } catch { /* 同上 */ }
  }

  /* 回傳 true 表示資料已就緒；false 表示需要使用者輸入密語 */
  async function init() {
    if (window.YIXIU_DATA) {
      state.data = window.YIXIU_DATA;
      return true;
    }
    state.encrypted = true;
    try {
      state.meta = await (await fetch("enc/meta.json", { cache: "no-cache" })).json();
    } catch {
      throw new Error("找不到網站資料。如果你是在自己電腦上開，請先執行 data/build.sh 產生 site/data.js。");
    }
    // 分享連結可以帶 #p=密語，一點就開
    const m = location.hash.match(/^#p=(.+)$/);
    const fromLink = m ? decodeURIComponent(m[1]) : null;
    const candidate = fromLink || readStored();
    if (candidate && (await unlock(candidate))) {
      if (fromLink) history.replaceState(null, "", location.pathname + location.search);
      return true;
    }
    return false;
  }

  async function unlock(password) {
    try {
      state.key = await deriveKey(password.trim(), state.meta);
      const plain = await decryptBuffer(await fetchBuffer(`enc/data.bin?v=${state.meta.version}`));
      state.data = JSON.parse(dec.decode(plain));
      store(password.trim());
      return true;
    } catch (err) {
      state.key = null;
      forget();
      return false;
    }
  }

  /* 取得照片網址；加密版會先下載、解密，再轉成 blob 網址 */
  function photoURL(photo) {
    if (!state.encrypted) return Promise.resolve(photo.src);
    if (!photoCache.has(photo.hash)) {
      photoCache.set(photo.hash, (async () => {
        const plain = await decryptBuffer(await fetchBuffer(`enc/photos/${photo.hash}.bin?v=${state.meta.version}`));
        return URL.createObjectURL(new Blob([plain], { type: "image/jpeg" }));
      })());
    }
    return photoCache.get(photo.hash);
  }

  function setImage(img, photo) {
    img.alt = photo.caption || "照片";
    let retried = false;
    img.addEventListener("error", function retry() {
      if (retried || state.encrypted) return;   // 加密版的 blob 網址不會這樣失敗
      retried = true;
      setTimeout(() => { img.src = `${photo.src}?retry=1`; }, 600);
    });
    photoURL(photo).then((url) => { img.src = url; }).catch(() => {
      photoCache.delete(photo.hash);   // 下次再試
      img.alt = "照片載入失敗";
    });
  }

  return {
    init,
    unlock,
    photoURL,
    setImage,
    get data() { return state.data; },
    get encrypted() { return state.encrypted; },
  };
})();
