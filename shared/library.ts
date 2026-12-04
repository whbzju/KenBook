import type { EbookItem } from './types.js';

export const LIBRARY_BOOKS: EbookItem[] = [
  {
    id: 'pod-shops-risk-models',
    docType: 'transcript',
    title: 'Risk Models, Pod Shops & Surviving Factor Crowding',
    subtitleZh:
      '多策略平台的风控护栏、拥挤交易如何把选股 Alpha 变成隐形因子风险，以及市场范式切换时的仓位生存术',
    series: 'Flirting with Models',
    authors: 'Corey & Richard',
    durationOrLength: '48 min',
    readingTime: '约 12 分钟',
    totalSeconds: 2880,
    videoUrl: 'https://www.youtube.com/watch?v=example-pod-shops',
    addedAt: '今天',
    tags: ['投资风控', '多策略平台', '仓位管理'],
    briefing: [
      '多策略平台（Pod Shop）能长期跑出高夏普，核心在于用「贝塔中性」与「特质风险占比」护栏剔除非故意暴露的宏观与风格敞口。',
      '当大量机构扎堆同一批多空配对时，历史协方差矩阵会失效——「拥挤」本身会在平仓潮里坍塌成一个隐形因子。',
      '面对不可预测的宏观范式切换（Regime Shift），模型本身救不了你；分数凯利与冗余弹药才是保住复利底线的关键。'
    ],
    chapters: [
      {
        id: 'ch-1',
        number: '01',
        timestamp: '20:48',
        seconds: 1248,
        title: 'Pod Shops & the Architecture of Risk Guardrails',
        gistZh: '为什么多策略平台要给基金经理套上风控护栏？哪几条约束最能真正提升长期业绩？',
        blocks: [
          {
            id: 't-1',
            speaker: 'COREY',
            role: 'host',
            timestamp: '20:48',
            seconds: 1248,
            paragraphs: [
              'We {{ann:alluded-to|alluded to}} earlier sort of the rise of the {{ann:pod-shop|pod shop}} or the multi-manager platform model over the last decade, and I think there are some interesting lessons {{ann:gleaned-from|to be gleaned from}} the design there for independently managed fundamental managers. One of the things we see in those platforms is they put a set of {{ann:guardrails|guardrails}} around their PMs — either things from {{ann:beta-neutrality|beta neutrality constraints}} to limits on {{ann:idio-variance|idiosyncratic share of variance}}. From your perspective, which of those constraints do you think does the most to improve a PM’s outcomes?'
            ],
            translationZh: [
              '我们刚才提到了过去十年多策略平台（Pod Shop）模式的崛起。我觉得他们的制度设计里，其实有很多值得独立基本面基金经理借鉴的地方。我们在这些平台上经常看到，总部会给基金经理套上一系列「风控护栏」，比如贝塔中性约束，或者限制个股特质方差占比。在你看来，这些约束里哪几条对提升基金经理业绩的帮助最大？'
            ]
          },
          {
            id: 't-2',
            speaker: 'RICHARD',
            role: 'guest',
            timestamp: '21:22',
            seconds: 1282,
            paragraphs: [
              'The biggest drag on {{ann:sharpe-ratio|Sharpe ratio}} from a factor standpoint is typically {{ann:beta-and-style|beta and unintentional style tilts}}. Most fundamental PMs are genuinely good at picking stocks within a sector they have covered for fifteen years. Where they get hurt is taking massive accidental bets on interest rates, oil, or momentum without realizing it.',
              '{{quote:q-risk-model|A risk model doesn’t tell you what to buy; it tells you what bets you’re accidentally making.}} Once you enforce a minimum {{ann:idio-variance|idiosyncratic share of variance}} — say seventy percent of your total risk must come from stock-specific ideas rather than macro or {{ann:factor-exposure|factor exposures}} — you force the PM to actually monetize their edge instead of riding a coin flip on the Fed.'
            ],
            translationZh: [
              '从因子角度看，对夏普比率拖累最大的，通常是市场贝塔敞口和无意间形成的风格偏离。大多数基本面基金经理在自己深耕了十几年的行业里，选股能力其实很扎实。他们真正吃大亏的地方，在于不知不觉中对利率、油价或动量押了巨额赌注。',
              '「风险模型不会告诉你该买什么，它告诉你的是你在不知不觉中押了什么注。」一旦你强制要求特质方差占比达到下限——比如总风险里至少 70% 必须来自个股本身的逻辑，而不是宏观或风格因子敞口——你就在逼着基金经理真正把自己的选股优势变现，而不是去赌美联储利率决议这枚硬币的正反面。'
            ]
          },
          {
            id: 't-3',
            speaker: 'COREY',
            role: 'host',
            timestamp: '22:45',
            seconds: 1365,
            paragraphs: [
              'Right, and I imagine the pushback you hear from long-only or traditional hedge fund folks is: if you hedge out all the {{ann:factor-exposure|factor exposures}}, aren’t you also {{ann:clipping-wings|clipping the wings}} of your best compounders? Sometimes a great business happens to sit inside a high-momentum, high-growth basket.'
            ],
            translationZh: [
              '没错，我猜你肯定听过纯多头或传统对冲基金经理的反驳：如果把所有风格因子敞口都对冲掉，你岂不是也剪掉了那些最优秀复利股的翅膀？有时候一家好公司恰好就落在高动量、高成长的篮子里。'
            ]
          }
        ]
      },
      {
        id: 'ch-2',
        number: '02',
        timestamp: '26:15',
        seconds: 1575,
        title: 'When Crowding Turns Alpha into Hidden Factor Risk',
        gistZh: '看似分散的个股逻辑，如何因为同行扎堆（Crowding）在平仓潮里演变成系统性暴跌？',
        blocks: [
          {
            id: 't-4',
            speaker: 'RICHARD',
            role: 'guest',
            timestamp: '26:15',
            seconds: 1575,
            paragraphs: [
              'That’s a completely fair critique, and it comes down to whether you are running levered {{ann:gross-exposure|gross exposure}} with tight {{ann:drawdown|drawdown}} limits. If you are unlevered and have ten-year capital, you can sit through a thirty percent style rotation. At a {{ann:pod-shop|pod shop}} running five-to-one gross, a style rotation wipes out your year in four days.',
              'Even more subtle is {{ann:crowding|crowding}}. You might think you have a high {{ann:idio-variance|idiosyncratic share of variance}} based on historical covariance matrices. Then suddenly twenty other pods own the exact same long and short pairs. When one large platform gets a margin call and starts to {{ann:unwind|unwind}}, all those “independent” stock ideas move in lockstep. We saw the blueprint for this back in {{ann:ltcm|Long-Term Capital Management}} in 1998, and we saw a modern echo in the quant quake of 2007.'
            ],
            translationZh: [
              '这个批评完全合理，本质上取决于你是不是在严格回撤限制下跑着高杠杆的总敞口。如果你没加杠杆、手里拿的是十年期长钱，你完全可以硬扛一次 30% 的风格轮动。但如果在五倍总杠杆的多策略平台里，一次风格切换四天就能把你全年的收益清零。',
              '更隐蔽的其实是「拥挤交易」。按历史协方差矩阵算下来，你可能以为自己的特质风险占比很高。结果突然之间，另外二十个团队手里拿着一模一样的多空配对。一旦某家大平台收到追加保证金通知开始集中平仓，所有这些看似「独立」的选股逻辑就会步调一致地暴跌。这套剧本我们早在 1998 年长期资本管理公司（LTCM）崩盘时就见过，2007 年的量化地震也是它的现代重演。'
            ]
          },
          {
            id: 't-5',
            speaker: 'COREY',
            role: 'host',
            timestamp: '28:40',
            seconds: 1720,
            paragraphs: [
              'So it almost {{ann:echo-risk-model|circles back to your earlier point}} about accidental bets. Even if your spreadsheet says you’re neutral to traditional factors, {{ann:crowding|crowding}} itself becomes a latent factor that only shows up when liquidity dries up.'
            ],
            translationZh: [
              '所以这几乎又绕回了你刚才那个观点——关于「不知不觉押下的赌注」。哪怕你的表格显示你对传统因子已经完全中性，拥挤本身也会变成一种潜伏因子，只在流动性枯竭的那一刻突然现身。'
            ]
          },
          {
            id: 't-6',
            speaker: 'RICHARD',
            role: 'guest',
            timestamp: '29:12',
            seconds: 1752,
            paragraphs: [
              'Exactly. {{quote:q-liquidity|Liquidity is a coward — it disappears the exact morning everybody needs it at once.}} That’s why modern front-office risk teams spend half their time tracking short-interest concentration and prime-brokerage positioning, not just classic Barra style factors. {{ann:note-crowding-limit|Think of it as measuring how narrow the exit door is relative to the crowd inside the theater.}}'
            ],
            translationZh: [
              '正是如此。「流动性是个胆小鬼——在所有人同时最需要它的那个早晨，它会准时消失。」这也是为什么现代前台风控团队要把一半精力花在追踪做空拥挤度和主经纪商仓位分布上，而不仅仅盯着经典的 Barra 风格因子。你可以把它理解成：去测量剧场里逃生门的宽度，和剧场里挤着多少人之间的比例。'
            ]
          }
        ]
      },
      {
        id: 'ch-3',
        number: '03',
        timestamp: '38:05',
        seconds: 2285,
        title: 'Position Sizing, Kelly & Surviving Regime Shifts',
        gistZh: '面对无法预测的宏观风格切换，如何用分数凯利与冗余仓位守住复利底线？',
        blocks: [
          {
            id: 't-7',
            speaker: 'COREY',
            role: 'host',
            timestamp: '38:05',
            seconds: 2285,
            paragraphs: [
              'Let’s bring this back to an individual investor or a smaller fund that doesn’t have fifty risk quants and prime-broker flow data. When a macro {{ann:regime-shift|regime shift}} hits — like moving from a decade of zero rates to five percent rates — how should they think about position sizing and {{ann:tail-risk|tail risk}}?'
            ],
            translationZh: [
              '我们把话题拉回到个人投资者或者规模较小的基金——他们手里可没有五十个风控量化和主经纪商的资金流数据。当宏观环境发生范式切换时——比如从十年的零利率跳到 5% 的利率——他们应该怎么思考仓位管理和尾部风险？'
            ]
          },
          {
            id: 't-8',
            speaker: 'RICHARD',
            role: 'guest',
            timestamp: '39:10',
            seconds: 2350,
            paragraphs: [
              'Look at {{ann:ed-thorp|Ed Thorp}} and the {{ann:kelly-criterion|Kelly criterion}}. Mathematically, full Kelly maximizes long-run compound growth, provided you know the true probabilities and payoffs. In real markets, your parameter estimates are always noisy, and during a {{ann:regime-shift|regime shift}} they aren’t just noisy — they are flat-out wrong. Overbetting past the Kelly peak doesn’t just add volatility; it actively destroys compound return.',
              'So almost every seasoned practitioner operates at fractional Kelly — quarter or half sizing — and keeps {{ann:dry-powder|dry powder}} or explicit {{ann:convexity|convexity}} on the side. As {{ann:howard-marks|Howard Marks}} likes to remind people in {{ann:most-important-thing|The Most Important Thing}}, you can’t predict the exact storm, but you can prepare the hull. {{ann:echo-risk-model-2|And again, the point of risk discipline isn’t predicting tomorrow’s winners — it’s refusing to let a single blind spot knock you out of the game.}}'
            ],
            translationZh: [
              '看看爱德华·索普和凯利公式吧。从数学上讲，满仓凯利能最大化长期复利增长——但前提是你确切知道真实的胜率和赔率。在真实市场里，你的参数估计永远带着噪音；而在宏观范式切换期，参数不只是有噪音，而是彻头彻尾错了。一旦下注超过凯利峰值，增加的就不只是波动率，而是会实打实地摧毁长期复利。',
              '所以几乎所有老练的实战派都只用分数凯利——四分之一或半凯利仓位——同时在手边保留弹药（现金）或者显性的凸性保护。就像霍华德·马克斯在《投资最重要的事》里反复提醒的那样，你无法精准预测暴风雨何时到来，但你可以提前加固船体。说到底，风控纪律的意义从来不是预测明天的赢家，而是绝不允许某一个盲区把你直接踢出牌局。'
            ]
          }
        ]
      }
    ],
    annotations: {
      'alluded-to': {
        id: 'alluded-to',
        conceptKey: 'alluded-to',
        type: 'vocab',
        term: 'alluded to',
        cn: '间接提到 / 顺带提及',
        l1: '语境中指「前面顺口提到过、但还没展开细讲」，比 mentioned 更委婉书面。',
        l2Context: '英文深度访谈里用来自然衔接到前文铺垫的高频动词短语。'
      },
      'pod-shop': {
        id: 'pod-shop',
        conceptKey: 'pod-shop',
        type: 'term',
        term: 'pod shop',
        cn: '多策略平台基金（俗称）',
        firstTurnId: 't-1',
        firstTime: '20:48',
        l1: '把资金拆给几十上百个独立小团队（Pod）并行运作的对冲基金平台，如 Millennium、Citadel、Point72。',
        l2Mechanism:
          '总部统一提供高杠杆与严苛风控；每个 PM 只管自己的一小块策略，一旦回撤触及红线（如 -5%）会被大幅砍仓甚至清退。',
        l2Context: '整期节目拿 Pod Shop 当参照系，拆解其风控纪律里哪些值得独立投资人借鉴。',
        l2Counter:
          '反方视角：极度厌恶短期回撤使 Pod Shop 天然排斥需要 3–5 年兑现的深度价值策略，也容易推高市场短期拥挤度。'
      },
      'gleaned-from': {
        id: 'gleaned-from',
        conceptKey: 'gleaned-from',
        type: 'vocab',
        term: 'to be gleaned from',
        cn: '从中汲取 / 提炼出',
        l1: '原意是「麦收后捡拾散落麦穗」，引申为「从他人经验或零散材料里提炼出有价值的启发」。'
      },
      guardrails: {
        id: 'guardrails',
        conceptKey: 'guardrails',
        type: 'vocab',
        term: 'guardrails',
        cn: '护栏 / 边界约束',
        l1: '金融与工程语境的高频隐喻：不是手把手教你怎么开车，而是立好防撞栏，防止你冲出悬崖。'
      },
      'beta-neutrality': {
        id: 'beta-neutrality',
        conceptKey: 'beta-neutrality',
        type: 'term',
        term: 'beta neutrality constraints',
        cn: '贝塔中性约束',
        firstTurnId: 't-1',
        firstTime: '20:48',
        l1: '要求组合整体对大盘涨跌的敏感度（Beta）接近 0——大盘暴涨暴跌时，组合收益尽量不受大盘方向左右。',
        l2Mechanism:
          '通过同时持有相近 Beta 暴露的多头与空头，把收益剥离成「多头跑赢空头的相对超额收益（Alpha）」。',
        l2Analogy: '就像比两艘赛艇谁划得快，必须把「顺流的河水流速（Beta）」扣掉，只比划桨本身的速度。'
      },
      'idio-variance': {
        id: 'idio-variance',
        conceptKey: 'idio-variance',
        type: 'term',
        term: 'idiosyncratic share of variance',
        cn: '特质方差占比（个股特有风险占比）',
        firstTurnId: 't-1',
        firstTime: '20:48',
        l1: '组合总波动中，由「个股自身基本面/事件」贡献的比例，而非大盘、行业或宏观风格因子解释的比例。',
        l2Mechanism:
          '总方差 = 因子方差 + 特质方差。平台常要求特质方差占比高于 65%–75%，逼迫经理把收益来源聚焦在真正有把握的个股 Alpha 上。',
        l2Counter:
          '失效边界：协方差矩阵依赖历史数据；一旦同行扎堆同一批个股，历史模型会严重高估你的特质风险占比。'
      },
      'sharpe-ratio': {
        id: 'sharpe-ratio',
        conceptKey: 'sharpe-ratio',
        type: 'term',
        term: 'Sharpe ratio',
        cn: '夏普比率',
        firstTurnId: 't-2',
        firstTime: '21:22',
        l1: '衡量「每承受一单位总波动，换来多少超额收益」的核心指标：（组合收益 - 无风险利率）÷ 波动率。',
        l2Mechanism:
          '夏普越高，收益曲线越平滑、允许叠加的杠杆倍数越高，这也是多策略平台痴迷高夏普的根本原因。',
        l2Counter:
          '经典局限：把向上暴涨和向下暴跌同等惩罚，且对尾部黑天鹅不敏感——高夏普有时只是「在压路机前捡硬币」。'
      },
      'beta-and-style': {
        id: 'beta-and-style',
        conceptKey: 'beta-and-style',
        type: 'term',
        term: 'beta and unintentional style tilts',
        cn: '贝塔与无意间形成的风格偏离',
        firstTurnId: 't-2',
        firstTime: '21:22',
        l1: '经理自以为在做纯个股选择，结果把持仓汇总一看，全堆在高估值成长、小盘或高动量等单一风格上。',
        l2Context: '比如选了 15 只看似独立的软件股，合起来其实是对「美债利率下行」下了一个巨额单边赌注。'
      },
      'factor-exposure': {
        id: 'factor-exposure',
        conceptKey: 'factor-exposure',
        type: 'term',
        term: 'factor exposures',
        cn: '因子敞口 / 因子暴露',
        firstTurnId: 't-2',
        firstTime: '21:22',
        l1: '组合对某一类系统性共同驱动力（如价值、成长、动量、市值、利率敏感度）的倾斜程度。',
        l2Mechanism: '敞口越大，当该风格风向逆转时，整个组合一起挨打的幅度就越大。'
      },
      'clipping-wings': {
        id: 'clipping-wings',
        conceptKey: 'clipping-wings',
        type: 'vocab',
        term: 'clipping the wings',
        cn: '剪掉翅膀 / 束缚上行空间',
        l1: '比喻为了控风险把原本最具爆发力的复利资产提前锁死，限制了它的长期收益上限。'
      },
      'gross-exposure': {
        id: 'gross-exposure',
        conceptKey: 'gross-exposure',
        type: 'term',
        term: 'gross exposure',
        cn: '总敞口（多头 + 空头绝对值）/ 净值',
        firstTurnId: 't-4',
        firstTime: '26:15',
        l1: '衡量真实杠杆规模的指标。1 亿净值做多 2.5 亿 + 做空 2.5 亿，净敞口为 0%，但总敞口高达 500%（5 倍）。',
        l2Mechanism: '高总敞口意味着只要多空两边同时反向偏离 2%，账面净值就会瞬间亏掉 10%。'
      },
      drawdown: {
        id: 'drawdown',
        conceptKey: 'drawdown',
        type: 'term',
        term: 'drawdown',
        cn: '回撤（从阶段峰值到谷底的跌幅）',
        firstTurnId: 't-4',
        firstTime: '26:15',
        l1: '资产净值从历史高点跌落到后续低点的最大亏损幅度，是机构考核生存红线的核心指标。',
        l2Mechanism: '亏损 50% 需要上涨 100% 才能回本，这种不对称性决定了回撤控制对长期复利的致命影响。'
      },
      crowding: {
        id: 'crowding',
        conceptKey: 'crowding',
        type: 'term',
        term: 'crowding',
        cn: '拥挤交易 / 交易扎堆',
        firstTurnId: 't-4',
        firstTime: '26:15',
        l1: '大量资金不约而同押注在完全相同的多空标的上；平时互相抬轿，危机时同时挤向同一扇窄门。',
        l2Context: '第 2 章的核心反转：拥挤会悄悄把原本看似独立的个股捆绑成一个「隐形因子」。'
      },
      unwind: {
        id: 'unwind',
        conceptKey: 'unwind',
        type: 'term',
        term: 'unwind',
        cn: '集中平仓 / 拆仓去杠杆',
        firstTurnId: 't-4',
        firstTime: '26:15',
        l1: '被迫快速解除既有仓位（卖多买空），常伴随流动性恶化与价格剧烈踩踏。'
      },
      ltcm: {
        id: 'ltcm',
        conceptKey: 'ltcm',
        type: 'entity',
        term: 'Long-Term Capital Management',
        cn: '长期资本管理公司（LTCM，1998 崩盘）',
        firstTurnId: 't-4',
        firstTime: '26:15',
        l1: '由诺奖经济学家与华尔街顶尖交易员创立的对冲基金，因极高杠杆与全球流动性踩踏，在 1998 年俄罗斯危机中几周内濒临破产。',
        l2Counter: '延伸阅读：Roger Lowenstein《赌金者（When Genius Failed）》。'
      },
      'echo-risk-model': {
        id: 'echo-risk-model',
        type: 'note',
        term: 'circles back to your earlier point',
        cn: '呼应前文核心金句',
        jumpTurnId: 't-2',
        jumpTime: '21:22',
        l1: '直接呼应 21:22 的核心命题：「风险模型告诉你你在不知不觉中押了什么注」——拥挤交易正是连传统模型都会漏掉的隐形赌注。',
        l2Context: '第 1 章讲用模型抓意外敞口，第 2 章立刻自我升级到「当模型本身也有盲区时怎么办」。'
      },
      'note-crowding-limit': {
        id: 'note-crowding-limit',
        type: 'note',
        term: 'how narrow the exit door is',
        cn: '领域延伸 · 流动性错配直觉',
        l1: '经典的「剧场火灾隐喻」：资产本身好不好是一回事，和你挤在同一间剧场里的杠杆邻居有多少、门有多窄，决定了危机时你能否活着走出。',
        l2Counter:
          '反方补充：对完全无杠杆、现金流充沛的长期个人投资者而言，机构踩踏造成的流动性错杀反而往往是罕见买点——前提是你自己不在被迫平仓的人群里。'
      },
      'regime-shift': {
        id: 'regime-shift',
        conceptKey: 'regime-shift',
        type: 'term',
        term: 'regime shift',
        cn: '市场范式切换 / 宏观体制剧变',
        firstTurnId: 't-7',
        firstTime: '38:05',
        l1: '支配资产定价的底层宏观规则发生结构性突变（如十年零利率跳到 5% 高利率），导致过去十年的统计规律突然失灵。',
        l2Mechanism: '历史相关性在范式切换期常会剧烈反转，比如 2022 年股债从负相关突然变成同跌。'
      },
      'tail-risk': {
        id: 'tail-risk',
        conceptKey: 'tail-risk',
        type: 'term',
        term: 'tail risk',
        cn: '尾部风险（极端小概率暴击）',
        firstTurnId: 't-7',
        firstTime: '38:05',
        l1: '收益分布最左侧极端区域的低概率事件——平时几年不遇，一旦发生损失远超正态分布模型的预测。'
      },
      'ed-thorp': {
        id: 'ed-thorp',
        conceptKey: 'ed-thorp',
        type: 'entity',
        term: 'Ed Thorp',
        cn: '爱德华·索普（量化投资之父）',
        firstTurnId: 't-8',
        firstTime: '39:10',
        l1: '数学教授出身的传奇投资者，先用算牌法打败拉斯维加斯二十一点，随后把凯利公式与期权定价引入华尔街。',
        l2Context: '他是最早将信息论中的凯利公式系统落地到真实仓位管理、并力推「分数凯利」的实战派。'
      },
      'kelly-criterion': {
        id: 'kelly-criterion',
        conceptKey: 'kelly-criterion',
        type: 'term',
        term: 'Kelly criterion',
        cn: '凯利公式（最优下注比例）',
        firstTurnId: 't-8',
        firstTime: '39:10',
        l1: '在已知胜率与赔率时，计算出能最大化长期几何复利增长率的最优单次下注比例。',
        l2Mechanism:
          '关键反直觉在于不对称惩罚：半凯利只损失约 25% 的长期增速，却把波动率砍半；一旦超配到 2 倍凯利，长期复利会直接归零甚至破产。',
        l2Counter: '实操边界：凯利假设各期独立且分布已知；面对未知的 Regime Shift，实战派常采用 1/4 凯利配合硬上限。'
      },
      'dry-powder': {
        id: 'dry-powder',
        conceptKey: 'dry-powder',
        type: 'term',
        term: 'dry powder',
        cn: '干火药 / 预备现金弹药',
        firstTurnId: 't-8',
        firstTime: '39:10',
        l1: '账上预留的现金或高流动性短债，在市场恐慌错杀时为你提供逆势接盘的主动权。'
      },
      convexity: {
        id: 'convexity',
        conceptKey: 'convexity',
        type: 'term',
        term: 'convexity',
        cn: '凸性（亏有限、赚无限的不对称结构）',
        firstTurnId: 't-8',
        firstTime: '39:10',
        l1: '收益曲线向上弯曲的结构特征——看错时损失有底，极端波动来临时赔率呈非线性放大。',
        l2Mechanism: '典型例子是买入虚值看跌期权做尾部保护，与平时赚小钱、出事亏光的「负凸性」正好相反。'
      },
      'howard-marks': {
        id: 'howard-marks',
        conceptKey: 'howard-marks',
        type: 'entity',
        term: 'Howard Marks',
        cn: '霍华德·马克斯（橡树资本联合创始人）',
        firstTurnId: 't-8',
        firstTime: '39:10',
        l1: '价值与困境债投资大师，以深度投资备忘录闻名，核心哲学是「你无法预测，但你可以做好准备」。'
      },
      'most-important-thing': {
        id: 'most-important-thing',
        conceptKey: 'most-important-thing',
        type: 'entity',
        term: 'The Most Important Thing',
        cn: '《投资最重要的事》',
        firstTurnId: 't-8',
        firstTime: '39:10',
        l1: '霍华德·马克斯代表作，系统阐述第二层思维、风险本质、市场周期与防御性投资。'
      },
      'echo-risk-model-2': {
        id: 'echo-risk-model-2',
        type: 'note',
        term: 'refusing to let a single blind spot knock you out',
        cn: '终章呼应 · 全篇母题收束',
        jumpTurnId: 't-2',
        jumpTime: '21:22',
        l1: '第三次收束核心母题：从因子护栏、拥挤踩踏到半凯利生存术，风控从来不是为了猜对，而是不被盲区踢出局。'
      }
    },
    quotes: [
      {
        id: 'q-risk-model',
        text: 'A risk model doesn’t tell you what to buy; it tells you what bets you’re accidentally making.',
        zh: '风险模型不会告诉你该买什么，它告诉你的是你在不知不觉中押了什么注。',
        speaker: 'Richard',
        motif: '核心母题 · 隐形赌注与生存边界',
        occurrences: [
          { turnId: 't-2', time: '21:22', label: '首次提出' },
          { turnId: 't-5', time: '28:40', label: '拥挤交易呼应' },
          { turnId: 't-8', time: '39:10', label: '仓位生存收束' }
        ]
      },
      {
        id: 'q-liquidity',
        text: 'Liquidity is a coward — it disappears the exact morning everybody needs it at once.',
        zh: '流动性是个胆小鬼——在所有人同时最需要它的那个早晨，它会准时消失。',
        speaker: 'Richard',
        motif: '流动性与拥挤踩踏',
        occurrences: [
          { turnId: 't-6', time: '29:12', label: '原声金句' },
          { turnId: 't-4', time: '26:15', label: 'LTCM 铺垫' }
        ]
      }
    ],
    extensions: [
      {
        annId: 'ltcm',
        kind: '历史案例',
        title: 'LTCM 1998 & 2007 Quant Quake',
        turnId: 't-4',
        time: '26:15',
        summary: '高杠杆与仓位雷同导致历史协方差彻底失效的教科书级崩盘样本。'
      },
      {
        annId: 'ed-thorp',
        kind: '关键人物',
        title: 'Ed Thorp（爱德华·索普）',
        turnId: 't-8',
        time: '39:10',
        summary: '量化投资先驱，把凯利公式系统引入真实仓位管理的代表人物。'
      },
      {
        annId: 'howard-marks',
        kind: '关键人物',
        title: 'Howard Marks（霍华德·马克斯）',
        turnId: 't-8',
        time: '39:10',
        summary: '橡树资本联合创始人，强调周期、风险认知与「无法预测但可以准备」。'
      },
      {
        annId: 'most-important-thing',
        kind: '提及书目',
        title: 'The Most Important Thing《投资最重要的事》',
        turnId: 't-8',
        time: '39:10',
        summary: '系统讲解第二层思维、风险本质与防御性投资的经典著作。'
      }
    ]
  },

  /* =====================================================================
     Book 2: Second YouTube Transcript (Shares overlapping terms to prove
     cross-book personal vocabulary mastery!)
     ===================================================================== */
  {
    id: 'capital-allocators-moats',
    docType: 'transcript',
    title: 'Why Great Businesses Still Make Bad Investments',
    subtitleZh: '好公司为什么常常是坏投资？拆解基础比率、ROIC 均值回归、估值倍数压缩与预期差',
    series: 'Capital Allocators',
    authors: 'Ted & Michael',
    durationOrLength: '62 min',
    readingTime: '约 8 分钟',
    totalSeconds: 3720,
    videoUrl: 'https://www.youtube.com/watch?v=example-capital-allocators',
    addedAt: '昨天',
    tags: ['基本面估值', '预期差', '均值回归'],
    briefing: [
      '决定股票收益的不是公司有多优秀，而是它的未来表现能否超越当前股价已经隐含的市场预期（Expectations）。',
      '高资本回报率（ROIC）天然吸引竞争者入场，历史上极少有企业能躲过长期的均值回归（Mean Reversion）。',
      '在利率上行的宏观范式切换期，即便好公司利润持续增长，估值倍数压缩仍可能带来漫长回撤。'
    ],
    chapters: [
      {
        id: 'ca-1',
        number: '01',
        timestamp: '11:05',
        seconds: 665,
        title: 'Expectations Investing & the Base Rate Problem',
        gistZh: '股价里已经写满了市场预期——看懂「基础比率」比讲一个动人的公司故事更重要',
        blocks: [
          {
            id: 'ca-t1',
            speaker: 'TED',
            role: 'host',
            timestamp: '11:05',
            seconds: 665,
            paragraphs: [
              'Michael, you’ve spent thirty years teaching analysts to separate the quality of a business from the quality of a stock. Why do smart investors still get {{ann:blindsided|blindsided}} buying wonderful companies with high {{ann:roic|ROIC}} and wide {{ann:moat|moats}}?'
            ],
            translationZh: [
              '迈克尔，你花了三十年教分析师把「好生意」和「好股票」区分开来。为什么聪明投资者买那些高资本回报率、深护城河的优秀公司时，依然常常猝不及防地亏钱？'
            ]
          },
          {
            id: 'ca-t2',
            speaker: 'MICHAEL',
            role: 'guest',
            timestamp: '11:34',
            seconds: 694,
            paragraphs: [
              'Because {{quote:q-expectations|the stock price already reflects a consensus story about the future; you only get paid when reality revises those expectations upward.}} Most analysts start with the inside view — management’s deck, a brilliant product — and completely ignore {{ann:base-rates|base rates}}.',
              'If you look at fifty years of corporate data, {{ann:mean-reversion|mean reversion}} is one of the strongest forces in capitalism. High {{ann:roic|ROIC}} acts like a magnet for capital and competition. When you pay forty times earnings assuming twenty percent growth for a decade, any minor slowdown triggers brutal {{ann:multiple-compression|multiple compression}} and a multi-year {{ann:drawdown|drawdown}}.'
            ],
            translationZh: [
              '因为「股价里早已写进了市场对未来的共识故事；只有当现实把这些预期往上修正时，你才能赚到钱。」大多数分析师习惯从「内部视角」出发——看管理层 PPT、看惊艳的产品——却完全忽略了历史基础比率。',
              '翻看过去五十年的企业数据，「均值回归」是资本主义里最强大的地心引力之一。高资本回报率就像磁铁一样吸引新资本和竞争对手涌入。当你按 40 倍市盈率买入、假设它能连续十年增长 20% 时，哪怕增速稍微放缓一点，都会触发剧烈的估值倍数压缩和长达数年的回撤。'
            ]
          }
        ]
      },
      {
        id: 'ca-2',
        number: '02',
        timestamp: '24:18',
        seconds: 1458,
        title: 'Valuation Multiples in a Regime Shift',
        gistZh: '当宏观环境发生范式切换，单靠看历史夏普比率和过去十年赢家为什么会失效？',
        blocks: [
          {
            id: 'ca-t3',
            speaker: 'MICHAEL',
            role: 'guest',
            timestamp: '24:18',
            seconds: 1458,
            paragraphs: [
              'During a macro {{ann:regime-shift|regime shift}}, investors who only stare at trailing {{ann:sharpe-ratio|Sharpe ratio}} end up extrapolating the previous decade right at the turning point. What you really want is {{ann:convexity|convexity}} in your expectations — situations where the market has priced in modest growth, yet the business possesses a long {{ann:reinvestment-runway|reinvestment runway}}.'
            ],
            translationZh: [
              '在宏观范式切换期间，那些只盯着过去滚动夏普比率的投资者，往往正好在拐点处把上一个十年的规律线性外推。你真正想要的是预期上的「凸性」——市场只按温和增长给它定价，但这家公司实际上拥有极长的再投资跑道。'
            ]
          }
        ]
      }
    ],
    annotations: {
      blindsided: {
        id: 'blindsided',
        conceptKey: 'blindsided',
        type: 'vocab',
        term: 'blindsided',
        cn: '措手不及 / 被盲区偷袭',
        l1: '源自橄榄球从视觉死角被撞翻的动作，引申为「从完全没防备的方向挨了重击」。'
      },
      roic: {
        id: 'roic',
        conceptKey: 'roic',
        type: 'term',
        term: 'ROIC',
        cn: '投入资本回报率（Return on Invested Capital）',
        firstTurnId: 'ca-t1',
        firstTime: '11:05',
        l1: '衡量企业每投入 1 元经营资本（股权 + 有息负债）一年能赚回多少税后营业利润，是判断生意质量最核心的标尺。',
        l2Mechanism: '只有当 ROIC 持续高于资本成本（WACC）时，企业的营收增长才是在真正创造价值，否则只是「烧钱换规模」。'
      },
      moat: {
        id: 'moat',
        conceptKey: 'moat',
        type: 'term',
        term: 'moats',
        cn: '经济护城河',
        firstTurnId: 'ca-t1',
        firstTime: '11:05',
        l1: '巴菲特推广的核心概念：企业抵御竞争对手侵蚀其高利润率的结构性壁垒（如网络效应、转换成本、规模优势）。'
      },
      'base-rates': {
        id: 'base-rates',
        conceptKey: 'base-rates',
        type: 'term',
        term: 'base rates',
        cn: '基础比率 / 外部视角统计先验',
        firstTurnId: 'ca-t2',
        firstTime: '11:34',
        l1: '在分析某家具体公司之前，先查一查「历史上所有处境相似的公司，到底有多少比例做到过类似目标」。',
        l2Context: '迈克尔·莫布森（Michael Mauboussin）标志性方法论：用外部统计先验去校准管理层过于乐观的内部故事。'
      },
      'mean-reversion': {
        id: 'mean-reversion',
        conceptKey: 'mean-reversion',
        type: 'term',
        term: 'mean reversion',
        cn: '均值回归',
        firstTurnId: 'ca-t2',
        firstTime: '11:34',
        l1: '极端偏高或偏低的盈利能力与估值，随时间推移会向行业或市场长期平均水平靠拢的统计规律。'
      },
      'multiple-compression': {
        id: 'multiple-compression',
        conceptKey: 'multiple-compression',
        type: 'term',
        term: 'multiple compression',
        cn: '估值倍数压缩（杀估值）',
        firstTurnId: 'ca-t2',
        firstTime: '11:34',
        l1: '即便公司盈利仍在增长，但市场愿意给的市盈率（如从 40x 跌到 20x）腰斩，导致股价大幅下跌的现象。'
      },
      'reinvestment-runway': {
        id: 'reinvestment-runway',
        conceptKey: 'reinvestment-runway',
        type: 'term',
        term: 'reinvestment runway',
        cn: '再投资跑道',
        firstTurnId: 'ca-t3',
        firstTime: '24:18',
        l1: '企业能把每年赚到的利润，继续以高回报率投回自身业务扩张的空间和持续年限。',
        l2Mechanism: '高 ROIC 如果没有再投资跑道（只能分红），只是「现金奶牛」；两者兼具才是真正的「长期复利机器」。'
      },
      /* Shared concepts with Book 1 — mastering in Book 1 silences here automatically! */
      drawdown: {
        id: 'drawdown',
        conceptKey: 'drawdown',
        type: 'term',
        term: 'drawdown',
        cn: '回撤（跨书共享词汇）',
        firstTurnId: 'ca-t2',
        firstTime: '11:34',
        l1: '资产净值从历史峰值跌落到谷底的最大亏损幅度。如果在前一期播客已点「已掌握」，此处会自动静音。'
      },
      'regime-shift': {
        id: 'regime-shift',
        conceptKey: 'regime-shift',
        type: 'term',
        term: 'regime shift',
        cn: '市场范式切换（跨书共享词汇）',
        firstTurnId: 'ca-t3',
        firstTime: '24:18',
        l1: '底层宏观定价规则发生结构性突变，导致过去十年的估值或统计规律失灵。'
      },
      'sharpe-ratio': {
        id: 'sharpe-ratio',
        conceptKey: 'sharpe-ratio',
        type: 'term',
        term: 'Sharpe ratio',
        cn: '夏普比率（跨书共享词汇）',
        firstTurnId: 'ca-t3',
        firstTime: '24:18',
        l1: '衡量每承受一单位波动换来多少超额收益的风险调整后收益指标。'
      },
      convexity: {
        id: 'convexity',
        conceptKey: 'convexity',
        type: 'term',
        term: 'convexity',
        cn: '凸性（跨书共享词汇）',
        firstTurnId: 'ca-t3',
        firstTime: '24:18',
        l1: '向上不对称的收益结构——向下空间被悲观预期封死，向上空间随业务超预期非线性打开。'
      }
    },
    quotes: [
      {
        id: 'q-expectations',
        text: 'The stock price already reflects a consensus story about the future; you only get paid when reality revises those expectations upward.',
        zh: '股价里早已写进了市场对未来的共识故事；只有当现实把这些预期往上修正时，你才能赚到钱。',
        speaker: 'Michael',
        motif: '预期差 investing',
        occurrences: [{ turnId: 'ca-t2', time: '11:34', label: '核心命题' }]
      }
    ],
    extensions: []
  },

  /* =====================================================================
     Book 3: V2 Preview — English Popular Science Book Mode (Pure Book Layout)
     ===================================================================== */
  {
    id: 'against-the-gods-ch1',
    docType: 'book',
    title: 'Against the Gods: The Remarkable Story of Risk',
    subtitleZh: 'V2 书卷版式预览 · 英文科普经典节选：人类如何从听天由命走向用概率驯服风险',
    series: '英文科普原著 · 预览',
    authors: 'Peter L. Bernstein',
    durationOrLength: 'Chapter 1 Excerpt',
    readingTime: '约 5 分钟',
    addedAt: '3 天前',
    tags: ['V2 书籍预览', '概率与风险史', '英文原著'],
    briefing: [
      '现代社会与古代世界最根本的分界线，不是蒸汽机，而是人类开始掌握「定量度量风险」的能力。',
      '从文艺复兴的赌桌概率论出发，这套思维一步步催生了保险、现代金融市场与风险管理。'
    ],
    chapters: [
      {
        id: 'atg-1',
        number: 'CHAPTER I',
        title: 'The Boundary Between Modern Times and the Past',
        gistZh: '为什么说「驯服风险」是区分现代世界与古代世界的真正分界线？',
        blocks: [
          {
            id: 'atg-b1',
            paragraphs: [
              'The revolutionary idea that defines the boundary between modern times and the past is the mastery of risk: the notion that the future is more than a {{ann:whim-of-gods|whim of the gods}} and that men and women are not passive before nature. Until human beings discovered a way across that boundary, the future was a mirror of the past or the murky domain of {{ann:oracles|oracles}} and soothsayers who held a monopoly over knowledge of anticipated events.',
              '{{quote:q-risk-derived|The word “risk” derives from the early Italian risicare, which means “to dare.”}} In this sense, risk is a choice rather than a fate. The actions we dare to take, which depend on how free we are to make choices, are what the story of risk is all about.'
            ],
            translationZh: [
              '界定现代与过往的革命性观念，是对风险的掌控：即未来不再只是神明一时兴起的恩赐或惩罚，人类在大自然面前也不再只能被动承受。在人类找到跨越这条边界的方法之前，未来要么只是过去的镜像，要么是神谕与占卜师垄断的幽暗领地。',
              '「风险（risk）一词源自早期意大利语 risicare，意为『敢于冒险』。」从这个意义上讲，风险是一种选择，而非宿命。我们敢于采取什么行动、以及我们拥有多少选择的自由，正是整部风险史真正讲述的故事。'
            ]
          },
          {
            id: 'atg-b2',
            paragraphs: [
              'This mastery began in the {{ann:renaissance|Renaissance}}, when thinkers first asked how to divide the stakes in an unfinished game of chance. Out of that seemingly frivolous puzzle emerged {{ann:probability-theory|probability theory}}, {{ann:expected-value|expected value}}, and eventually the modern tools of insurance, capital allocation, and {{ann:portfolio-theory|portfolio diversification}}.'
            ],
            translationZh: [
              '这种掌控始于文艺复兴时期，当时思想家们第一次试图解决「如何分配一场未完成赌局的赌注」。正是从这个看似微不足道的谜题出发，诞生了概率论、期望值，并最终演化出保险、资本配置与现代投资组合分散化等一整套工具。'
            ]
          }
        ]
      }
    ],
    annotations: {
      'whim-of-gods': {
        id: 'whim-of-gods',
        conceptKey: 'whim-of-gods',
        type: 'vocab',
        term: 'whim of the gods',
        cn: '神明的一时兴起 / 天意无常',
        l1: 'whim 指毫无规律的念头或反复无常的兴致，此处形容古代人把未知的灾祸与丰收归结于不可测的天意。'
      },
      oracles: {
        id: 'oracles',
        conceptKey: 'oracles',
        type: 'vocab',
        term: 'oracles',
        cn: '神谕 / 祭司预言',
        l1: '古希腊等文明中代神传话的预言者或神谕（如德尔斐神谕）。'
      },
      renaissance: {
        id: 'renaissance',
        conceptKey: 'renaissance',
        type: 'entity',
        term: 'Renaissance',
        cn: '文艺复兴（14–17 世纪）',
        l1: '帕斯卡与费马在 1654 年围绕「点数分配问题」的通信，标志着现代概率论正式诞生。'
      },
      'probability-theory': {
        id: 'probability-theory',
        conceptKey: 'probability-theory',
        type: 'term',
        term: 'probability theory',
        cn: '概率论',
        l1: '用数学方法定量刻画不确定事件发生可能性的理论基石。'
      },
      'expected-value': {
        id: 'expected-value',
        conceptKey: 'expected-value',
        type: 'term',
        term: 'expected value',
        cn: '期望值（EV）',
        l1: '所有可能结果的「发生概率 × 对应收益」加权之和，是理性决策与定价的核心标尺。',
        l2Counter: '注意局限：单次面临破产风险时（非遍历场景），单看算术期望值会误导决策——这正是凯利公式要解决的问题。'
      },
      'portfolio-theory': {
        id: 'portfolio-theory',
        conceptKey: 'portfolio-theory',
        type: 'term',
        term: 'portfolio diversification',
        cn: '投资组合分散化',
        l1: '把资金配置到相关性较低的多种资产上，在不牺牲同等预期收益的前提下显著降低组合波动。'
      }
    },
    quotes: [
      {
        id: 'q-risk-derived',
        text: 'The word “risk” derives from the early Italian risicare, which means “to dare.”',
        zh: '风险（risk）一词源自早期意大利语 risicare，意为「敢于冒险」。',
        motif: '风险是选择，而非宿命',
        occurrences: [{ turnId: 'atg-b1', label: '开篇定义' }]
      }
    ],
    extensions: []
  }
];
