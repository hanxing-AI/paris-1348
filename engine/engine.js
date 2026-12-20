/*
 * 时空商会 v2 · 引擎（第 0 期 · 地基）
 *
 * 剧本是纯数据（没有函数）。条件词汇见 COND_OPS，效果词汇见 EFFECT_OPS。
 * 本文件在浏览器（<script src>）与 node（require）下都能加载：
 *   - 核心：Runtime（状态、节拍、选项、条件、效果）、validate（静态校验）、explore（穷举走查）——不碰 DOM；
 *   - 界面：STG.boot()——只在浏览器里由 play.html 调用。
 *
 * 状态是一张扁平表，键名约定：
 *   epN.xxx          某一世的局部变量（如 ep1.silver）
 *   global.xxx       跨世变量（global.capital 为派生值，现算不存）
 *   intel.epN.xxx    情报（effect: ['intel','ep1.docks']）
 *   card.xxx / item.xxx / mark.xxx   商道卡 / 信物 / 印记
 * 所有键都必须在 data/registry.js 里登记，校验会查。
 *
 * 文本内指令（只认这三种，其余花括号原样输出）：
 *   {?变量:句子}   变量为真时显示句子
 *   {!变量:句子}   变量为假时显示句子
 *   {=变量}        插入变量的值
 * 句子里不能再出现 "}"。
 *
 * 多时代（2026-11-17 第 1 期收尾）：
 *   - 一个 Runtime 可在大厅（hub）与各时代之间切换：选项写 era:'ep2' 即离开本时代、进入该时代的 start；
 *     进入时只把该时代自己的变量（epN.* 与 intel.epN.*）重置为初值，global.*、商道卡、信物、印记保留；
 *     registry 里标了 carry:true 的时代变量（各世利润）再次进入时保留，直到被本次结果覆盖。
 *   - initState 只初始化 global.* 与当前时代的变量；别的时代的变量在进入时才出现。
 *   - 节拍可写 branch:[{when, goto}]：点击继续时按顺序取第一个成立的去向，都不成立走 next。
 *   - 选项可写 ui:'save'：只打开存档面板，不改状态、不换节拍。
 *   - 效果新增 if / floor / round / rand（见 EFFECT_OPS 下方注释）。
 */
