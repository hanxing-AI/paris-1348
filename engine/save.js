/*
 * 时空商会 v2 · 存档（第 0 期）—— 按规划 5.4
 *
 * - 只用一个键 stg2_save_v1，值是一个对象：
 *     { ver, savedAt, global:{capital, cards, items, marks, bonds, ...}, eras:{ep1:{vars, intel, visits}},
 *       cursor:{era, node, day, ap, modalOpen}, log:[...], slots:[...] }
 *   global.capital 是派生值，只为看存档方便才写进去，读档时不读它（现算）。
 * - 每次读写都包 try/catch；本地存储不可用或写失败时退到内存，界面会明说"本次不会保存"。
 * - 每个节拍结束自动存（engine.js 的 onEnter 调 autosave）。
 * - 三个手动槽位也放在同一个键里（slots 数组）。
 * - 导出 / 导入是同一个对象的 JSON 文本（不含 slots）。
 * - 旧档：本期只检测 spacetime_guild_* 键并提示，不导入、不删除。
 * - 多时代（2026-11-17）：cursor.era 记当前在哪一世（大厅为 hub）；读档 / 读槽 / 导入时 story 传 null，
 *   按存档自己的 era 找剧本。各世的变量都在 eras 里，访问计数只存当前这一世的。
 *
 * node 下没有 localStorage，默认是内存模式；测试可 STG.Save.init(模拟对象) 注入。
 */
