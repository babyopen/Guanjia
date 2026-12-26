/**
 * bg-storage.js — 自定义背景图存储适配层（IndexedDB + localStorage 轻量首屏缓存）
 * --------------------------------------------------
 * 需在 js/store.js 之前加载。
 */

const BG_DB_NAME = 'teaspace_assets_db';
const BG_DB_STORE = 'assets';
const BG_DB_KEY = 'customBg';

// 旧版 IndexedDB 库名（茶铺管家时期），仅用于读取兜底与彻底清理
const LEGACY_BG_DB_NAMES = ['chapu_assets_db'];

function openBgDb(dbName) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = indexedDB.open(dbName || BG_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BG_DB_STORE)) {
          db.createObjectStore(BG_DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    } catch (err) {
      reject(err);
    }
  });
}

function writeCustomBgToIDB(dataUrl, dbName) {
  return openBgDb(dbName || BG_DB_NAME).then(db => new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(BG_DB_STORE, 'readwrite');
      const store = tx.objectStore(BG_DB_STORE);
      if (dataUrl) {
        store.put(dataUrl, BG_DB_KEY);
      } else {
        store.delete(BG_DB_KEY);
      }
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB write failed'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  }));
}

function clearLegacyCustomBgStorage() {
  for (const legacyKey of LEGACY_BG_STORAGE_KEYS || []) {
    if (!legacyKey || legacyKey === BG_STORAGE_KEY) continue;
    try {
      localStorage.removeItem(legacyKey);
    } catch (e) {}
  }
  for (const legacyName of LEGACY_BG_DB_NAMES || []) {
    if (!legacyName || legacyName === BG_DB_NAME) continue;
    writeCustomBgToIDB('', legacyName).catch(() => {});
  }
}

function readCustomBgFromIDB() {
  if (typeof state !== 'undefined' && state && state.settings && state.settings.customBgCleared) {
    return Promise.resolve('');
  }
  const readFrom = (dbName) => new Promise((resolve, reject) => {
    openBgDb(dbName).then(db => new Promise((res, rej) => {
      try {
        const tx = db.transaction(BG_DB_STORE, 'readonly');
        const req = tx.objectStore(BG_DB_STORE).get(BG_DB_KEY);
        req.onsuccess = () => {
          db.close();
          res(sanitizeAvatarDataUrl(req.result));
        };
        req.onerror = () => {
          db.close();
          rej(req.error || new Error('IndexedDB read failed'));
        };
      } catch (err) {
        db.close();
        rej(err);
      }
    })).then(resolve, reject);
  });

  return readFrom(BG_DB_NAME).then(result => {
    if (result) return result;
    // 旧库兜底：茶铺管家时期的 chapu_assets_db（仅当用户未主动清除背景时）
    const legacyNames = LEGACY_BG_DB_NAMES || [];
    let chain = Promise.resolve('');
    for (const legacyName of legacyNames) {
      if (!legacyName || legacyName === BG_DB_NAME) continue;
      chain = chain.then(prev => (prev ? prev : readFrom(legacyName).catch(() => '')));
    }
    return chain;
  });
}

function readCustomBgFromLocalStorage() {
  try {
    const current = sanitizeAvatarDataUrl(localStorage.getItem(BG_STORAGE_KEY));
    if (current) return current;
    // 旧版背景图键仅作只读兜底，不再回写 localStorage
    for (const legacyKey of LEGACY_BG_STORAGE_KEYS || []) {
      if (!legacyKey || legacyKey === BG_STORAGE_KEY) continue;
      const legacy = sanitizeAvatarDataUrl(localStorage.getItem(legacyKey));
      if (legacy) return legacy;
    }
    return '';
  } catch (e) {
    console.warn('[teaspace] 读取背景图缓存失败:', e);
    return '';
  }
}

function saveCustomBg(dataUrl) {
  const safe = sanitizeAvatarDataUrl(dataUrl);
  // 任何主动写入/清除背景图操作都同步清理旧版键和旧库，彻底杜绝旧背景复活
  clearLegacyCustomBgStorage();
  // 同步写入一份轻量首屏缓存到 localStorage（<= 1.2MB），用于 <head> 零闪烁渲染
  let lsOk = false;
  try {
    if (safe && safe.length <= 1.2 * 1024 * 1024) {
      localStorage.setItem(BG_STORAGE_KEY, safe);
      lsOk = localStorage.getItem(BG_STORAGE_KEY) === safe;
    } else {
      localStorage.removeItem(BG_STORAGE_KEY);
      lsOk = !safe;
    }
  } catch (e) {
    console.warn('[teaspace] 背景图同步缓存写入 localStorage 跳过:', e);
  }
  return writeCustomBgToIDB(safe)
    .then(() => ({ ok: true, localStorageOk: lsOk, idbOk: true }))
    .catch((err) => {
      console.warn('[teaspace] 背景图写入 IndexedDB 失败:', err);
      return { ok: lsOk, localStorageOk: lsOk, idbOk: false };
    });
}
