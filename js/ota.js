/**
 * ota.js — Capacitor 热更新（@capgo/capacitor-updater v7 自托管手动模式）
 * ----------------------------------------------------------------------
 * - 依赖 capacitor.config.json 中 plugins.CapacitorUpdater.autoUpdate = false
 * - 仅在 Capacitor 原生壳（Android / Legacy iOS）内启用下载、切换与回滚
 * - 启动时调用 notifyAppReady() 确认当前资源包可用，防止误回滚
 * - 通过 update-manifest.json（含 appVersion / bundleVersion / buildNumber / zipUrl / sha256）判新与校验
 */

const OTA_MANIFEST_URL_KEY = 'teaspace_ota_manifest_url';
const OTA_APPLIED_SHA_KEY = 'teaspace_ota_applied_sha256';
const OTA_APPLIED_VERSION_KEY = 'teaspace_ota_applied_version';

let __otaPendingManifest = null;
let __otaNotifiedReady = false;

function getCapacitorUpdaterPlugin() {
  try {
    const cap = typeof window !== 'undefined' ? window.Capacitor : null;
    if (!cap) return null;
    const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
    if (!isNative) return null;
    const updater = cap.Plugins && cap.Plugins.CapacitorUpdater;
    return updater && typeof updater.notifyAppReady === 'function' ? updater : null;
  } catch (_) {
    return null;
  }
}

function isOtaNativeSupported() {
  return Boolean(getCapacitorUpdaterPlugin());
}

function otaSanitizeHttpsUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[^\s]*)?$/i.test(s)) return '';
  return s;
}

function otaGetManifestUrl() {
  try {
    return otaSanitizeHttpsUrl(localStorage.getItem(OTA_MANIFEST_URL_KEY) || '');
  } catch (_) {
    return '';
  }
}

function otaSetManifestUrl(rawUrl) {
  const clean = otaSanitizeHttpsUrl(rawUrl);
  try {
    if (clean) {
      localStorage.setItem(OTA_MANIFEST_URL_KEY, clean);
    } else {
      localStorage.removeItem(OTA_MANIFEST_URL_KEY);
    }
  } catch (_) {}
  return clean;
}

function otaGetAppliedMeta() {
  try {
    return {
      sha256: String(localStorage.getItem(OTA_APPLIED_SHA_KEY) || '').trim().toLowerCase(),
      version: String(localStorage.getItem(OTA_APPLIED_VERSION_KEY) || '').trim()
    };
  } catch (_) {
    return { sha256: '', version: '' };
  }
}

function otaSaveAppliedMeta(sha256, version) {
  try {
    if (sha256) localStorage.setItem(OTA_APPLIED_SHA_KEY, String(sha256).trim().toLowerCase());
    if (version) localStorage.setItem(OTA_APPLIED_VERSION_KEY, String(version).trim());
  } catch (_) {}
}

function otaClearAppliedMeta() {
  try {
    localStorage.removeItem(OTA_APPLIED_SHA_KEY);
    localStorage.removeItem(OTA_APPLIED_VERSION_KEY);
  } catch (_) {}
}

function otaCompareSemver(a, b) {
  const parse = (v) => String(v || '')
    .trim()
    .replace(/^[vV]/, '')
    .split(/[-+]/)[0]
    .split('.')
    .map(n => {
      const num = parseInt(n, 10);
      return Number.isFinite(num) && num >= 0 ? num : 0;
    });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const da = i < pa.length ? pa[i] : 0;
    const db = i < pb.length ? pb[i] : 0;
    if (da !== db) return da - db;
  }
  return 0;
}

function otaExtractBuildNumber(versionStr) {
  const m = String(versionStr || '').match(/-b(\d+)$/i);
  return m ? parseInt(m[1], 10) : 0;
}

function otaValidateManifest(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const appVersion = String(raw.appVersion || raw.version || '').trim();
  const buildNumber = Number.isFinite(Number(raw.buildNumber)) ? Math.max(0, Math.round(Number(raw.buildNumber))) : 0;
  const bundleVersion = String(raw.bundleVersion || (appVersion ? (buildNumber > 0 ? `${appVersion}-b${buildNumber}` : appVersion) : '')).trim();
  const zipUrl = otaSanitizeHttpsUrl(raw.zipUrl || raw.url || '');
  const sha256Raw = String(raw.sha256 || raw.checksum || '').trim().toLowerCase();
  const sha256 = /^[a-f0-9]{64}$/.test(sha256Raw) ? sha256Raw : '';
  const publishedAt = String(raw.publishedAt || '').trim();
  const tag = String(raw.tag || '').trim();

  if (!appVersion || !zipUrl) return null;
  return {
    appVersion,
    buildNumber,
    bundleVersion,
    tag,
    zipUrl,
    sha256,
    publishedAt
  };
}

