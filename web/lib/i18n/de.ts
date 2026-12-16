import type { LocalizedPageContent } from "./types.ts";

export const DE_CONTENT: LocalizedPageContent = {
  code: "de",
  nativeName: "Deutsch",
  englishName: "German",
  ogLocale: "de_DE",
  homeLabel: "Startseite",
  breadcrumbName: "Deutscher KI-Sprachassistent",

  heroStatusRight: "Windows 10 · 11 · Kostenlos",
  heroBadgeText: "Musik pro App, klügere Link-Checks und eine Tour mit deinem Pet",
  heroTitleStart: "Dein Desktop,",
  heroTitleAccent: "endlich lebendig.",
  heroIntro:
    "KALKI ist der KI-Assistent für deinen Windows-Desktop. Taste halten und sprechen. Musik, Timer und Schnellschalter warten in der oberen Notch, und ein Desktop-Pet leistet dir an der Taskleiste Gesellschaft.",
  ctaDownload: "Für Windows herunterladen",
  ctaWatchReel: "In Aktion ansehen",
  heroSubnote: "Kostenlos · Windows 10 & 11 · Keine API-Keys",
  scrollLabel: "Scrollen",
  storePrefix: "Holen im",
  storeComingSoon: "Bald im Microsoft Store",
  stageAriaLabel: "KALKI auf einem Windows-Desktop: Notch am oberen Rand, Live-Szene und Bolt",
  notchPill: { nowPlaying: "Läuft gerade", listening: "Hört zu…", timer: "Pasta-Timer" },

  marqueeWords: ["Hold to talk", "Die Notch", "Live-Szenen", "Desktop-Pets", "Planer", "Shield"],

  reelEyebrow: "Showreel",
  reelTitleStart: "Echte App. ",
  reelTitleAccent: "Keine Mockups.",
  reelIntro: "Dreißig Sekunden direkt aus der App aufgenommen: Sprache, Notch, zwölf Szenen und die ganze Crew.",
  reelCopy: {
    label: "Direkt aus der App · keine Mockups",
    play: "Reel abspielen",
    pause: "Pause",
    ariaVideo: "KALKI-Showreel: Sprache, Notch, Live-Szenen und Desktop-Pets",
    ariaPlay: "Showreel abspielen",
    ariaPause: "Showreel pausieren",
  },

  facts: [
    { n: 12, label: "Live-Szenen", note: "Von Campfire Night bis Deep Space. Campfire ist kostenlos." },
    { n: 6, label: "Desktop-Pets", note: "Bolt plus Katze, Hund, Fuchs, Hase und Panda. Alle tanzen." },
    { n: 15, label: "Farbpaletten", note: "Notch und Hauptfenster passen sich deiner Auswahl an." },
    { n: 12, label: "Notch-Kacheln", note: "Musik, Fokus, nächster Termin, Zwischenablage, PC-Werte & mehr." },
  ],

  newEyebrow: "Neu in 2.4.1",
  newTitleStart: "Klüger, ",
  newTitleAccent: "sicherer",
  newTitleEnd: ", freundlicher.",
  newIntro: "Das Update in vier Punkten. Alle Details stehen im Changelog.",
  newBadgePrefix: "Neu",
  newItems: [
    { title: "Musik läuft dort, wo du es sagst", text: "„Spiel Lo-Fi auf Spotify“, „…auf YouTube“ oder „…auf Apple Music“: KALKI startet gezielt diese App." },
    { title: "Falsche Links fliegen auf", text: "Der Link-Check erkennt gefälschte Marken, versteckte Kurzlinks und brandneue Domains vor dem Klick." },
    { title: "Eine Tour mit deinem Pet", text: "Neu bei KALKI? Dein Pet führt dich laut durch jede Seite. Jederzeit in den Einstellungen wiederholbar." },
    { title: "Transparente Updates", text: "Sieh dir Neuerungen an, verfolge den Download-Balken und erhalte eine Benachrichtigung, sobald alles bereit ist." },
  ],
  newLinkChangelog: "Vollständiges Changelog",
  newLinkProofs: "2.4.1 Shield- & Musik-Vorschau testen",

  voiceEyebrow: "Sprache",
  voiceTitleStart: "Taste halten. ",
  voiceTitleAccent: "Sagen.",
  voiceTitleEnd: " Loslassen.",
  voiceIntro:
    "Jede Taste oder Maustaste kann deine Sprechtaste sein. Befehle wie „Lautstärke 40“, „Spotify öffnen“ oder „Timer auf 10 Minuten“ laufen offline auf deinem PC. Fragen beantwortet KALKI Cloud mit natürlichen Stimmen auf Deutsch, Englisch und 7 weiteren Sprachen.",
  voiceBullets: [
    "„Spiel es auf Spotify, YouTube oder Apple Music“ öffnet direkt die gewünschte App",
    "Offline-Befehle für Lautstärke, Helligkeit, Medien, Programme, Timer und Energie",
    "Native Neural-Stimmen für 9 Sprachen ohne eigene API-Keys",
  ],
  voiceLinkGlobal: "Globale Stimmen & Sprachen",
  voiceLinkHindi: "Hindi- & Hinglish-Befehle",
  voiceHoldToTalk: "Zum Sprechen halten",
  voiceDemoLines: [
    ["„Öffne Spotify“", "Spotify wird geöffnet."],
    ["„Lautstärke auf 40“", "Lautstärke steht auf 40."],
    ["„Timer für 10 Minuten“", "Timer auf 10 Minuten gestellt."],
  ],

  notchEyebrow: "Die Notch",
  notchTitleStart: "Alles nur ",
  notchTitleAccent: "einen Hover",
  notchTitleEnd: " entfernt.",
  notchIntro:
    "Eine dezente Leiste oben am Bildschirm öffnet sich zu einem Panel für Musik, Timer und Schnellbefehle. Sie übernimmt deine Palette und Szene und weicht im Vollbildmodus aus. Probiere einen Look:",
  notchDemo: {
    nowPlaying: "Läuft gerade",
    songTitle: "Dein Song, aus jedem Player",
    lyricsHint: "♪ synchronisierte Songtexte hier",
    timer: "Timer",
    timerLabel: "Pasta",
    holdToTalk: "Zum Sprechen halten",
    volume: "Ton",
    brightness: "Helligkeit",
    focus: "Fokus",
    groupLabel: "Palette oder Szene wählen, um die Notch einzufärben",
    lookNames: {
      ember: "Ember Night",
      rose: "Rose Quartz",
      pookie: "Pookie Pink",
      rain: "Midnight Rain",
      aurora: "Nordlichter",
    },
  },
  notchLink: "So funktioniert die Windows-Notch",

  dayEyebrow: "Ein Tag mit KALKI",
  dayTitleStart: "Es macht deinen Tag nicht voller. ",
  dayTitleAccent: "Es nimmt dir Ballast ab.",
  dayIntro: "Sieben Momente aus einem ganz normalen Tag – und was KALKI jeweils übernimmt.",
  moments: [
    { time: "8:00", problem: "Verschlafen. Was steht heute überhaupt an?", say: "Gib mir ein Briefing.", win: "Dein Tag auf einen Blick", scene: "golden" },
    { time: "9:30", problem: "Prüfung in zwei Tagen. Ständig Benachrichtigungen.", say: "Fokus für 25 Minuten.", win: "Bitte nicht stören an, Timer oben", scene: "blizzard" },
    { time: "11:00", problem: "Zehn Dinge zu merken. Kopf voll.", say: "Erinnere mich, Lea anzurufen.", win: "Aufgabe & Erinnerung in einem Satz", scene: "sakura" },
    { time: "13:30", problem: "Jemand schickt dir einen seltsamen Link.", say: "Ist dieser Link sicher?", win: "Vor dem Öffnen geprüft", scene: "matrix" },
    { time: "16:00", problem: "Kurz raus. Keine Hand frei.", say: "Wie ist das Wetter?", win: "Laut beantwortet, ohne Tippen", scene: "rain" },
    { time: "19:00", problem: "Langer Tag. Zeit zum Abschalten.", say: "Spiel etwas Ruhiges auf Spotify.", win: "Musik in der Notch, Pet tanzt mit", scene: "synthwave", pet: "fox" },
    { time: "23:30", problem: "Endlich Feierabend.", say: "PC sperren.", win: "Gesperrt. Dein Pet macht Feierabend.", scene: "space", pet: "cat" },
  ],

  scenesEyebrow: "Live-Szenen",
  scenesTitleStart: "Ein Desktop, der sich ",
  scenesTitleAccent: "wie ein Ort anfühlt.",
  scenesIntro:
    "Zwölf handgezeichnete Szenen bewegen sich sanft hinter dem KALKI-Fenster. Campfire Night ist für alle kostenlos; Pro bietet 5 Szenen und Ultra alle zwölf. Fahre mit der Maus darüber.",
  sceneCards: {
    campfire: { name: "Campfire Night", blurb: "Pixel-Art-Nacht, Vollmond und knisterndes Feuer." },
    pookie: { name: "Pookie Pink", blurb: "Zuckerwatte-Himmel, sanfte Wolken, Herzen und Funken." },
    rain: { name: "Midnight Rain", blurb: "Leichter Regen und leuchtende Stadtreflexionen." },
    synthwave: { name: "Neon Drive", blurb: "Sonnenuntergang über einem endlosen Neon-Raster." },
    aurora: { name: "Northern Lights", blurb: "Polarlichter über verschneiten Berggipfeln." },
    sakura: { name: "Sakura Dusk", blurb: "Rosa Abenddämmerung, ruhiger Berg und fallende Blüten." },
  },
  scenesMorePrefix: "Und 6 weitere Szenen:",
  scenesMoreNames: "Amber Horizon, Deep Space, Bioluminescent Sea, Cyber Matrix, Obsidian Forge, Frost Cabin.",
  scenesLink: "Alle Szenen und Paletten",

  petsEyebrow: "Desktop-Pets",
  petsTitleStart: "Triff ",
  petsTitleAccent: "die Crew.",
  petsIntro:
    "Bolt läuft über deine Taskleiste, tanzt im Takt der Musik, schläft bei Pause ein und dockt in der Notch an. Zieh ihnen Hoodie, Brille, Uhr und Sneaker an. Pro ergänzt Katze und Hund; Ultra bringt Fuchs, Hase und Panda.",
  petNames: { bolt: "Bolt", cat: "Katze", dog: "Hund", fox: "Fuchs", bunny: "Hase", panda: "Panda" },
  petsLink: "Alle sechs Desktop-Pets ansehen",

  everydayEyebrow: "Jeden Tag",
  everydayTitle: "Alles andere in einem ruhigen Fenster.",
  everyday: [
    { icon: "calendar", title: "Tag planen", text: "Aufgaben, Termine und Erinnerungen in einer Leiste plus Fokus-Sessions und Routinen." },
    { icon: "shield", title: "Shield", text: "Defender-Scans, Link-Wächter gegen Phishing, Zwischenablage-Schutz und verschlüsselte Quarantäne." },
    { icon: "clock", title: "Bildschirmzeit", text: "Zeit pro App und Kategorie lokal auf deinem PC. Fenstertitel werden nie gespeichert." },
    { icon: "bolt", title: "PC steuern", text: "Lautstärke, Helligkeit, Apps und Energie per Sprache – samt Rückgängig-Funktion." },
    { icon: "music", title: "Musik im Takt", text: "Synchronisierte Songtexte, Playlists, „Spiel es auf Spotify / YouTube / Apple Music“ und tanzendes Pet." },
    { icon: "lock", title: "Lokal zuerst", text: "Alltägliche Befehle laufen direkt auf deinem PC. Nur Cloud-Anfragen verlassen das Gerät." },
  ],
  everydayLink: "Alle Funktionen",

  pricingEyebrow: "Preise",
  pricingTitleStart: "Lokal kostenlos. ",
  pricingTitleAccent: "Mehr",
  pricingTitleEnd: " bei Bedarf.",
  pricingIntro:
    "Jeder Tarif bietet die volle App auf deinem PC. Pro und Ultra erhöhen dein tägliches Cloud-KI- & Sprach-Kontingent und schalten Pets und Szenen frei. Jederzeit kündbar.",
  pricingCardCopy: {
    mostPopular: "Beliebteste Wahl",
    forever: "Gratis-Tarif",
    perMonth: "/ Monat",
    outsideIndiaLabel: "außerhalb Indiens / Monat",
    inIndiaLabel: "in Indien / Monat",
    comparePlans: "Tarife vergleichen",
    planLines: {
      free: ["30 KI-Nachrichten · 15 Sprachzüge/Tag", "Gehostete englische Stimme, Bolt, Campfire Night & 15 Paletten"],
      pro: ["250 KI-Nachrichten · 100 Sprachzüge/Tag", "3 Pets, 5 Szenen, Vision & Live Copilot"],
      ultra: ["800 KI-Nachrichten · 350 Sprachzüge/Tag", "Alle 6 Pets, 12 Szenen & 15 Paletten"],
    },
  },

  faqEyebrow: "Fragen",
  faqTitle: "Gut zu wissen",
  faqs: [
    {
      q: "Ist KALKI kostenlos?",
      a: "Ja. App, Notch, Bolt, die Campfire-Szene, Offline-Sprachbefehle und alle lokalen Werkzeuge sind kostenlos – inklusive 30 KI-Nachrichten und 15 Sprachzügen pro Tag. Pro und Ultra erweitern Limits, Pets und Szenen.",
    },
    {
      q: "Auf welchen Windows-Versionen läuft es?",
      a: "Windows 10 und Windows 11 (64-Bit) – verfügbar im Microsoft Store (v2.4.1) und als direkter Installer.",
    },
    {
      q: "Brauche ich einen eigenen KI-API-Key?",
      a: "Nein. KALKI Cloud übernimmt Antworten direkt im Rahmen deines Tageslimits. Keine Einrichtung nötig.",
    },
    {
      q: "Hat KALKI etwas mit dem Film Kalki zu tun?",
      a: "Nein. KALKI (getkalki.xyz) ist ein eigenständiges Desktop-Programm für Windows ohne Bezug zu einem Film.",
    },
    {
      q: "Welche Daten verlassen meinen PC?",
      a: "Nur das Nötigste für Cloud-Funktionen: dein Konto, Nachrichten an die Cloud-KI und optional synchronisierte Chats (pro Konto verschlüsselt).",
    },
  ],
  faqMorePrefix: "Mehr dazu in den ",
  faqLinkLabel: "FAQ",
  faqMoreMid: " oder auf der ",
  supportLinkLabel: "Support-Seite",
  faqMoreSuffix: ".",
  languagesTitle: "In anderen Sprachen ansehen",

  ctaTitleStart: "Erwecke deinen ",
  ctaTitleAccent: "Desktop zum Leben.",
  ctaIntro: "KALKI ist kostenlos für Windows 10 und 11. Anmelden, Sprechtaste wählen und loslegen.",
  ctaPlans: "Tarife ansehen",

  planLabels: { free: "Free", pro: "Pro", ultra: "Ultra" },
};
