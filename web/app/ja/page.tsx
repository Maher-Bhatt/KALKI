import type { Metadata } from "next";
import { pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/ja",
  title: "Windows 11 / 10 向け日本語 AI 音声アシスタント",
  description:
    "Windows 10・11 用音声アシスタント KALKI。日本語でアプリの起動や音量調整、タイマーの設定ができます。基本の PC 操作はオフラインで利用でき、クラウド AI は任意です。",
  locale: "ja_JP",
  languages: REGIONAL_ALTERNATES,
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
