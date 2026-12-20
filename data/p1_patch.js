/*
 * 《巴黎》第一世 · 第二轮修订（作者 2026-12-17 裁定，施工记录第十节）
 * 加载顺序：p1.js → p1_d1.js → p1_d2.js → p1_d3.js → p1_patch.js。
 * 本文件只做三件事，前三个文件的原拍不动：
 *   ① 恐惧锁可达：第一夜（留城 C/D/E 都经过）恐惧 +1（C 听了一夜咳嗽，D/E 守夜）；埃梅琳的醋擦手改成可选（不改数值）；
 *   ② 在中央市场、圣婴公墓、游行、主宫医院、运尸车、庄园六处加带史实或四问信息的拍（只用施工图第十一节高 / 中内容）；
 *   ③ 图标换成 Windows Chrome 稳定能显示的。
 * 接线一律经 rewire() 核对原去向，原去向对不上就报错，免得悄悄接错。
 */
(function () {
  var X = STG.p1x, S = STG.stories.p1, N = S.nodes;
  function add(o) { for (var k in o) if (o.hasOwnProperty(k)) { if (N[k]) throw new Error('p1_patch 重复节拍：' + k); N[k] = o[k]; } }
  function rewire(id, from, to) { if (!N[id] || N[id].next !== from) throw new Error('p1_patch 接线对不上：' + id + ' 原去向应为 ' + from); N[id].next = to; }

  // ── ① 恐惧锁 ──
  N.night1.effects = X.fear(1);
  delete N.d2j_lock.unreachableOk;
  delete N.rum_lock.unreachableOk;
  rewire('q_bel_air', 'eme4', 'eme3b');

  // ── ③ 图标 ──
  S.choiceSets.investigate[0].icon = '🪦';
  N.cel2.choices[2].icon = '✍';
  N.d2d1.choices[1].icon = '💧';

  // ── ② 接线 ──
  rewire('mkt1', 'mkt2', 'mkt1b');
  rewire('q_eat_price', 'mkt3', 'mkt2b');
  rewire('cem1', 'cem2', 'cem1b');
  rewire('q_fear_grave', 'cem4', 'cem3b');
  ['d2c2', 'd2d2', 'd2d2b', 'd2d3'].forEach(function (id) { rewire(id, 'd2p1', 'lend1'); }); // v3：先过"巷尾一家来借面包"（p1_d2.js lend*），再到 d2pre1
  rewire('d2p2', 'd2j1', 'd2p2b');
  rewire('d2p3', 'd2j1', 'd2p3b');
  rewire('hosp1', 'hosp2', 'hosp1b');
  rewire('hosp2', 'hosp3', 'hosp2b');
  rewire('cart1', 'q_fear_cart', 'cart1b');
  rewire('cart2', 'mah3', 'cart2b');
  delete N.cart2.branch; // 玛奥在不在的分叉挪到 cart2b
  rewire('lv1', 'lv2', 'lv1b');
  rewire('lv3', 'lvS1', 'lv3b');
  rewire('q_bel_mass', 'lv5', 'lv4b');

  add({
    // 埃梅琳：醋擦手可选
    eme3b: { tags: ['剧情'], speaker: '埃梅琳',
      text: '"手伸过来。"\n\n她从架子上拿下一只陶罐，等着你。',
      choices: [
        { icon: '🤲', label: '伸出手', goto: 'eme4' },
        { icon: '✋', label: '"不用了，我手上全是口子。"', goto: 'eme5' }
      ] },

    // 中央市场（史实卡 9 巴黎的钱、7 有钱人逃城；四问 信什么）
    mkt1b: { tags: ['史实'],
      text: '你摸了摸钱袋。\n\n苏是小钱，买面包、买蜡烛用，一个苏换十二个德尼耶。里弗尔是大钱，一里弗尔合二十个苏，你这辈子没摸过几回，那是呢绒商那样的人记账用的。\n\n旁边一个穿呢子外套的男人在跟铺子结账，嘴里念的就是里弗尔。',
      next: 'mkt2' },
    mkt2b: { tags: ['史实'], speaker: '卖奶酪的',
      text: '市场另一头，几个仆人抬着筐往外走：腌肉、奶酪、整袋的面粉。是哪家要出城，把能带的都买走了。\n\n卖奶酪的一边收钱一边说："有钱的先走。走之前，先把市场搬空。"',
      next: 'mkt2c' },
    mkt2c: { tags: ['四问'], speaker: '抢蜡烛的男人',
      text: '抢蜡烛的那个男人终于挤出来了，怀里抱着一捆。你问他买这么多干什么。\n\n"给圣婴堂点的。家里人病了，点上蜡烛，求圣徒保佑。神父说这是上帝在罚人，得多点几根。"\n\n他抱着蜡烛走了，走得很快。',
      next: 'mkt3' },

    // 圣婴公墓（史实卡 3；四问 怕什么 / 盼什么）
    cem1b: { tags: ['史实'],
      text: '公墓紧挨着中央市场。这边在挖坑，墙那边还有人在吆喝卖菜。风一吹，市场的鱼腥味和新土的味道混在一块儿。\n\n买菜的人从墙外走过，不往里看。',
      next: 'cem2a' },
    cem2a: { tags: ['四问'],
      text: '一个年轻教士站在坑边，给刚放下去的人念经。念完一个，往坑里洒一下圣水，再念下一个。\n\n他念得很快。后面还有人抬着担架在等。',
      next: 'cem2' },
    cem3b: { tags: ['四问'], speaker: '跪在坑边的女人',
      text: '坑边上，一个女人跪着，往坑里撒了一把土。她男人刚放下去。\n\n"好歹是圣地。"她跟旁边的人说，"城外乱埋的那些，到了那天，可怎么起来。"',
      next: 'cem4' },

    // 游行（四问 信什么 / 怕什么 / 盼什么）
    d2pre1: { tags: ['四问'], speaker: '卖炭的老婆',
      text: '一早，圣婴堂的钟敲个不停。卖炭的老婆跟鞋匠的老婆站在巷口数钟声。\n\n"这是给谁敲的？"\n\n"谁知道。一天敲好几回。神父说，今天上午绕着这一片游行，求上帝消消气。"',
      next: 'd2pre2' },
    d2pre2: { tags: ['四问'], speaker: '鞋匠的老婆',
      text: '"我昨晚去告解了，排到半夜。"鞋匠的老婆说，"神父说，罪说出来了，就算死在路上，也不怕。"\n\n卖炭的老婆说："我男人说是坏空气，叫我把门缝都塞上。"\n\n两个人说的不一样，谁也没跟谁争。',
      next: 'd2p1' },
    d2p2b: { tags: ['四问'],
      text: '队伍走过公墓的墙。墙里头，掘墓人停下铁锹，摘了帽子。\n\n念经的声音高了一截。走在你旁边的女人小声说："求圣徒让我家的人有个地方埋。"',
      next: 'd2j1' },
    d2p3b: { tags: ['四问'],
      text: '队伍尾巴上，一个男人一边走一边喊："是天罚！是天罚！"\n\n没人拦他，也没人跟着喊。',
      next: 'd2j1' },

    // 主宫医院（史实卡 2；运往圣婴公墓的尸体，即韦内特所记，转述不引原文）
    hosp1b: { tags: ['史实'], speaker: '赶车的',
      text: '大厅门口停着一辆板车。修女们把夜里死的人用布裹好，一个一个抬上去。\n\n"送圣婴公墓。"赶车的说，"一天要跑好几趟。"',
      next: 'hosp2' },
    hosp2b: { tags: ['史实'],
      text: '傍晚前，你又看见那个扶墙的年轻修女。她躺在大厅尽头的一张床上，别的修女在给她擦脸。\n\n让娜修女走过去，弯腰跟她说了几句话，又回来端起了水盆。',
      next: 'hosp3' },

    // 运尸车（史实卡 4、5；四问 怕什么 / 信什么）
    cart1b: { tags: ['史实'], speaker: '老若斯',
      text: '"别怕。"老若斯说，"我推了七天了，还活着。"\n\n他从车把上解下水囊喝了一口。"听说城里一天往圣婴公墓送好几百个。那个数我不管，我只数我这一车。"',
      next: 'cart1c' },
    cart1c: { tags: ['史实', '四问'], speaker: '老若斯',
      text: '他把帆布掖了掖。\n\n"走得快的，连神父都等不到。我车上这几个，有一半没来得及告解。我推着他们走，一路给他们念一遍主祷文。别的我也不会。"',
      next: 'q_fear_cart' },
    cart2b: { tags: ['四问'],
      text: '车走了。巷子里有人推开窗，往外泼了一盆醋水，又关上。\n\n再往里一家，有人在门口烧了一把香草，烟顺着巷子飘过来。',
      branch: [{ when: ['not', 'p1.mahautHere'], goto: 'mah3E' }],
      next: 'mah3' },

    // 庄园（史实卡 7、11；四问 信什么）
    lv1b: { tags: ['史实'],
      text: '路上，迎面来了一辆车，也是从巴黎出来的，车上坐着一家人和他们的箱子。\n\n两家的车夫隔着老远喊话：前头哪个村子拦人，哪个村子还能买到水。喊完，各走各的。',
      next: 'lv2' },
    lv3b: { tags: ['史实'], speaker: '伊莎博',
      text: '管家领着一家人看屋子。地窖里堆着酒桶和腌肉，谷仓里是今年的麦子，够吃到开春。\n\n伊莎博看了一圈，松了口气："这下不用进城买东西了。"',
      next: 'lv3c' },
    lv3c: { tags: ['史实'], speaker: '管家',
      text: '管家说，庄园的大门从今天起只开半天，不认识的人一律不让进。附近的村子也是这样，村口都拦上了。\n\n"城里来的，谁知道身上带着什么。"他说完，才想起你也是城里来的。',
      next: 'lvM1' }, // v3：先过庄园管事卖东西（p1_d2.js lvM*），再到 lvS1
    lv4b: { tags: ['四问'], speaker: '厨娘',
      text: '弥撒完了，神父被请进大厅吃饭，仆人们在厨房吃。\n\n厨娘是附近村里的人。她一边盛汤一边说："有钱人家请得动神父。我们村前几天死的那两个，没等到神父，是自己人埋的。"',
      next: 'lv5' }
  });
})();
