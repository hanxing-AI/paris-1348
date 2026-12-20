/*
 * 《巴黎》第一世 · 第三日：让内（7.4，玛奥 4）、你的身体（8.1）、圣像、粮尽、夜记"盼什么"、后日谈、收束页（8.4）、纸上的时代
 * 依据：施工图第七、八节，6.1 钱粮的用处，11.2。
 */
(function () {
  var X = STG.p1x, N = STG.stories.p1.nodes;
  function add(o) { for (var k in o) if (o.hasOwnProperty(k)) { if (N[k]) throw new Error('p1_d3 重复节拍：' + k); N[k] = o[k]; } }
  var fx = X.fx, is = X.is;
  var J = function (v) { return ['eq', 'p1.jehannet', v]; };
  var J_HOME = ['any', J('nurse'), J('goat')];
  var HERE = 'p1.mahautHere';
  var END_TEXT = '巴黎 · 1348 · 第一世完\n\n地窖墙上的那个记号还在。\n\n（想换一条路再走一遍：「存档」→「从头开始」。）';
  // v3 补章 8.2：病床前给面包（pbB）、坐下来照看（pbC）各让签 B 门槛降一档；registry 不加新变量，档数按 visited 判断。
  // v2：签 B ≥11 挺过来；D/E 且洗过床单 ≥7。降一档 −1、两档 −2 → 最低 9 / 5（下限 ≥5）。
  var PB1 = ['any', ['visited', 'pbB'], ['visited', 'pbC']];
  var PB2 = ['all', ['visited', 'pbB'], ['visited', 'pbC']];
  var SHEETS = ['all', X.DE, 'p1.sheets'];
  function PER() {
    return X.perronelle().concat([['if', ['all', ['not', 'p1.perAlive'], ['any',
      ['all', PB1, ['gte', 'p1.signB', 10]], ['all', PB2, ['gte', 'p1.signB', 9]],
      ['all', SHEETS, PB1, ['gte', 'p1.signB', 6]], ['all', SHEETS, PB2, ['gte', 'p1.signB', 5]]]],
      [['set', 'p1.perAlive', true]]]]);
  }

  add({
    // ═══ 第三日清晨（留城）═══
    d3s: { tags: ['剧情'], effects: X.food(-1),
      text: '第三天。\n\n天没亮透你就醒了。柜子里的面包，你又切下一块。',
      branch: [{ when: ['eq', 'p1.cornelis', 'hid'], goto: 'd3hid1' }, { when: 'p1.lent', goto: 'd3lb1' }],
      next: 'd3door' },
    // v3 补章：藏地窖的后续。信任先分两拍，再各自扣/不扣（变体不读本拍刚改的信任）
    d3hid1: { bg: 'cellar', tags: ['四问'],
      text: '你揣着钥匙，摸黑绕到桶匠家屋后。\n\n地窖门一开，科内利斯已经站在台阶底下了。他把箱子背好，冲你点了一下头，从你身边挤上去，贴着墙根往巷口走。\n\n你把门锁上。台阶上留着一摊湿脚印。',
      branch: [{ when: ['lte', 'p1.trust', 3], goto: 'd3hidA' }],
      next: 'd3hidB' },
    d3hidA: { bg: 'well', tags: ['四问'], effects: X.trust(-2),
      text: '天亮以后，你去井边打水。卖炭的老婆正跟人说，天没亮她看见那个佛兰德人从桶匠家屋后出来。\n\n说完，她看了你一眼。',
      branch: [{ when: 'p1.lent', goto: 'd3lb1' }],
      next: 'd3door' },
    d3hidB: { bg: 'lane', tags: ['剧情'],
      text: '天亮以后，巷子里有人说佛兰德人夜里跑了，跑哪儿去了，没人知道。\n\n卖炭的老婆在门口扫地，扫到你门前，停了一下，又扫回去了。',
      branch: [{ when: 'p1.lent', goto: 'd3lb1' }],
      next: 'd3door' },
    // v3 补章：借粮那家来还（只有第二日借过面包的局）
    d3lb1: { bg: 'home', tags: ['四问'],
      text: '有人在门外放下了什么，咚的一声。\n\n你开门，是巷尾织麻布那家的大孩子。脚边一罐井水，一捆柴，柴上还带着露水。他手冻得通红。',
      next: 'd3lb2' },
    d3lb2: { bg: 'home', tags: ['四问'], speaker: '织麻布家的孩子', effects: [['set', 'p1.lent_back', true]],
      text: '"我娘说的。"\n\n他就说了这一句，扭头跑了。跑到巷口又回头喊："面包等有了再还！"\n\n你把柴抱进屋，码在炉子边。',
      next: 'd3door' },
    d3door: { tags: ['剧情'],
      text: '一早，有人拍你的门，拍得很轻。\n\n是佩罗奈尔。她脸烧得通红，头发湿透了贴在额头上，怀里抱着让内。她靠着门框，站不太稳。',
      textVariants: [
        { when: 'p1.returned', text: '你一进巷子，就看见佩罗奈尔坐在自家门槛上，怀里抱着让内。\n\n她脸烧得通红，头靠着门框。看见你，她想站起来，没站起来。' }
      ],
      next: 'd3ask' },
    d3ask: { tags: ['剧情'], speaker: '佩罗奈尔',
      text: '"阿涅丝……"\n\n她把孩子往你怀里送。\n\n"我没别人可求了。吉约姆的兄弟不肯进门，街坊都关着窗。帮我带几天，就几天。等我好了，我来接他。"',
      textVariants: [
        { when: ['all', X.DE, 'p1.priest'], text: '"阿涅丝……"\n\n她把孩子往你怀里送。\n\n"你是好人。吉约姆走的时候，是你把神父请来的。我信你。帮我带几天，就几天。等我好了，我来接他。"' }
      ],
      choices: [
        { icon: '🤱', label: '收下他，请个奶妈喂', tag: '钱 −4', when: ['all', ['gte', 'p1.money', 4], X.FEAR_OK],
          effects: fx(X.money(-4), [['set', 'p1.jehannet', 'nurse']]), goto: 'd3nurse' },
        // v3 补章：去过埃梅琳的，可以拿人情代替四个苏
        { icon: '🌿', label: '收下他，求埃梅琳帮忙找个奶妈', tag: '人情 −1', when: ['all', 'intel.p1.eme', X.FEAR_OK],
          because: '你去过埃梅琳那儿，她认得巷子里每一个刚生过孩子的女人', lock: { when: ['lte', 'p1.favor', 0], text: '你在埃梅琳那儿已经没有人情可求' },
          effects: fx(X.favor(-1), [['set', 'p1.jehannet', 'nurse']]), goto: 'd3nurseM' },
        { icon: '🍼', label: '收下他，买羊奶自己喂', tag: '钱 −2 · 粮 −1', when: ['all', ['gte', 'p1.money', 2], X.FEAR_OK],
          lock: { when: ['lte', 'p1.food', 0], text: '家里一块面包也没有了' }, // 12-18 复审旧问题：粮为 0 时原来照扣
          effects: fx(X.money(-2), X.food(-1), [['set', 'p1.jehannet', 'goat']]), goto: 'd3goat' },
        { icon: '😨', label: '伸手去接……', tag: '恐惧太高', when: ['all', X.FEAR_HI, ['not', ['visited', 'd3_lock']]], goto: 'd3_lock' },
        { icon: '🏥', label: '抱去主宫医院，交给修女们', when: ['visited', 'd2j1'], because: '你见过让娜修女，知道主宫医院还开着门',
          effects: [['set', 'p1.jehannet', 'hospital']], goto: 'd3hosp' },
        { icon: '⛪', label: '抱去圣婴堂，交给于格神父', effects: [['set', 'p1.jehannet', 'parish']], goto: 'd3par' }
      ] },
    d3_lock: { tags: ['剧情'],
      text: '你伸出手，手停在了半空。\n\n孩子身上烫不烫？他母亲身上的东西，会不会跟着他进你的门？这些念头攥住了你的手。\n\n佩罗奈尔看着你的手。',
      next: 'd3ask' },
    d3nurse: { tags: ['剧情'],
      text: '你抱着让内去了巷口磨坊家。磨坊主的老婆刚生了孩子，奶水足。你把四个苏放在她手里，她数了一遍，接过了让内。\n\n"白天在我这儿吃，夜里你抱回去。"',
      next: 'mah4' },
    d3nurseM: { bg: 'lane', tags: ['四问', '用'], speaker: '埃梅琳',
      text: '你抱着让内去敲埃梅琳的门。她听完，把围裙一解，领着你去了巷口磨坊家。\n\n磨坊主的老婆刚生了孩子。埃梅琳跟她说了几句，她看看让内，伸手接了过去。\n\n"钱不用给了。"埃梅琳说，"她家老大出生那年，是我守的夜。白天在她这儿吃，夜里你抱回去。"',
      next: 'mah4' },
    d3goat: { tags: ['剧情'],
      text: '你去市场换了一罐羊奶，又跟人借了一只带嘴的小陶壶。\n\n让内不会嘬壶嘴，羊奶从嘴边流出来，流到你手上。你一点一点地喂，喂了半个时辰。\n\n家里的面包，又少了一块。',
      next: 'mah4' },
    d3hosp: { tags: ['史实'], speaker: '让娜修女',
      text: '你抱着让内过桥，去了主宫医院。\n\n让娜修女{?p1.hospital:认出了你，}接过孩子，抱进后面一间屋子。屋里一排小摇篮，好些都不空。\n\n"他母亲好了，就来接。"她说，"好不了，我们养。"',
      next: 'mah4' },
    d3par: { tags: ['剧情'], speaker: '于格神父',
      text: '你抱着让内去了圣婴堂。\n\n于格神父接过孩子，抱得很熟。"教区里有几户人家，专收这样的孩子。我给他找个好人家。他母亲好了，就来领回去。"\n\n他在孩子额头上画了一个十字。',
      next: 'mah4' },

    // ═══ 玛奥 4（7.4：口粮分出去）；恐惧 ≤2 时多一句 ═══
    mah4: { tags: ['剧情'], speaker: '玛奥',
      text: '玛奥问让内去哪儿了。\n\n你告诉了她。她点点头，过了一会儿又问："那佩罗奈尔婶婶好了，找得到他吗？"',
      textVariants: [
        { when: ['not', HERE], text: '屋里只有你一个。你把桶匠家的门带上，回自己屋里坐下。\n\n玛奥要是在，这会儿该问东问西了。' },
        { when: J('goat'), text: '晌午，你把面包分成三份：你的，玛奥的，换羊奶的那份。玛奥那份比昨天小。\n\n她看看自己那块，又看看让内，把面包往桌上一摔。\n\n"他又不是我们家的！"\n\n她跑到墙角蹲下，哭了。过了一会儿，她又走回来，把摔掉的那一角捡起来吃了，没看你。' },
        { when: J('nurse'), text: '夜里你把让内抱回来，玛奥趴在篮子边上看了一晚上。\n\n"他吃得比我多。"她说，"那我少吃点，没关系。"' }
      ],
      branch: [{ when: ['all', HERE, ['lte', 'p1.fear', 2]], goto: 'mah4b' }],
      next: 'd3body' },
    mah4b: { tags: ['剧情'], speaker: '玛奥',
      text: '玛奥靠在你身上，说了一句：\n\n"妈妈，你这两天不怕了。"\n\n"你怎么知道？"\n\n"你夜里不翻身了。"',
      next: 'd3body' },

    // ═══ 午后：你的身体（8.1）。签 A 在第二日开始时已抽好 ═══
    d3body: { tags: ['剧情'], effects: fx(X.body(), PER()),
      text: '午后，你坐在门槛上歇了一会儿。\n\n太阳晒在手背上，是暖的。你把手翻过来看，裂口还在，别的什么也没有。',
      textVariants: [
        { when: 'p1.sick', text: '午后，你坐在门槛上歇了一会儿。\n\n太阳晒着，你却一阵一阵地发冷。你抬手去擦汗，胳膊抬到一半，腋下一阵胀疼。' }
      ],
      branch: [{ when: 'p1.sick', goto: 'd3sick1' }],
      next: 'ln1' },

    // ═══ v3 补章：没病倒时，巷子来找你（信任 ≥5 你说的话有人听）。三个去向各留 visited 给收束页 ═══
    ln1: { bg: 'lane', tags: ['四问'],
      text: '没过多久，巷子里几个女人聚到你门口。卖炭的老婆，鞋匠的老婆，还有井边那两个。\n\n"佩罗奈尔家一早上没动静了。门虚掩着，谁也不敢进。"\n\n"让内是你抱走的。阿涅丝，你说，怎么办？"',
      branch: [{ when: ['lte', 'p1.trust', 4], goto: 'lnW' }],
      next: 'ln2' },
    ln2: { bg: 'lane', tags: ['四问', '用'],
      text: '她们都看着你。',
      choices: [
        { icon: '🍲', label: '"各家轮着，每天往她门口送一碗吃的。"', tag: '信任 −1', effects: X.trust(-1), goto: 'lnF' },
        // v4 补章 C6：在医院听过修女的话——借她们的话起头，大家不觉得是你在派活（免掉信任 −1）
        { icon: '🏥', label: '"主宫医院的修女说，病人在哪儿，她们就在哪儿。咱们也轮着，每天往她门口送一碗吃的。"', when: 'card.p1.q_bel_nuns',
          because: '你记下了：修女们留下来，是因为信（四问 · 信什么）', goto: 'lnN' },
        { icon: '⛪', label: '"我去请于格神父。"', tag: '人情 −1', lock: { when: ['lte', 'p1.favor', 0], text: '你在于格神父那儿说不上话' },
          effects: X.favor(-1), goto: 'lnP' },
        { icon: '🚪', label: '"各家顾各家吧。"', goto: 'lnS' }
      ] },
    // v4 复审 3：借修女的话起头——大家应的是修女的话，不是你派的活
    lnN: { bg: 'lane', tags: ['四问', '用'],
      text: '卖炭的老婆在胸口画了个十字。\n\n"修女都不走……"她说，"咱们就在门口放碗汤，又不进屋。"',
      next: 'lnF' },
    lnF: { bg: 'lane', tags: ['四问'],
      text: '没人吭声。过了一会儿，鞋匠的老婆说："我家今天有汤。"\n\n卖炭的老婆说她明天。井边那两个对看了一眼，说后天。\n\n她们散了。这几碗汤，是看在你的面上。',
      textVariants: [
        { when: ['visited', 'lnN'], text: '鞋匠的老婆跟着点头："我家今天有汤。"\n\n卖炭的老婆说她明天。井边那两个对看了一眼，说后天。\n\n她们散了。谁也没觉得是被谁派了活。' }
      ],
      next: 'pb0' },
    lnP: { bg: 'church', tags: ['四问'], speaker: '于格神父',
      text: '你去了圣婴堂。于格神父在门廊里坐着，眼睛熬红了。\n\n你说了桶匠家的事。他站起来，拿上圣油和披带。\n\n"走吧。"',
      next: 'pb0' },
    lnS: { bg: 'lane', tags: ['剧情'],
      text: '她们点点头，像是早等着这句话。\n\n各自回了屋。巷子里又只剩下关门的声音。',
      next: 'pb0' },
    lnW: { bg: 'lane', tags: ['四问'],
      text: '你还没开口，卖炭的老婆已经说了："各家顾各家吧。"\n\n别人也就点了头。她们在你门口又站了一会儿，散了。\n\n没人等你说话。',
      next: 'pb0' },

    // ═══ v3 补章：佩罗奈尔病床前（做完一样回到 pb0；已做过的用 visited 去掉）。只有面包（pbB）和照看（pbC）降签 B 门槛 ═══
    pb0: { bg: 'home', tags: ['四问', '用'], speaker: '佩罗奈尔',
      text: '你推开桶匠家的门。\n\n佩罗奈尔躺在床上，被子蹬到了脚底下。嘴唇干得起了皮。她睁开眼，认出是你。\n\n"让内呢？"',
      textVariants: [
        { when: ['any', ['visited', 'pbB'], ['visited', 'pbC'], ['visited', 'pbI'], ['visited', 'pbV'], ['visited', 'pbP']], text: '佩罗奈尔又闭上了眼。屋里很静，能听见她喘气。' },
        { when: ['visited', 'lnP'], text: '你领着于格神父推开桶匠家的门。\n\n佩罗奈尔躺在床上，被子蹬到了脚底下。神父在床边跪下，听她告解。你站到门外去，等屋里的声音停了才进来。\n\n她看着你："让内呢？"' }
      ],
      choices: [
        { icon: '🍞', label: '掰一块面包，泡软了喂她', tag: '粮 −1', when: ['not', ['visited', 'pbB']], lock: { when: ['lte', 'p1.food', 0], text: '柜子里一块面包也没有了' },
          effects: X.food(-1), goto: 'pbB' },
        { icon: '🪑', label: '坐下来，守她半天', when: ['not', ['visited', 'pbC']], effects: [['add', 'p1.contact', 1]], goto: 'pbC' },
        { icon: '🖼', label: '把那张小圣像放进她手里', tag: '用掉圣像 · 恐惧 −1', when: ['all', ['gte', 'p1.it_icon', 1], ['not', ['visited', 'pbI']]],
          effects: fx([['set', 'p1.it_icon', 0]], X.fear(-1)), goto: 'pbI' },
        { icon: '🏺', label: '把埃梅琳给的那罐醋给她', tag: '用掉醋 · 人情 +1', when: ['all', ['gte', 'p1.it_vinegar', 1], ['not', ['visited', 'pbV']]],
          effects: fx([['set', 'p1.it_vinegar', 0]], X.favor(1)), goto: 'pbV' },
        { icon: '⛪', label: '去请于格神父来', tag: '人情 −1', when: ['all', ['not', ['visited', 'pbP']], ['not', ['visited', 'lnP']]],
          lock: { when: ['lte', 'p1.favor', 0], text: '你在于格神父那儿说不上话' }, effects: X.favor(-1), goto: 'pbP' },
        { icon: '🚶', label: '带上门，走', goto: 'pbX' }
      ] },
    pbB: { bg: 'home', tags: ['四问', '用'],
      text: '你把面包掰碎，泡在一碗水里，泡软了，一小口一小口喂她。\n\n她咽得很慢。咽下去三口，摇摇头，不要了。\n\n"吃得下就好。"你说。',
      next: 'pb0' },
    pbC: { bg: 'home', tags: ['剧情', '用'],
      text: '你搬了个凳子，坐在床边。\n\n她渴了，你扶起她的头喂水。她出汗，你拧了布给她擦脸，擦脖子。她迷糊着说胡话，你就应着。\n\n日头从窗板这头挪到那头。',
      next: 'pb0' },
    pbI: { bg: 'home', tags: ['四问', '用'], speaker: '佩罗奈尔',
      text: '你把圣像塞进她手里。她摸了摸，凑到眼前看。\n\n"圣母。"她攥紧了，"吉约姆走的时候，手里什么也没有。"\n\n她把圣像贴在胸口上，没再说话。',
      next: 'pb0' },
    pbV: { bg: 'home', tags: ['四问', '用'], speaker: '佩罗奈尔',
      text: '你拔开布团，倒一点醋在手心，给她擦手腕。\n\n她闻见酸味，睁开眼。"埃梅琳的醋。"她说，"她跟你说过吧，坏空气怕这个。"\n\n"说过。"\n\n"那你也擦擦。别光给我。"',
      next: 'pb0' },
    pbP: { bg: 'home', tags: ['四问', '用'],
      text: '你去圣婴堂把于格神父请来了。\n\n他在床边跪下，听她告解。你站到门外去。屋里的声音很低，断断续续。\n\n神父出来的时候，佩罗奈尔已经睡着了。眉头松开了。',
      next: 'pb0' },
    // 12-18 复审必改：守了她半天（pbC 接触值 +1）可能让人在这里翻成病倒——当场重算身体，病倒就接病倒戏，照看选项照常出现
    // （引擎先应用 effects 再选文字，这里要的正是重算后的状态）
    pbX: { bg: 'lane', tags: ['剧情'], effects: X.body(),
      text: '你带上门，回了自己屋。',
      textVariants: [
        { when: 'p1.sick', text: '你带上门往回走。走到半路，腿一软，扶住了墙。\n\n身上一阵冷，一阵热。' }
      ],
      branch: [{ when: 'p1.sick', goto: 'd3sick1' }],
      next: 'd3well1' },
    d3sick1: { tags: ['剧情'],
      text: '你扶着墙回到屋里，躺下了。\n\n头很沉，身上烫，一会儿冷一会儿热。屋顶的椽子在眼前晃。\n\n你听见自己的牙在打战。',
      next: 'd3sick2' },
    // v3 补章第五节：谁来照看你。选了照看的一路 set p1.cared 1（fin0 的 X.body() 读它）；两个苏只够照看玛奥，不算照看你
    d3sick2: { tags: ['剧情', '用'],
      text: '玛奥站在床边，不敢碰你。你得给她安排个去处，也得想想，这几天谁来管你。',
      textVariants: [
        { when: ['visited', 'd3sickI'], text: '圣像靠在枕头边上。玛奥还站在床边，等你说话。' },
        { when: ['not', HERE], text: '屋里没有人。玛奥不在，这件事倒不用安排了。\n\n可这几天，谁来管你？' }
      ],
      choices: [
        { icon: '🏘', label: '托人去巷子里说一声，请邻居们轮流来照看', tag: '信任 −1', lock: { when: ['lte', 'p1.trust', 6], text: '巷子里的人还没跟你这么近' },
          effects: fx(X.trust(-1), [['set', 'p1.cared', 1]]), goto: 'd3sickN' },
        { icon: '🧺', label: '让巷尾织麻布那家帮着照看', when: 'p1.lent_back', because: '昨天那块面包，他们记着',
          effects: [['set', 'p1.cared', 1]], goto: 'd3sickL' },
        { icon: '🌿', label: '请埃梅琳来照看你', tag: '人情 −2', lock: { when: ['lte', 'p1.favor', 1], text: '你在埃梅琳那儿的人情不够' },
          effects: fx(X.favor(-2), [['set', 'p1.cared', 1]]), goto: 'd3sickM' },
        { icon: '🪙', label: '花五个苏，请鞋匠的老婆来照看', tag: '钱 −5', lock: { when: ['lte', 'p1.money', 4], text: '你手里不到五个苏' },
          effects: fx(X.money(-5), [['set', 'p1.cared', 1]]), goto: 'd3sickH' },
        { icon: '🪙', label: '拿两个苏，请埃梅琳把玛奥领去照看（只顾得上玛奥）', tag: '钱 −2', when: ['all', HERE, ['gte', 'p1.money', 2]], effects: X.money(-2), goto: 'd3sickA' },
        { icon: '🖼', label: '玛奥把那张小圣像放在你枕边', tag: '用掉圣像 · 恐惧 −1', when: ['all', HERE, ['gte', 'p1.it_icon', 1], ['not', ['visited', 'd3sickI']]],
          effects: fx([['set', 'p1.it_icon', 0]], X.fear(-1)), goto: 'd3sickI' },
        { icon: '🚪', label: '叫玛奥去埃梅琳那儿待着', when: HERE, goto: 'd3sickB' },
        { icon: '🛏', label: '闭上眼', when: ['not', HERE], goto: 'd3sickE' }
      ] },
    d3sickI: { bg: 'home', tags: ['四问', '用'], speaker: '玛奥',
      text: '玛奥从你的围裙兜里摸出那张小圣像，看了看，立在你枕头边上，正对着你的脸。\n\n"圣母看着你。"她说，"她看着，你就不会走。"',
      next: 'd3sick2' },
    d3sickN: { bg: 'home', tags: ['四问'],
      text: '鞋匠的老婆在门外应了一声。\n\n那天起，巷子里的女人轮着来。早上卖炭的老婆送一罐水，晌午鞋匠的老婆来喂你喝汤，夜里井边那两个换着坐在门口。{?p1.mahautHere:玛奥跟着她们，学着拧布给你擦脸。}\n\n谁也不多待，谁也没断过。',
      next: 'd3eve' },
    d3sickL: { bg: 'home', tags: ['四问'],
      text: '晌午，门外又是咚的一声。\n\n还是织麻布那家的大孩子，提来一罐井水。这回他没跑，进屋把水倒进碗里，端到你床边。\n\n那以后，他每天来两趟。早上一趟，傍晚一趟。{?p1.mahautHere:他走的时候，玛奥送他到门口。}',
      next: 'd3eve' },
    d3sickM: { bg: 'home', tags: ['四问', '用'], speaker: '埃梅琳',
      text: '埃梅琳来了，带着她的醋罐子和一锅草药汤。\n\n她在你床边铺了一张草垫，住下了。喂水，擦脸，夜里你一翻身她就醒。{?p1.mahautHere:玛奥睡在她脚边。}\n\n"圣徒保佑你。"她在你额头上画十字，"我在这儿。"',
      next: 'd3eve' },
    d3sickH: { bg: 'home', tags: ['剧情'],
      text: '鞋匠的老婆收下五个苏，揣进怀里。\n\n"我白天来，夜里也来。"她说。\n\n她说到做到。早上来烧水，晌午来喂你，夜里搬个凳子坐在床脚打盹。{?p1.mahautHere:玛奥的饭，她也顺手做了。}',
      next: 'd3eve' },
    d3sickA: { tags: ['四问'], speaker: '埃梅琳',
      text: '埃梅琳来了，在门口收下两个苏，牵起玛奥的手。\n\n"她白天在我那儿，夜里也睡我那儿。"她说，"你这边，我顾不过来。"\n\n她站在门口，朝你额头的方向画了个十字。\n\n"圣徒保佑你。"',
      next: 'd3eve' },
    d3sickB: { tags: ['剧情'],
      text: '你叫玛奥去埃梅琳那儿。她不肯，扒着床沿。你推她，推不动，就不推了。\n\n她在床脚蜷着，守了你一夜。',
      next: 'd3eve' },
    d3sickE: { tags: ['剧情'],
      text: '你躺着，听巷子里的动静。车轮声，关窗声，远处的钟。\n\n有人推门进来，是埃梅琳。她什么也没问，在你额头上画了个十字，把一碗水放在床头。\n\n"巷尾还有一家等着我。"她说完就走了。',
      next: 'd3eve' },
    d3well1: { tags: ['描写'],
      text: '傍晚，你去井边打水。\n\n井台上坐着两个女人，在说谁家又倒下了。见你来，往旁边让了让，接着说。',
      next: 'd3eve' },
    d3eve: { tags: ['描写'],
      text: '天黑下来。巷子里各家都早早关了门。',
      branch: [{ when: ['eq', 'p1.cornelis', 'escaped'], goto: 'd3icon' }],
      next: 'n3' },
    d3icon: { tags: ['剧情'],
      text: '临睡前，一个半大孩子在门外叫你，塞给你一样东西，转身就跑了。\n\n是一张小小的圣像。木板上画着圣母，颜色掉了大半，背面刻着一个歪歪扭扭的名字。\n\n没有留话。',
      next: 'n3' },

    // ═══ 第三夜：夜记"盼什么"；粮尽（6.1）═══
    n3: { tags: ['四问'],
      text: '夜里。\n\n这几天你见到的人，都在盼点什么。{?card.p1.q_hope_winter:面包铺老板盼着天冷，}{?card.p1.q_hope_home:科内利斯盼着回家，}玛奥盼着死了的人都能躺进圣地。\n\n你盼着明天早上，巷子里少过一辆车。',
      textVariants: [
        { when: 'p1.sick', text: '夜里，你烧得迷迷糊糊。\n\n这几天你见到的人，都在盼点什么。{?card.p1.q_hope_winter:面包铺老板盼着天冷，}{?card.p1.q_hope_home:科内利斯盼着回家，}玛奥盼着死了的人都能躺进圣地。\n\n你盼着明天早上，还能睁开眼。' }
      ],
      branch: [{ when: ['all', ['lte', 'p1.food', 0], HERE], goto: 'nfood' }],
      next: 'fin0' },
    nfood: { tags: ['剧情'],
      text: '柜子空了。\n\n玛奥没说饿。她把空碗推到一边，早早躺下了。',
      choices: [
        { icon: '🤲', label: '去鞋匠家讨一块面包', tag: '人情 −1', when: ['gte', 'p1.favor', 1], effects: X.favor(-1), goto: 'nfoodA' },
        { icon: '🌑', label: '没人可求了', effects: fx(X.fear(1), [['set', 'p1.hungry', true]]), goto: 'nfoodB' }
      ] },
    nfoodA: { tags: ['剧情'],
      text: '鞋匠的老婆开了一条门缝，看了你一眼，把半块面包从门缝里递出来。\n\n"就这些了。"\n\n门又关上了。',
      next: 'fin0' },
    nfoodB: { tags: ['剧情'],
      text: '你在玛奥身边躺下。\n\n半夜，她的肚子咕咕地叫。她翻了个身，背对着你，假装睡着了。',
      next: 'fin0' },

    // ═══ 后日谈（8.2 佩罗奈尔、货郎、你的结局在这里揭晓）═══
    fin0: { tags: ['剧情'], effects: fx(X.body(), PER(), X.finish()),
      text: '后来的事。',
      next: 'aft1' },
    aft1: { tags: ['剧情'],
      text: '佩罗奈尔挺过来了。',
      textVariants: [
        { when: ['all', 'p1.perAlive', J_HOME], text: '佩罗奈尔挺过来了。\n\n烧退的那天早上，她扶着墙走到你门口。头一句话是："他吃了没有？"\n\n她把让内抱回去的时候，让内冲她咧了咧嘴。' },
        { when: ['all', 'p1.perAlive', J('hospital')], text: '佩罗奈尔挺过来了。\n\n能下地的那天，她一个人走到西岱岛，在主宫医院门口等到天黑。让娜修女把让内抱出来，交到她手里。' },
        { when: ['all', 'p1.perAlive', J('parish')], text: '佩罗奈尔挺过来了。\n\n她去圣婴堂找于格神父。神父领她去了教区那户人家。让内胖了一点，被人家的大女儿抱在怀里。' },
        { when: J_HOME, text: '佩罗奈尔没有挺过来。\n\n她走的那天夜里，没人敲你的门。第二天，老若斯的车停在了桶匠家门口。\n\n让内留在了你家。' },
        { when: J('hospital'), text: '佩罗奈尔没有挺过来。\n\n第二天，老若斯的车停在了桶匠家门口。\n\n让内留在了主宫医院，跟着修女们长大。' },
        { when: J('parish'), text: '佩罗奈尔没有挺过来。\n\n第二天，老若斯的车停在了桶匠家门口。\n\n让内由教区里那户人家养大，跟着人家姓了好些年，长大后才改回桶匠这个姓。' }
      ],
      next: 'aft2' },
    aft2: { tags: ['剧情'],
      text: '巷尾的佛兰德货郎，后来去了哪儿，没人知道。那半间屋子空了很久。',
      textVariants: [
        { when: ['eq', 'p1.cornelis', 'saved'], text: '科内利斯第二天一早走了，往北，回根特。\n\n走之前，他在你门口放了一卷缎带。' },
        { when: ['eq', 'p1.cornelis', 'escaped'], text: '科内利斯后来到没到家，没人知道。\n\n那张圣像，你一直收着。' },
        { when: ['eq', 'p1.cornelis', 'driven'], text: '科内利斯被赶出巷子以后，再没人见过他。\n\n他的箱子在井边扔了好几天，后来不见了。' },
        { when: ['eq', 'p1.cornelis', 'ignored'], text: '那个佛兰德货郎，后来没人再提起。\n\n巷尾那半间屋子，过了冬天租给了一个修鞋的。' },
        // 12-18 复审建议 5：藏过地窖 / 自己连夜走了
        { when: ['eq', 'p1.cornelis', 'hid'], text: '科内利斯那天天没亮就走了，往北。\n\n后来你下地窖取水，在你刻的记号旁边，看见多了一道新刻痕。刻得很浅，像是用指甲划的。' },
        { when: ['eq', 'p1.cornelis', 'gone'], text: '科内利斯那天夜里就走了。三个苏够他在路上买几块面包。\n\n后来到没到家，没人知道。' }
      ],
      next: 'aft3' },
    aft3: { tags: ['剧情'],
      text: '你没有病倒。\n\n阿涅丝活过了那个秋天。',
      textVariants: [
        { when: 'p1.dead', text: '你烧了三天。\n\n第三天夜里，于格神父来了，坐在你床边。你记得他问你还有什么要说的，你记得自己说了玛奥的名字。\n\n后面的事，你不记得了。' },
        { when: 'p1.sick', text: '你在床上躺了九天。\n\n第十天早上，烧退了。你下地，腿软得站不住，扶着墙走到门口。巷子里的光，白得晃眼。\n\n阿涅丝活过了那个秋天。' }
      ],
      branch: [{ when: 'p1.dead', goto: 'endD1' }],
      next: 'endA' },

    // ═══ 收束页（8.4）：先分生死，再分档 ═══
    endA: { tags: ['剧情'],
      text: '冬天到了，巷子里的人慢慢又出门了。河边又蹲满了洗衣服的女人，捶衣棒又响起来。阿涅丝蹲在她惯常的位置上。{?p1.hospital:\n\n后来，一个叫韦内特的修士在编年史里写到了主宫医院的修女。你洗过的床单，就铺在她们照料过的那些床上。}',
      textVariants: [
        { when: ['eq', 'p1.tier', 'jiefang'], text: '那年冬天，巷子里的人提起阿涅丝，叫她"我们的洗衣妇"。{?p1.hospital:\n\n后来，一个叫韦内特的修士在编年史里写到了主宫医院的修女。你洗过的床单，就铺在她们照料过的那些床上。}' },
        { when: ['eq', 'p1.tier', 'pangguan'], text: '那三天你在哪儿，巷子里后来没人问起。{?p1.hospital:\n\n后来，一个叫韦内特的修士在编年史里写到了主宫医院的修女。你洗过的床单，就铺在她们照料过的那些床上。}' }
      ],
      next: 'endR' },
    endD1: { tags: ['四问'],
      text: '那天早上，玛奥站在门口，看着老若斯的车推出巷子。\n\n埃梅琳牵着她的手。\n\n"你娘埋在圣地。"埃梅琳说，"到了那天，她会起来的。"\n\n玛奥点头，点得很用力。',
      textVariants: [
        { when: ['not', HERE], text: '城外的庄园里，伊莎博把一封短信念给玛奥听。信是于格神父写的。\n\n"……你的母亲在圣婴堂边上安息了。她走之前，一直在照应街坊。她让你听伊莎博太太的话，等城里干净了再回来。"\n\n玛奥听完，没有哭。她问伊莎博，圣婴堂边上是不是圣地。' },
        { when: J_HOME, text: '那天早上，玛奥站在门口，看着老若斯的车推出巷子。\n\n埃梅琳一只手牵着她，另一只胳膊抱着让内。\n\n"你娘埋在圣地。"埃梅琳说，"到了那天，她会起来的。"\n\n玛奥点头，点得很用力。她把让内的小手攥在自己手里。' }
      ],
      next: 'endD2' },
    endD2: { tags: ['剧情'],
      text: '巷子里的人后来说起她，说她是个勤快人。',
      textVariants: [
        { when: ['eq', 'p1.tier', 'jiefang'], text: '巷子里的人后来说起她："那个洗衣妇，瘟疫那年是留下来的。"' },
        { when: ['eq', 'p1.tier', 'pangguan'], text: '巷子里的人后来很少说起她。' }
      ],
      next: 'endR' },

    // ═══ v3 补章：收束页回收（钱、圣像/蜡烛、借粮、借光、若斯、巷子来找你）。死在前、活在后；各挑两三样，不列清单 ═══
    endR: { bg: 'lane', tags: ['剧情'],
      text: '钱袋里还剩{=p1.money}个苏。{?p1.it_candle:没点的蜡烛收在柜子里。}{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}',
      textVariants: [
        { when: ['all', 'p1.dead', ['visited', 'lnF']], text: '她走后，巷子里各家往桶匠家门口送汤，又送了好些天，是她起的头。\n\n她的钱袋里还剩{=p1.money}个苏，埃梅琳替玛奥收着。' },
        { when: ['all', 'p1.dead', ['visited', 'd3sickI']], text: '枕边那张小圣像，玛奥一直揣在怀里。\n\n她的钱袋里还剩{=p1.money}个苏，埃梅琳替玛奥收着。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}' },
        { when: 'p1.dead', text: '她的钱袋里还剩{=p1.money}个苏，埃梅琳替玛奥收着。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}' },
        // 12-18 复审建议 8：佩罗奈尔没挺过来时，汤只送到她走的那天
        { when: ['all', ['visited', 'lnF'], ['not', 'p1.perAlive']], text: '巷子里各家往桶匠家门口送汤，一直送到她走的那天。头一碗是鞋匠家的。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'lnF'], text: '巷子里各家往桶匠家门口送汤，送了好些天。头一碗是鞋匠家的。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'pbI'], text: '那张小圣像，留在了桶匠家。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'd3sickI'], text: '枕边那张小圣像，玛奥后来替你收着，谁也不让碰。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'lnP'], text: '那天于格神父从桶匠家出来，在巷口站了一会儿才走。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'lig2'], text: '鞋匠家的老三，后来见了你就喊"蜡烛婶婶"。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'cartJ2'], text: '老若斯后来在巷口碰见你，摘了摘帽子。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' },
        { when: ['visited', 'lnS'], text: '桶匠家门口那几天，没人去敲过门。{?p1.lent_back:巷尾织麻布那家的大孩子，后来常在井边帮人提水。}\n\n那年冬天，你钱袋里还剩{=p1.money}个苏。' }
      ],
      next: 'paper' },

    // ═══ 纸上的时代（11.2：只放出处和转述，原文待核）═══
    paper: { tags: ['史实'], effects: [['card', 'p1.venette'], ['card', 'p1.h10']],
      text: '纸上的时代\n\n那几年，巴黎有一个加尔默罗会修士，叫让·德·韦内特。他把亲眼看见的事写进了编年史：主宫医院里死的人太多，每天有成车的尸体运往圣婴公墓；那些修女不怕死，留在病人身边，温柔、谦卑地照料他们。\n\n（这里是转述，原文待核。出处见记事。）\n\n〔记事里多了：纸上的时代；史实卡：韦内特〕',
      // 2026-12-18 片尾小动画：按地窖里刻的记号分三拍，各播各的片（片子登记在 p1_media.js）；三拍文字一样
      branch: [
        { when: ['eq', 'global.p1_mark', 'cross'], goto: 'theend_cross' },
        { when: ['eq', 'global.p1_mark', 'beater'], goto: 'theend_beater' }
      ],
      next: 'theend' },
    theend: { tags: ['剧情'], text: END_TEXT, end: true },
    theend_cross: { tags: ['剧情'], text: END_TEXT, end: true },
    theend_beater: { tags: ['剧情'], text: END_TEXT, end: true }
  });
})();
