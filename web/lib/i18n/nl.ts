import type { LocalizedPageContent } from "./types.ts";

export const NL_CONTENT: LocalizedPageContent = {
  code: "nl",
  nativeName: "Nederlands",
  englishName: "Dutch",
  ogLocale: "nl_NL",
  homeLabel: "Home",
  breadcrumbName: "Nederlandse AI-spraakassistent",

  heroStatusRight: "Windows 10 · 11 · Gratis",
  heroBadgeText: "Muziek per app, slimmere linkcontrole en een rondleiding met je huisdier",
  heroTitleStart: "Je bureaublad,",
  heroTitleAccent: "komt tot leven.",
  heroIntro:
    "KALKI is de AI-assistent die op je Windows-bureaublad woont. Houd een toets ingedrukt en spreek. Muziek, timers en schakelaars wachten in een notch bovenaan je scherm, en een huisdier houdt je gezelschap bij de taakbalk.",
  ctaDownload: "Download voor Windows",
  ctaWatchReel: "Bekijk in actie",
  heroSubnote: "Gratis · Windows 10 en 11 · Geen API-sleutels",
  scrollLabel: "Scroll",
  storePrefix: "Haal uit de",
  storeComingSoon: "Binnenkort in de Microsoft Store",
  stageAriaLabel: "KALKI op een Windows-bureaublad: de notch bovenaan, een live scène en Bolt",
  notchPill: { nowPlaying: "Nu aan het spelen", listening: "Luistert…", timer: "Pasta-timer" },

  marqueeWords: ["Hold to talk", "De notch", "Live scènes", "Huisdieren", "Planner", "Shield"],

  reelEyebrow: "Showreel",
  reelTitleStart: "Echte app. ",
  reelTitleAccent: "Geen mockups.",
  reelIntro: "Dertig seconden rechtstreeks uit de app opgenomen: spraak, de notch, twaalf scènes en de hele groep.",
  reelCopy: {
    label: "Opgenomen uit de app · geen mockups",
    play: "Video afspelen",
    pause: "Pauzeren",
    ariaVideo: "KALKI-showreel: spraak, notch, live scènes en bureaublad-huisdieren",
    ariaPlay: "Showreel afspelen",
    ariaPause: "Showreel pauzeren",
  },

  facts: [
    { n: 12, label: "Live scènes", note: "Van Campfire Night tot Deep Space. Campfire is gratis." },
    { n: 6, label: "Bureaublad-huisdieren", note: "Bolt plus kat, hond, vos, konijn en panda. Allemaal dansen ze." },
    { n: 15, label: "Kleurenpaletten", note: "De notch en het hoofdvenster volgen jouw gekozen stijl." },
    { n: 12, label: "Notch-tegels", note: "Muziek, focus, volgende afspraak, klembord, pc-statistieken en meer." },
  ],

  newEyebrow: "Nieuw in 2.4.1",
  newTitleStart: "Slimmer, ",
  newTitleAccent: "veiliger",
  newTitleEnd: ", vriendelijker.",
  newIntro: "De update in vier punten. Al het andere staat in het wijzigingsoverzicht.",
  newBadgePrefix: "Nieuw",
  newItems: [
    { title: "Muziek opent waar jij wilt", text: "“Speel lo-fi op Spotify”, “…op YouTube” of “…op Apple Music”: KALKI opent precies die app." },
    { title: "Valse links worden betrapt", text: "De linkcontrole herkent nagemaakte merknamen, verborgen korte links en gloednieuwe domeinen." },
    { title: "Een rondleiding met je huisdier", text: "Nieuw bij KALKI? Je huisdier leidt je hardop door elke pagina. Altijd opnieuw te starten via Instellingen." },
    { title: "Duidelijke updates", text: "Bekijk wat nieuw is, volg de downloadbalk en ontvang één melding zodra de update klaarstaat." },
  ],
  newLinkChangelog: "Volledig changelog",
  newLinkProofs: "Probeer 2.4.1 Shield & muziekvoorbeelden",

  voiceEyebrow: "Spraak",
  voiceTitleStart: "Houd een toets in. ",
  voiceTitleAccent: "Zeg het.",
  voiceTitleEnd: " Laat los.",
  voiceIntro:
    "Elke toets of muisknop kan je spraaktoets zijn. Opdrachten zoals “volume 40”, “open Spotify” of “timer voor 10 minuten” werken offline op je pc. Vragen gaan naar KALKI Cloud met natuurlijke stemmen in het Nederlands, Engels en 7 andere talen.",
  voiceBullets: [
    "“Speel het op Spotify, YouTube of Apple Music” opent meteen die speler",
    "Offline opdrachten voor volume, helderheid, media, apps, timers en energie",
    "Natuurlijke neurale stemmen voor 9 talen zonder API-sleutels",
  ],
  voiceLinkGlobal: "Wereldwijde stemmen & talen",
  voiceLinkHindi: "Hindi & Hinglish-opdrachten",
  voiceHoldToTalk: "Ingedrukt houden",
  voiceDemoLines: [
    ["“Open Spotify”", "Spotify wordt geopend."],
    ["“Zet volume op 40”", "Volume staat op 40."],
    ["“Timer voor 10 minuten”", "Timer ingesteld op 10 minuten."],
  ],

  notchEyebrow: "De notch",
  notchTitleStart: "Alles slechts ",
  notchTitleAccent: "één hover",
  notchTitleEnd: " verwijderd.",
  notchIntro:
    "Een compacte pil bovenaan je scherm opent een paneel met alles wat je de hele dag nodig hebt. Hij neemt jouw palet en scène over en maakt plaats bij volledig scherm. Probeer een look:",
  notchDemo: {
    nowPlaying: "Nu aan het spelen",
    songTitle: "Jouw nummer, uit elke speler",
    lyricsHint: "♪ gesynchroniseerde songtekst hier",
    timer: "Timer",
    timerLabel: "Pasta",
    holdToTalk: "Ingedrukt houden",
    volume: "Volume",
    brightness: "Helderheid",
    focus: "Focus",
    groupLabel: "Kies een palet of scène om de notch te kleuren",
    lookNames: {
      ember: "Ember Night",
      rose: "Rose Quartz",
      pookie: "Pookie Pink",
      rain: "Midnight Rain",
      aurora: "Noorderlicht",
    },
  },
  notchLink: "Bekijk hoe de Windows-notch werkt",

  dayEyebrow: "Een dag met KALKI",
  dayTitleStart: "Het maakt je dag niet drukker. ",
  dayTitleAccent: "Het neemt werk uit handen.",
  dayIntro: "Zeven momenten uit een gewone dag en wat KALKI op elk moment doet.",
  moments: [
    { time: "8:00", problem: "Te laat wakker. Wat staat er vandaag op de planning?", say: "Geef me een overzicht.", win: "Je dag in één oogopslag", scene: "golden" },
    { time: "9:30", problem: "Over twee dagen examen. Meldingen blijven binnenkomen.", say: "Focus voor 25 minuten.", win: "Niet storen aan, timer bovenaan", scene: "blizzard" },
    { time: "11:00", problem: "Tien dingen te onthouden. Hoofd zit vol.", say: "Herinner me om Lotte te bellen.", win: "Taak en herinnering in één zin", scene: "sakura" },
    { time: "13:30", problem: "Iemand stuurt je een vreemde link.", say: "Is deze link veilig?", win: "Gecontroleerd voordat je klikt", scene: "matrix" },
    { time: "16:00", problem: "Op weg naar buiten. Handen vol.", say: "Wat is het weer?", win: "Hardop beantwoord zonder typen", scene: "rain" },
    { time: "19:00", problem: "Lange dag. Tijd om te ontspannen.", say: "Speel iets rustigs op Spotify.", win: "Muziek in de notch, huisdier danst", scene: "synthwave", pet: "fox" },
    { time: "23:30", problem: "Eindelijk klaar voor vandaag.", say: "Vergrendel mijn pc.", win: "Vergrendeld. Je huisdier doet een dutje.", scene: "space", pet: "cat" },
  ],

  scenesEyebrow: "Live scènes",
  scenesTitleStart: "Een bureaublad dat voelt ",
  scenesTitleAccent: "als een plek.",
  scenesIntro:
    "Twaalf handgetekende scènes bewegen rustig achter het venster van KALKI. Campfire Night is gratis voor iedereen; Pro biedt 5 scènes en Ultra alle twaalf. Beweeg erover om ze te zien bewegen.",
  sceneCards: {
    campfire: { name: "Campfire Night", blurb: "Pixel-art nacht, volle maan en een knapperend vuur." },
    pookie: { name: "Pookie Pink", blurb: "Suikerspinlucht, drijvende wolken, hartjes en glinstering." },
    rain: { name: "Midnight Rain", blurb: "Zachte diagonale regen en gloeiende stadsreflecties." },
    synthwave: { name: "Neon Drive", blurb: "Een gestreepte zon boven een eindeloos neonraster." },
    aurora: { name: "Northern Lights", blurb: "Poollicht dat over besneeuwde bergtoppen zweeft." },
    sakura: { name: "Sakura Dusk", blurb: "Roze schemering, een stille berg en vallende bloesems." },
  },
  scenesMorePrefix: "En nog 6 scènes:",
  scenesMoreNames: "Amber Horizon, Deep Space, Bioluminescent Sea, Cyber Matrix, Obsidian Forge, Frost Cabin.",
  scenesLink: "Alle scènes en paletten",

  petsEyebrow: "Desktop-huisdieren",
  petsTitleStart: "Ontmoet ",
  petsTitleAccent: "de crew.",
  petsIntro:
    "Bolt wandelt over je taakbalk, danst op de maat van je muziek, doet een dutje als je weg bent en nestelt zich in de notch. Geef ze een hoodie, bril, horloge en sneakers. Pro voegt kat en hond toe; Ultra brengt vos, konijn en panda.",
  petNames: { bolt: "Bolt", cat: "Kat", dog: "Hond", fox: "Vos", bunny: "Konijn", panda: "Panda" },
  petsLink: "Ontmoet alle zes huisdieren",

  everydayEyebrow: "Elke dag",
  everydayTitle: "Al het andere, in één rustig venster.",
  everyday: [
    { icon: "calendar", title: "Plan je dag", text: "Taken, agenda en herinneringen in één snelbalk, focussessies en routines." },
    { icon: "shield", title: "Shield", text: "Defender-scans, linkcontrole tegen phishing, klembordwacht en versleutelde quarantaine." },
    { icon: "clock", title: "Schermtijd", text: "Tijd per app en categorie lokaal bewaard. Venstertitels worden nooit opgeslagen." },
    { icon: "bolt", title: "Bedien je pc", text: "Volume, helderheid, apps en energie via spraak, met Ongedaan maken." },
    { icon: "music", title: "Muziek die meebeweegt", text: "Gesynchroniseerde songteksten, afspeellijsten en een dansend huisdier." },
    { icon: "lock", title: "Lokaal eerst", text: "Dagelijkse opdrachten draaien op je pc. Alleen cloudvragen verlaten je apparaat." },
  ],
  everydayLink: "Alle functies",

  pricingEyebrow: "Prijzen",
  pricingTitleStart: "Gratis op je pc. ",
  pricingTitleAccent: "Meer",
  pricingTitleEnd: " wanneer je wilt.",
  pricingIntro:
    "Elk abonnement draait de hele app op je pc. Pro en Ultra verhogen je dagelijkse cloud-AI en spraakbeurten en voegen huisdieren en scènes toe. Altijd opzegbaar.",
  pricingCardCopy: {
    mostPopular: "Meest gekozen",
    forever: "Gratis pakket",
    perMonth: "/ maand",
    outsideIndiaLabel: "buiten India / maand",
    inIndiaLabel: "in India / maand",
    comparePlans: "Vergelijk pakketten",
    planLines: {
      free: ["30 AI-berichten · 15 spraakbeurten per dag", "Gehoste Engelse stem, Bolt, Campfire Night en 15 paletten"],
      pro: ["250 AI-berichten · 100 spraakbeurten per dag", "3 huisdieren, 5 scènes, Vision & Live Copilot"],
      ultra: ["800 AI-berichten · 350 spraakbeurten per dag", "Alle 6 huisdieren, 12 scènes, 15 paletten"],
    },
  },

  faqEyebrow: "Vragen",
  faqTitle: "Handig om te weten",
  faqs: [
    {
      q: "Is KALKI gratis?",
      a: "Ja. De app, de notch, Bolt, de Campfire-scène, offline spraakopdrachten en alles lokaal zijn gratis, met 30 cloud-AI-berichten en 15 spraakbeurten per dag. Pro en Ultra verhogen die limieten en voegen huisdieren en scènes toe.",
    },
    {
      q: "Op welke Windows-versies werkt het?",
      a: "Windows 10 en Windows 11 (64-bit) — beschikbaar in de Microsoft Store (v2.4.1) en als direct installatiebestand.",
    },
    {
      q: "Heb ik een eigen AI-API-sleutel nodig?",
      a: "Nee. KALKI Cloud beantwoordt je vragen binnen je dagelijkse limiet. Er is niets om in te stellen.",
    },
    {
      q: "Heeft KALKI iets te maken met de film Kalki?",
      a: "Nee. KALKI (getkalki.xyz) is een zelfstandig Windows-bureaubladprogramma zonder enige band met een film.",
    },
    {
      q: "Wat verlaat mijn pc?",
      a: "Alleen wat nodig is voor cloudfuncties: je account, berichten naar de cloud-AI en gesynchroniseerde chats als sync aan staat (per account versleuteld).",
    },
  ],
  faqMorePrefix: "Meer antwoorden in de ",
  faqLinkLabel: "FAQ",
  faqMoreMid: " of op de ",
  supportLinkLabel: "supportpagina",
  faqMoreSuffix: ".",
  languagesTitle: "Bekijk in andere talen",

  ctaTitleStart: "Breng je bureaublad ",
  ctaTitleAccent: "tot leven.",
  ctaIntro: "KALKI is gratis voor Windows 10 en 11. Log in, kies een spraaktoets en zeg hallo.",
  ctaPlans: "Bekijk prijzen",

  planLabels: { free: "Free", pro: "Pro", ultra: "Ultra" },
};
