import type { Metadata } from "next";
import { LANGUAGE_ALTERNATES, pageMetadata } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/ja",
  title: "Windows 11 / 10 向け日本語 AI 音声アシスタント",
  description:
    "Windows 10/11対応の日本語AI音声アシスタント。Spotify・YouTube・タイマー・アプリ操作、画面上部ノッチ、ペット、Shieldセキュリティを無料で利用可能。",
  locale: "ja_JP",
  languages: LANGUAGE_ALTERNATES,
  keywords: [
    "Windows 11 AI 音声アシスタント",
    "PC 音声操作 日本語",
    "Windows デスクトップマスコット",
    "オフライン音声コマンド Windows",
  ],
});

export default function JapaneseLandingPage() {
  return <LocalizedLanding locale="ja" />;
}
