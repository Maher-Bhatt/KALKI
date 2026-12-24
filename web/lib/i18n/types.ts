import type { SitePlan } from "../site.ts";

export type LocaleCode = "hi" | "es" | "de" | "fr" | "ja" | "nl";
export type ChromeLocale = "en" | LocaleCode;

export interface ChromeCopy {
  nav: {
    features: string;
    marketplace: string;
    pricing: string;
    docs: string;
    support: string;
    signIn: string;
    account: string;
    download: string;
    menu: string;
    skipToContent: string;
    chooseLanguage: string;
  };
  footer: {
    tagline: string;
    downloadVersion: string;
    columns: {
      product: string;
      help: string;
      company: string;
      legal: string;
    };
    links: Record<string, string>;
    copyright: string;
  };
}

export interface LocalizedPageContent {
  code: LocaleCode;
  nativeName: string;
  englishName: string;
  ogLocale: string;
  homeLabel: string;
  breadcrumbName: string;

  // Top status & Hero
  heroStatusRight: string;
  heroBadgeText: string;
  heroTitleStart: string;
  heroTitleAccent: string;
  heroIntro: string;
  ctaDownload: string;
  ctaWatchReel: string;
  heroSubnote: string;
  scrollLabel: string;
  storePrefix: string;
  storeComingSoon: string;
  stageAriaLabel: string;
  notchPill: { nowPlaying: string; listening: string; timer: string };

  // Marquee
  marqueeWords: readonly string[];

  // 00 Showreel
  reelEyebrow: string;
  reelTitleStart: string;
  reelTitleAccent: string;
  reelIntro: string;
  reelCopy: {
    label: string;
    play: string;
    pause: string;
    ariaVideo: string;
    ariaPlay: string;
    ariaPause: string;
  };

  // Real numbers
  facts: readonly { n: number; label: string; note: string }[];

  // 01 New in 2.4.1
  newEyebrow: string;
  newTitleStart: string;
  newTitleAccent: string;
  newTitleEnd: string;
  newIntro: string;
  newBadgePrefix: string;
  newItems: readonly { title: string; text: string }[];
  newLinkChangelog: string;
  newLinkProofs: string;

  // 02 Voice
  voiceEyebrow: string;
  voiceTitleStart: string;
  voiceTitleAccent: string;
  voiceTitleEnd: string;
  voiceIntro: string;
  voiceBullets: readonly string[];
  voiceLinkGlobal: string;
  voiceLinkHindi: string;
  voiceHoldToTalk: string;
  voiceDemoLines: readonly [string, string][];

  // 03 Notch
  notchEyebrow: string;
  notchTitleStart: string;
  notchTitleAccent: string;
  notchTitleEnd: string;
  notchIntro: string;
  notchDemo: {
    nowPlaying: string;
    songTitle: string;
    lyricsHint: string;
    timer: string;
    timerLabel: string;
    holdToTalk: string;
    volume: string;
    brightness: string;
    focus: string;
    groupLabel: string;
    lookNames: Record<string, string>;
  };
  notchLink: string;

  // 04 A day with KALKI
  dayEyebrow: string;
  dayTitleStart: string;
  dayTitleAccent: string;
  dayIntro: string;
  moments: readonly { time: string; problem: string; say: string; win: string; scene: string; pet?: string }[];

  // 05 Live scenes
  scenesEyebrow: string;
  scenesTitleStart: string;
  scenesTitleAccent: string;
  scenesIntro: string;
  sceneCards: Record<string, { name: string; blurb: string }>;
  scenesMorePrefix: string;
  scenesMoreNames: string;
  scenesLink: string;

  // 06 Desktop pets
  petsEyebrow: string;
  petsTitleStart: string;
  petsTitleAccent: string;
  petsIntro: string;
  petNames: Record<string, string>;
  petsLink: string;

  // 07 Every day
  everydayEyebrow: string;
  everydayTitle: string;
  everyday: readonly {
    icon: "calendar" | "shield" | "clock" | "bolt" | "music" | "lock";
    title: string;
    text: string;
  }[];
  everydayLink: string;

  // 08 Pricing
  pricingEyebrow: string;
  pricingTitleStart: string;
  pricingTitleAccent: string;
  pricingTitleEnd: string;
  pricingIntro: string;
  pricingCardCopy: {
    mostPopular: string;
    forever: string;
    perMonth: string;
    outsideIndiaLabel: string;
    inIndiaLabel: string;
    comparePlans: string;
    freeCta: string;
    proCta: string;
    planLines: Record<SitePlan, readonly string[]>;
  };

  // 09 Questions
  faqEyebrow: string;
  faqTitle: string;
  faqs: readonly { q: string; a: string }[];
  faqMorePrefix: string;
  faqLinkLabel: string;
  faqMoreMid: string;
  supportLinkLabel: string;
  faqMoreSuffix: string;
  languagesTitle: string;

  // Closing CTA
  ctaTitleStart: string;
  ctaTitleAccent: string;
  ctaIntro: string;
  ctaPlans: string;

  // Shared plan labels
  planLabels: Record<SitePlan, string>;
}