(function (root) {
  'use strict';

  var STG = root.STG || (root.STG = {});
  STG.version = '0.1.0';
  STG.stories = STG.stories || {};
  STG.reg = STG.reg || { vars: {}, intel: {}, cards: {}, items: {}, marks: {} };

  STG.register = function (id, story) { story.id = id; STG.stories[id] = story; return story; };
  STG.setRegistry = function (reg) { STG.reg = reg; return reg; };

  var COND_OPS = ['has', 'not', 'gte', 'lte', 'eq', 'visited', 'all', 'any', 'day', 'nth'];
  // 2026-11-17 新增：
  //   ['if', 条件, [效果...]]   条件成立才执行里面的效果
  //   ['floor', 变量, 系数]     变量 = Math.floor(变量 × 系数)（旧版 Math.floor(x*k) 原样搬）
  //   ['round', 变量, 系数]     变量 = Math.round(变量 × 系数)
  //   ['rand', 变量, 概率]      变量 = 随机数 < 概率（true/false）；随机源可由 opts.rng 注入，走查用固定种子
  var EFFECT_OPS = ['set', 'add', 'mul', 'card', 'intel', 'item', 'mark', 'save', 'if', 'floor', 'round', 'rand'];
  var COND_ARITY = { has: 2, not: 2, gte: 3, lte: 3, eq: 3, visited: 2, day: 2, nth: 3 };
  var EFFECT_ARITY = { set: 3, add: 3, mul: 3, card: 2, intel: 2, item: 2, mark: 2, save: 1, 'if': 3, floor: 3, round: 3, rand: 3 };
  var PREFIX_TABLE = { 'intel.': 'intel', 'card.': 'cards', 'item.': 'items', 'mark.': 'marks' };
  var FX_NAMES = ['water', 'candle', 'rain']; // 代码动效的三种（2026-11-17）
  STG.FX_NAMES = FX_NAMES;
  var NODE_KEYS = { bg: 1, art: 1, fx: 1, video: 1, film: 1, interactive: 1, music: 1, ambience: 1, speaker: 1, text: 1, textVariants: 1, owl: 1, effects: 1, next: 1, branch: 1, choices: 1, modal: 1, external: 1, end: 1, unreachableOk: 1, tags: 1 };
  var VIDEO_MODES = { loop: 1, once: 1 };
  // 结局影片（2026-11-17）：尾镜按"本集羁绊最高的是谁"选，顺序固定；一个都不成立就用 fallback
  var FILM_TAILS = ['top_ang', 'top_luc', 'top_chi', 'top_none'];
  // 活背景取键：video:false 关掉；写了键名用键名；否则这一拍画哪张图（art）就播哪张图的片子，没写 art 就跟 bg（与 fx 层同一口径）
  STG.videoKey = function (n, curBg) {
    return n.video === false ? '' : (typeof n.video === 'string' ? n.video : (n.art || curBg));
  };
  // 结局影片选文件：prefix 是时代前缀（如 'ep2.'），has(变量键) 说明该变量此刻成不成立；返回文件路径，选不出返回 ''
  STG.filmFile = function (film, prefix, has) {
    var tail = (film && film.tail) || {}, i, k;
    for (i = 0; i < FILM_TAILS.length; i++) {
      k = prefix + FILM_TAILS[i];
      if (tail.hasOwnProperty(k) && has(k)) return tail[k];
    }
    return (film && tail.hasOwnProperty(film.fallback)) ? tail[film.fallback] : '';
  };
  var CHOICE_KEYS = { icon: 1, label: 1, tag: 1, when: 1, because: 1, effects: 1, goto: 1, href: 1, era: 1, ui: 1, lock: 1 };
  var UI_ACTIONS = { save: 1 };
  var EXTERNAL_TYPES = { 'trading-game': 1 };
  STG.COND_OPS = COND_OPS;
  STG.EFFECT_OPS = EFFECT_OPS;

  // 派生值：不存进状态，读取时现算（规划 5.4："总和现算"）
  STG.DERIVED = {
    'global.capital': function (state) {
      var sum = 0;
      for (var k in state) {
        if (state.hasOwnProperty(k) && /^ep\d+\.(chapterProfit|marketProfit)$/.test(k)) sum += Math.max(0, toNum(state[k]));
      }
      return sum;
    }
  };

  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function toNum(v) { if (typeof v === 'number') return v; if (v === true) return 1; var n = Number(v); return isNaN(n) ? 0 : n; }
  // 显示用：小数保留两位并去掉末尾的 0，避免 57.599999999 这类浮点尾巴（只影响显示，不改状态）
  function fmtNum(v) { if (typeof v !== 'number' || v % 1 === 0) return String(v); return String(Math.round(v * 100) / 100); }
  STG.fmtNum = fmtNum;
  function isVarRef(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) && typeof v['var'] === 'string'; }
  STG.clone = clone;

  // ── 条件 ──────────────────────────────────────────────
  function evalCond(c, ctx) {
    if (c === undefined || c === null) return true;
    if (typeof c === 'string') return !!ctx.get(c);
    if (!Array.isArray(c)) throw new Error('条件格式错误：' + JSON.stringify(c));
    var i;
    switch (c[0]) {
      case 'has': return !!ctx.get(c[1]);
      case 'not': return typeof c[1] === 'string' ? !ctx.get(c[1]) : !evalCond(c[1], ctx);
      case 'gte': return toNum(ctx.get(c[1])) >= c[2];
      case 'lte': return toNum(ctx.get(c[1])) <= c[2];
      case 'eq': return ctx.get(c[1]) === c[2];
      case 'visited': return ctx.visits(c[1]) > 0;
      case 'nth': return ctx.visits(c[1]) === c[2];
      case 'day': return ctx.day === c[1];
      case 'all': for (i = 1; i < c.length; i++) if (!evalCond(c[i], ctx)) return false; return true;
      case 'any': for (i = 1; i < c.length; i++) if (evalCond(c[i], ctx)) return true; return false;
      default: throw new Error('未知条件：' + c[0]);
    }
  }
  STG.evalCond = evalCond;

  // ── 文本指令 ──────────────────────────────────────────
  function parseText(t) {
    var segs = [], i = 0, lit = '';
    while (i < t.length) {
      var ch = t.charAt(i), k = t.charAt(i + 1);
      if (ch === '{' && (k === '?' || k === '!' || k === '=')) {
        var end = t.indexOf('}', i);
        if (end < 0) { segs.push({ bad: true, raw: t.slice(i) }); i = t.length; break; }
        if (lit) { segs.push({ lit: lit }); lit = ''; }
        var body = t.slice(i + 2, end);
        if (k === '=') segs.push({ kind: '=', name: body.trim() });
        else {
          var colon = body.indexOf(':');
          if (colon < 0) segs.push({ bad: true, raw: t.slice(i, end + 1) });
          else segs.push({ kind: k, name: body.slice(0, colon).trim(), seg: body.slice(colon + 1) });
        }
        i = end + 1;
        continue;
      }
      lit += ch; i++;
    }
    if (lit) segs.push({ lit: lit });
    return segs;
  }
  function renderText(t, get) {
    if (typeof t !== 'string') return '';
    var segs = parseText(t), out = '';
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.lit !== undefined) out += s.lit;
      else if (s.bad) out += s.raw;
      else if (s.kind === '=') { var v = get(s.name); out += (v === undefined || v === null) ? '' : fmtNum(v); }
      else if ((s.kind === '?') === !!get(s.name)) out += s.seg;
    }
    return out;
  }
  STG.parseText = parseText;
  // 显示层过滤（2026-11-17，补遗 ⑪ / 作者第三条）：剧本里旧版留下的"（好感度 +N）"与 💗 选项图标只出现在女主的戏上，
  // 一看就知道谁是女主。好感照常计算，界面上不显示：正文与回看去掉这类括注，💗 换成普通对话图标。剧本数据不动（冻结与逐字比对口径不变）
  var TALLY_RE = /\n*（好感度[^）]*）/g;
  STG.hideTally = function (s) { return typeof s === 'string' ? s.replace(TALLY_RE, '') : s; };
  STG.neutralIcon = function (ic) { return ic === '💗' ? '💬' : ic; };
  STG.renderText = renderText;

  // ── 运行时 ────────────────────────────────────────────
  function Runtime(story, opts) {
    opts = opts || {};
    if (!story || !story.nodes) throw new Error('剧本无效：缺少 nodes');
    this.story = story;
    this.reg = opts.registry || STG.reg || {};
    this.onEnter = opts.onEnter || null;
    this.noLog = !!opts.noLog;
    this.logLimit = opts.logLimit || 300;
    this.rng = opts.rng || Math.random;
    this.initState();
  }
  var RP = Runtime.prototype;

  // 变量属于哪一世：键名第一段不是 global 的，就归那一世（如 ep2.capital 归 ep2）
  function eraOfKey(k) { var i = k.indexOf('.'); return i < 0 ? '' : k.slice(0, i); }

  RP.initState = function () {
    var vars = this.reg.vars || {}, here = this.story.id;
    this.state = {};
    for (var k in vars) {
      if (!vars.hasOwnProperty(k) || vars[k].derived || vars[k].init === undefined) continue;
      var e = eraOfKey(k);
      // 多时代：只初始化跨世变量与当前这一世的变量；别的时代进入时再初始化
      if (e === '' || e === 'global' || e === here) this.state[k] = clone(vars[k].init);
    }
    this.visitCount = {};
    this.log = [];
    this.nodeId = null;
    this.day = 1;
    this.modalOpen = false;
    this.saveRequested = false;
  };
  RP.get = function (k) { var d = STG.DERIVED[k]; return d ? d(this.state) : this.state[k]; };
  RP.ctx = function () {
    var self = this;
    return { get: function (k) { return self.get(k); }, visits: function (id) { return self.visitCount[id] || 0; }, day: this.day };
  };
  RP.test = function (cond) { return evalCond(cond, this.ctx()); };
  RP.node = function () { return this.story.nodes[this.nodeId] || null; };
  RP.render = function (t) { var self = this; return renderText(t, function (k) { return self.get(k); }); };

  RP.applyEffects = function (list) {
    for (var i = 0; i < list.length; i++) {
      var e = list[i], op = e[0], v;
      switch (op) {
        case 'set': v = isVarRef(e[2]) ? this.get(e[2]['var']) : e[2]; this.state[e[1]] = clone(v); break;
        case 'add': v = isVarRef(e[2]) ? this.get(e[2]['var']) : e[2]; this.state[e[1]] = toNum(this.state[e[1]]) + toNum(v); break;
        // 第 1 期：乘法（结账按 持仓×价格 现算），结果保留两位小数
        case 'mul': v = isVarRef(e[2]) ? this.get(e[2]['var']) : e[2]; this.state[e[1]] = Math.round(toNum(this.state[e[1]]) * toNum(v) * 100) / 100; break;
        case 'card': this.state['card.' + e[1]] = true; break;
        case 'intel': this.state['intel.' + e[1]] = true; break;
        case 'item': this.state['item.' + e[1]] = true; break;
        case 'mark': this.state['mark.' + e[1]] = true; break;
        case 'save': this.saveRequested = true; break;
        case 'if': if (this.test(e[1])) this.applyEffects(e[2]); break;
        case 'floor': v = isVarRef(e[2]) ? this.get(e[2]['var']) : e[2]; this.state[e[1]] = Math.floor(toNum(this.state[e[1]]) * toNum(v)); break;
        case 'round': v = isVarRef(e[2]) ? this.get(e[2]['var']) : e[2]; this.state[e[1]] = Math.round(toNum(this.state[e[1]]) * toNum(v)); break;
        case 'rand': this.state[e[1]] = this.rng() < toNum(e[2]); break;
        default: throw new Error('未知效果：' + JSON.stringify(e));
      }
    }
  };

  RP.pushLog = function (entry) {
    if (this.noLog) return;
    this.log.push(entry);
    if (this.log.length > this.logLimit) this.log.splice(0, this.log.length - this.logLimit);
  };

  RP.enter = function (id) {
    var node = this.story.nodes[id];
    if (!node) throw new Error('跳转目标不存在：「' + id + '」（来自「' + this.nodeId + '」）');
    this.nodeId = id;
    this.visitCount[id] = (this.visitCount[id] || 0) + 1;
    this.modalOpen = !!node.modal;
    if (node.effects) this.applyEffects(node.effects);
    var txt = this.text();
    if (txt.replace(/\s/g, '')) this.pushLog({ node: id, speaker: node.speaker || '', text: txt });
    if (node.modal) this.pushLog({ node: id, speaker: node.modal.title || '', text: this.render(node.modal.text || '') });
    if (this.onEnter) this.onEnter(this);
    return node;
  };

  // 当前显示的是第几个文字变体；-1 表示没有变体成立、用原文（2026-11-16：按变体配音要用同一个判定）
  RP.variantIndex = function () {
    var n = this.node();
    if (!n || !n.textVariants) return -1;
    for (var i = 0; i < n.textVariants.length; i++) {
      if (this.test(n.textVariants[i].when)) return i;
    }
    return -1;
  };

  RP.text = function () {
    var n = this.node();
    if (!n) return '';
    var i = this.variantIndex();
    if (i >= 0) return this.render(n.textVariants[i].text);
    return this.render(n.text || '');
  };

  RP.choices = function () {
    var n = this.node();
    if (!n || !n.choices) return [];
    var list = typeof n.choices === 'string' ? (this.story.choiceSets || {})[n.choices] : n.choices;
    if (!list) throw new Error('选项组不存在：' + n.choices);
    var out = [];
    for (var i = 0; i < list.length; i++) if (this.test(list[i].when)) out.push(list[i]);
    return out;
  };

  // 锁定选项（v3 补章）：when 成立时照常出现在 choices() 里，但若 lock.when 也成立，则灰显不可点（原因写在 lock.text）；
  // 调用方（界面、随机走查）用 choiceLocked 区分；不改选项原数据。
  RP.choiceLocked = function (c) { return !!(c && c.lock && this.test(c.lock.when)); };

  RP.choose = function (k) {
    var vis = this.choices();
    var c = typeof k === 'number' ? vis[k] : k;
    if (!c || vis.indexOf(c) < 0 || this.choiceLocked(c)) throw new Error('选项不可用：' + (c && c.label || k));
    if (c.ui) return { ui: c.ui }; // 只开界面面板，不改状态
    if (c.effects) this.applyEffects(c.effects);
    this.pushLog({ node: this.nodeId, choice: c.label });
    if (c.href) return { href: c.href };
    if (c.era) return { era: c.era }; // 由调用方 enterEra（界面里立即切；单剧本校验时当作终点）
    this.enter(c.goto);
    return { node: c.goto };
  };

  RP.canAdvance = function () {
    var n = this.node();
    return !!(n && !this.modalOpen && !n.external && n.next && this.choices().length === 0);
  };
  // 点击继续的去向：branch 里第一个成立的，否则 next
  RP.nextTarget = function () {
    var n = this.node(), b = n && n.branch;
    if (b) for (var i = 0; i < b.length; i++) if (this.test(b[i].when)) return b[i].goto;
    return n && n.next;
  };
  RP.advance = function () {
    if (!this.canAdvance()) return false;
    this.enter(this.nextTarget());
    return true;
  };

  // 进入另一个时代（或大厅）：重置该时代自己的变量，保留 global / 卡 / 信物 / 印记与别的时代的变量
  RP.resetEra = function (id) {
    var vars = this.reg.vars || {}, pre = id + '.', ipre = 'intel.' + id + '.', k;
    for (k in this.state) {
      if (!this.state.hasOwnProperty(k)) continue;
      if (k.indexOf(ipre) === 0 || (k.indexOf(pre) === 0 && !(vars[k] && vars[k].carry))) delete this.state[k];
    }
    for (k in vars) {
      if (!vars.hasOwnProperty(k) || k.indexOf(pre) !== 0 || vars[k].derived || vars[k].init === undefined) continue;
      if (vars[k].carry && this.state.hasOwnProperty(k)) continue;
      this.state[k] = clone(vars[k].init);
    }
  };
  RP.enterEra = function (id) {
    var story = STG.stories[id];
    if (!story || !story.nodes) throw new Error('时代「' + id + '」没有加载（请确认 play.html 里有 data/' + id + '.js）');
    this.story = story;
    this.resetEra(id);
    this.visitCount = {};
    this.day = 1;
    this.modalOpen = false;
    return this.enter(story.start);
  };
  RP.closeModal = function () {
    var n = this.node();
    if (!n || !this.modalOpen) return false;
    this.modalOpen = false;
    this.enter(n.modal.next || n.next);
    return true;
  };
  RP.completeExternal = function (result) {
    var n = this.node();
    if (!n || !n.external) throw new Error('当前节拍没有外挂节点');
    var ext = n.external, map = ext.result || {};
    for (var f in map) {
      if (map.hasOwnProperty(f) && result && result[f] !== undefined) this.state[map[f]] = result[f];
    }
    this.pushLog({ node: this.nodeId, choice: '（' + (ext.title || '外挂小游戏') + '结束）' });
    this.enter(ext.next);
  };
  RP.skipExternal = function () {
    var n = this.node();
    if (!n || !n.external) return false;
    this.enter(n.external.next);
    return true;
  };

  RP.snapshot = function (withLog) {
    return {
      era: this.story.id, node: this.nodeId, day: this.day, modalOpen: this.modalOpen,
      state: clone(this.state), visits: clone(this.visitCount), log: withLog === false ? [] : clone(this.log)
    };
  };
  RP.restore = function (s) {
    // 多时代：存档在别的时代时，先换到那一世的剧本
    if (s && s.era && s.era !== this.story.id && STG.stories[s.era]) this.story = STG.stories[s.era];
    if (!s || !this.story.nodes.hasOwnProperty(s.node)) throw new Error('存档里的节拍在剧本中不存在：' + (s && s.node));
    this.nodeId = s.node;
    this.day = s.day || 1;
    this.state = clone(s.state || {});
    this.visitCount = clone(s.visits || {});
    this.log = clone(s.log || []);
    this.modalOpen = s.modalOpen !== undefined ? !!s.modalOpen : !!this.node().modal;
    // 旧存档补缺（2026-11-17，威尼斯扩写后）：旧版本存档里没有、而登记表里有初值的变量（当前这一世的 epN.* 与 global.*），
    // 按初值补上；存档里已有的一律不动。免得停在半路的旧档读进来后新变量是 undefined
    var rv = this.reg.vars || {}, pre = this.story.id + '.';
    for (var vk in rv) {
      if (!rv.hasOwnProperty(vk) || rv[vk].derived || rv[vk].init === undefined || this.state.hasOwnProperty(vk)) continue;
      if (vk.indexOf(pre) === 0 || vk.indexOf('global.') === 0) this.state[vk] = clone(rv[vk].init);
    }
    // 旧存档迁移（2026-11-17）：剧本可提供 migrate(rt)，读档后补齐旧版本没写过的状态、把走不到的拍挪回能走的拍
    if (typeof this.story.migrate === 'function') this.story.migrate(this);
  };

  STG.Runtime = Runtime;

  // ── 遍历剧本里所有条件（校验与走查共用） ─────────────
  function forEachCond(story, fn) {
    var nodes = story.nodes, id, n, i;
    // 效果里的 if 条件也会影响走向（改了谁、改成多少），一并算进来（2026-11-17）
    function walkEffects(list, where) {
      if (!Array.isArray(list)) return;
      for (var j = 0; j < list.length; j++) {
        var e = list[j];
        if (Array.isArray(e) && e[0] === 'if') { fn(e[1], where + ' 效果if'); walkEffects(e[2], where); }
      }
    }
    function walkChoices(list, where) {
      if (!Array.isArray(list)) return;
      for (var j = 0; j < list.length; j++) {
        if (list[j] && list[j].when !== undefined) fn(list[j].when, where + ' 选项#' + (j + 1));
        if (list[j]) walkEffects(list[j].effects, where + ' 选项#' + (j + 1));
      }
    }
    for (id in nodes) {
      if (!nodes.hasOwnProperty(id)) continue;
      n = nodes[id];
      if (n.textVariants) for (i = 0; i < n.textVariants.length; i++) fn(n.textVariants[i].when, '节拍「' + id + '」变体#' + (i + 1));
      if (Array.isArray(n.choices)) walkChoices(n.choices, '节拍「' + id + '」');
      if (Array.isArray(n.branch)) for (i = 0; i < n.branch.length; i++) if (n.branch[i]) fn(n.branch[i].when, '节拍「' + id + '」分支#' + (i + 1));
      walkEffects(n.effects, '节拍「' + id + '」');
    }
    var sets = story.choiceSets || {};
    for (var s in sets) if (sets.hasOwnProperty(s)) walkChoices(sets[s], '选项组「' + s + '」');
  }
  // 只有"选项出现条件"会改变走向；走查时状态键只取这些条件读到的变量与访问次数
  function collectFlowRefs(story) {
    var caps = {}, vars = {};
    function walk(c) {
      if (typeof c === 'string') { vars[c] = 1; return; }
      if (!Array.isArray(c)) return;
      if (c[0] === 'visited') caps[c[1]] = Math.max(caps[c[1]] || 0, 1);
      else if (c[0] === 'nth') caps[c[1]] = Math.max(caps[c[1]] || 0, c[2] + 1);
      else if (c[0] === 'all' || c[0] === 'any') for (var i = 1; i < c.length; i++) walk(c[i]);
      else if (c[0] === 'not') walk(c[1]);
      else if (c[0] !== 'day') vars[c[1]] = 1;
    }
    forEachCond(story, function (c, where) { if (where.indexOf('变体#') < 0) walk(c); });
    return { caps: caps, vars: Object.keys(vars).sort() };
  }

  // ── 穷举走查：从起点出发走遍所有（节拍×状态），找卡死与运行时错误 ──
  STG.explore = function (story, reg, opts) {
    opts = opts || {};
    var max = opts.maxStates || 300000;
    var res = { states: 0, reached: {}, deadEnds: {}, errors: [], terminals: 0, truncated: false };
    // rand 效果用固定种子的随机源，保证同一剧本每次走查结果相同
    var seed = 20261117;
    var rt = new Runtime(story, { registry: reg, noLog: true, rng: function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; } });
    var flow = collectFlowRefs(story), caps = flow.caps;
    res.flowVars = flow.vars;
    function key() {
      var vk = '', sk = '';
      for (var id in caps) if (caps.hasOwnProperty(id)) vk += id + ':' + Math.min(rt.visitCount[id] || 0, caps[id]) + ',';
      for (var i = 0; i < flow.vars.length; i++) sk += JSON.stringify(rt.get(flow.vars[i])) + ',';
      return rt.nodeId + '|' + (rt.modalOpen ? 1 : 0) + '|' + sk + '|' + vk;
    }
    try { rt.enter(story.start); } catch (e) { res.errors.push(e.message); return res; }
    var seen = {}, stack = [rt.snapshot(false)];
    seen[key()] = 1;
    function step(snap, fn, label) {
      rt.restore(snap);
      try {
        var out = fn();
        if (out && (out.href || out.era)) { res.terminals++; return; }
      } catch (e) { res.errors.push('在「' + snap.node + '」' + label + '：' + e.message); return; }
      var k = key();
      if (!seen[k]) { seen[k] = 1; stack.push(rt.snapshot(false)); }
    }
    while (stack.length) {
      if (res.states >= max) { res.truncated = true; break; }
      var snap = stack.pop();
      res.states++;
      rt.restore(snap);
      var n = rt.node();
      res.reached[snap.node] = true;
      if (n.external) {
        var capVar = n.external.capitalVar;
        var fake = { finalCapital: capVar ? rt.get(capVar) : 0, profit: 0, completed: true };
        step(snap, function () { rt.completeExternal(fake); }, '（外挂节点结束）');
        continue;
      }
      if (rt.modalOpen) { step(snap, function () { rt.closeModal(); }, '（关闭弹窗）'); continue; }
      var vis;
      try { vis = rt.choices(); } catch (e) { res.errors.push('在「' + snap.node + '」求选项：' + e.message); continue; }
      var anyOpen = vis.some(function (c) { return !rt.choiceLocked(c); });
      if (vis.length) {
        for (var i = 0; i < vis.length; i++) {
          if (rt.choiceLocked(vis[i])) continue;
          (function (idx, label) { step(snap, function () { return rt.choose(idx); }, '选项「' + label + '」'); })(i, vis[i].label);
        }
        if (!anyOpen) res.deadEnds[snap.node] = (res.deadEnds[snap.node] || 0) + 1; // 选项全被锁住＝死路
      } else if (n.next) step(snap, function () { rt.advance(); }, '（继续）');
      else if (n.end) res.terminals++;
      else res.deadEnds[snap.node] = (res.deadEnds[snap.node] || 0) + 1;
    }
    return res;
  };

  // ── 静态校验 + 动态走查 ──────────────────────────────
  STG.validate = function (story, reg, opts) {
    opts = opts || {};
    reg = reg || STG.reg || {};
    var R = { story: story && story.id, errors: [], warnings: [], infos: [], stats: {} };
    function err(m) { R.errors.push(m); }
    function warn(m) { R.warnings.push(m); }
    function info(m) { R.infos.push(m); }
    if (!story || !story.nodes) { err('剧本缺少 nodes'); return R; }
    var nodes = story.nodes, ids = Object.keys(nodes), meta = story.meta || {};
    var sets = story.choiceSets || {};
    var reads = {}, writes = {};

    function regHas(key) {
      for (var p in PREFIX_TABLE) {
        if (key.indexOf(p) === 0) return (reg[PREFIX_TABLE[p]] || {}).hasOwnProperty(key.slice(p.length));
      }
      return !!(reg.vars && reg.vars.hasOwnProperty(key));
    }
    function useVar(key, where, isWrite) {
      if (typeof key !== 'string' || !key) { err(where + '：变量名无效 ' + JSON.stringify(key)); return; }
      var t = isWrite ? writes : reads;
      (t[key] = t[key] || []).push(where);
      if (!regHas(key)) err(where + '：变量「' + key + '」未在 registry 登记');
    }
    function nodeRef(id, where) { if (!nodes.hasOwnProperty(id)) err(where + '：跳转目标「' + id + '」不存在'); }
    function cond(c, where) {
      if (c === undefined) return;
      if (typeof c === 'string') { useVar(c, where); return; }
      if (!Array.isArray(c) || !c.length) { err(where + '：条件格式错误 ' + JSON.stringify(c)); return; }
      var op = c[0], i;
      if (COND_OPS.indexOf(op) < 0) { err(where + '：未知条件「' + op + '」'); return; }
      if (op === 'all' || op === 'any') {
        if (c.length < 2) err(where + '：「' + op + '」至少要一个子条件');
        for (i = 1; i < c.length; i++) cond(c[i], where);
        return;
      }
      if (c.length !== COND_ARITY[op]) err(where + '：条件「' + op + '」参数个数应为 ' + (COND_ARITY[op] - 1));
      if (op === 'not') { if (typeof c[1] === 'string') useVar(c[1], where); else cond(c[1], where); return; }
      if (op === 'visited' || op === 'nth') {
        nodeRef(c[1], where);
        if (op === 'nth' && typeof c[2] !== 'number') err(where + '：nth 的次数须为数字');
        return;
      }
      if (op === 'day') { if (typeof c[1] !== 'number') err(where + '：day 须为数字'); return; }
      useVar(c[1], where);
      if ((op === 'gte' || op === 'lte') && typeof c[2] !== 'number') err(where + '：「' + op + '」比较值须为数字');
    }
    function value(v, where) { if (isVarRef(v)) useVar(v['var'], where); }
    function effects(list, where) {
      if (!Array.isArray(list)) { err(where + '：effects 须为数组'); return; }
      for (var i = 0; i < list.length; i++) {
        var e = list[i], w = where + ' 效果#' + (i + 1);
        if (!Array.isArray(e) || EFFECT_OPS.indexOf(e[0]) < 0) { err(w + '：未知效果 ' + JSON.stringify(e)); continue; }
        if (e.length !== EFFECT_ARITY[e[0]]) err(w + '：「' + e[0] + '」参数个数应为 ' + (EFFECT_ARITY[e[0]] - 1));
        if (e[0] === 'set' || e[0] === 'add' || e[0] === 'mul') {
          if (e[0] === 'mul') useVar(e[1], w);
          useVar(e[1], w, true);
          value(e[2], w);
          if (e[0] !== 'set' && !isVarRef(e[2]) && typeof e[2] !== 'number') err(w + '：' + e[0] + ' 的值须为数字');
        } else if (e[0] === 'if') {
          cond(e[1], w);
          effects(e[2], w + ' 内');
        } else if (e[0] === 'floor' || e[0] === 'round') {
          useVar(e[1], w);
          useVar(e[1], w, true);
          value(e[2], w);
          if (!isVarRef(e[2]) && typeof e[2] !== 'number') err(w + '：' + e[0] + ' 的系数须为数字');
        } else if (e[0] === 'rand') {
          useVar(e[1], w, true);
          if (typeof e[2] !== 'number' || e[2] < 0 || e[2] > 1) err(w + '：rand 的概率须在 0–1 之间');
        } else if (e[0] === 'card') useVar('card.' + e[1], w, true);
        else if (e[0] === 'intel') useVar('intel.' + e[1], w, true);
        else if (e[0] === 'item') useVar('item.' + e[1], w, true);
        else if (e[0] === 'mark') useVar('mark.' + e[1], w, true);
      }
    }
    function text(t, where) {
      if (typeof t !== 'string') { err(where + '：文本须为字符串'); return; }
      var segs = parseText(t);
      for (var i = 0; i < segs.length; i++) {
        if (segs[i].bad) err(where + '：文本内指令格式错误 ' + segs[i].raw);
        else if (segs[i].kind) useVar(segs[i].name, where);
      }
    }
    function choices(list, where) {
      if (!Array.isArray(list) || !list.length) { err(where + '：选项须为非空数组'); return; }
      for (var i = 0; i < list.length; i++) {
        var c = list[i], w = where + ' 选项#' + (i + 1);
        for (var k in c) if (c.hasOwnProperty(k) && !CHOICE_KEYS[k]) err(w + '：未知字段「' + k + '」');
        if (typeof c.label !== 'string' || !c.label) err(w + '：缺少 label');
        var outsN = (c.goto !== undefined) + (c.href !== undefined) + (c.era !== undefined) + (c.ui !== undefined);
        if (outsN === 0) err(w + '：既没有 goto 也没有 href / era / ui');
        if (outsN > 1) err(w + '：goto、href、era、ui 只能有一个');
        if (c.era !== undefined && (typeof c.era !== 'string' || !c.era)) err(w + '：era 须为时代 id 字符串');
        if (c.ui !== undefined && !UI_ACTIONS[c.ui]) err(w + '：不支持的 ui「' + c.ui + '」');
        if (c.ui !== undefined && c.effects) err(w + '：ui 选项不能带效果');
        if (c.goto !== undefined) nodeRef(c.goto, w);
        if (c.because !== undefined && typeof c.because !== 'string') err(w + '：because 须为字符串');
        if (c.lock !== undefined) {
          if (!c.lock || typeof c.lock !== 'object' || Array.isArray(c.lock)) err(w + '：lock 须为 { when, text } 对象');
          else {
            for (var lk in c.lock) if (c.lock.hasOwnProperty(lk) && lk !== 'when' && lk !== 'text') err(w + '：lock 里有未知字段「' + lk + '」');
            if (c.lock.when === undefined) err(w + '：lock 缺少 when'); else cond(c.lock.when, w + ' lock');
            if (typeof c.lock.text !== 'string' || !c.lock.text.trim()) err(w + '：lock.text 须为非空字符串');
          }
        }
        cond(c.when, w);
        if (c.effects) effects(c.effects, w);
      }
    }

    if (!story.start || !nodes.hasOwnProperty(story.start)) err('起点 start「' + story.start + '」不存在');
    var images = meta.images || {};
    // 活背景与配乐登记（2026-11-16 吸收互动影游教程）：片子挂在已登记的背景键上，回退图天然存在
    var videos = meta.videos || {}, music = meta.music || {}, musicByBg = meta.musicByBg || {};
    // 代码动效登记（2026-11-17）：键须是已登记的图，值只能是三种动效之一
    Object.keys(meta.fx || {}).forEach(function (k) {
      if (!images.hasOwnProperty(k)) err('动效「' + k + '」：键须是 meta.images 里已登记的图');
      if (FX_NAMES.indexOf(meta.fx[k]) < 0) err('动效「' + k + '」：值只能是 ' + FX_NAMES.join(' / '));
    });
    Object.keys(videos).forEach(function (k) {
      var v = videos[k], w = '活背景「' + k + '」';
      if (!images.hasOwnProperty(k)) err(w + '：键须是 meta.images 里已登记的背景（作回退图）');
      if (!v || typeof v.src !== 'string' || !v.src) err(w + '：缺少 src');
      else if (v.mode !== undefined && !VIDEO_MODES[v.mode]) err(w + '：mode 只能是 loop 或 once');
      else if (v.talking !== undefined && typeof v.talking !== 'boolean') err(w + '：talking 只能是 true / false');
      else if (v.talking && v.mode !== 'once') err(w + '：说话片（talking）须为 mode:"once"，循环会和对白对不上');
    });
    // 结局影片登记（2026-11-17）：tail 的键恰好是本时代四个 top_*，fallback 是其中之一；文件是否存在由 validate_cli 查
    var films = meta.films || {}, filmPre = story.id + '.', filmKeys = FILM_TAILS.map(function (t) { return filmPre + t; });
    Object.keys(films).forEach(function (k) {
      var f = films[k], w = '影片「' + k + '」(film)', tk = f && f.tail && typeof f.tail === 'object' ? Object.keys(f.tail) : null;
      if (!tk) { err(w + '：缺少 tail'); return; }
      filmKeys.forEach(function (x) { if (tk.indexOf(x) < 0) err(w + '：tail 缺少「' + x + '」'); });
      tk.forEach(function (x) {
        if (filmKeys.indexOf(x) < 0) err(w + '：tail 里的键「' + x + '」不是四个 top_*（' + filmKeys.join(' / ') + '）之一');
        else if (typeof f.tail[x] !== 'string' || !f.tail[x]) err(w + '：tail「' + x + '」须为文件路径字符串');
      });
      if (filmKeys.indexOf(f.fallback) < 0) err(w + '：fallback 须是四个 top_* 之一');
    });
    // 互动场景登记（2026-11-17）：meta.interactive = { 键: { src, label } }；src 是 iframe 页面，label 是按钮文案；节拍 interactive 指向这里的键
    var inter = meta.interactive || {};
    Object.keys(inter).forEach(function (k) {
      var v = inter[k], w = '互动场景「' + k + '」';
      if (!v || typeof v.src !== 'string' || !v.src) err(w + '：缺少 src');
      if (!v || typeof v.label !== 'string' || !v.label) err(w + '：缺少 label（按钮文案）');
    });
    Object.keys(music).forEach(function (k) {
      var m = music[k], w = '配乐「' + k + '」';
      if (!m || typeof m.src !== 'string' || !m.src) err(w + '：缺少 src');
      else if (m.volume !== undefined && !(typeof m.volume === 'number' && m.volume >= 0 && m.volume <= 1)) err(w + '：volume 须在 0–1 之间');
    });
    Object.keys(musicByBg).forEach(function (k) {
      if (!images.hasOwnProperty(k)) err('musicByBg「' + k + '」：不是已登记的背景');
      if (!music.hasOwnProperty(musicByBg[k])) err('musicByBg「' + k + '」：配乐「' + musicByBg[k] + '」未在 meta.music 登记');
    });
    // 环境声、对白（2026-11-16）
    var ambience = meta.ambience || {}, ambienceByBg = meta.ambienceByBg || {}, voices = meta.voices || {};
    function soundEntry(e, w) {
      if (!e || typeof e.src !== 'string' || !e.src) err(w + '：缺少 src');
      else if (e.volume !== undefined && !(typeof e.volume === 'number' && e.volume >= 0 && e.volume <= 1)) err(w + '：volume 须在 0–1 之间');
    }
    Object.keys(ambience).forEach(function (k) { soundEntry(ambience[k], '环境声「' + k + '」'); });
    Object.keys(ambienceByBg).forEach(function (k) {
      if (!images.hasOwnProperty(k)) err('ambienceByBg「' + k + '」：不是已登记的背景');
      if (!ambience.hasOwnProperty(ambienceByBg[k])) err('ambienceByBg「' + k + '」：环境声「' + ambienceByBg[k] + '」未在 meta.ambience 登记');
    });
    Object.keys(voices).forEach(function (k) {
      var w = '对白「' + k + '」', v = voices[k], tv = nodes.hasOwnProperty(k) && nodes[k].textVariants;
      if (!nodes.hasOwnProperty(k)) { err(w + '：没有这个节拍'); return; }
      var byV = v && v.byVariant !== undefined, hasBase = v && v.base !== undefined;
      if (!tv) {
        if (byV || hasBase) err(w + '：byVariant / base 只用于有 textVariants 的节拍');
        soundEntry(v, w);
        return;
      }
      // 文字会变的节拍：只能按变体登记（byVariant 与 textVariants 一一对应，null 表示该变体不配；base 管回落到原文）
      if (!byV) { err(w + '：这一拍有 textVariants，文字会变，配音对不上；请用 byVariant 按变体登记'); return; }
      if (v.src !== undefined) err(w + '：按变体登记时不能再写 src');
      if (!Array.isArray(v.byVariant)) { err(w + '：byVariant 须为数组'); return; }
      if (v.byVariant.length !== tv.length) err(w + '：byVariant 有 ' + v.byVariant.length + ' 条，textVariants 有 ' + tv.length + ' 条，须一一对应');
      v.byVariant.forEach(function (e, i) { if (e !== null) soundEntry(e, w + ' 变体#' + (i + 1)); });
      if (hasBase && v.base !== null) soundEntry(v.base, w + ' base');
    });

    ids.forEach(function (id) {
      var n = nodes[id], w = '节拍「' + id + '」';
      for (var k in n) if (n.hasOwnProperty(k) && !NODE_KEYS[k]) err(w + '：未知字段「' + k + '」');
      if (n.text === undefined && !n.textVariants) err(w + '：没有 text');
      if (n.text !== undefined) text(n.text, w);
      if (n.textVariants) {
        if (!Array.isArray(n.textVariants)) err(w + '：textVariants 须为数组');
        else n.textVariants.forEach(function (v, i) { cond(v.when, w + ' 变体#' + (i + 1)); text(v.text, w + ' 变体#' + (i + 1)); });
      }
      if (n.bg !== undefined && !images.hasOwnProperty(n.bg)) err(w + '：背景「' + n.bg + '」未在 meta.images 登记');
      // art：只管"这一拍画哪张图"的展示字段（2026-11-17），不影响 bg 驱动的配乐、环境声、活背景
      if (n.art !== undefined && !(typeof n.art === 'string' && images.hasOwnProperty(n.art))) err(w + '：art「' + n.art + '」未在 meta.images 登记');
      if (n.fx !== undefined && n.fx !== false && FX_NAMES.indexOf(n.fx) < 0) err(w + '：fx 只能是 false 或 ' + FX_NAMES.join(' / '));
      if (n.video !== undefined && n.video !== false && !(typeof n.video === 'string' && videos.hasOwnProperty(n.video))) err(w + '：video 只能是 false 或 meta.videos 里的键');
      if (n.film !== undefined && !(typeof n.film === 'string' && films.hasOwnProperty(n.film))) err(w + '：film 须是 meta.films 里已登记的键');
      if (n.interactive !== undefined && !(typeof n.interactive === 'string' && inter.hasOwnProperty(n.interactive))) err(w + '：互动场景 interactive 须是 meta.interactive 里已登记的键');
      if (n.music !== undefined && n.music !== false && !(typeof n.music === 'string' && music.hasOwnProperty(n.music))) err(w + '：music 只能是 false 或 meta.music 里的键');
      if (n.ambience !== undefined && n.ambience !== false && !(typeof n.ambience === 'string' && ambience.hasOwnProperty(n.ambience))) err(w + '：ambience 只能是 false 或 meta.ambience 里的键');
      if (n.effects) effects(n.effects, w);
      if (n.next !== undefined) nodeRef(n.next, w + ' next');
      if (n.branch !== undefined) {
        if (!Array.isArray(n.branch) || !n.branch.length) err(w + '：branch 须为非空数组');
        else n.branch.forEach(function (b, i) {
          var bw = w + ' 分支#' + (i + 1);
          if (!b || b.when === undefined) err(bw + '：缺少 when');
          else cond(b.when, bw);
          if (!b || typeof b.goto !== 'string') err(bw + '：缺少 goto'); else nodeRef(b.goto, bw);
        });
        if (n.next === undefined) err(w + '：有 branch 时须有 next（都不成立时的去向）');
      }
      if (typeof n.choices === 'string') { if (!sets.hasOwnProperty(n.choices)) err(w + '：选项组「' + n.choices + '」不存在'); }
      else if (n.choices !== undefined) choices(n.choices, w);
      if (n.modal) {
        if (typeof n.modal.text !== 'string') err(w + '：modal 缺少 text');
        else text(n.modal.text, w + ' 弹窗');
        if (n.modal.next) nodeRef(n.modal.next, w + ' modal');
        else if (!n.next) err(w + '：modal 关闭后无处可去（缺 next）');
      }
      if (n.external) {
        var x = n.external;
        if (!EXTERNAL_TYPES[x.type]) err(w + '：不支持的外挂节点类型「' + x.type + '」');
        if (!x.next) err(w + '：外挂节点缺 next'); else nodeRef(x.next, w + ' 外挂');
        if (x.capitalVar) useVar(x.capitalVar, w + ' 外挂');
        var r = x.result || {}, h = x.hintVars || {}, f;
        for (f in r) if (r.hasOwnProperty(f)) useVar(r[f], w + ' 外挂结果', true);
        for (f in h) if (h.hasOwnProperty(f)) useVar(h[f], w + ' 外挂提示');
      }
      if (!n.next && !n.choices && !n.modal && !n.external && !n.end) err(w + '：死路——没有 next、选项、弹窗、外挂，也没标 end');
    });
    for (var s in sets) if (sets.hasOwnProperty(s)) choices(sets[s], '选项组「' + s + '」');

    // meta 里的界面引用
    (meta.hud || []).forEach(function (h, i) {
      var w = 'meta.hud#' + (i + 1);
      if (h['var']) useVar(h['var'], w);
      cond(h.when, w);
      if (h.text) text(h.text, w);
    });
    if (meta.intelPanel) {
      var ip = meta.intelPanel;
      cond(ip.when, 'meta.intelPanel');
      if (ip.title) text(ip.title, 'meta.intelPanel');
      (ip.items || []).forEach(function (it) { useVar('intel.' + it, 'meta.intelPanel'); });
    }
    (meta.notebook || []).forEach(function (b, i) {
      var w = 'meta.notebook#' + (i + 1);
      cond(b.when, w);
      if (b.text !== undefined) text(b.text, w);
      (b.variants || []).forEach(function (v, j) { cond(v.when, w + ' 变体#' + (j + 1)); text(v.text, w + ' 变体#' + (j + 1)); });
    });

    // 可达性（静态：不看条件，只看连线）
    var reach = {}, queue = [];
    function push(id) { if (nodes.hasOwnProperty(id) && !reach[id]) { reach[id] = true; queue.push(id); } }
    function outs(n) {
      var o = [], list = typeof n.choices === 'string' ? sets[n.choices] : n.choices;
      if (n.next) o.push(n.next);
      if (Array.isArray(n.branch)) n.branch.forEach(function (b) { if (b && b.goto) o.push(b.goto); });
      if (Array.isArray(list)) list.forEach(function (c) { if (c.goto) o.push(c.goto); });
      if (n.modal && n.modal.next) o.push(n.modal.next);
      if (n.external && n.external.next) o.push(n.external.next);
      return o;
    }
    if (story.start) push(story.start);
    while (queue.length) outs(nodes[queue.shift()]).forEach(push);
    ids.forEach(function (id) {
      if (reach[id]) return;
      if (nodes[id].unreachableOk) info('节拍「' + id + '」不可达（已声明：' + nodes[id].unreachableOk + '）');
      else err('节拍「' + id + '」不可达');
    });

    // 变量登记与使用
    var prefix = (story.id || '') + '.';
    function mine(key) { return key.indexOf(prefix) === 0 || key.indexOf('intel.' + prefix) === 0 || key.indexOf('card.' + prefix) === 0; }
    var all = [], k2, t2;
    for (k2 in (reg.vars || {})) if (reg.vars.hasOwnProperty(k2)) all.push({ key: k2, def: reg.vars[k2] });
    for (t2 in PREFIX_TABLE) {
      var tbl = reg[PREFIX_TABLE[t2]] || {};
      for (k2 in tbl) if (tbl.hasOwnProperty(k2)) all.push({ key: t2 + k2, def: tbl[k2] });
    }
    all.forEach(function (v) {
      if (!mine(v.key)) return;
      var isCard = v.key.indexOf('card.') === 0;
      if (!reads[v.key]) {
        if (v.def.consumers) info('「' + v.key + '」剧本内没人读，登记的用途：' + v.def.consumers);
        else if (!isCard) warn('「' + v.key + '」登记了但剧本里没有读');
      }
      if (!writes[v.key] && v.def.init === undefined && !v.def.derived) warn('「' + v.key + '」被读但从没被写，也没有初值');
      if (isCard && !writes[v.key]) warn('商道卡「' + v.key.slice(5) + '」没有任何获得途径');
    });

    // 口头禅限频（registry.catchphrases：[{text, max}]）
    (reg.catchphrases || []).forEach(function (cp) {
      var count = 0;
      ids.forEach(function (id) {
        var arr = [nodes[id].text || ''].concat((nodes[id].textVariants || []).map(function (v) { return v.text; }));
        arr.forEach(function (t) { count += t.split(cp.text).length - 1; });
      });
      if (cp.max !== undefined && count > cp.max) warn('口头禅「' + cp.text + '」出现 ' + count + ' 次，超过上限 ' + cp.max);
      else info('口头禅「' + cp.text + '」出现 ' + count + ' 次');
    });

    // 统计
    var st = R.stats, chars = 0, withChoices = 0, tags = {};
    ids.forEach(function (id) {
      var n = nodes[id];
      chars += (n.text || '').replace(/\s/g, '').length;
      (n.textVariants || []).forEach(function (v) { chars += (v.text || '').replace(/\s/g, '').length; });
      if (n.choices) withChoices++;
      (n.tags && n.tags.length ? n.tags : ['未标注']).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; });
    });
    st.nodes = ids.length;
    st.nodesWithChoices = withChoices;
    st.textChars = chars;
    st.tags = tags;
    st.choiceSets = Object.keys(sets).length;

    // 动态走查（找"选项全被条件挡住"的死路与运行时错误）
    if (opts.dynamic !== false && R.errors.length === 0) {
      var ex = STG.explore(story, reg, opts);
      st.exploredStates = ex.states;
      st.terminals = ex.terminals;
      if (ex.truncated) warn('穷举走查达到上限 ' + ex.states + ' 个状态，结果不完整');
      ex.errors.forEach(function (m) { err('走查运行错误：' + m); });
      for (var d in ex.deadEnds) if (ex.deadEnds.hasOwnProperty(d)) err('死路：节拍「' + d + '」在 ' + ex.deadEnds[d] + ' 种状态下无路可走（选项全被条件挡住）');
      ids.forEach(function (id) {
        if (reach[id] && !ex.reached[id]) warn('节拍「' + id + '」连线可达，但在实际状态下走不到（条件永远不满足）');
      });
      st.reachedNodes = Object.keys(ex.reached).length;
    }
    return R;
  };

  // ── 界面（只在浏览器里用） ────────────────────────────
  STG.boot = function (opts) {
    var doc = root.document;
    var $ = function (id) { return doc.getElementById(id); };
    var THEME_KEY = 'paris_theme';
    var ui = {
      stage: $('stage'), bg: $('bg'), owl: $('owl'), speaker: $('speaker'), narr: $('narr'), textbox: $('textbox'),
      choices: $('choices'), tap: $('tap'), info: $('info-bar'), hud: $('hud'), notice: $('notice'),
      logM: $('log-m'), logC: $('log-c'), nbM: $('nb-m'), nbC: $('nb-c'), shM: $('shard-m'), saveM: $('save-m'),
      saveStatus: $('save-status'), saveText: $('save-text'), saveMsg: $('save-msg'), slots: $('save-slots'), themeBtn: $('btn-theme')
    };

    // 主题：默认浅色；选择记在 localStorage（读写都包 try/catch，失败就只在本次生效）
    function readTheme() { try { return root.localStorage.getItem(THEME_KEY); } catch (e) { return null; } }
    function applyTheme(t) {
      doc.documentElement.setAttribute('data-theme', t);
      ui.themeBtn.textContent = t === 'dark' ? '☀ 浅色' : '☾ 深色';
      ui.themeBtn.setAttribute('aria-label', t === 'dark' ? '切换到浅色主题' : '切换到深色主题');
    }
    applyTheme(readTheme() === 'dark' ? 'dark' : 'light');
    ui.themeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var t = doc.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(t);
      try { root.localStorage.setItem(THEME_KEY, t); } catch (err) { /* 存不了就只在本次生效 */ }
    });

    // 多时代：opts.story 是新开一局的起点（大厅）；当前剧本 story / meta 随 rt.story 切换（见 useStory）
    var home = STG.stories[opts.story];
    if (!home) {
      ui.narr.textContent = '剧本「' + opts.story + '」没有加载。请确认 data/' + opts.story + '.js 存在，且 play.html 里的 <script> 顺序正确。';
      return null;
    }
    var story = home, meta = home.meta || {};

    var Save = STG.Save || null;
    var notices = [];
    var rt = new Runtime(home, {
      registry: STG.reg,
      onEnter: function (r) { if (Save) { Save.autosave(r); refreshNotice(); } }
    });
    var curBg = '', shownArt = '', visible = [], launched = '', booting = false;

    // ── 活背景与配乐（2026-11-16）：默认动态开、声音关；片子不在/放不了就静默留静图 ──
    var MEDIA_KEY = 'paris_media';
    var bgv = $('bgv'), btnMotion = $('btn-motion'), btnSound = $('btn-sound'), btnVoice = $('btn-voice');
    var VIDS = {}, MUS = {}, MUS_BY_BG = {}; // 由 useStory 按当前时代填
    function hasKeys(o) { for (var k in o) if (o.hasOwnProperty(k)) return true; return false; }
    var reduceMotion = false;
    try { reduceMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* 取不到就当没设 */ }
    var mediaPref = null;
    try { mediaPref = JSON.parse(root.localStorage.getItem(MEDIA_KEY) || 'null'); } catch (e) { mediaPref = null; }
    var motionOn = mediaPref && typeof mediaPref.motion === 'boolean' ? mediaPref.motion : !reduceMotion;
    // 2026-11-17 作者：配乐与人声分两个开关（有时不想听人说话，但想留着配乐）。
    // musicOn 管配乐 + 环境声；voiceOn 管对白配音 + 说话片。每次打开都从静音开始，玩家自己点才出声
    var musicOn = false, voiceOn = false;
    var curVid = '', badVid = {};
    // 结局影片（2026-11-17）：这些都只是界面当下的瞬时状态，不进存档、不进 rt
    var filmEl = $('film'), filmv = $('filmv'), filmSkip = $('film-skip');
    var filmOn = false, filmStarted = false, filmDog = 0, filmLoaded = '', liveEnter = false, filmT0 = 0;
    // 互动场景（2026-11-17）：全屏 iframe 覆盖层，同样只是界面瞬时状态，不进存档、不进 rt
    var ivEl = $('iv'), ivFrame = $('iv-frame'), ivBtn = $('iv-btn'), ivClose = $('iv-close');
    var ivOn = false, ivKey = '', IV = {};
    if (bgv) bgv.muted = true;

    function saveMediaPref() { try { root.localStorage.setItem(MEDIA_KEY, JSON.stringify({ motion: motionOn })); } catch (e) { /* 存不了就只在本次生效 */ } }
    // 片子坏了：把 fx 补回来（fx 在片子真播起来时让位，见 fxWant）
    function markBad(k) { badVid[k] = 1; if (curVid === k) { curVid = ''; bgv.classList.remove('on'); setFx(fxWant(rt.node())); } }
    function wantVideo(n) {
      if (!bgv || !motionOn || !n || filmOn || ivOn) return ''; // 结局影片 / 互动场景打开期间，这一拍自己的活背景暂停
      // 取键与 fx 同一口径（STG.videoKey）：这一拍画哪张图就播哪张图的片子
      var k = STG.videoKey(n, curBg);
      if (!k || !VIDS.hasOwnProperty(k) || badVid[k]) return '';
      // 说话片（talking:true）：嘴在动，没有声音会像对着空气说话，所以只在声音开着时播
      if (VIDS[k].talking && !voiceOn) return '';
      return k;
    }
    function setVideo(k) {
      if (!bgv || k === curVid) return;
      curVid = k;
      bgv.classList.remove('on');
      if (!k) { try { bgv.pause(); } catch (e) { /* 忽略 */ } bgv.removeAttribute('src'); try { bgv.load(); } catch (e) { /* 忽略 */ } return; }
      bgv.loop = VIDS[k].mode !== 'once';
      bgv.src = VIDS[k].src;
      playVideo(k);
    }
    // 集市浮层盖着画面时一律不播（切后台回来、点动态开关都走这里）
    function overlayUp() { var ov = doc.getElementById('trading-overlay'); return ivOn || !!(ov && ov.classList.contains('on')); }
    function playVideo(k, fromVoice) {
      if (overlayUp()) return;
      // 说话片不自己起播：等对白真正响起来，由 syncTalk 对齐时间后再播（实测各自起播会差 1.3 秒，口型对不上）
      if (VIDS[k] && VIDS[k].talking && !fromVoice) return;
      var p;
      try { p = bgv.play(); } catch (e) { markBad(k); return; }
      if (p && p.catch) p.catch(function (e) { if (e && e.name === 'AbortError') return; markBad(k); });
    }
    if (bgv) {
      bgv.addEventListener('playing', function () { if (curVid) { bgv.classList.add('on'); setFx(''); } }); // 片子真播起来了，fx 让位
      bgv.addEventListener('error', function () { if (curVid) markBad(curVid); });
      bgv.addEventListener('timeupdate', function () { syncTalk(); }); // 说话片：对白卡住时把片子拉回对白的时间点
    }

    // 声音分三层（2026-11-16 作者要"全程有声"）：配乐（跨场景沿用）、环境声（严格跟当前背景）、对白（跟当前节拍）。
    // 共用一个"声音"开关，默认关；对白响时配乐和环境声压低。
    var AMB = {}, AMB_BY_BG = {}, VOICES = {};
    var DUCK = 0.35;
    var musicL = { table: MUS, byBg: MUS_BY_BG, key: 'music', carry: true, base: 0.5, sel: '', cur: '', el: null, fadeT: null, switching: false, loaded: '' };
    var ambL = { table: AMB, byBg: AMB_BY_BG, key: 'ambience', carry: false, base: 0.4, sel: '', cur: '', el: null, fadeT: null, switching: false, loaded: '' };
    var voiceEl = null, voiceToken = '', voicePlaying = false, voiceGen = 0;

    function layerVol(L) {
      var e = L.table[L.cur], v = e && e.volume !== undefined ? e.volume : L.base;
      return voicePlaying ? v * DUCK : v;
    }
    function layerFade(L, vol, cb) {
      if (L.fadeT) { root.clearInterval(L.fadeT); L.fadeT = null; }
      if (!L.el) { if (cb) cb(); return; }
      L.fadeT = root.setInterval(function () {
        var v = L.el.volume;
        if (Math.abs(v - vol) <= 0.04) { L.el.volume = vol; root.clearInterval(L.fadeT); L.fadeT = null; if (cb) cb(); return; }
        L.el.volume = Math.max(0, Math.min(1, v + (vol > v ? 0.04 : -0.04)));
      }, 40);
    }
    function layerPick(L, n) {
      if (!n) return;
      var v = n[L.key];
      if (v === false) L.sel = '';
      else if (typeof v === 'string') L.sel = v;
      else if (L.byBg.hasOwnProperty(curBg)) L.sel = L.byBg[curBg];
      else if (!L.carry) L.sel = '';
      // 配乐：都没写就沿用上一拍
    }
    // 换曲：先淡出，淡出结束时读"最新的" L.cur 再换（中途又换了目标也不丢）；换曲期间别的音量调整一律让路
    function layerApply(L) {
      var target = musicOn && L.sel && L.table.hasOwnProperty(L.sel) ? L.sel : '';
      if (target === L.cur) return;
      L.cur = target;
      if (L.switching) return;
      L.switching = true;
      layerFade(L, 0, function () { L.switching = false; layerSwap(L); });
    }
    function layerPlay(L) {
      if (ivOn) return; // 互动场景打开期间配乐与环境声不出声，关闭时 resumeMedia 接上
      var p;
      try { p = L.el.play(); } catch (e) { return; }
      if (p && p.catch) p.catch(function () { /* 放不了就安静 */ });
      layerFade(L, layerVol(L));
    }
    function layerSwap(L) {
      var target = L.cur;
      if (!target) { if (L.el) L.el.pause(); return; }
      if (!L.el) { L.el = new root.Audio(); L.el.loop = true; }
      if (L.loaded !== target) { L.el.src = L.table[target].src; L.loaded = target; }
      L.el.volume = 0;
      if (doc.hidden) return; // 页面在后台：曲子换好但不出声，回来时 resumeMedia 接上
      layerPlay(L);
    }
    function relevel() { [musicL, ambL].forEach(function (L) { if (L.el && L.cur && !L.switching) layerFade(L, layerVol(L)); }); }
    function voiceDone(quiet) { if (voicePlaying) { voicePlaying = false; if (!quiet) relevel(); } }
    function stopVoice(quiet) { voiceGen++; if (voiceEl) { try { voiceEl.pause(); } catch (e) { /* 忽略 */ } } voiceDone(quiet); }
    function playVoice(id) {
      if (!voiceEl) {
        voiceEl = new root.Audio();
        voiceEl.addEventListener('ended', function () { voiceDone(); });
        voiceEl.addEventListener('error', function () { voiceDone(); });
        voiceEl.addEventListener('playing', syncTalk);
        voiceEl.addEventListener('timeupdate', syncTalk);
        // 对白缓冲卡住时说话片也停，等对白再响时由 syncTalk 对齐后继续
        voiceEl.addEventListener('waiting', function () { if (bgv && curVid && VIDS[curVid].talking && !bgv.paused) bgv.pause(); });
      }
      var v = voiceEntry(id), gen = ++voiceGen;
      if (!v) { voiceDone(); return; }
      voiceEl.src = v.src;
      voiceEl.volume = v.volume === undefined ? 1 : v.volume;
      voicePlaying = true;
      relevel();
      var p;
      try { p = voiceEl.play(); } catch (e) { voiceDone(); return; }
      // 只认这一拍自己的失败；旧一拍迟到的拒绝不影响新一拍的压低
      if (p && p.catch) p.catch(function (e) { if ((e && e.name === 'AbortError') || gen !== voiceGen) return; voiceDone(); });
    }
    // 说话片跟着对白走：对白在播就把片子对到对白的时间点，偏差超过 0.12 秒就拉回来
    function syncTalk() {
      if (!bgv || !curVid || !VIDS[curVid].talking || !voicePlaying || !voiceEl || voiceEl.paused) return;
      var vt = voiceEl.currentTime;
      if (bgv.paused) { if (vt < (bgv.duration || Infinity)) { bgv.currentTime = vt; playVideo(curVid, true); } }
      else if (Math.abs(bgv.currentTime - vt) > 0.12) bgv.currentTime = vt;
    }
    // 这一拍该放哪条对白：普通拍就是登记本身；文字会变的拍按当前显示的变体取（与 rt.text() 同一判定），null / 没登记 → 不放
    function voiceEntry(id) {
      if (!VOICES.hasOwnProperty(id)) return null;
      var v = VOICES[id];
      if (!v || v.byVariant === undefined) return v || null;
      var i = rt.variantIndex(), arr = Array.isArray(v.byVariant) ? v.byVariant : []; // 没跑校验时登记写错也不致崩
      return (i >= 0 ? arr[i] : v.base) || null;
    }
    // 每进一拍（同一拍重进也算）放这一拍的对白；弹窗、翻页等同一拍内的重绘不重放
    function syncVoice() {
      // 带上变体号：读档到同一拍同一访问次数但状态不同时，也会换成对应变体的配音
      var token = rt.story.id + ':' + rt.nodeId + '#' + (rt.visitCount[rt.nodeId] || 0) + '#' + rt.variantIndex();
      if (token === voiceToken) return;
      voiceToken = token;
      var next = voiceOn && !doc.hidden && !ivOn && !!voiceEntry(rt.nodeId);
      stopVoice(next); // 紧接着要放新对白时悄悄停，免得音量先抬后压抖一下
      if (next) playVoice(rt.nodeId);
    }
    // ── 代码动效层（2026-11-17，作者认可的"手绘静图 + 代码动效"路线）──
    // 静图上叠一张透明画布，代码现场画水光 / 烛火 / 雨；不用视频、不占显卡。跟"动态"开关走，关了就不画。
    // 登记：meta.fx = { 图片键: 'water' | 'candle' | 'rain' }；节拍可写 fx: 'rain' 指定、fx: false 关掉。
    // 有 art 的拍只看 art 那张图配了什么（不把运河的水光叠到船坞图上），没有 art 才看 bg。
    var fxc = $('fx'), FX = {}, fxName = '', fxRaf = 0, fxParts = [], fxFlash = 0, fxNext = 0;
    var FX_SMALL = !!(root.matchMedia && root.matchMedia('(max-width: 600px)').matches);
    function fxWant(n) {
      if (!fxc || !motionOn || !n || n.fx === false || filmOn || ivOn) return '';
      if (bgv && curVid && bgv.classList.contains('on')) return ''; // 有活背景真在播时，代码动效让位
      if (typeof n.fx === 'string') return n.fx;
      var k = n.art || curBg;
      return FX.hasOwnProperty(k) ? FX[k] : '';
    }
    function fxRand(a, b) { return a + Math.random() * (b - a); }
    function fxInit(name, w, h) {
      var i, cnt;
      fxParts = [];
      if (name === 'water') {
        cnt = FX_SMALL ? 22 : 40;
        for (i = 0; i < cnt; i++) fxParts.push({ x: fxRand(0, w), y: fxRand(h * 0.58, h * 0.98), r: fxRand(6, 22), f: fxRand(0.6, 1.6), p: fxRand(0, 6.3), v: fxRand(-6, 6) });
      } else if (name === 'rain') {
        cnt = FX_SMALL ? 70 : 140;
        for (i = 0; i < cnt; i++) fxParts.push({ x: fxRand(0, w), y: fxRand(0, h), l: fxRand(14, 30), v: fxRand(700, 1100) });
        fxNext = fxRand(4, 9);
      }
    }
    function fxFrame(ts) {
      fxRaf = 0;
      if (!fxName || doc.hidden) return;
      var dpr = Math.min(root.devicePixelRatio || 1, 1.5), w = fxc.clientWidth, h = fxc.clientHeight;
      if (fxc.width !== Math.round(w * dpr) || fxc.height !== Math.round(h * dpr)) {
        fxc.width = Math.round(w * dpr); fxc.height = Math.round(h * dpr); fxInit(fxName, w, h);
      }
      var c = fxc.getContext('2d'), t = ts / 1000, dt = fxFrame.last ? Math.min(0.05, t - fxFrame.last) : 0.016, i, q, a;
      fxFrame.last = t;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      if (fxName === 'water') {
        c.globalCompositeOperation = 'lighter';
        for (i = 0; i < fxParts.length; i++) {
          q = fxParts[i]; q.x += q.v * dt; if (q.x < -30) q.x = w + 30; if (q.x > w + 30) q.x = -30;
          a = 0.10 + 0.10 * Math.sin(t * q.f * 2 + q.p); if (a <= 0.02) continue;
          c.fillStyle = 'rgba(255,236,190,' + a.toFixed(3) + ')';
          c.beginPath(); c.ellipse(q.x, q.y, q.r, q.r * 0.18, 0, 0, 6.2832); c.fill();
        }
      } else if (fxName === 'candle') {
        a = 0.10 + 0.035 * Math.sin(t * 7.3) + 0.025 * Math.sin(t * 13.1 + 1.7) + 0.02 * Math.sin(t * 2.9);
        var g = c.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, Math.max(w, h) * 0.7);
        g.addColorStop(0, 'rgba(255,190,110,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,170,90,0)');
        c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(0, 0, w, h);
      } else if (fxName === 'rain') {
        c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(220,228,240,0.28)'; c.lineWidth = 1;
        c.beginPath();
        for (i = 0; i < fxParts.length; i++) {
          q = fxParts[i]; q.y += q.v * dt; q.x -= q.v * 0.25 * dt;
          if (q.y > h + 30) { q.y = -30; q.x = fxRand(0, w * 1.25); }
          c.moveTo(q.x, q.y); c.lineTo(q.x + q.l * 0.25, q.y - q.l);
        }
        c.stroke();
        fxNext -= dt;
        if (fxNext <= 0) { fxFlash = 1; fxNext = fxRand(6, 11); }
        if (fxFlash > 0) { c.fillStyle = 'rgba(255,255,255,' + (0.22 * fxFlash).toFixed(3) + ')'; c.fillRect(0, 0, w, h); fxFlash = Math.max(0, fxFlash - dt * 3.5); }
      }
      fxRaf = root.requestAnimationFrame(fxFrame);
    }
    function setFx(name) {
      if (!fxc || name === fxName) return;
      fxName = name;
      if (fxRaf) { root.cancelAnimationFrame(fxRaf); fxRaf = 0; }
      if (!name) { fxc.classList.remove('on'); var c0 = fxc.getContext('2d'); c0.setTransform(1, 0, 0, 1, 0, 0); c0.clearRect(0, 0, fxc.width, fxc.height); return; }
      fxc.width = 0; fxFrame.last = 0; // 下一帧按新尺寸重建粒子
      fxc.classList.add('on');
      fxRaf = root.requestAnimationFrame(fxFrame);
    }
    // ── 结局影片（2026-11-17）：只在"现场进入"带 film 的拍（推进 / 选择）时全屏播一遍；读档 / 续玩 / 导入 / 重开都不播。
    // 全屏 video 静音（配乐层另放 closing 曲），底下垫这一拍的静图。看门狗分两段：进入后 8 秒没出现 playing 就结束；开播后按片长 + 5 秒。只有 error 立即结束 ──
    var FILM_TOOLS = ['btn-save', 'btn-log', 'btn-nb'];
    function filmPick(n) {
      var f = n && n.film && meta.films && meta.films[n.film];
      return (f && filmEl && filmv) ? STG.filmFile(f, story.id + '.', function (k) { return !!rt.get(k); }) : '';
    }
    function filmLoad(file) {
      if (filmLoaded === file) return;
      filmLoaded = file;
      filmv.preload = 'auto';
      filmv.src = file;
      try { filmv.load(); } catch (e) { /* 忽略 */ }
    }
    function filmArmDog() {
      if (filmDog) { root.clearTimeout(filmDog); filmDog = 0; }
      if (!filmOn || doc.hidden) return;
      var left = (filmStarted && isFinite(filmv.duration)) ? Math.max(0, filmv.duration - filmv.currentTime) : 0;
      filmDog = root.setTimeout(function () { filmDog = 0; endFilm(); }, filmStarted ? left * 1000 + 5000 : 8000);
    }
    function filmTools(disabled) {
      FILM_TOOLS.forEach(function (id) { var b = $(id); if (b) b.disabled = disabled; });
    }
    function endFilm(noSync) {
      if (!filmOn) return;
      filmOn = false; filmStarted = false;
      if (filmDog) { root.clearTimeout(filmDog); filmDog = 0; }
      try { filmv.pause(); } catch (e) { /* 忽略 */ }
      filmEl.classList.remove('on');
      filmTools(false);
      try { if (doc.activeElement === filmSkip) filmSkip.blur(); } catch (e) { /* 忽略 */ }
      // 代码审查 L1：放完就释放影片，不让 7MB 的片子和解码器一直挂着；重玩时再按需加载
      try { filmv.removeAttribute('src'); filmv.load(); } catch (e) { /* 忽略 */ }
      filmLoaded = '';
      if (!noSync) syncMedia(rt.node()); // 这一拍自己的活背景与 fx 补回来
    }
    function startFilm(n, file) {
      filmOn = true; filmStarted = false; filmT0 = Date.now();
      var img = (meta.images || {})[n.art || n.bg];
      filmEl.style.backgroundImage = img ? 'url("' + img + '")' : '';
      filmEl.classList.add('on');
      filmTools(true);
      setVideo(''); setFx(''); // 这一拍自己的活背景和 fx 暂停
      // 2026-12-18：影片登记了 sound: true 才出声（开场片带背景人声）；带声被浏览器拒绝时退回静音再播一次
      var fm = meta.films && meta.films[n.film], wantSound = !!(fm && fm.sound);
      filmv.muted = !wantSound; filmv.loop = false;
      if (filmLoaded !== file) { filmLoaded = file; filmv.src = file; }
      try { filmv.currentTime = 0; } catch (e) { /* 还没有元数据时不能设，忽略 */ }
      try { filmSkip.focus(); } catch (e) { /* 忽略 */ }
      var p;
      try { p = filmv.play(); } catch (e) { endFilm(); return; }
      if (p && p.catch) p.catch(function (e) {
        if (e && e.name === 'AbortError') return;
        if (wantSound && !filmv.muted && filmOn) {
          filmv.muted = true;
          var p2; try { p2 = filmv.play(); } catch (e2) { endFilm(); return; }
          if (p2 && p2.catch) p2.catch(function (e3) { if (e3 && e3.name === 'AbortError') return; endFilm(); });
          return;
        }
        endFilm();
      }); // 被拒（如 iOS 低电量模式）：直接显示正文
      filmArmDog();
    }
    if (filmv) {
      filmv.addEventListener('playing', function () { if (filmOn) { filmStarted = true; filmArmDog(); } });
      filmv.addEventListener('ended', function () { endFilm(); });
      filmv.addEventListener('error', function () { if (filmOn) endFilm(); });
    }
    // 代码审查 M2：长按 Enter 选进 ending 时，按键自动重复会立刻点中刚拿到焦点的跳过按钮；开播 400ms 内的点击不算
    if (filmSkip) filmSkip.addEventListener('click', function (e) { e.stopPropagation(); if (Date.now() - filmT0 < 400) return; endFilm(); });

    // ── 互动场景（2026-11-17）：节拍带 interactive 键时，正文下方出一个按钮；点开全屏 iframe（如汴京 3D 夜街）。
    // 打开期间活背景 / fx / 配乐 / 环境声 / 人声全停，顶栏存档 / 回看 / 笔记禁用；关闭（按钮 / Esc / iframe 内 Esc 的 postMessage）后恢复。不写任何状态变量，不进存档 ──
    function ivOpen() {
      var e = ivKey && IV[ivKey];
      if (ivOn || !e || filmOn || booting || !ivEl || !ivFrame) return;
      ivOn = true;
      ivEl.classList.add('on');
      filmTools(true);
      stopVoice(true); setVideo(''); setFx(''); pauseMedia();
      ivFrame.onload = function () {
        // 嵌入页默认就不出声；再显式发一条关声音的消息，保证打开期间没有它自己的声音
        if (ivOn) { try { ivFrame.contentWindow.postMessage({ type: 'stg-sound', on: false }, '*'); } catch (x) { /* 忽略 */ } }
      };
      ivFrame.src = e.src;
      try { ivClose.focus(); } catch (x) { /* 忽略 */ }
    }
    // noSync：render 里画面被程序化换掉时用，后面紧跟 syncMedia
    function ivEnd(noSync) {
      if (!ivOn) return;
      ivOn = false;
      ivEl.classList.remove('on');
      ivFrame.onload = null;
      try { ivFrame.src = 'about:blank'; } catch (x) { /* 忽略 */ } // 释放 WebGL 与场景
      filmTools(false);
      resumeMedia(); voiceToken = ''; relevel();
      if (!noSync) syncMedia(rt.node());
      try { if (ivBtn && ivBtn.offsetWidth) ivBtn.focus(); } catch (x) { /* 忽略 */ }
    }
    if (ivBtn) ivBtn.addEventListener('click', function (e) { e.stopPropagation(); ivOpen(); });
    if (ivClose) ivClose.addEventListener('click', function (e) { e.stopPropagation(); ivEnd(); });
    root.addEventListener('message', function (e) {
      if (ivOn && ivFrame && e.source === ivFrame.contentWindow && e.data && e.data.type === 'stg-close') ivEnd();
    });

    function syncMedia(n) {
      setVideo(wantVideo(n));
      setFx(fxWant(n));
      // 同一条片子被暂停过（浮层、后台）而没被正常恢复时，在下一次渲染补上，避免一直冻住
      if (bgv && curVid && bgv.paused && !bgv.ended && !doc.hidden) playVideo(curVid);
      layerPick(musicL, n); layerApply(musicL);
      layerPick(ambL, n); layerApply(ambL);
      syncVoice();
    }
    function pauseMedia() {
      if (bgv && curVid) bgv.pause();
      if (filmOn) { filmv.pause(); filmArmDog(); } // 切到后台：影片暂停，看门狗也停（doc.hidden 时 filmArmDog 只清不设）
      [musicL, ambL].forEach(function (L) { if (L.el && L.cur) L.el.pause(); });
      if (voiceEl && voicePlaying) voiceEl.pause();
    }
    function resumeMedia() {
      if (ivOn) return; // 互动场景还开着：切回前台也不恢复，关闭时才恢复
      if (bgv && curVid && !bgv.ended) playVideo(curVid);
      if (filmOn && !filmv.ended) {
        var fp; try { fp = filmv.play(); } catch (e) { endFilm(); }
        if (fp && fp.catch) fp.catch(function (e) { if (e && e.name === 'AbortError') return; endFilm(); });
        filmArmDog();
      }
      [musicL, ambL].forEach(function (L) {
        if (!L.el || !L.cur || L.switching) return;
        if (L.loaded !== L.cur) layerSwap(L); else layerPlay(L);
      });
      if (voiceEl && voicePlaying && !voiceEl.ended) {
        var gen = voiceGen, q = voiceEl.play();
        if (q && q.catch) q.catch(function (e) { if ((e && e.name === 'AbortError') || gen !== voiceGen) return; voiceDone(); });
      }
    }
    function labelMedia() {
      if (btnMotion) { btnMotion.textContent = motionOn ? '🎞 动态：开' : '🎞 动态：关'; btnMotion.setAttribute('aria-pressed', motionOn ? 'true' : 'false'); }
      if (btnSound) { btnSound.textContent = musicOn ? '🎵 配乐：开' : '🎵 配乐：关'; btnSound.setAttribute('aria-pressed', musicOn ? 'true' : 'false'); }
      if (btnVoice) { btnVoice.textContent = voiceOn ? '🗣 人声：开' : '🗣 人声：关'; btnVoice.setAttribute('aria-pressed', voiceOn ? 'true' : 'false'); }
    }
    // 按钮一律绑定；显示与否由 useStory 按当前时代有没有片子 / 声音决定
    if (btnMotion) {
      btnMotion.addEventListener('click', function (e) {
        e.stopPropagation();
        motionOn = !motionOn;
        saveMediaPref();
        labelMedia();
        if (filmOn && !motionOn) endFilm(true); // 影片播到一半关"动态"：停片，显示正文
        setVideo(wantVideo(rt.node()));
        setFx(fxWant(rt.node()));
      });
    }
    if (btnSound) {
      btnSound.addEventListener('click', function (e) {
        e.stopPropagation();
        musicOn = !musicOn;
        labelMedia();
        var n = rt.node();
        layerPick(musicL, n); layerApply(musicL);
        layerPick(ambL, n); layerApply(ambL);
      });
    }
    if (btnVoice) {
      btnVoice.addEventListener('click', function (e) {
        e.stopPropagation();
        voiceOn = !voiceOn;
        labelMedia();
        if (voiceOn) { voiceToken = ''; syncVoice(); } else stopVoice(true); // 打开人声时把这一拍的对白补上
        setVideo(wantVideo(rt.node())); // 说话片跟着人声开关出现 / 消失
      });
    }
    labelMedia();
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) pauseMedia(); else { resumeMedia(); if (fxName && !fxRaf) fxRaf = root.requestAnimationFrame(fxFrame); }
    });

    // 换时代：换 meta（背景、卜先生图、标题、片子 / 配乐 / 环境声 / 对白表），旧时代的声音与片子立刻停
    function useStory(s) {
      var first = !useStory.done;
      useStory.done = true;
      story = s; meta = s.meta || {};
      ui.owl.style.backgroundImage = meta.owlImage ? 'url("' + meta.owlImage + '")' : '';
      doc.title = meta.title ? '巴黎 · ' + meta.title : '巴黎';
      VIDS = meta.videos || {}; MUS = meta.music || {}; MUS_BY_BG = meta.musicByBg || {};
      AMB = meta.ambience || {}; AMB_BY_BG = meta.ambienceByBg || {}; VOICES = meta.voices || {}; IV = meta.interactive || {};
      musicL.table = MUS; musicL.byBg = MUS_BY_BG; ambL.table = AMB; ambL.byBg = AMB_BY_BG;
      if (!first) {
        setVideo('');
        [musicL, ambL].forEach(function (L) {
          if (L.fadeT) { root.clearInterval(L.fadeT); L.fadeT = null; }
          if (L.el) { try { L.el.pause(); } catch (e) { /* 忽略 */ } }
          L.switching = false; L.cur = ''; L.sel = ''; L.loaded = '';
        });
        stopVoice(true);
        voiceToken = '';
      }
      curBg = ''; shownArt = ''; badVid = {}; // 换时代：上一世"读不了的片子"标记不带过来（各世可能有同名背景键）
      FX = meta.fx || {}; setFx('');
      if (btnMotion) btnMotion.style.display = ((bgv && hasKeys(VIDS)) || (fxc && hasKeys(FX))) ? '' : 'none';
      if (btnSound) btnSound.style.display = (hasKeys(MUS) || hasKeys(AMB)) ? '' : 'none';
      if (btnVoice) btnVoice.style.display = hasKeys(VOICES) ? '' : 'none';
    }
    useStory(home);

    function refreshNotice() {
      var list = notices.slice();
      if (!Save) list.unshift('存档模块（engine/save.js）没有加载：本次不会保存。');
      else if (Save.status().mode !== 'local') list.unshift('本次不会保存：' + Save.status().reason + '。可以用「存档 → 导出」把进度复制成文本自己留着。');
      ui.notice.textContent = list.join('\n');
      ui.notice.style.display = list.length ? 'block' : 'none';
    }

    function fail(e) {
      if (root.console) root.console.error(e);
      ui.speaker.style.display = 'block';
      ui.speaker.textContent = '— 引擎报错';
      ui.narr.textContent = String(e && e.message || e) + '\n\n（这是剧本数据或引擎的问题。请在 game 目录下运行 node tools/validate.js 看校验报告。）';
    }
    // live：这一下是玩家在画面上推进 / 选择进来的（只有这时才播结局影片）；读档、续玩、导入、重开都不传
    function act(fn, live) { try { liveEnter = !!live; fn(); render(); } catch (e) { fail(e); } finally { liveEnter = false; } }

    function el(tag, cls, txt) {
      var d = doc.createElement(tag);
      if (cls) d.className = cls;
      if (txt !== undefined) d.textContent = txt;
      return d;
    }

    function renderHud() {
      ui.hud.innerHTML = '';
      (meta.hud || []).forEach(function (h) {
        if (h.when !== undefined && !rt.test(h.when)) return;
        var b = el('span', 'hud-badge');
        b.appendChild(doc.createTextNode((h.icon ? h.icon + ' ' : '') + (h.label ? h.label + '：' : '')));
        var v = el('span', 'v ' + (h.tone || ''), h.text !== undefined ? rt.render(h.text) : fmtNum(rt.get(h['var']) === undefined ? 0 : rt.get(h['var'])) + (h.unit || ''));
        b.appendChild(v);
        ui.hud.appendChild(b);
      });
    }

    function renderIntel() {
      var ip = meta.intelPanel;
      if (!ip || !rt.test(ip.when)) { ui.info.style.display = 'none'; return; }
      var any = false;
      (ip.items || []).forEach(function (id) { if (rt.get('intel.' + id)) any = true; });
      if (!any) { ui.info.style.display = 'none'; return; }
      ui.info.innerHTML = '';
      ui.info.appendChild(el('div', 'ib-title', rt.render(ip.title || '')));
      var apVar = ip.apVar || meta.apVar || (STG.reg.vars && STG.reg.vars[story.id + '.ap'] ? story.id + '.ap' : '');
      var apLeft = !apVar || (rt.get(apVar) || 0) > 0;
      // 2026-11-17 作者第二条：情报栏列的"未调查"必须是此刻点得到的。
      // 只有在打探菜单那一屏（节拍的 choices 是选项组 ip.menu，默认 'investigate'）且还有打探次数时，才逐项列"✗ X：未调查"；
      // 其他画面（在某个地点的对话里、已经不查了、次数用完）只列已打探到的，没去的合成一句"另有 N 处没打探"。
      // hidden：里层情报（对话里才拿得到、菜单里没有）拿到之前一律不列，也不计数
      var cn = rt.node(), onMenu = !!(cn && cn.choices === (ip.menu || 'investigate')) && apLeft, rest = 0;
      (ip.items || []).forEach(function (id) {
        var def = (STG.reg.intel || {})[id] || { name: id, line: id };
        if (rt.get('intel.' + id)) { ui.info.appendChild(el('div', 'ok', def.line)); return; }
        if (ip.hidden && ip.hidden.indexOf(id) >= 0) return;
        if (onMenu) ui.info.appendChild(el('div', 'no', '✗ ' + def.name + '：未调查'));
        else rest++;
      });
      if (rest) ui.info.appendChild(el('div', 'no', '· 另有 ' + rest + ' 处没打探'));
      ui.info.style.display = 'block';
    }

    function launchExternal(n) {
      var token = rt.story.id + ':' + rt.nodeId + '#' + (rt.visitCount[rt.nodeId] || 0);
      if (launched === token) return;
      launched = token;
      var x = n.external;
      if (x.type !== 'trading-game' || typeof root.TradingGame !== 'function') {
        // 与旧版一致：小游戏脚本没加载时直接跳到 next
        if (root.console) root.console.warn('外挂节点「' + x.type + '」不可用，直接跳过');
        act(function () { rt.skipExternal(); });
        return;
      }
      // 旧脚本每次 new 都会往 body 追加一个同 id 的 #trading-overlay；先移除旧的，避免第二次进集市时事件绑到旧层上
      var old = doc.getElementById('trading-overlay');
      while (old && old.parentNode) { old.parentNode.removeChild(old); old = doc.getElementById('trading-overlay'); }
      var cfg = clone(x.options || {});
      cfg.capital = rt.get(x.capitalVar);
      cfg.hints = {};
      for (var h in (x.hintVars || {})) if (x.hintVars.hasOwnProperty(h)) cfg.hints[h] = !!rt.get(x.hintVars[h]);
      // 只认第一次结束：旧脚本 _end 只是去掉浮层的 on 类（透明、不接点击），浮层仍在页面里，
      // 若被再次触发 onComplete，这里静默忽略，不报给玩家
      var done = false, nodeAtLaunch = rt.nodeId;
      cfg.onComplete = function (result) {
        if (done || rt.nodeId !== nodeAtLaunch) return;
        done = true;
        var ov = doc.getElementById('trading-overlay');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
        if (bgv && curVid && !bgv.ended) playVideo(curVid);
        act(function () { rt.completeExternal(result); });
      };
      var game = new root.TradingGame(cfg);
      if (bgv && curVid) bgv.pause(); // 集市浮层盖住画面时停片
      stopVoice(); // 进集市小游戏时对白不再盖着它说
      game.start();
    }

    // 第 1 期修：长段落在文字框里放不下时，先翻页读完，再出现选项 / 进入下一拍（11-16 作者发现对话被截断）
    var TAP_NORMAL = '点击画面继续 ›', TAP_MORE = '还有 ▾ 点击往下读';
    function hasMore() { return ui.textbox.scrollHeight - ui.textbox.scrollTop - ui.textbox.clientHeight > 4; }
    function updateMore() {
      var more = hasMore(), span = ui.tap.querySelector('span');
      ui.choices.style.visibility = more ? 'hidden' : '';
      if (more) { ui.tap.style.display = 'block'; if (span) span.textContent = TAP_MORE; }
      else { ui.tap.style.display = rt.canAdvance() ? 'block' : 'none'; if (span) span.textContent = TAP_NORMAL; }
    }
    function readMore() { ui.textbox.scrollTop = Math.min(ui.textbox.scrollTop + Math.max(40, ui.textbox.clientHeight - 28), ui.textbox.scrollHeight); updateMore(); }

    function render() {
      var live = liveEnter; liveEnter = false;
      if (filmOn) endFilm(true); // 影片播放中画面又被换了（程序化的跳转）：先收掉影片
      if (ivOn) ivEnd(true); // 互动场景开着时画面被程序化换掉：先收掉覆盖层（媒体在下面 syncMedia 里补齐）
      if (rt.story !== story) useStory(rt.story); // 换了时代（进出大厅、读到别的时代的存档）
      var n = rt.node();
      if (!n) return;
      if (n.bg && n.bg !== curBg) curBg = n.bg;
      // 画面：有 art 画 art，否则画 bg；两者都没写就留着上一张（与原来"没写 bg 就不换图"一致）
      var art = n.art || n.bg;
      if (art && art !== shownArt) {
        shownArt = art;
        ui.bg.style.backgroundImage = 'url("' + (meta.images || {})[art] + '")';
        // 人物立绘（键名 *_portrait，竖图）：铺满会裁掉头，改为整张显示＋同图模糊垫底（engine.css #bg.portrait）；#bg 自身背景不变，测试脚本照常读
        // 变量里的相对路径会按 engine.css 所在目录解析（指错），所以先按页面地址转成绝对地址
        ui.bg.style.setProperty('--bgimg', 'url("' + new URL((meta.images || {})[art], doc.baseURI).href + '")');
        ui.bg.classList.toggle('portrait', /_portrait$/.test(art));
      }
      // 结局影片：只在现场进入、且"动态"开着时播；先置 filmOn，syncMedia 里这一拍的活背景和 fx 就不会起
      var filmFile = (live && motionOn) ? filmPick(n) : '';
      if (filmFile) startFilm(n, filmFile);
      syncMedia(n);
      // 下一拍是带影片的拍（如章末收束 → 结局）：只预载按当前状态选中的那一个文件；读档进来也一样
      if (!filmFile && !filmOn && motionOn && rt.canAdvance()) { var pf = filmPick(story.nodes[rt.nextTarget()]); if (pf) filmLoad(pf); }
      ui.owl.classList.toggle('on', !!n.owl);
      // 互动场景按钮：这一拍带 interactive 且已登记才显示，文案取 label
      ivKey = (n.interactive && IV.hasOwnProperty(n.interactive)) ? n.interactive : '';
      if (ivBtn) { ivBtn.style.display = ivKey ? 'block' : 'none'; if (ivKey) ivBtn.textContent = IV[ivKey].label; ivBtn.classList.toggle('owl', !!n.owl); }
      if (n.speaker) { ui.speaker.style.display = 'block'; ui.speaker.textContent = '— ' + n.speaker; }
      else ui.speaker.style.display = 'none';
      ui.narr.textContent = STG.hideTally(rt.text());
      ui.textbox.scrollTop = 0;
      ui.choices.innerHTML = '';
      visible = rt.choices();
      visible.forEach(function (c, i) {
        var b = el('button', 'ch-btn');
        b.type = 'button';
        b.setAttribute('data-i', String(i));
        var locked = rt.choiceLocked(c);
        if (locked) { // 灰显不可点：只用内联样式，不动 play.html 的 CSS
          // 12-18 复审建议 10：用 aria-disabled 不用 disabled——键盘 Tab 仍能停在上面、读屏能读到原因；点击由下方 choiceLocked 拦截
          b.setAttribute('aria-disabled', 'true'); b.classList.add('locked');
          b.style.opacity = '0.5'; b.style.filter = 'grayscale(1)'; b.style.cursor = 'not-allowed';
        }
        if (c.icon) b.appendChild(el('span', 'ic', STG.neutralIcon(c.icon)));
        var lb = el('span', 'lb', rt.render(c.label));
        if (c.because) lb.appendChild(el('span', 'because', '因为' + c.because));
        if (locked) {
          var lt = el('span', 'lock-note', c.lock.text);
          lt.style.cssText = 'display:block;font-size:12px;margin-top:3px;opacity:.85';
          lb.appendChild(lt);
        }
        b.appendChild(lb);
        if (c.tag) b.appendChild(el('span', 'tag', c.tag));
        ui.choices.appendChild(b);
      });
      ui.choices.classList.toggle('on', visible.length > 0);
      ui.tap.style.display = rt.canAdvance() ? 'block' : 'none';
      updateMore();
      renderHud();
      renderIntel();
      if (rt.modalOpen && n.modal) {
        ui.shM.querySelector('.t').textContent = n.modal.title || '';
        ui.shM.querySelector('.d').textContent = rt.render(n.modal.text || '');
        ui.shM.querySelector('button').textContent = n.modal.button || '继续 ›';
        ui.shM.classList.add('on');
      } else ui.shM.classList.remove('on');
      if (n.external) launchExternal(n);
    }

    // ── 事件 ──
    ui.choices.addEventListener('click', function (e) {
      var b = e.target.closest('.ch-btn');
      if (!b) return;
      e.stopPropagation();
      if (booting || filmOn || ivOn) return; // 代码审查 M1：影片 / 互动场景盖着时，Tab 到下面看不见的选项再按 Enter 不算数
      var c = visible[Number(b.getAttribute('data-i'))];
      if (!c || rt.choiceLocked(c)) return;
      act(function () {
        var out = rt.choose(c);
        if (out && out.href) root.location.href = out.href;
        else if (out && out.era) { launched = ''; rt.enterEra(out.era); }
        else if (out && out.ui === 'save') openSave();
      }, true);
    });
    ui.stage.addEventListener('click', function (e) {
      if (booting || filmOn || ivOn || e.target.closest('.ch-btn') || e.target.closest('#tools') || e.target.closest('.modal')) return;
      if (hasMore()) { readMore(); return; }
      if (rt.canAdvance()) act(function () { rt.advance(); }, true);
    });
    ui.shM.querySelector('button').addEventListener('click', function (e) {
      e.stopPropagation();
      act(function () { rt.closeModal(); }, true);
    });

    function openModal(m) { m.classList.add('on'); }
    function closeModal(m) { m.classList.remove('on'); }
    Array.prototype.forEach.call(doc.querySelectorAll('.modal [data-close]'), function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); closeModal(b.closest('.modal')); });
    });

    // 回看：只读，不回滚状态
    function openLog() {
      ui.logC.innerHTML = '';
      if (!rt.log.length) ui.logC.appendChild(el('p', 'log-empty', '还没有读过的文本。'));
      rt.log.forEach(function (en) {
        if (en.choice !== undefined) { ui.logC.appendChild(el('div', 'log-choice', '› ' + en.choice)); return; }
        var d = el('div', 'log-entry');
        if (en.speaker) d.appendChild(el('div', 'log-spk', '— ' + en.speaker));
        d.appendChild(el('div', 'log-txt', STG.hideTally(en.text)));
        ui.logC.appendChild(d);
      });
      openModal(ui.logM);
      ui.logC.scrollTop = ui.logC.scrollHeight;
    }

    // 笔记：meta.notebook 里的块
    function openNotebook() {
      ui.nbC.innerHTML = '';
      (meta.notebook || []).forEach(function (b) {
        if (b.when !== undefined && !rt.test(b.when)) return;
        var t = b.text;
        if (b.variants) {
          t = undefined;
          for (var i = 0; i < b.variants.length; i++) if (rt.test(b.variants[i].when)) { t = b.variants[i].text; break; }
          if (t === undefined) return;
        }
        var tag = b.type === 'h' ? 'h3' : 'p';
        ui.nbC.appendChild(el(tag, 'nb-' + (b.type || 'p'), rt.render(t)));
      });
      openModal(ui.nbM);
    }
    function toggleNotebook() { if (ui.nbM.classList.contains('on')) closeModal(ui.nbM); else openNotebook(); }

    // 存档面板
    function saveMsg(m) { ui.saveMsg.textContent = m; }
    function renderSlots() {
      ui.slots.innerHTML = '';
      if (!Save) return;
      for (var i = 0; i < Save.SLOTS; i++) {
        (function (i) {
          var info = Save.slotInfo(i);
          var row = el('div', 'slot-row');
          row.appendChild(el('span', 'slot-name', '槽 ' + (i + 1) + '：' + (info ? info : '空')));
          var bs = el('button', 'tbtn', '存到这里');
          bs.type = 'button';
          bs.addEventListener('click', function () { saveMsg(Save.saveSlot(i, rt) ? '已存到槽 ' + (i + 1) : '存失败：' + Save.status().reason); renderSlots(); });
          row.appendChild(bs);
          var bl = el('button', 'tbtn', '读取');
          bl.type = 'button';
          bl.disabled = !info;
          bl.addEventListener('click', function () {
            var snap = Save.loadSlot(i, null); // 多时代：槽里是哪一世就续哪一世
            if (!snap) { saveMsg('槽 ' + (i + 1) + ' 读不出来'); return; }
            act(function () { rt.restore(snap); launched = ''; });
            closeModal(ui.saveM);
          });
          row.appendChild(bl);
          ui.slots.appendChild(row);
        })(i);
      }
    }
    function openSave() {
      saveMsg('');
      ui.saveText.value = '';
      if (!Save) ui.saveStatus.textContent = '存档模块没有加载。';
      else {
        var s = Save.status();
        ui.saveStatus.textContent = s.mode === 'local'
          ? '自动存档：开（每个节拍结束都会存到本浏览器）'
          : '自动存档：关——' + s.reason + '。进度只在这一页里，关掉就没了；请用「导出」。';
      }
      renderSlots();
      openModal(ui.saveM);
    }
    $('btn-export').addEventListener('click', function () {
      if (!Save) return;
      ui.saveText.value = Save.exportText(rt);
      ui.saveText.select();
      saveMsg('已生成存档文本，请全选复制保存。');
    });
    $('btn-import').addEventListener('click', function () {
      if (!Save) return;
      var r = Save.importText(ui.saveText.value, null);
      if (!r.ok) { saveMsg('导入失败：' + r.error); return; }
      act(function () { rt.restore(r.snapshot); launched = ''; Save.autosave(rt); });
      closeModal(ui.saveM);
    });
    $('btn-restart').addEventListener('click', function () {
      closeModal(ui.saveM);
      newGame();
    });

    $('btn-log').addEventListener('click', function (e) { e.stopPropagation(); openLog(); });
    $('btn-nb').addEventListener('click', function (e) { e.stopPropagation(); toggleNotebook(); });
    $('btn-save').addEventListener('click', function (e) { e.stopPropagation(); openSave(); });
    ui.textbox.addEventListener('scroll', function () { updateMore(); });
    root.addEventListener('resize', function () { updateMore(); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'n' || e.key === 'N') {
        if (filmOn || ivOn || (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT'))) return;
        toggleNotebook();
      } else if (e.key === 'Escape') {
        if (ivOn) { ivEnd(); return; }
        if (filmOn) { endFilm(); return; }
        [ui.logM, ui.nbM, ui.saveM].forEach(closeModal);
      }
    });

    function newGame() {
      booting = false;
      launched = '';
      // 新开一局：回到起点剧本（大厅），全部状态（含跨世）清零
      act(function () { rt.story = home; rt.visitCount = {}; rt.initState(); rt.enter(home.start); });
    }

    // ── 启动：有存档（任何一世）就问续玩还是重开 ──
    if (Save) {
      var legacy = Save.detectLegacy();
      if (legacy.length) notices.push('检测到旧版存档 ' + legacy.length + ' 项（' + legacy.join('、') + '）。本期只检测、不导入，旧存档原样保留。');
    }
    refreshNotice();
    var snap = Save ? Save.loadCurrent(null) : null;
    if (snap) {
      booting = true;
      ui.speaker.style.display = 'none';
      // 不给玩家看内部节拍名：用该世的标题、日子名、场景名拼一句；没登记就只说"发现上次的进度"
      var sst = STG.stories[snap.era] || home, sm = sst.meta || {};
      var where = [], sn = sst.nodes[snap.node] || {};
      if (sm.title) where.push(sm.title);
      if (sm.dayNames && sm.dayNames[snap.day]) where.push(sm.dayNames[snap.day]);
      if (sn.bg && sm.sceneNames && sm.sceneNames[sn.bg]) where.push(sm.sceneNames[sn.bg]);
      ui.narr.textContent = '发现上次的进度' + (where.length ? '（读到：' + where.join(' · ') + '）' : '') + '。';
      ui.tap.style.display = 'none';
      ui.choices.innerHTML = '';
      var bc = el('button', 'ch-btn'); bc.type = 'button';
      bc.appendChild(el('span', 'ic', '📖')); bc.appendChild(el('span', 'lb', '继续上次'));
      var bn = el('button', 'ch-btn'); bn.type = 'button';
      bn.appendChild(el('span', 'ic', '🌀')); bn.appendChild(el('span', 'lb', '从头开始（会覆盖自动存档）'));
      bc.addEventListener('click', function (e) { e.stopPropagation(); booting = false; act(function () { rt.restore(snap); }); });
      bn.addEventListener('click', function (e) { e.stopPropagation(); newGame(); });
      ui.choices.appendChild(bc); ui.choices.appendChild(bn);
      ui.choices.classList.add('on');
    } else newGame();

    return rt;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = STG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