(function (root) {
  'use strict';
  var STG = root.STG || (root.STG = {});
  var KEY = 'paris_save_v1', VER = 1, SLOTS = 3, LOG_KEEP = 200;
  var LEGACY_PREFIX = 'paris_legacy_';
  var store = null, mode = 'memory', reason = '', mem = null, lastError = '';

  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  function init(storage) {
    store = null; mem = null; lastError = '';
    var s;
    try { s = storage !== undefined ? storage : root.localStorage; }
    catch (e) { mode = 'memory'; reason = '浏览器拒绝访问本地存储（' + e.name + '）'; return; }
    if (!s) { mode = 'memory'; reason = '当前环境没有本地存储'; return; }
    try {
      s.setItem('__stg2_probe', '1');
      s.removeItem('__stg2_probe');
      store = s; mode = 'local'; reason = '';
    } catch (e) {
      mode = 'memory';
      reason = '本地存储不可写（可能是隐私模式、空间已满或禁用了站点数据：' + e.name + '）';
    }
  }

  function readRaw() {
    if (!store) return mem;
    try { return store.getItem(KEY); }
    catch (e) { lastError = e.name; return mem; }
  }
  function writeRaw(str) {
    mem = str;
    if (!store) return false;
    try { store.setItem(KEY, str); return true; }
    catch (e) {
      lastError = e.name;
      store = null; mode = 'memory';
      reason = '写入本地存储失败（' + e.name + '），之后改为只存在本页内存里';
      return false;
    }
  }
  function readAll() {
    var raw = readRaw();
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      return o && o.ver === VER ? o : null;
    } catch (e) { lastError = '存档不是合法 JSON'; return null; }
  }

  // ── 扁平状态 ⇄ 存档对象 ──
  function eraOf(eras, era) { return eras[era] || (eras[era] = { vars: {}, intel: {}, visits: {} }); }
  function pack(rt) {
    var g = { capital: 0, cards: {}, items: {}, marks: {}, bonds: {}, other: {} }, eras = {};
    var st = rt.state, k, m;
    for (k in st) {
      if (!st.hasOwnProperty(k)) continue;
      if ((m = /^card\.(.+)$/.exec(k))) g.cards[m[1]] = st[k];
      else if ((m = /^item\.(.+)$/.exec(k))) g.items[m[1]] = st[k];
      else if ((m = /^mark\.(.+)$/.exec(k))) g.marks[m[1]] = st[k];
      else if ((m = /^bond\.(.+)$/.exec(k))) g.bonds[m[1]] = st[k];
      else if ((m = /^intel\.([^.]+)\.(.+)$/.exec(k))) eraOf(eras, m[1]).intel[m[2]] = st[k];
      else if ((m = /^global\.(.+)$/.exec(k))) g[m[1]] = st[k];
      else if ((m = /^([^.]+)\.(.+)$/.exec(k))) eraOf(eras, m[1]).vars[m[2]] = st[k];
      else g.other[k] = st[k];
    }
    g.capital = rt.get('global.capital') || 0;
    var era = rt.story.id;
    eraOf(eras, era).visits = clone(rt.visitCount);
    var apVar = rt.story.meta && rt.story.meta.apVar;
    return {
      ver: VER,
      savedAt: new Date().toISOString(),
      global: g,
      eras: eras,
      cursor: { era: era, node: rt.nodeId, day: rt.day, ap: apVar ? rt.get(apVar) : null, modalOpen: rt.modalOpen },
      log: clone(rt.log.slice(-LOG_KEEP))
    };
  }
  function unpack(o) {
    var st = {}, k, e, g = o.global || {}, derived = STG.DERIVED || {};
    ['cards', 'items', 'marks', 'bonds'].forEach(function (t) {
      var pre = { cards: 'card.', items: 'item.', marks: 'mark.', bonds: 'bond.' }[t];
      var tbl = g[t] || {};
      for (var id in tbl) if (tbl.hasOwnProperty(id)) st[pre + id] = tbl[id];
    });
    for (k in g) {
      if (!g.hasOwnProperty(k) || k === 'cards' || k === 'items' || k === 'marks' || k === 'bonds' || k === 'other') continue;
      if (derived['global.' + k]) continue;
      st['global.' + k] = g[k];
    }
    for (k in (g.other || {})) if (g.other.hasOwnProperty(k)) st[k] = g.other[k];
    var eras = o.eras || {};
    for (e in eras) {
      if (!eras.hasOwnProperty(e)) continue;
      for (k in (eras[e].vars || {})) if (eras[e].vars.hasOwnProperty(k)) st[e + '.' + k] = eras[e].vars[k];
      for (k in (eras[e].intel || {})) if (eras[e].intel.hasOwnProperty(k)) st['intel.' + e + '.' + k] = eras[e].intel[k];
    }
    var c = o.cursor || {};
    return {
      era: c.era, node: c.node, day: c.day || 1, modalOpen: !!c.modalOpen,
      state: st, visits: clone((eras[c.era] || {}).visits || {}), log: clone(o.log || [])
    };
  }
  // story 传 null：多时代模式，存档在哪一世就按哪一世的剧本核对（2026-11-17）
  function snapshotFor(o, story) {
    if (!o || !o.cursor) return null;
    if (!story) story = (STG.stories || {})[o.cursor.era];
    if (!story || !story.nodes || o.cursor.era !== story.id) return null;
    if (!story.nodes.hasOwnProperty(o.cursor.node)) { lastError = '存档里的节拍「' + o.cursor.node + '」在当前剧本中不存在'; return null; }
    return unpack(o);
  }

  var Save = {
    KEY: KEY, VER: VER, SLOTS: SLOTS,
    init: init,
    status: function () { return { mode: mode, reason: reason, key: KEY, lastError: lastError }; },
    pack: pack,
    unpack: unpack,
    readAll: readAll,
    autosave: function (rt) {
      var old = readAll();
      var o = pack(rt);
      o.slots = old && old.slots ? old.slots : [];
      return writeRaw(JSON.stringify(o));
    },
    loadCurrent: function (story) { return snapshotFor(readAll(), story); },
    saveSlot: function (i, rt) {
      if (i < 0 || i >= SLOTS) return false;
      var o = readAll() || pack(rt);
      o.slots = o.slots || [];
      o.slots[i] = pack(rt);
      writeRaw(JSON.stringify(o));
      return true;
    },
    slotInfo: function (i) {
      var o = readAll(), s = o && o.slots && o.slots[i];
      if (!s || !s.cursor) return null;
      return s.cursor.era + ' · 节拍「' + s.cursor.node + '」 · ' + String(s.savedAt || '').replace('T', ' ').slice(0, 19);
    },
    loadSlot: function (i, story) {
      var o = readAll(), s = o && o.slots && o.slots[i];
      return s ? snapshotFor(s, story) : null;
    },
    exportText: function (rt) { return JSON.stringify(pack(rt)); },
    importText: function (text, story) {
      var o;
      try { o = JSON.parse(String(text || '').trim()); }
      catch (e) { return { ok: false, error: '不是合法的存档文本（JSON 解析失败）' }; }
      if (!o || o.ver !== VER) return { ok: false, error: '存档版本不对（需要 ver=' + VER + '）' };
      if (!o.cursor) return { ok: false, error: '存档里没有进度位置（cursor）' };
      if (story && o.cursor.era !== story.id) return { ok: false, error: '这份存档属于「' + o.cursor.era + '」，不是当前的「' + story.id + '」' };
      if (!story && !(STG.stories || {})[o.cursor.era]) return { ok: false, error: '这份存档属于「' + o.cursor.era + '」，这一世的剧本没有加载' };
      var snap = snapshotFor(o, story);
      if (!snap) return { ok: false, error: lastError || '存档内容不完整' };
      return { ok: true, snapshot: snap };
    },
    detectLegacy: function () {
      var out = [];
      if (!store) return out;
      try {
        for (var i = 0; i < store.length; i++) {
          var k = store.key(i);
          if (k && k.indexOf(LEGACY_PREFIX) === 0) out.push(k);
        }
      } catch (e) { lastError = e.name; }
      return out.sort();
    }
  };

  init();
  STG.Save = Save;
  if (typeof module !== 'undefined' && module.exports) module.exports = Save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