function otaIsUpdateNewer(manifest, localMeta) {
  if (!manifest) return false;
  const curAppVersion = (localMeta && localMeta.appVersion) || (typeof APP_VERSION === 'string' ? APP_VERSION : '0.0.0');
  const curSha = String((localMeta && localMeta.appliedSha256) || '').trim().toLowerCase();
  const curBundleVersion = String((localMeta && localMeta.appliedVersion) || '').trim();

  const semverCmp = otaCompareSemver(manifest.appVersion, curAppVersion);
  if (semverCmp > 0) return true;
  if (semverCmp < 0) return false;

  // 同主/次版本号下，优先用 sha256 区分 --clobber 覆盖发布的新包
  if (manifest.sha256 && curSha) {
    if (manifest.sha256 !== curSha) return true;
    return false;
  }

  // 若无已记录 sha256，但清单携带 buildNumber > 当前记录的 buildNumber，视为有更新
  const curBuild = otaExtractBuildNumber(curBundleVersion);
  if (manifest.buildNumber > 0 && manifest.buildNumber > curBuild) {
    // 若从未应用过 OTA，且清单只是同版本的第 1 次构建，仍提示可更新由用户决定（或比对 sha256）
    return true;
  }

  if (manifest.bundleVersion && curBundleVersion && manifest.bundleVersion !== curBundleVersion) {
    return true;
  }

  return false;
}

async function otaGetCurrentBundle() {
  const plugin = getCapacitorUpdaterPlugin();
  if (!plugin || typeof plugin.current !== 'function') {
    return { supported: false, isBuiltin: true, id: 'builtin', version: typeof APP_VERSION === 'string' ? APP_VERSION : '' };
  }
  try {
    const res = await plugin.current();
    const bundle = res && res.bundle ? res.bundle : {};
    const id = String(bundle.id || 'builtin');
    return {
      supported: true,
      isBuiltin: id === 'builtin',
      id,
      version: String(bundle.version || (typeof APP_VERSION === 'string' ? APP_VERSION : ''))
    };
  } catch (err) {
    return { supported: true, isBuiltin: true, id: 'builtin', version: typeof APP_VERSION === 'string' ? APP_VERSION : '' };
  }
}

function initOtaUpdater() {
  if (__otaNotifiedReady) return;
  const plugin = getCapacitorUpdaterPlugin();
  if (!plugin) return;
  __otaNotifiedReady = true;
  try {
    const p = plugin.notifyAppReady();
    if (p && typeof p.catch === 'function') {
      p.catch((err) => {
        console.warn('[teaspace-ota] notifyAppReady failed:', err);
      });
    }
  } catch (err) {
    console.warn('[teaspace-ota] notifyAppReady error:', err);
  }
}

async function otaCheckForUpdate(customUrl) {
  const manifestUrl = otaSanitizeHttpsUrl(customUrl !== undefined ? customUrl : otaGetManifestUrl());
  if (!manifestUrl) {
    return { ok: false, hasUpdate: false, reason: '请先填入有效的 https:// 更新清单地址（update-manifest.json）。' };
  }

  try {
    const sep = manifestUrl.includes('?') ? '&' : '?';
    const resp = await fetch(`${manifestUrl}${sep}t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!resp.ok) {
      return { ok: false, hasUpdate: false, reason: `更新清单请求失败（HTTP ${resp.status}）。` };
    }
    const raw = await resp.json();
    const manifest = otaValidateManifest(raw);
    if (!manifest) {
      return { ok: false, hasUpdate: false, reason: '更新清单格式无效，缺少 appVersion 或 https zipUrl。' };
    }

    const applied = otaGetAppliedMeta();
    const hasUpdate = otaIsUpdateNewer(manifest, {
      appVersion: typeof APP_VERSION === 'string' ? APP_VERSION : '0.0.0',
      appliedSha256: applied.sha256,
      appliedVersion: applied.version
    });

    __otaPendingManifest = hasUpdate ? manifest : null;
    return { ok: true, hasUpdate, manifest, applied };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    return { ok: false, hasUpdate: false, reason: `无法连接更新服务：${msg}` };
  }
}

async function otaDownloadAndApply(manifest) {
  const plugin = getCapacitorUpdaterPlugin();
  if (!plugin) {
    return { ok: false, reason: '当前为浏览器环境，无法在页面内应用 Capacitor 热更新包。' };
  }
  const target = otaValidateManifest(manifest || __otaPendingManifest);
  if (!target) {
    return { ok: false, reason: '没有可应用的热更新清单，请先重新检查更新。' };
  }

  try {
    const payload = {
      url: target.zipUrl,
      version: target.bundleVersion || target.appVersion
    };
    if (target.sha256) {
      payload.checksum = target.sha256;
    }

    const bundle = await plugin.download(payload);
    if (!bundle || !bundle.id) {
      return { ok: false, reason: '热更新包下载完成，但未返回有效的 Bundle ID。' };
    }

    otaSaveAppliedMeta(target.sha256, target.bundleVersion || target.appVersion);
    await plugin.set({ id: bundle.id });
    return { ok: true, bundle };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    return { ok: false, reason: `下载或切换热更新包失败：${msg}` };
  }
}

async function otaResetToBuiltin() {
  const plugin = getCapacitorUpdaterPlugin();
  if (!plugin || typeof plugin.reset !== 'function') {
    return { ok: false, reason: '当前环境不支持恢复内置版本。' };
  }
  try {
    otaClearAppliedMeta();
    await plugin.reset();
    return { ok: true };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    return { ok: false, reason: `恢复内置版本失败：${msg}` };
  }
}
