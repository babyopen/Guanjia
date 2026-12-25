/* eslint-disable no-console */
/**
 * test-core.js — Tea Space 核心纯函数单元测试（零依赖，兼容 Node.js 与 macOS JavaScriptCore `jsc`）
 * 用法：
 *   Node: node scripts/test-core.js
 *   macOS: /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc scripts/test-core.js
 */

(function runTests() {
  const isNode = typeof require === 'function' && typeof process !== 'undefined';

  function loadSource(relPath) {
    if (isNode) {
      const fs = require('node:fs');
      const path = require('node:path');
      return fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
    }
    if (typeof read === 'function') {
      return read(relPath);
    }
    throw new Error('No file reader available in this JS runtime');
  }

  const mockStorage = new Map();
  const g = typeof globalThis !== 'undefined' ? globalThis : this;
  if (!g.localStorage || typeof g.localStorage.getItem !== 'function') {
    const stubStorage = {
      getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
      setItem: (k, v) => mockStorage.set(k, String(v)),
      removeItem: (k) => mockStorage.delete(k)
    };
    try {
      Object.defineProperty(g, 'localStorage', {
        value: stubStorage,
        configurable: true,
        writable: true
      });
    } catch (_) {
      g.localStorage = stubStorage;
    }
  }
  if (!g.window) g.window = g;
  if (!g.console) g.console = { log: print, warn: print, error: print };

  // Concatenate core files + test suite in one shared lexical scope (works identically in jsc and Node)
  const combinedSource = [
    loadSource('js/beiliao-data.js'),
    loadSource('js/data.js'),
    loadSource('js/printer.js'),
    loadSource('js/ai-core.js'),
    loadSource('js/store.js'),
    `
    let passed = 0;
    let failed = 0;

    function test(name, fn) {
      try {
        fn();
        passed += 1;
        console.log('PASS  ' + name);
      } catch (err) {
        failed += 1;
        console.error('FAIL  ' + name + ': ' + (err && err.message ? err.message : err));
      }
    }

    function assertEq(actual, expected, msg) {
      if (actual !== expected) {
        throw new Error((msg || 'mismatch') + ' (expected=' + JSON.stringify(expected) + ', actual=' + JSON.stringify(actual) + ')');
      }
    }

    function assertTrue(cond, msg) {
      if (!cond) throw new Error(msg || 'expected condition to be true');
    }

    test('offsetDate returns YYYY-MM-DD and getDaysLeft matches offset', () => {
      const today = offsetDate(0);
      const plus3 = offsetDate(3);
      const minus2 = offsetDate(-2);
      assertTrue(/^\\d{4}-\\d{2}-\\d{2}$/.test(today), 'today format');
      assertEq(getDaysLeft(today), 0, 'today daysLeft');
      assertEq(getDaysLeft(plus3), 3, 'plus3 daysLeft');
      assertEq(getDaysLeft(minus2), -2, 'minus2 daysLeft');
    });

    test('computeExpiryFromShelfLife handles minute/hour/day/closing', () => {
      const m = computeExpiryFromShelfLife('duration', 30, 'minute');
      assertEq(m.expiryMode, 'duration', 'minute mode');
      assertEq(m.shelfLifeUnit, 'minute', 'minute unit');
      assertEq(m.shelfLifeValue, 30, 'minute value');
      assertTrue(/^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}$/.test(m.expiryDate), 'minute format');

      const h = computeExpiryFromShelfLife('duration', 4, 'hour');
      assertEq(h.shelfLifeUnit, 'hour', 'hour unit');
      assertTrue(/^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}$/.test(h.expiryDate), 'hour format');

      const d = computeExpiryFromShelfLife('duration', 5, 'day');
      assertEq(d.shelfLifeUnit, 'day', 'day unit');
      assertTrue(/^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}$/.test(d.expiryDate), 'day format keeps time');

      const c = computeExpiryFromShelfLife('closing', 99, 'hour');
      assertEq(c.expiryMode, 'closing', 'closing mode');
      assertEq(c.expiryDate, offsetDate(0), 'closing date');
      assertEq(c.shelfLifeValue, null, 'closing null value');
    });

    test('formatWarnThreshold formats minutes and hours cleanly', () => {
      assertEq(formatWarnThreshold(15), '15 分钟');
      assertEq(formatWarnThreshold(60), '1 小时');
      assertEq(formatWarnThreshold(90), '1 小时 30 分钟');
      assertEq(formatWarnThreshold(120), '2 小时');
    });

    test('getExpiryInfo classifies expired / soon / ok / invalid', () => {
      const expired = getExpiryInfo({ expiryDate: offsetDate(-1) }, 60);
      assertEq(expired.status, 'expired', 'expired status');

      const ok = getExpiryInfo({ expiryDate: offsetDate(10) }, 60);
      assertEq(ok.status, 'ok', 'ok status');

      const soonDate = formatDateTime(new Date(Date.now() + 25 * 60 * 1000));
      const soon = getExpiryInfo({ expiryDate: soonDate }, 60);
      assertEq(soon.status, 'soon', 'soon status');

      const invalid = getExpiryInfo({ expiryDate: 'not-a-date' }, 60);
      assertEq(invalid.status, 'invalid', 'invalid status');
    });

    test('sanitizeState fills missing settings safely and rejects bad input', () => {
      assertEq(sanitizeState(null), null, 'null rejected');
      const clean = sanitizeState({
        recipes: [{ id: 'r1', name: '测试饮品', category: '奶茶系列' }],
        inventory: [{ id: 'i1', name: '测试牛奶', category: '乳制品', qty: 1.5, unit: '盒', minQty: 2 }],
        batches: [{ id: 'b1', name: '测试批次', expiryDate: offsetDate(2) }]
      });
      assertTrue(clean !== null, 'clean created');
      assertEq(clean.inventory[0].qty, 1.5, 'decimal qty preserved');
      assertEq(clean.settings.expiryWarningMinutes, 60, 'default warn minutes');
      assertTrue(Array.isArray(clean.settings.prepCategories) && clean.settings.prepCategories.length > 0, 'default prepCategories');
    });

    test('mergeImportState merges only new items and categories without overwriting existing', () => {
      const base = sanitizeState(JSON.parse(JSON.stringify(DEFAULT_STATE)));
      const incoming = {
        recipes: [
          { id: 'r1', name: '黑糖珍珠鲜奶', category: '鲜奶系列' },
          { id: 'r_new', name: '测试新品', category: '新品限定' }
        ],
        inventory: [
          { id: 'i_new', name: '测试椰浆', category: '乳制品', qty: 3, unit: '罐', minQty: 1 }
        ],
        batches: [],
        sopDocs: [],
        settings: {
          recipeCategories: ['奶茶系列', '新品限定']
        }
      };
      const merged = mergeImportState(base, incoming);
      assertTrue(merged !== null, 'merged ok');
      assertEq(merged.added.recipes, 1, 'added 1 recipe');
      assertEq(merged.added.inventory, 1, 'added 1 inventory');
      assertTrue(merged.state.settings.recipeCategories.includes('新品限定'), 'merged new category');
    });

    test('sanitizePrinterSettings clamps bounds and rejects non-https URLs', () => {
      const p = sanitizePrinterSettings({
        apiUrl: 'http://evil.example.com/api',
        paperWidth: 999,
        paperHeight: 2,
        copies: 99,
        user: '  alice  ',
        ukey: '  secret ',
        sn: ' 921500001 '
      });
      assertEq(p.apiUrl, DEFAULT_STATE.settings.printer.apiUrl, 'http fallback to https default');
      assertEq(p.paperWidth, 40, 'width fallback');
      assertEq(p.paperHeight, 30, 'height fallback');
      assertEq(p.copies, 20, 'copies clamped to 20');
      assertEq(p.user, 'alice', 'user trimmed');
      assertEq(p.ukey, 'secret', 'ukey trimmed');
      assertEq(p.sn, '921500001', 'sn trimmed');
    });

    test('sha1Hex matches RFC 3174 test vector for "abc"', () => {
      assertEq(sha1Hex('abc'), 'a9993e364706816aba3e25717850c26c9cd0d89d', 'sha1("abc")');
    });

    console.log('\\nSummary: ' + passed + ' passed, ' + failed + ' failed');
    ({ passed, failed });
    `
  ].join('\n;\n');

  const result = (0, eval)(combinedSource);
  if (!result || result.failed > 0) {
    const count = result ? result.failed : 1;
    if (isNode) process.exit(1);
    throw new Error(`${count} test(s) failed`);
  }
})();
