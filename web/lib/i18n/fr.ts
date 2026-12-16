import type { LocalizedPageContent } from "./types.ts";

export const FR_CONTENT: LocalizedPageContent = {
  code: "fr",
  nativeName: "Français",
  englishName: "French",
  ogLocale: "fr_FR",
  homeLabel: "Accueil",
  breadcrumbName: "Assistant vocal IA en français",

  heroStatusRight: "Windows 10 · 11 · Gratuit",
  heroBadgeText: "Musique par application, contrôle des liens et visite guidée avec votre compagnon",
  heroTitleStart: "Votre bureau,",
  heroTitleAccent: "bien vivant.",
  heroIntro:
    "KALKI est l’assistant IA qui vit sur votre bureau Windows. Maintenez une touche et parlez. Musique, minuteurs et raccourcis attendent dans une encoche en haut de l’écran, et un compagnon vous accompagne près de la barre des tâches.",
  ctaDownload: "Télécharger pour Windows",
  ctaWatchReel: "Voir en action",
  heroSubnote: "Gratuit · Windows 10 et 11 · Aucune clé API",
  scrollLabel: "Défiler",
  storePrefix: "Télécharger sur",
  storeComingSoon: "Bientôt sur le Microsoft Store",
  stageAriaLabel: "KALKI sur un bureau Windows : encoche en haut de l’écran, scène animée et Bolt",
  notchPill: { nowPlaying: "Lecture en cours", listening: "À l’écoute…", timer: "Minuteur pâtes" },

  marqueeWords: ["Appuyer pour parler", "L’encoche", "Scènes animées", "Compagnons", "Agenda", "Shield"],

  reelEyebrow: "Démo vidéo",
  reelTitleStart: "Vraie app. ",
  reelTitleAccent: "Zéro montage.",
  reelIntro: "Trente secondes capturées directement depuis l’application : voix, encoche, douze scènes et toute l’équipe.",
  reelCopy: {
    label: "Capturé depuis l’app · aucun trucage",
    play: "Lire la vidéo",
    pause: "Pause",
    ariaVideo: "Démo KALKI : voix, encoche, scènes animées et compagnons de bureau",
    ariaPlay: "Lire la démo",
    ariaPause: "Mettre en pause",
  },

  facts: [
    { n: 12, label: "Scènes animées", note: "De Campfire Night à Deep Space. Campfire est gratuit." },
    { n: 6, label: "Compagnons de bureau", note: "Bolt, chat, chien, renard, lapin et panda. Tous dansent." },
    { n: 15, label: "Palettes de couleurs", note: "L’encoche et la fenêtre suivent le thème choisi." },
    { n: 12, label: "Tuiles d’encoche", note: "Musique, concentration, prochain événement, presse-papiers et stats PC." },
  ],

  newEyebrow: "Nouveau en 2.4.1",
  newTitleStart: "Plus malin, ",
  newTitleAccent: "sûr",
  newTitleEnd: " et chaleureux.",
  newIntro: "La mise à jour en quatre points. Tout le reste figure dans les notes de version.",
  newBadgePrefix: "Nouveau",
  newItems: [
    { title: "La musique s’ouvre où vous voulez", text: "« Mets du lo-fi sur Spotify », « …sur YouTube » ou « …sur Apple Music » : KALKI lance l’app demandée." },
    { title: "Les liens pièges sont repérés", text: "Le contrôle détecte les marques imitées, les liens raccourcis douteux et les domaines récents avant le clic." },
    { title: "Une visite avec votre compagnon", text: "Nouveau sur KALKI ? Votre compagnon commente chaque page à voix haute. Rejouable depuis les Réglages." },
    { title: "Mises à jour claires", text: "Découvrez les nouveautés, suivez le téléchargement et recevez une alerte une fois prêt." },
  ],
  newLinkChangelog: "Notes de version complètes",
  newLinkProofs: "Essayer Shield 2.4.1 et musique",

  voiceEyebrow: "Voix",
  voiceTitleStart: "Maintenez. ",
  voiceTitleAccent: "Parlez.",
  voiceTitleEnd: " Relâchez.",
  voiceIntro:
    "N’importe quelle touche ou bouton de souris peut servir au push-to-talk. Les ordres comme « volume 40 », « ouvre Spotify » ou « minuteur 10 minutes » tournent hors ligne. Les questions passent par KALKI Cloud avec des voix neurales en français, anglais et 7 autres langues.",
  voiceBullets: [
    "« Mets ça sur Spotify, YouTube ou Apple Music » pilote directement l’app choisie",
    "Commandes hors ligne pour son, luminosité, médias, apps, minuteurs et alimentation",
    "Voix neurales régionales dans 9 langues sans aucune clé API",
  ],
  voiceLinkGlobal: "Voix et langues disponibles",
  voiceLinkHindi: "Commandes hindi et hinglish",
  voiceHoldToTalk: "Maintenir pour parler",
  voiceDemoLines: [
    ["« Ouvre Spotify »", "Ouverture de Spotify."],
    ["« Mets le volume à 40 »", "Volume réglé sur 40."],
    ["« Minuteur de 10 minutes »", "Minuteur de 10 minutes lancé."],
  ],

  notchEyebrow: "L’encoche",
  notchTitleStart: "Tout à ",
  notchTitleAccent: "un survol",
  notchTitleEnd: " de distance.",
  notchIntro:
    "Une fine pilule en haut de l’écran s’ouvre sur vos contrôles du quotidien. Elle adopte votre palette et votre scène, et s’efface en plein écran. Essayez un style :",
  notchDemo: {
    nowPlaying: "Lecture",
    songTitle: "Votre musique, depuis tout lecteur",
    lyricsHint: "♪ paroles synchronisées ici",
    timer: "Minuteur",
    timerLabel: "Pâtes",
    holdToTalk: "Maintenir pour parler",
    volume: "Volume",
    brightness: "Écran",
    focus: "Focus",
    groupLabel: "Choisir une palette ou une scène pour recolorer l’encoche",
    lookNames: {
      ember: "Nuit Ambrée",
      rose: "Quartz Rose",
      pookie: "Rose Pookie",
      rain: "Pluie de Minuit",
      aurora: "Aurores Boréales",
    },
  },
  notchLink: "Voir comment fonctionne l’encoche Windows",

  dayEyebrow: "Une journée avec KALKI",
  dayTitleStart: "Il ne charge pas votre journée. ",
  dayTitleAccent: "Il l’allège.",
  dayIntro: "Sept moments d’une journée ordinaire, et ce que KALKI fait à chaque étape.",
  moments: [
    { time: "8:00", problem: "Réveil tardif. Quel est le programme ?", say: "Fais-moi le point.", win: "Votre journée en un coup d’œil", scene: "golden" },
    { time: "9:30", problem: "Examen dans deux jours. Trop d’alertes.", say: "Focus pour 25 minutes.", win: "Ne pas déranger actif, chrono en haut", scene: "blizzard" },
    { time: "11:00", problem: "Dix choses à retenir. Plus de mémoire.", say: "Rappelle-moi d’appeler Camille.", win: "Tâche et rappel en une phrase", scene: "sakura" },
    { time: "13:30", problem: "On vous envoie un lien suspect.", say: "Ce lien est-il sûr ?", win: "Vérifié avant ouverture", scene: "matrix" },
    { time: "16:00", problem: "Prêt à sortir. Les mains prises.", say: "Quel temps fait-il ?", win: "Réponse à voix haute sans taper", scene: "rain" },
    { time: "19:00", problem: "Longue journée. Besoin de calme.", say: "Mets quelque chose de doux sur Spotify.", win: "Musique dans l’encoche, compagnon qui danse", scene: "synthwave", pet: "fox" },
    { time: "23:30", problem: "Enfin fini pour ce soir.", say: "Verrouille mon PC.", win: "Verrouillé. Votre compagnon fait la sieste.", scene: "space", pet: "cat" },
  ],

  scenesEyebrow: "Scènes en direct",
  scenesTitleStart: "Un bureau qui a ",
  scenesTitleAccent: "sa propre atmosphère.",
  scenesIntro:
    "Douze scènes dessinées à la main s’animent doucement derrière KALKI. Campfire Night est gratuit pour tous ; Pro donne 5 scènes et Ultra les douze. Survolez une carte pour voir le mouvement.",
  sceneCards: {
    campfire: { name: "Campfire Night", blurb: "Nuit pixel art, pleine lune et feu de camp crépitant." },
    pookie: { name: "Pookie Pink", blurb: "Ciel rose bonbon, nuages flottants et étincelles." },
    rain: { name: "Midnight Rain", blurb: "Pluie fine en diagonale et reflets urbains lumineux." },
    synthwave: { name: "Neon Drive", blurb: "Soleil rayé sur une grille néon sans fin." },
    aurora: { name: "Northern Lights", blurb: "Rubans d’aurores boréales au-dessus des cimes." },
    sakura: { name: "Sakura Dusk", blurb: "Crépuscule rose, montagne calme et pétales." },
  },
  scenesMorePrefix: "Et 6 autres scènes :",
  scenesMoreNames: "Amber Horizon, Deep Space, Bioluminescent Sea, Cyber Matrix, Obsidian Forge, Frost Cabin.",
  scenesLink: "Toutes les scènes et palettes",

  petsEyebrow: "Compagnons de bureau",
  petsTitleStart: "Voici ",
  petsTitleAccent: "toute la bande.",
  petsIntro:
    "Bolt marche sur la barre des tâches, danse en rythme avec votre musique, s’endort quand vous partez et se loge dans l’encoche. Habillez-les avec sweat, lunettes, montre et baskets. Pro ajoute chat et chien ; Ultra inclut renard, lapin et panda.",
  petNames: { bolt: "Bolt", cat: "Chat", dog: "Chien", fox: "Renard", bunny: "Lapin", panda: "Panda" },
  petsLink: "Découvrir les six compagnons",

  everydayEyebrow: "Au quotidien",
  everydayTitle: "Tout le reste, dans une fenêtre apaisante.",
  everyday: [
    { icon: "calendar", title: "Planifier sa journée", text: "Tâches, agenda et rappels dans une barre unique, sessions focus et routines." },
    { icon: "shield", title: "Shield", text: "Analyses Defender, détecteur de faux liens, garde presse-papiers et quarantaine chiffrée." },
    { icon: "clock", title: "Temps d’écran", text: "Temps par application conservé sur votre PC. Les titres de fenêtres ne sont jamais enregistrés." },
    { icon: "bolt", title: "Piloter votre PC", text: "Volume, luminosité, logiciels et alimentation à la voix, avec Annuler en cas d’erreur." },
    { icon: "music", title: "Musique synchronisée", text: "Paroles en direct, playlists, « sur Spotify / YouTube / Apple Music » et compagnon danseur." },
    { icon: "lock", title: "Local d’abord", text: "Les commandes usuelles restent sur votre PC. Seules les requêtes cloud sortent." },
  ],
  everydayLink: "Toutes les fonctionnalités",

  pricingEyebrow: "Tarifs",
  pricingTitleStart: "Gratuit sur votre PC. ",
  pricingTitleAccent: "Plus",
  pricingTitleEnd: " quand vous voulez.",
  pricingIntro:
    "Chaque offre exécute toute l’app sur votre PC. Pro et Ultra augmentent vos quotas cloud IA et voix quotidiens et ajoutent compagnons et scènes. Résiliable à tout moment.",
  pricingCardCopy: {
    mostPopular: "Le plus choisi",
    forever: "Offre gratuite",
    perMonth: "/ mois",
    outsideIndiaLabel: "hors d’Inde / mois",
    inIndiaLabel: "en Inde / mois",
    comparePlans: "Comparer les offres",
    planLines: {
      free: ["30 messages IA · 15 voix par jour", "Voix anglaise hébergée, Bolt, Campfire Night et 15 palettes"],
      pro: ["250 messages IA · 100 voix par jour", "3 compagnons, 5 scènes, Vision et Live Copilot"],
      ultra: ["800 messages IA · 350 voix par jour", "Les 6 compagnons, 12 scènes, 15 palettes"],
    },
  },

  faqEyebrow: "Questions",
  faqTitle: "Bon à savoir",
  faqs: [
    {
      q: "KALKI est-il gratuit ?",
      a: "Oui. L’app, l’encoche, Bolt, la scène Campfire, les commandes vocales hors ligne et tout ce qui tourne en local sont gratuits, avec 30 messages IA cloud et 15 requêtes vocales par jour. Pro et Ultra augmentent ces limites et ajoutent compagnons et scènes.",
    },
    {
      q: "Sur quelles versions de Windows fonctionne-t-il ?",
      a: "Windows 10 et Windows 11 (64 bits) — disponible sur le Microsoft Store (v2.4.1) et en installateur direct.",
    },
    {
      q: "Dois-je fournir ma propre clé API ?",
      a: "Non. KALKI Cloud répond dans les limites quotidiennes de votre offre, sans aucune configuration.",
    },
    {
      q: "KALKI a-t-il un lien avec le film Kalki ?",
      a: "Non. KALKI (getkalki.xyz) est un logiciel bureautique indépendant pour Windows sans aucun lien avec un film.",
    },
    {
      q: "Qu’est-ce qui quitte mon PC ?",
      a: "Uniquement le nécessaire pour le cloud : votre compte, vos messages envoyés à l’IA cloud et vos discussions synchronisées si la synchro est activée (chiffrées par compte).",
    },
  ],
  faqMorePrefix: "Plus de détails dans la ",
  faqLinkLabel: "FAQ",
  faqMoreMid: " ou sur la ",
  supportLinkLabel: "page d’assistance",
  faqMoreSuffix: ".",
  languagesTitle: "Voir dans d’autres langues",

  ctaTitleStart: "Donnez vie à ",
  ctaTitleAccent: "votre bureau.",
  ctaIntro: "KALKI est gratuit pour Windows 10 et 11. Connectez-vous, choisissez une touche et dites bonjour.",
  ctaPlans: "Voir les tarifs",

  planLabels: { free: "Free", pro: "Pro", ultra: "Ultra" },
};
