import type { LocalizedPageContent } from "./types.ts";

export const JA_CONTENT: LocalizedPageContent = {
  code: "ja",
  nativeName: "日本語",
  englishName: "Japanese",
  ogLocale: "ja_JP",
  homeLabel: "ホーム",
  breadcrumbName: "日本語 AI 音声アシスタント",

  heroStatusRight: "Windows 10 · 11 · 無料",
  heroBadgeText: "アプリ指定の音楽再生、偽リンク検知、ペットによるガイドツアー",
  heroTitleStart: "デスクトップが、",
  heroTitleAccent: "生きている。",
  heroIntro:
    "KALKI は Windows デスクトップで暮らす AI アシスタントです。キーを押しながら話しかけるだけ。画面上部のノッチには音楽・タイマー・クイック設定が並び、タスクバーのそばではペットが寄り添います。",
  ctaDownload: "Windows版をダウンロード",
  ctaWatchReel: "動きを見る",
  heroSubnote: "無料 · Windows 10 / 11 · APIキー不要",
  scrollLabel: "スクロール",
  storePrefix: "入手先",
  storeComingSoon: "Microsoft Store で近日公開",
  stageAriaLabel: "Windows デスクトップ上の KALKI：画面上部のノッチ、ライブ背景シーン、デスクトップペット Bolt",
  notchPill: { nowPlaying: "再生中", listening: "聞き取り中…", timer: "パスタタイマー" },

  marqueeWords: ["ホールド通話", "画面ノッチ", "ライブシーン", "デスクトップペット", "プランナー", "Shield保護"],

  reelEyebrow: "ショーリール",
  reelTitleStart: "実機アプリ。 ",
  reelTitleAccent: "モックアップなし。",
  reelIntro: "実際のアプリから録画した30秒：音声操作、ノッチ、12種類のシーン、そして全ペットが登場します。",
  reelCopy: {
    label: "実機アプリから録画 · モックアップなし",
    play: "リールを再生",
    pause: "一時停止",
    ariaVideo: "KALKI ショーリール：音声、ノッチ、ライブシーン、デスクトップペット",
    ariaPlay: "ショーリールを再生",
    ariaPause: "ショーリールを一時停止",
  },

  facts: [
    { n: 12, label: "ライブシーン", note: "Campfire Night から Deep Space まで。Campfire は無料です。" },
    { n: 6, label: "デスクトップペット", note: "Bolt に加え、猫・犬・キツネ・ウサギ・パンダ。みんな踊ります。" },
    { n: 15, label: "カラーパレット", note: "ノッチとメイン画面が選んだ配色に連動します。" },
    { n: 12, label: "ノッチタイル", note: "音楽、集中タイマー、次の予定、クリップボード、PC状態など。" },
  ],

  newEyebrow: "2.4.1 の新機能",
  newTitleStart: "より賢く、",
  newTitleAccent: "安全",
  newTitleEnd: "で、親しみやすく。",
  newIntro: "アップデートの要点を4つで紹介。詳細は変更履歴をご覧ください。",
  newBadgePrefix: "新機能",
  newItems: [
    { title: "指定したアプリで再生", text: "「Spotify でローファイ流して」「YouTube で」「Apple Music で」：指定アプリをそのまま開きます。" },
    { title: "偽装リンクを事前にブロック", text: "クリック前に偽ブランド名、正体不明の短縮 URL、作成直後の不審ドメインを見抜きます。" },
    { title: "ペットと一緒にアプリ案内", text: "初めて使う方も安心。ペットが声で各画面を案内します。設定からいつでも再生可能です。" },
    { title: "分かりやすいアップデート", text: "変更点の表示、ダウンロード進捗、準備完了時の通知がシンプルで迷いません。" },
  ],
  newLinkChangelog: "すべての変更履歴",
  newLinkProofs: "2.4.1 Shield と音楽プレビューを試す",

  voiceEyebrow: "音声コントロール",
  voiceTitleStart: "押して。 ",
  voiceTitleAccent: "話して。",
  voiceTitleEnd: " 離すだけ。",
  voiceIntro:
    "任意のキーやマウスボタンをトークキーに設定できます。「音量を40にして」「Spotify を開いて」「10分タイマー」などはオフラインで動作。質問は KALKI Cloud が日本語や英語など9言語の自然な音声で答えます。",
  voiceBullets: [
    "「Spotify・YouTube・Apple Music で流して」で該当アプリを直接起動",
    "音量・明るさ・メディア・アプリ・タイマー・電源をオフラインで即制御",
    "APIキー不要で9言語のネイティブニューラル音声に対応",
  ],
  voiceLinkGlobal: "対応言語と音声の一覧",
  voiceLinkHindi: "ヒンディー語・ヒングリッシュコマンド",
  voiceHoldToTalk: "押しながら話す",
  voiceDemoLines: [
    ["「Spotify を開いて」", "Spotify を開きます。"],
    ["「音量を40にして」", "音量を40に設定しました。"],
    ["「10分のタイマーをかけて」", "10分のタイマーを開始しました。"],
  ],

  notchEyebrow: "ノッチ",
  notchTitleStart: "すべてが ",
  notchTitleAccent: "ホバーひとつ",
  notchTitleEnd: " で完結。",
  notchIntro:
    "画面上部の小さなピルにカーソルを合わせるだけで、音楽やタイマー、よく使う操作パネルが開きます。テーマやシーンに溶け込み、全画面再生中は自動で隠れます。配色を試してみてください：",
  notchDemo: {
    nowPlaying: "再生中",
    songTitle: "お好きなプレイヤーの楽曲",
    lyricsHint: "♪ 同期歌詞がここに表示",
    timer: "タイマー",
    timerLabel: "パスタ",
    holdToTalk: "押しながら話す",
    volume: "音量",
    brightness: "明るさ",
    focus: "集中",
    groupLabel: "ノッチの配色を変えるパレットまたはシーンを選択",
    lookNames: {
      ember: "エンバーナイト",
      rose: "ローズクォーツ",
      pookie: "プーキーピンク",
      rain: "ミッドナイトレイン",
      aurora: "オーロラ",
    },
  },
  notchLink: "Windows ノッチの仕組みを見る",

  dayEyebrow: "KALKI との一日",
  dayTitleStart: "作業は増やさない。 ",
  dayTitleAccent: "手間を減らす。",
  dayIntro: "普段の一日の7つの場面と、それぞれで KALKI が手伝うこと。",
  moments: [
    { time: "8:00", problem: "少し寝坊。今日の予定は何だっけ？", say: "今日の予定を教えて。", win: "1日の予定をひと目で確認", scene: "golden" },
    { time: "9:30", problem: "試験まであと2日。通知が止まらない。", say: "25分の集中モード。", win: "集中モードオン、上部にタイマー", scene: "blizzard" },
    { time: "11:00", problem: "覚えることが多すぎて頭がいっぱい。", say: "佐藤さんに電話するリマインダー。", win: "一言でタスクと通知を登録", scene: "sakura" },
    { time: "13:30", problem: "怪しいリンクが送られてきた。", say: "このリンクは安全？", win: "開く前に安全性を診断", scene: "matrix" },
    { time: "16:00", problem: "外出前。両手がふさがっている。", say: "今日の天気は？", win: "入力なしで音声が回答", scene: "rain" },
    { time: "19:00", problem: "長い一日。少しリラックスしたい。", say: "Spotify で落ち着いた曲を流して。", win: "ノッチで再生、ペットがダンス", scene: "synthwave", pet: "fox" },
    { time: "23:30", problem: "ようやく一日の終わり。", say: "PC をロックして。", win: "ロック完了。ペットもおやすみ。", scene: "space", pet: "cat" },
  ],

  scenesEyebrow: "ライブシーン",
  scenesTitleStart: "デスクトップが ",
  scenesTitleAccent: "ひとつの景色に。",
  scenesIntro:
    "手描きの12種類のシーンが KALKI ウィンドウの背景で静かに動きます。Campfire Night は全員無料。Pro では5種類、Ultra では全12種類が使えます。カーソルを合わせて動きをご覧ください。",
  sceneCards: {
    campfire: { name: "Campfire Night", blurb: "ピクセルアートの夜空、満月と揺らめく焚き火。" },
    pookie: { name: "Pookie Pink", blurb: "パステルピンクの空、流れる雲ときらめき。" },
    rain: { name: "Midnight Rain", blurb: "静かに降る雨と夜光に映える街並み。" },
    synthwave: { name: "Neon Drive", blurb: "果てしないネオングリッドに沈むレトロな太陽。" },
    aurora: { name: "Northern Lights", blurb: "雪山の上に揺らぐオーロラの帯。" },
    sakura: { name: "Sakura Dusk", blurb: "桜色の夕暮れ、静かな山と舞い落ちる花びら。" },
  },
  scenesMorePrefix: "他にも6種類のシーン：",
  scenesMoreNames: "Amber Horizon, Deep Space, Bioluminescent Sea, Cyber Matrix, Obsidian Forge, Frost Cabin.",
  scenesLink: "すべてのシーンとパレットを見る",

  petsEyebrow: "デスクトップペット",
  petsTitleStart: "仲間たちを ",
  petsTitleAccent: "紹介。",
  petsIntro:
    "Bolt はタスクバーを歩き、音楽のビートに合わせて踊り、離席中は居眠りして、ノッチにも収まります。パーカーやゴーグル、時計、スニーカーで着せ替え可能。Pro で猫と犬、Ultra でキツネ・ウサギ・パンダが加わります。",
  petNames: { bolt: "Bolt", cat: "ネコ", dog: "イヌ", fox: "キツネ", bunny: "ウサギ", panda: "パンダ" },
  petsLink: "6種類のペットを詳しく見る",

  everydayEyebrow: "毎日の快適さ",
  everydayTitle: "必要なものを、ひとつの落ち着いたウィンドウに。",
  everyday: [
    { icon: "calendar", title: "1日のプラン管理", text: "タスク・予定・リマインダーを素早く追加し、集中セッションやルーティンも自動化。" },
    { icon: "shield", title: "Shield セキュリティ", text: "Defender スキャン、偽サイト検知、クリップボード監視、暗号化隔離を搭載。" },
    { icon: "clock", title: "スクリーンタイム", text: "アプリごとの利用時間をローカル保存。ウィンドウタイトルは一切記録しません。" },
    { icon: "bolt", title: "PC を音声で操作", text: "音量・明るさ・アプリ・電源を声で操作。直前の操作を元に戻すことも可能です。" },
    { icon: "music", title: "音楽ともっと楽しく", text: "同期歌詞、プレイリスト、「Spotify / YouTube / Apple Music で再生」、ビートダンス。" },
    { icon: "lock", title: "ローカルファースト", text: "日常の操作はお使いの PC 上で完結。クラウド通信は必要な質問のみです。" },
  ],
  everydayLink: "すべての機能を見る",

  pricingEyebrow: "料金プラン",
  pricingTitleStart: "ローカルは無料。 ",
  pricingTitleAccent: "必要な分だけ",
  pricingTitleEnd: " クラウドを。",
  pricingIntro:
    "どのプランでも PC 上の全機能が動作します。Pro と Ultra では1日のクラウド AI・音声回数が増え、ペットやシーンも解放されます。いつでも解約可能です。",
  pricingCardCopy: {
    mostPopular: "一番人気",
    forever: "無料プラン",
    perMonth: "/ 月",
    outsideIndiaLabel: "インド国外 / 月",
    inIndiaLabel: "インド国内 / 月",
    comparePlans: "プランを比較する",
    planLines: {
      free: ["1日30 AIメッセージ · 15音声ターン", "クラウド英語音声、Bolt、Campfire Night、15パレット"],
      pro: ["1日250 AIメッセージ · 100音声ターン", "ペット3体、5シーン、Vision・Live Copilot"],
      ultra: ["1日800 AIメッセージ · 350音声ターン", "全6体のペット、12シーン、15パレット"],
    },
  },

  faqEyebrow: "よくある質問",
  faqTitle: "知っておきたいこと",
  faqs: [
    {
      q: "KALKI は本当に無料ですか？",
      a: "はい。アプリ本体、ノッチ、Bolt、Campfire シーン、オフライン音声コマンドなどローカル機能はすべて無料で、毎日30回のクラウド AI と15回の音声ターンも含まれます。Pro と Ultra は上限とペット・シーンを拡張します。",
    },
    {
      q: "対応している Windows のバージョンは？",
      a: "Windows 10 および Windows 11（64-bit）に対応しており、Microsoft Store（v2.4.1）または直接インストーラーから入手できます。",
    },
    {
      q: "自分で AI の API キーを用意する必要がありますか？",
      a: "いいえ。サインインするだけで内蔵の KALKI Cloud を日次上限内でそのまま使えます。",
    },
    {
      q: "KALKI は映画『Kalki』と関係がありますか？",
      a: "いいえ。KALKI（getkalki.xyz）は Windows 向けの独立したデスクトップソフトウェアであり、映画とは無関係です。",
    },
    {
      q: "PC の外に何が送信されますか？",
      a: "クラウド機能に必要な情報のみ（アカウント、クラウド AI に送る質問、同期オン時の暗号化チャット）です。オフライン操作は外部送信されません。",
    },
  ],
  faqMorePrefix: "詳しくは ",
  faqLinkLabel: "FAQ ページ",
  faqMoreMid: " または ",
  supportLinkLabel: "サポートページ",
  faqMoreSuffix: " をご覧ください。",
  languagesTitle: "他の言語で表示",

  ctaTitleStart: "デスクトップに ",
  ctaTitleAccent: "命を吹き込もう。",
  ctaIntro: "KALKI は Windows 10 / 11 で無料。サインインしてトークキーを選ぶだけです。",
  ctaPlans: "プランを見る",

  planLabels: { free: "Free", pro: "Pro", ultra: "Ultra" },
};
