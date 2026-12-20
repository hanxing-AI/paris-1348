/*
 * 《巴黎》第一世 · 1348 · 洗衣妇 —— 剧本骨架：登记、界面配置、打探菜单、共用计算（STG.p1x）、序章
 * 依据：（作者本地工程文件） v2（第 16.0 节作者定案、第十三节禁令、第十八节修订）
 * 加载顺序：registry.js → p1.js → p1_d1.js → p1_d2.js → p1_d3.js
 * 写法约定：
 *   - 数值改动一律走 STG.p1x 的 fear / trust / favor / money / food（自带上下限）；
 *   - 四问用单独的卡片拍（q 节拍，正文为空、弹窗显示），史实卡在正文末尾注一行；
 *   - tags 只用：史实 / 四问 / 直觉 / 描写 / 剧情 / 卡（卡＝四问弹窗拍，统计配比时不计入）；v3 补章加「用」（★：手头东西能派上用场的拍）；
 *   - 引擎的 rt.day 不更新，按日判断读走向变量，不用 day 条件。
 */
(function () {
  function clamp(k, lo, hi) {
    var e = [];
    if (hi !== undefined) e.push(['if', ['gte', k, hi + 1], [['set', k, hi]]]);
    if (lo !== undefined) e.push(['if', ['lte', k, lo - 1], [['set', k, lo]]]);
    return e;
  }
  function addC(k, lo, hi) { return function (n) { return [['add', k, n]].concat(clamp(k, lo, hi)); }; }
  var X = {
    fear: addC('p1.fear', 0, 10),
    trust: addC('p1.trust', 0, 10),
    favor: addC('p1.favor', 0),
    money: addC('p1.money', 0),
    food: addC('p1.food', 0),
    candle: addC('p1.it_candle', undefined, 2) // v3：蜡烛按根数，上限 2；只在有蜡烛时才减，不夹下限（夹下限的 set 0 会被 validate 误计成"主动用"）
  };
  X.fx = function () { var out = []; for (var i = 0; i < arguments.length; i++) out = out.concat(arguments[i]); return out; };
  X.is = function (c) { return ['eq', 'p1.choice', c]; };
  X.STAY = ['any', X.is('C'), X.is('D'), X.is('E')];
  X.LEAVE = ['any', X.is('A'), X.is('B')];
  X.DE = ['any', X.is('D'), X.is('E')];
  X.FEAR_OK = ['lte', 'p1.fear', 6];
  X.FEAR_HI = ['gte', 'p1.fear', 7];
  X.SMALL_OK = ['lte', 'p1.small', 1];
  // 打探一处表层
  X.found = function (k) { return [['intel', 'p1.' + k], ['add', 'p1.ap', -1], ['add', 'p1.investigated', 1]]; };
  // 四问卡片拍：正文为空，弹窗显示卡面（标题与文字取登记表）
  X.q = function (card, next) {
    var c = STG.reg.cards['p1.' + card];
    return { tags: ['卡'], text: '', effects: [['card', 'p1.' + card]], modal: { title: c.name, text: c.desc, button: '记下了 ›' }, next: next };
  };
  // 两个签（施工图第八节）：第二日开始一次抽好，存进 p1.signA / p1.signB，后面不重抽
  function draw1(v) {
    var e = [['set', v, 20]];
    for (var k = 1; k <= 19; k++) e.push(['if', ['eq', v, 20], [['rand', 'p1.tmp', 1 / (21 - k)], ['if', 'p1.tmp', [['set', v, k]]]]]);
    return e;
  }
  X.draw = function () { return draw1('p1.signA').concat(draw1('p1.signB'), [['set', 'p1.tmp', 0]]); };
  var ODD = ['any'];
  for (var s = 1; s <= 19; s += 2) ODD.push(['eq', 'p1.signA', s]);
  X.ODD = ODD;
  // 第三日午后：你的身体（8.1）。有效接触值 c = 接触值 − 小事件数，按 0–6 计；签 A ≤ c×2 则病倒。
  // 死亡（v3.1 补章第五节）：
  //   没人照看（p1.cared = 0，v2 原样）：病倒 且 签 A 为奇数；
  //   有人照看（p1.cared ≥ 1）：病倒 且 签 A 为奇数 且 签 A ≤ c。是 v2 死亡集合的子集，原本病愈的人不会因此死。
  //   接触值 | v2 死亡率 | 有人照看
  //     0    |    0%     |   0%
  //     1    |    5%     |   5%
  //     2    |   10%     |   5%
  //     3    |   15%     |  10%
  //     4    |   20%     |  10%
  //     5    |   25%     |  15%
  //     6    |   30%     |  15%
  // fin0（p1_d3.js）会重算 body，所以照看必须在这里读，不能在别处改 p1.dead。
  X.body = function () {
    return [
      ['set', 'p1.tmp', { 'var': 'p1.contact' }],
      ['set', 'p1.tmp2', { 'var': 'p1.small' }], ['mul', 'p1.tmp2', -1], ['add', 'p1.tmp', { 'var': 'p1.tmp2' }],
      ['if', ['lte', 'p1.tmp', -1], [['set', 'p1.tmp', 0]]],
      ['if', ['gte', 'p1.tmp', 7], [['set', 'p1.tmp', 6]]],
      // 此刻 tmp = c；tmp2 = c×2 − 签A
      ['set', 'p1.tmp2', { 'var': 'p1.signA' }], ['mul', 'p1.tmp2', -1], ['add', 'p1.tmp2', { 'var': 'p1.tmp' }], ['add', 'p1.tmp2', { 'var': 'p1.tmp' }],
      ['set', 'p1.sick', false], ['if', ['gte', 'p1.tmp2', 0], [['set', 'p1.sick', true]]],
      ['set', 'p1.dead', false], ['if', ['all', 'p1.sick', ODD, ['lte', 'p1.cared', 0]], [['set', 'p1.dead', true]]],
      // 有人照看：tmp2 = c − 签A
      ['set', 'p1.tmp2', { 'var': 'p1.signA' }], ['mul', 'p1.tmp2', -1], ['add', 'p1.tmp2', { 'var': 'p1.tmp' }],
      ['if', ['all', 'p1.sick', ODD, ['gte', 'p1.cared', 1], ['gte', 'p1.tmp2', 0]], [['set', 'p1.dead', true]]],
      ['set', 'p1.tmp', 0], ['set', 'p1.tmp2', 0]
    ];
  };
  // 佩罗奈尔（8.2）：签 B ≥11 挺过来；D/E 且洗过床单，门槛降到 ≥7
  X.perronelle = function () {
    return [['set', 'p1.perAlive', false],
      ['if', ['any', ['gte', 'p1.signB', 11], ['all', X.DE, 'p1.sheets', ['gte', 'p1.signB', 7]]], [['set', 'p1.perAlive', true]]]];
  };
  // 收束前写跨世变量（第十节）与收束档（8.4）
  X.finish = function () {
    var e = [
      ['set', 'global.p1_stayed', 'leave'], ['if', X.STAY, [['set', 'global.p1_stayed', 'stay']]],
      ['set', 'global.p1_agnes', 'well'], ['if', 'p1.sick', [['set', 'global.p1_agnes', 'recovered']]], ['if', 'p1.dead', [['set', 'global.p1_agnes', 'dead']]],
      ['set', 'global.p1_cornelis', 'unknown'],
      ['if', ['any', ['eq', 'p1.cornelis', 'saved'], ['eq', 'p1.cornelis', 'escaped']], [['set', 'global.p1_cornelis', 'alive']]],
      ['if', ['eq', 'p1.cornelis', 'driven'], [['set', 'global.p1_cornelis', 'driven']]],
      // v3：藏过地窖（第二世按"活"处理）/ 给钱叫他自己连夜走了
      ['if', ['eq', 'p1.cornelis', 'hid'], [['set', 'global.p1_cornelis', 'hid']]],
      ['if', ['eq', 'p1.cornelis', 'gone'], [['set', 'global.p1_cornelis', 'gone']]],
      ['set', 'p1.tier', 'pangguan'],
      ['if', ['gte', 'p1.trust', 4], [['set', 'p1.tier', 'linju']]],
      ['if', ['gte', 'p1.trust', 7], [['set', 'p1.tier', 'jiefang']]],
      ['set', 'global.p1_trust', { 'var': 'p1.tier' }]
    ];
    [['home', ['any', ['eq', 'p1.jehannet', 'nurse'], ['eq', 'p1.jehannet', 'goat']]], ['hospital', ['eq', 'p1.jehannet', 'hospital']], ['parish', ['eq', 'p1.jehannet', 'parish']]]
      .forEach(function (p) {
        e.push(['if', ['all', p[1], 'p1.perAlive'], [['set', 'global.p1_jehannet', p[0] + '_alive']]]);
        e.push(['if', ['all', p[1], ['not', 'p1.perAlive']], [['set', 'global.p1_jehannet', p[0] + '_dead']]]);
      });
    return e;
  };
  STG.p1x = X;

  // ── 笔记：四问分四组，史实卡、纸上的时代、地窖记号 ──
  var Q = [
    ['吃什么', ['q_eat_bread', 'q_eat_price', 'q_eat_vinegar']],
    ['信什么', ['q_bel_punish', 'q_bel_confess', 'q_bel_air', 'q_bel_nuns', 'q_bel_mass']],
    ['怕什么', ['q_fear_noconfess', 'q_fear_grave', 'q_fear_poison', 'q_fear_cart', 'q_fear_village']],
    ['盼什么', ['q_hope_winter', 'q_hope_home', 'q_hope_holy']]
  ];
  var H = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8', 'h9', 'h10', 'h11'];
  var NB = [{ type: 'h', text: '巴黎 · 1348 · 四问' }];
  Q.forEach(function (g) {
    NB.push({ type: 'h', text: g[0], when: ['any'].concat(g[1].map(function (c) { return 'card.p1.' + c; })) });
    g[1].forEach(function (c) { NB.push({ type: 'p', when: 'card.p1.' + c, text: '· ' + STG.reg.cards['p1.' + c].desc }); });
  });
  NB.push({ type: 'p', when: ['not', ['any'].concat(Q.reduce(function (a, g) { return a.concat(g[1].map(function (c) { return 'card.p1.' + c; })); }, []))], text: '还没有记下什么。' });
  NB.push({ type: 'h', text: '史实卡', when: ['any'].concat(H.map(function (c) { return 'card.p1.' + c; })) });
  H.forEach(function (c) { var d = STG.reg.cards['p1.' + c]; NB.push({ type: 'p', when: 'card.p1.' + c, text: d.name.replace('史实卡 · ', '') + '：' + d.desc }); });
  NB.push({ type: 'h', text: '纸上的时代', when: 'card.p1.venette' });
  NB.push({ type: 'p', when: 'card.p1.venette', text: STG.reg.cards['p1.venette'].desc });
  // v3：手头（道具只进笔记本，不进 HUD）；只写物件的样子，不写用途
  var HAND = [
    ['it_alkali', '· 一包碱灰：旧布包着，灰白的，摸着发滑，一股呛味。'],
    ['it_candle', '· 蜡烛 {=p1.it_candle} 根：黄蜡的，一拃长，捏在手里有点软。'],
    ['it_vinegar', '· 一罐醋：小陶罐，口上塞着布团，隔着布都闻得到酸。'],
    ['it_icon', '· 一张小圣像：巴掌大的木片，画着圣母，颜色还新。'],
    ['it_key', '· 一把钥匙：铁的，比手指长，桶匠家地窖门上的。']
  ];
  NB.push({ type: 'h', text: '手头', when: ['any'].concat(HAND.map(function (h) { return ['gte', 'p1.' + h[0], 1]; })) });
  HAND.forEach(function (h) { NB.push({ type: 'p', when: ['gte', 'p1.' + h[0], 1], text: h[1] }); });
  NB.push({ type: 'p', when: 'global.p1_mark', variants: [
    { when: ['eq', 'global.p1_mark', 'cross'], text: '地窖墙上：你刻了一个十字。' },
    { when: ['eq', 'global.p1_mark', 'beater'], text: '地窖墙上：你刻了一根捶衣棒。' },
    { when: ['eq', 'global.p1_mark', 'M'], text: '地窖墙上：你刻了一个 M。' }
  ] });
  // 2026-12-18 配乐出处（录音均取自 Wikimedia Commons；CC BY-SA 要求署名，放在记事末尾常显）
  NB.push({ type: 'h', text: '配乐出处' });
  NB.push({ type: 'p', text: '· 街市：Chominciamento de Gioia（14 世纪舞曲，伦敦手稿 Add MS 29987），Ririkuku 2008 年现场录音（commons.wikimedia.org/wiki/File:Chominciamento_de_Gioia1.ogg）。本作剪了首尾、加了淡入淡出、统一了响度；原录音与改后的这一段均以 CC BY-SA 4.0 授权（creativecommons.org/licenses/by-sa/4.0/）。' });
  NB.push({ type: 'p', text: '· 教堂、片尾：Veni Sancte Spiritus（格里高利圣咏），Membeth 录音，公有领域。' });
  NB.push({ type: 'p', text: '· 哀歌：耶利米哀歌第三课（圣周六），Membeth 录音，CC0。' });

  var INTEL = ['cem', 'chu', 'eme', 'mkt', 'ped'];
  function go(k, icon, label, to) { return { icon: icon, label: label, when: ['all', ['gte', 'p1.ap', 1], ['not', 'intel.p1.' + k]], goto: to }; }

  STG.register('p1', {
    start: 'pr1',
    meta: {
      title: '第一世 · 1348', era: '巴黎 · 1348年',
      apVar: 'p1.ap',
      hud: [
        { icon: '🪙', label: '钱', 'var': 'p1.money', unit: ' 苏', when: ['visited', 'wake1'] },
        { icon: '🍞', label: '粮', 'var': 'p1.food', when: ['visited', 'wake1'] },
        { icon: '🤝', label: '人情', 'var': 'p1.favor', when: ['visited', 'wake1'] },
        { icon: '🏘', label: '巷子信任', text: '{=p1.trust}/10', tone: 'green', when: ['visited', 'wake1'] },
        { icon: '😨', label: '恐惧', text: '{=p1.fear}/10', tone: 'pink', when: ['visited', 'wake1'] },
        { icon: '🔎', label: '还能去', 'var': 'p1.ap', unit: ' 处', tone: 'blue', when: ['has', 'p1.investigating'] }
      ],
      intelPanel: {
        when: ['has', 'p1.investigating'],
        title: '🔍 离傍晚还有半天（去过 {=p1.investigated}/3 处）',
        items: INTEL.concat(INTEL.map(function (k) { return k + '_in'; })).map(function (k) { return 'p1.' + k; }),
        hidden: INTEL.map(function (k) { return 'p1.' + k + '_in'; })
      },
      notebook: NB
    },
    choiceSets: {
      investigate: [
        go('cem', '⚰', '去圣婴公墓', 'cem1'),
        go('chu', '⛪', '去圣婴堂', 'chu1'),
        go('eme', '🌿', '去埃梅琳的屋子', 'eme1'),
        go('mkt', '🧺', '去中央市场', 'mkt1'),
        go('ped', '🎒', '去巷尾货郎的铺位', 'ped1'),
        { icon: '⏩', label: '日头偏西了，回巷子', when: ['lte', 'p1.ap', 0], goto: 'af1' }
      ]
    },
    nodes: {
      // ═══ 序章（16.0 第 4 条；施工指令"序章"）：不超过 8 拍，不解释任何事 ═══
      pr1: { tags: ['剧情'],
        text: '回廊很长。\n\n石墙，石板地，隔几步一盏灯。你叫艾尔特，住在一座有地铁、有外卖的城市里。你说不清自己是什么时候走进来的，也说不清走了多久。\n\n回头看，身后没有门。往前看，也看不到头。',
        next: 'pr2' },
      pr2: { tags: ['剧情'],
        text: '右手边的墙上，出现了一扇门。\n\n木头的，很旧，门框比你矮半个头。门边站着一个人，穿一件长外套，像个做买卖的。他背对着你，看着那扇门。\n\n他肩膀边的灯架上，蹲着一只猫头鹰。',
        next: 'pr3' },
      pr3: { tags: ['剧情'], speaker: '猫头鹰',
        text: '猫头鹰转过头。它没有看你，它看着那个商人。\n\n"这扇门不是给你的。"',
        next: 'pr4' },
      pr4: { tags: ['剧情'],
        text: '商人没有动。\n\n你走过去，他没有拦你。猫头鹰的眼睛跟着你转了半圈，什么也没再说。\n\n门上没有锁。',
        choices: [{ icon: '🚪', label: '推门', goto: 'wake1' }] }
    }
  });
})();
