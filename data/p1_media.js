/*
 * 巴黎 · 第一世 · 接图（第三轮，2026-12-17）
 * 图源：（作者本地工程文件） A，作者核过）→ tools/make_assets.py 压成 assets/p1/*.jpg（长边 1600，质量 85）。
 * 只加展示字段：meta.images、每拍的 bg、说话拍的 art（立绘）。不改任何文字、跳转、效果。
 * 立绘键名以 _portrait 结尾：引擎整张显示竖图、两侧同图模糊垫底（engine.css #bg.portrait）。
 * 加载顺序：p1_patch.js 之后（补丁新增的节拍也在这里配图）；play.html 与 tools 里的加载顺序一致。
 */
(function () {
  var story = STG.stories.p1, nodes = story.nodes, meta = story.meta;

  var SCENES = ['river', 'corridor', 'home', 'lane', 'draper', 'cemetery', 'church', 'market', 'hospital',
    'procession', 'well', 'deathcart', 'cellar', 'night', 'village', 'chapel'];
  var PEOPLE = ['mahaut', 'perronnelle', 'isabeau', 'hugues', 'emeline', 'jeanne', 'cornelis'];
  meta.images = meta.images || {};
  SCENES.forEach(function (k) { meta.images[k] = 'assets/p1/' + k + '.jpg'; });
  PEOPLE.forEach(function (k) { meta.images[k + '_portrait'] = 'assets/p1/char_' + k + '.jpg'; });

  // 场景 → 节拍。按地点和时辰分；夜里那几段记事一律 night。
  var BG = {
    corridor: 'pr1 pr2 pr3 pr4',
    home: 'wake1 wake2 wake3 af3b dec decC1 decD1 decE3 ' +
      'eme3 eme3b eme4 eme5 eme_short q_bel_air q_eat_vinegar ' + // 埃梅琳的矮屋：没有单画，借自家屋里（见施工记录 11）
      'af2 af3 af4 af5 ' + // 桶匠家屋里：同上，借 home
      'd2s d2c1 d2c2 d2d1 d2d2 d2d2b d2d3 rumN1 ev0 evD1 evP1 evP2 evN1 ' +
      'mah3 q_hope_holy_s mah3E q_hope_holy_e ' +
      'd3s d3door d3ask d3_lock mah4 mah4b d3sick1 d3sick2 d3sickA d3sickB d3sickE',
    lane: 'wake4 bert6 inv ped1 ped2 ped3 ped4 ped5 q_hope_home af1 af6 eve1 ' +
      'd2pre1 d2pre2 d2p1 d2j1 d2j2 d2j_lock d2j3 evC1 d3nurse d3body fin0 aft1 aft2 aft3 endD2',
    river: 'river1 river2 q_bel_punish river3 river3b river4 river5a river5b river6 q_eat_bread endA',
    draper: 'bert1 bert2 bert3 bert4 bert5 decA1 decA2 decB1 decB2 decE1 decE2',
    cemetery: 'cem1 cem1b cem2a cem2 cem3 q_fear_grave cem3b cem4 eme1 eme2',
    church: 'chu1 chu2 q_fear_noconfess chu3 chu4 chu5 q_bel_confess chu6 d3par',
    market: 'mkt1 mkt1b mkt2 q_eat_price mkt2b mkt2c mkt3 mkt4 mkt5 q_hope_winter d3goat',
    cellar: 'cel1 cel2 cel3', // 三个 theend* 用刻了记号的地窖图，在文件末尾配
    night: 'night1 night2 lvn1 lvn2 lvn3 n2s1 sm3a sm3b n2s2 q_hope_holy_l lv6 lvN2 d3eve d3icon n3 nfood nfoodA nfoodB',
    procession: 'd2p2 d2p2b d2p3 d2p3b',
    hospital: 'hosp1 hosp1b hosp2 hosp2b hosp3 q_bel_nuns hosp4 d3hosp',
    well: 'rum1 q_fear_poison rum2 rum3 rum_lock rumP0 rumP1 rumP2 rumB1 rumB2 rumE1 rumE2 d3well1',
    deathcart: 'cart1 cart1b cart1c q_fear_cart cart2 cart2b endD1',
    village: 'lv1 lv1b lv2 q_fear_village lv3 lv3b lv3c lvS1 lvS2a lvS2b lv5 lv7 lv8 lvR1 lvR2 lvN1',
    chapel: 'lv4 q_bel_mass lv4b paper'
  };

  // 立绘：只挂在这个人当面开口的拍上（门外说话、别人转述的不挂）。
  // v3 批 3（第三日新拍）：背景写在拍里（同批 1、2），这里只补立绘。
  var ART = {
    mahaut: 'wake2 af6 decA2 decE2 mah3 sm3a lv5 mah4 mah4b d3sickI',
    perronnelle: 'af3 d2d1 evD1 d3ask pb0 pbI pbV',
    isabeau: 'bert2 bert5 decE1 lv3b lv4 lvR1',
    hugues: 'chu5 d3par lnP',
    emeline: 'eme2 eme_short eme3b eme5 decB2 d3sickA d3sickM d3nurseM',
    jeanne: 'd2j2 d2j3 hosp3 d3hosp',
    cornelis: 'ped2 ped3 ped5 rumP2'
  };

  function each(table, fn) {
    Object.keys(table).forEach(function (k) {
      table[k].split(/\s+/).filter(Boolean).forEach(function (id) {
        if (!nodes[id]) throw new Error('p1_media：节拍「' + id + '」不存在');
        fn(nodes[id], k, id);
      });
    });
  }
  each(BG, function (n, k, id) {
    if (n.bg !== undefined) throw new Error('p1_media：节拍「' + id + '」重复配了背景');
    n.bg = k;
  });
  each(ART, function (n, k) { n.art = k + '_portrait'; });

  // 开场影片（2026-12-18）：序章「推门」之后、第一拍 wake1 之前全屏播一遍，可点「跳过」；带背景人声（sound）。
  // 引擎的影片按四个 top_* 选尾片，开场片四个都指同一个文件。
  var OPENING = 'assets/p1/opening.mp4';
  meta.films = meta.films || {};
  meta.films.opening = { sound: true, fallback: 'p1.top_none',
    tail: { 'p1.top_ang': OPENING, 'p1.top_luc': OPENING, 'p1.top_chi': OPENING, 'p1.top_none': OPENING } };
  if (nodes.wake1.film !== undefined) throw new Error('p1_media：wake1 已经挂了影片');
  nodes.wake1.film = 'opening';

  // 片尾小动画（2026-12-18）：地窖墙上刻出本局那个记号，再出"巴黎 · 1348 / 第一世完"；带一小段圣咏（sound）。
  // 片子由 （作者本地工程文件） 生成；三拍文字相同，按 global.p1_mark 分流（p1_d3.js paper 的 branch）。
  [['theend', 'M'], ['theend_cross', 'cross'], ['theend_beater', 'beater']].forEach(function (p) {
    var file = 'assets/p1/ending_' + p[1] + '.mp4', key = 'ending_' + p[1];
    meta.films[key] = { sound: true, fallback: 'p1.top_none',
      tail: { 'p1.top_ang': file, 'p1.top_luc': file, 'p1.top_chi': file, 'p1.top_none': file } };
    nodes[p[0]].film = key;
    nodes[p[0]].music = false; // 片子自带圣咏，配乐让开
    // 片子放完，背景是墙上刻着这个记号的地窖（make_ending.py --bg 生成），对上"那个记号还在"
    meta.images['cellar_' + p[1]] = 'assets/p1/cellar_' + p[1] + '.jpg';
    nodes[p[0]].bg = 'cellar_' + p[1];
  });

  // 配乐（2026-12-18 作者要"可开关、符合时代"）：按背景分三种，开关在顶栏「🎵 配乐」，默认关。
  // 录音出自 Wikimedia Commons，出处与授权见 （作者本地工程文件）；剪辑脚本 make_music.py。
  meta.music = {
    street: { src: 'assets/p1/music/street.mp3', volume: 0.32 }, // 14 世纪舞曲 Chominciamento de Gioia（笛、维埃尔琴）
    chant: { src: 'assets/p1/music/chant.mp3', volume: 0.45 },   // 格里高利圣咏 Veni Sancte Spiritus
    lament: { src: 'assets/p1/music/lament.mp3', volume: 0.45 }  // 耶利米哀歌（圣周六诵读调）
  };
  meta.musicByBg = {
    river: 'street', market: 'street', draper: 'street', well: 'street', village: 'street',
    corridor: 'chant', church: 'chant', chapel: 'chant', procession: 'chant', hospital: 'chant',
    home: 'lament', lane: 'lament', night: 'lament', cellar: 'lament', cemetery: 'lament', deathcart: 'lament'
  };
  nodes.wake1.music = false; // 开场片自带人声，配乐让开；下一拍按背景接上
})();
