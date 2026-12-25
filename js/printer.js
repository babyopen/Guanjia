/**
 * printer.js — 飞鹅云标签打印机配置、签名与打印接口
 * --------------------------------------------------
 * 从 js/store.js 拆分出来，需在 js/store.js 之前加载（sanitizeState 依赖 sanitizePrinterSettings）。
 */

/* ========== 飞鹅云标签打印机接口（Open_printLabelMsg） ========== */
function sanitizePrinterApiUrl(rawUrl, fallback) {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) return fallback;
  if (/^https:\/\//i.test(candidate)) return candidate;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(candidate)) return candidate;
  return fallback;
}

function sanitizePrinterSettings(raw) {
  const base = DEFAULT_STATE.settings.printer || {
    enabled: false,
    apiUrl: 'https://api.de.feieyun.com:443/Api/Open/',
    user: '',
    ukey: '',
    sn: '',
    paperWidth: 40,
    paperHeight: 30,
    direction: 1,
    copies: 1
  };
  const src = raw && typeof raw === 'object' ? raw : {};
  const w = Number(src.paperWidth);
  const h = Number(src.paperHeight);
  const copies = Number(src.copies);
  return {
    enabled: Boolean(src.enabled),
    apiUrl: sanitizePrinterApiUrl(src.apiUrl, base.apiUrl),
    user: String(src.user || '').trim(),
    ukey: String(src.ukey || '').trim(),
    sn: String(src.sn || '').trim(),
    paperWidth: Number.isFinite(w) && w >= 20 && w <= 120 ? Math.round(w) : 40,
    paperHeight: Number.isFinite(h) && h >= 15 && h <= 120 ? Math.round(h) : 30,
    direction: Number(src.direction) === 0 ? 0 : 1,
    copies: Number.isFinite(copies) && copies >= 1 ? Math.min(20, Math.round(copies)) : 1
  };
}

function getPrinterSettings() {
  return sanitizePrinterSettings(state.settings && state.settings.printer);
}

function escapeFeieXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// 纯 JS SHA-1（40 位小写十六进制），确保 file:// 与所有 WebView 下均可生成飞鹅 sig 签名
function sha1Hex(input) {
  const utf8 = unescape(encodeURIComponent(String(input ?? '')));
  const words = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
  }
  words[utf8.length >> 2] |= 0x80 << (24 - (utf8.length % 4) * 8);
  words[(((utf8.length + 8) >> 6) << 4) + 15] = utf8.length * 8;

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array(80);
  const rotl = (n, s) => (n << s) | (n >>> (32 - s));

  for (let i = 0; i < words.length; i += 16) {
    for (let j = 0; j < 16; j++) w[j] = words[i + j] | 0;
    for (let j = 16; j < 80; j++) w[j] = rotl(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let j = 0; j < 80; j++) {
      let f;
      let k;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl(a, 5) + f + e + k + w[j]) | 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  return [h0, h1, h2, h3, h4]
    .map(v => (v >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

function buildExpiryLabelContent(batch, printerInput) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  const name = escapeFeieXml((batch && batch.name) || '效期物品');
  const storage = escapeFeieXml((batch && batch.storage) || '冷藏');
  const expInfo = getExpiryInfo(batch, getWarnMinutes());
  const expiryDate = escapeFeieXml(expInfo.labelExpiry || (batch && batch.expiryDate) || offsetDate(2));
  const note = escapeFeieXml((batch && batch.note) || '');
  const storeName = escapeFeieXml((state.account && state.account.storeName) || 'Tea Space');
  const nowStr = escapeFeieXml(formatDateTime(new Date()));

  const lines = [
    `<DIRECTION>${cfg.direction}</DIRECTION>`,
    `<TEXT x="16" y="16" font="12" w="1" h="1" r="0">${name}</TEXT>`,
    `<TEXT x="16" y="56" font="12" w="1" h="1" r="0">保存：${storage}</TEXT>`,
    `<TEXT x="16" y="92" font="12" w="1" h="1" r="0">到期：${expiryDate}</TEXT>`,
    `<TEXT x="16" y="128" font="12" w="1" h="1" r="0">开封：${nowStr}</TEXT>`
  ];
  if (note) {
    lines.push(`<TEXT x="16" y="164" font="12" w="1" h="1" r="0">备注：${note.slice(0, 14)}</TEXT>`);
  } else {
    lines.push(`<TEXT x="16" y="164" font="12" w="1" h="1" r="0">${storeName.slice(0, 14)}</TEXT>`);
  }
  return lines.join('\n');
}

function feieRequest(apiname, extraParams, printerInput) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  if (!cfg.user || !cfg.ukey || !cfg.sn) {
    return Promise.resolve({
      ok: false,
      msg: '请先填写飞鹅 USER、UKEY 和打印机 SN'
    });
  }
  const stime = String(Math.floor(Date.now() / 1000));
  const sig = sha1Hex(cfg.user + cfg.ukey + stime);
  const body = new URLSearchParams({
    user: cfg.user,
    stime,
    sig,
    apiname,
    ...(extraParams || {})
  });
  return fetch(cfg.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  })
    .then(async (res) => {
      const json = await res.json();
      if (json && json.ret === 0) {
        return { ok: true, data: json.data, msg: json.msg || 'ok' };
      }
      return { ok: false, msg: (json && json.msg) || `返回码 ${json ? json.ret : res.status}`, raw: json };
    })
    .catch((err) => {
      console.warn('[teaspace] 飞鹅接口请求失败:', err);
      return {
        ok: false,
        msg: '请求失败（纯网页可能触发 CORS 跨域限制，可在接口地址填写代理网关或打包到 App 中使用）'
      };
    });
}

function queryFeiePrinterStatus(printerInput) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  return feieRequest('Open_queryPrinterStatus', { sn: cfg.sn }, cfg);
}

function printExpiryLabel(batch, printerInput, copiesOverride) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  const content = buildExpiryLabelContent(batch, cfg);
  const times = Math.max(1, Math.min(20, Number(copiesOverride || cfg.copies) || 1));
  return feieRequest('Open_printLabelMsg', {
    sn: cfg.sn,
    content,
    times: String(times)
  }, cfg);
}


