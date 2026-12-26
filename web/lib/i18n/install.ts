import type { SiteLocale } from "../localeDetect.ts";

type InstallCopy = { title: string; intro: string; alternate: string; warning: string; setup: string; steps: readonly string[]; trust: string; release: string };
export const install = {
  en: {
    title: "Download KALKI for Windows 10 and 11",
    intro: "Get KALKI for Windows in seven languages plus Hinglish. Install from the Microsoft Store for automatic updates or download the 64-bit installer.",
    alternate: "Direct Windows .exe",
    warning: "The standalone installer may be unsigned. If Windows warns you, use the Store version instead.",
    setup: "Your first five minutes",
    steps: ["Choose Install in the Store, then open KALKI from Start.", "Sign in with the same account you use for your marketplace packs.", "Follow Bolt’s setup, choose a talk key and try “Open Calculator”."],
    trust: "Offline PC commands · Optional cloud AI", release: "Release notes",
  },
  hi: {
    title: "Windows के लिए KALKI डाउनलोड करें",
    intro: "Microsoft Store से ऐप मुफ़्त इंस्टॉल करें। अपडेट Store से मिलेंगे। आप मुफ़्त प्लान से शुरुआत कर सकते हैं।",
    alternate: "सीधा Windows .exe डाउनलोड",
    warning: "अलग से मिलने वाले इंस्टॉलर पर डिजिटल हस्ताक्षर नहीं भी हो सकते हैं। Windows चेतावनी दे तो Store से इंस्टॉल करें।",
    setup: "पहले पाँच मिनट",
    steps: ["Store में इंस्टॉल चुनें और स्टार्ट मेन्यू से KALKI खोलें।", "उसी खाते से साइन इन करें जिससे आपने मार्केटप्लेस में पैक लिए हैं।", "Bolt की मदद से बोलने की कुंजी चुनें और कहें “कैलकुलेटर खोलो”।"],
    trust: "ऑफ़लाइन पीसी कमांड · वैकल्पिक क्लाउड AI", release: "इस वर्ज़न में नया",
  },
  de: {
    title: "KALKI für Windows herunterladen",
    intro: "Installiere die kostenlose App aus dem Microsoft Store. Der Store übernimmt die Updates. Du kannst mit dem kostenlosen Tarif starten.",
    alternate: "Direkter Windows-Installer (.exe)", warning: "Das separate Installationsprogramm ist eventuell nicht signiert. Wenn Windows eine Warnung anzeigt, verwende die Store-Version.",
    setup: "Die ersten fünf Minuten",
    steps: ["Wähle im Store „Installieren“ und öffne KALKI im Startmenü.", "Melde dich mit dem Konto an, mit dem du deine Pakete erworben hast.", "Wähle mit Bolt eine Sprechtaste und sage „Öffne den Rechner“."],
    trust: "Offline-Befehle · Cloud-KI auf Wunsch", release: "Versionshinweise",
  },
  es: {
    title: "Descarga KALKI para Windows",
    intro: "Instala la aplicación gratis desde Microsoft Store. La tienda se encarga de las actualizaciones. Puedes empezar con el plan gratuito.",
    alternate: "Instalador directo (.exe)", warning: "El instalador independiente puede no estar firmado. Si Windows muestra una advertencia, usa la versión de la tienda.",
    setup: "Tus primeros cinco minutos",
    steps: ["Selecciona Instalar en la tienda y abre KALKI desde Inicio.", "Inicia sesión con la misma cuenta que usas para tus paquetes.", "Elige con Bolt una tecla para hablar y di «Abre la calculadora»."],
    trust: "Comandos sin conexión · IA en la nube opcional", release: "Notas de la versión",
  },
  fr: {
    title: "Télécharger KALKI pour Windows",
    intro: "Installez gratuitement l’application depuis le Microsoft Store. Le Store gère les mises à jour. Vous pouvez commencer avec la formule gratuite.",
    alternate: "Installateur direct (.exe)", warning: "Le programme d’installation autonome peut ne pas être signé. Si Windows affiche un avertissement, utilisez la version du Store.",
    setup: "Vos cinq premières minutes",
    steps: ["Sélectionnez Installer dans le Store, puis ouvrez KALKI depuis le menu Démarrer.", "Connectez-vous avec le compte utilisé pour vos packs.", "Avec Bolt, choisissez une touche de parole et dites « Ouvre la calculatrice »."],
    trust: "Commandes hors ligne · IA en ligne facultative", release: "Notes de version",
  },
  ja: {
    title: "Windows 版 KALKI をダウンロード",
    intro: "Microsoft Store から無料でインストールできます。更新はストアが管理します。まずは無料プランからお試しください。",
    alternate: "Windows 版 .exe を直接ダウンロード", warning: "単体のインストーラーには署名がない場合があります。Windows で警告が表示されたら、ストア版をご利用ください。",
    setup: "最初の 5 分でできること",
    steps: ["ストアで「インストール」を選び、スタートメニューから KALKI を開きます。", "マーケットプレイスでパックを入手したアカウントでログインします。", "Bolt の案内で音声入力キーを選び、「電卓を開いて」と話しかけます。"],
    trust: "オフライン操作 · クラウド AI は任意", release: "リリースノート",
  },
  nl: {
    title: "Download KALKI voor Windows",
    intro: "Installeer de gratis app via de Microsoft Store. De Store regelt de updates. Je kunt beginnen met het gratis abonnement.",
    alternate: "Directe Windows-installer (.exe)", warning: "Het losse installatieprogramma is mogelijk niet ondertekend. Gebruik de Store-versie als Windows een waarschuwing geeft.",
    setup: "Je eerste vijf minuten",
    steps: ["Kies Installeren in de Store en open KALKI via Start.", "Meld je aan met het account waarmee je je pakketten hebt gekocht.", "Kies met Bolt een spreektoets en zeg ‘Open de rekenmachine’."],
    trust: "Offline opdrachten · Optionele cloud-AI", release: "Versienotities",
  },
} as const satisfies Record<SiteLocale, InstallCopy>;
