import type { LocaleCode } from "./types.ts";

type Sections = {
  requirements: string;
  disk: string;
  network: string;
  updates: string;
  tokens: string;
  testMode: string;
  daily: string;
  messages: string;
  voice: string;
  monthly: string;
  annual: string;
  perYear: string;
  select: string;
  current: string;
  included: string;
  trial: string;
  founder: string;
  terms: string;
  paymentPending: string;
  back: string;
  retry: string;
  help: readonly (readonly [string, string])[];
};

export const sections = {
  hi: {
    tokens: "टोकन", testMode: "टेस्ट मोड",
    requirements: "इंस्टॉल करने से पहले",
    disk: "Windows 10 या 11 के 64-बिट PC पर लगभग 1 GB खाली रखें। बोलकर कमांड देने के लिए माइक्रोफ़ोन चाहिए।",
    network: "ऐप खोलना और आवाज़ बदलना ऑफ़लाइन चलता है। साइन इन, खरीदारी और क्लाउड AI के लिए इंटरनेट चाहिए।",
    updates: "Microsoft Store अपने आप अपडेट संभालता है। अलग इंस्टॉलर और इन-ऐप अपडेट सीधे getkalki.xyz से मिलते हैं।",
    daily: "रोज़ की क्लाउड सीमाएँ", messages: "AI संदेश", voice: "वॉइस टर्न", monthly: "मासिक", annual: "सालाना",
    perYear: "हर साल एक भुगतान", select: "चुनें", current: "मौजूदा प्लान", included: "शामिल है",
    trial: "नए खातों को 3 दिन का Ultra ट्रायल मिलता है। कार्ड ज़रूरी नहीं है।",
    founder: "पहले 100 सशुल्क सदस्यों को संस्थापक के साथ निजी ऑनलाइन मीटिंग मिलती है।",
    terms: "Razorpay से भुगतान। रद्द करने तक प्लान अपने आप रिन्यू होता है। पहली पेमेंट के 24 घंटे के अंदर पूरा रिफ़ंड माँग सकते हैं।",
    paymentPending: "भुगतान की पुष्टि हो रही है। दोबारा भुगतान न करें।", back: "प्लान पर वापस जाएँ", retry: "कीमतें फिर लोड करें",
    help: [
      ["खरीदे हुए पैक कहाँ मिलेंगे?", "उसी खाते से साइन इन करें। मार्केटप्लेस में अपना संग्रह खोलें और पैक को KALKI में इंस्टॉल करें।"],
      ["प्लान कैसे रद्द करूँ?", "खाते में बिलिंग खोलें और रिन्यूअल रद्द करें। भुगतान की अवधि खत्म होने तक प्लान चलता रहेगा।"],
      ["KALKI मेरी आवाज़ क्यों नहीं सुनता?", "Windows में माइक्रोफ़ोन की अनुमति जाँचें और KALKI की वॉइस सेटिंग में सही माइक्रोफ़ोन और टॉक की चुनें।"],
      ["क्लाउड व्यस्त है तो क्या करूँ?", "थोड़ी देर बाद फिर कोशिश करें। लंबा अनुरोध छोटे हिस्सों में बाँटें। ऑफ़लाइन कमांड अब भी चलेंगे।"],
    ],
  },
  de: {
    tokens: "Tokens", testMode: "Testmodus",
    requirements: "Vor der Installation",
    disk: "Du brauchst etwa 1 GB freien Speicher unter Windows 10 oder 11 (64 Bit) und ein Mikrofon für Sprachbefehle.",
    network: "Apps und Lautstärke steuerst du offline. Anmeldung, Käufe und Cloud-KI brauchen eine Internetverbindung.",
    updates: "Der Microsoft Store verwaltet Updates. Auf getkalki.xyz findest du den direkten Installer mit automatischen Updates.",
    daily: "Tägliche Cloud-Limits", messages: "KI-Nachrichten", voice: "Sprachanfragen", monthly: "Monatlich", annual: "Jährlich",
    perYear: "einmal pro Jahr", select: "Wählen", current: "Aktueller Tarif", included: "Enthalten",
    trial: "Neue Konten testen Ultra drei Tage ohne Kreditkarte.", founder: "Die ersten 100 zahlenden Mitglieder erhalten ein persönliches Online-Gespräch mit dem Gründer.",
    terms: "Zahlung über Razorpay. Automatische Verlängerung bis zur Kündigung. Eine volle Erstattung kannst du innerhalb von 24 Stunden nach der ersten Zahlung beantragen.",
    paymentPending: "Zahlung wird geprüft. Bitte nicht erneut bezahlen.", back: "Zurück zu den Tarifen", retry: "Preise erneut laden",
    help: [
      ["Wo finde ich meine Pakete?", "Melde dich mit demselben Konto an. Öffne deine Sammlung im Marktplatz und installiere das Paket in KALKI."],
      ["Wie kündige ich?", "Deaktiviere die Verlängerung im Abrechnungsbereich deines Kontos. Dein Tarif bleibt bis zum Ende des bezahlten Zeitraums aktiv."],
      ["Warum hört KALKI mich nicht?", "Prüfe den Mikrofonzugriff in Windows sowie Mikrofon und Sprechtaste in den Spracheinstellungen von KALKI."],
      ["Was mache ich, wenn die Cloud ausgelastet ist?", "Warte kurz und teile lange Anfragen in kleinere Schritte auf. Offline-Befehle bleiben verfügbar."],
    ],
  },
  es: {
    tokens: "Tokens", testMode: "Modo de prueba",
    requirements: "Antes de instalar",
    disk: "Necesitas aproximadamente 1 GB libre en Windows 10 u 11 de 64 bits y un micrófono para los comandos de voz.",
    network: "Abre aplicaciones y ajusta el volumen sin conexión. El inicio de sesión, las compras y la IA en la nube necesitan Internet.",
    updates: "Microsoft Store gestiona las actualizaciones. getkalki.xyz ofrece el instalador directo con actualizaciones automáticas.",
    daily: "Límites diarios de la nube", messages: "Mensajes de IA", voice: "Consultas de voz", monthly: "Mensual", annual: "Anual",
    perYear: "en un pago anual", select: "Elegir", current: "Plan actual", included: "Incluido",
    trial: "Las cuentas nuevas prueban Ultra durante tres días sin tarjeta.", founder: "Los primeros 100 miembros de pago reciben una reunión privada en línea con el fundador.",
    terms: "Pago mediante Razorpay. Renovación automática hasta que canceles. Puedes solicitar un reembolso total en las 24 horas posteriores al primer pago.",
    paymentPending: "Estamos comprobando el pago. No vuelvas a pagar.", back: "Volver a los planes", retry: "Volver a cargar precios",
    help: [
      ["¿Dónde están mis paquetes?", "Inicia sesión con la misma cuenta. Abre tu colección en el mercado e instala el paquete en KALKI."],
      ["¿Cómo cancelo mi plan?", "Desactiva la renovación en la sección de facturación de tu cuenta. Conservas el acceso hasta el final del periodo pagado."],
      ["¿Por qué no me oye KALKI?", "Comprueba los permisos del micrófono en Windows y el micrófono y la tecla para hablar en los ajustes de voz de KALKI."],
      ["¿Qué hago si la nube está ocupada?", "Espera un momento y divide las solicitudes largas en pasos más pequeños. Los comandos sin conexión siguen disponibles."],
    ],
  },
  fr: {
    tokens: "Jetons", testMode: "Mode test",
    requirements: "Avant l’installation",
    disk: "Prévoyez environ 1 Go d’espace libre sous Windows 10 ou 11 (64 bits) et un microphone pour les commandes vocales.",
    network: "Ouvrez vos applications et réglez le volume hors ligne. L’identification, les achats et l’IA en ligne nécessitent Internet.",
    updates: "Le Microsoft Store gère les mises à jour. Le programme d’installation autonome avec mises à jour automatiques est disponible sur getkalki.xyz.",
    daily: "Quotas quotidiens en ligne", messages: "Messages IA", voice: "Requêtes vocales", monthly: "Mensuel", annual: "Annuel",
    perYear: "en un paiement annuel", select: "Choisir", current: "Formule actuelle", included: "Inclus",
    trial: "Les nouveaux comptes peuvent essayer Ultra trois jours sans carte bancaire.", founder: "Les 100 premiers membres payants bénéficient d’un entretien individuel en ligne avec le fondateur.",
    terms: "Paiement via Razorpay. Renouvellement automatique jusqu’à résiliation. Remboursement intégral sur demande dans les 24 heures suivant le premier paiement.",
    paymentPending: "Paiement en cours de vérification. Ne payez pas à nouveau.", back: "Retour aux formules", retry: "Recharger les tarifs",
    help: [
      ["Où retrouver mes packs ?", "Connectez-vous avec le même compte. Ouvrez votre collection dans la boutique et installez le pack dans KALKI."],
      ["Comment résilier mon abonnement ?", "Désactivez le renouvellement dans la rubrique facturation de votre compte. Vous gardez votre accès jusqu’à la fin de la période payée."],
      ["Pourquoi KALKI ne m’entend pas ?", "Vérifiez l’accès au micro dans Windows, puis le micro et la touche de parole dans les paramètres vocaux de KALKI."],
      ["Que faire si le service est occupé ?", "Patientez un instant. Découpez les longues demandes en plusieurs étapes. Les commandes hors ligne restent disponibles."],
    ],
  },
  ja: {
    tokens: "トークン", testMode: "テストモード",
    requirements: "インストールの準備",
    disk: "64 ビット版 Windows 10 または 11 で約 1 GB の空き容量が必要です。音声操作にはマイクを使います。",
    network: "アプリの起動や音量の変更はオフラインで可能です。ログイン、購入、クラウド AI にはインターネット接続が必要です。",
    updates: "更新は Microsoft Store が管理します。単体インストーラーと自動更新は getkalki.xyz から提供されます。",
    daily: "クラウドの 1 日の上限", messages: "AI メッセージ", voice: "音声リクエスト", monthly: "月払い", annual: "年払い",
    perYear: "年に一度の一括払い", select: "選択", current: "現在のプラン", included: "含まれています",
    trial: "新規アカウントはカード登録なしで Ultra を 3 日間試せます。", founder: "最初の有料会員 100 名は創業者と個別にオンラインで面談できます。",
    terms: "Razorpay で決済します。解約まで自動更新されます。初回決済から 24 時間以内に全額返金を申請できます。",
    paymentPending: "お支払いを確認中です。再度支払わないでください。", back: "プランに戻る", retry: "料金を再読み込み",
    help: [
      ["入手したパックはどこにありますか？", "同じアカウントでログインし、マーケットプレイスのコレクションから KALKI にインストールします。"],
      ["プランを解約するには？", "アカウントの請求画面で更新を停止します。お支払い済みの期間が終わるまでは引き続き利用できます。"],
      ["音声に反応しないときは？", "Windows のマイクへのアクセス許可と、KALKI の音声設定でマイクと音声入力キーを確認してください。"],
      ["クラウドが混雑しているときは？", "しばらく待ってから、長い依頼を短い手順に分けてください。オフライン操作は引き続き使えます。"],
    ],
  },
  nl: {
    tokens: "Tokens", testMode: "Testmodus",
    requirements: "Voor je begint",
    disk: "Zorg voor ongeveer 1 GB vrije ruimte op Windows 10 of 11 (64 bits). Voor spraakopdrachten heb je een microfoon nodig.",
    network: "Apps openen en het volume regelen kan offline. Voor aanmelden, aankopen en cloud-AI heb je internet nodig.",
    updates: "De Microsoft Store verzorgt updates. Via getkalki.xyz download je de directe installer met automatische updates.",
    daily: "Dagelijkse cloudlimieten", messages: "AI-berichten", voice: "Spraakopdrachten", monthly: "Maandelijks", annual: "Jaarlijks",
    perYear: "eenmaal per jaar", select: "Kies", current: "Huidig abonnement", included: "Inbegrepen",
    trial: "Nieuwe accounts proberen Ultra drie dagen zonder betaalkaart.", founder: "De eerste 100 betalende leden krijgen een persoonlijk onlinegesprek met de oprichter.",
    terms: "Betaling via Razorpay. Je abonnement wordt automatisch verlengd totdat je opzegt. Binnen 24 uur na je eerste betaling kun je het volledige bedrag terugvragen.",
    paymentPending: "We controleren je betaling. Betaal niet opnieuw.", back: "Terug naar abonnementen", retry: "Prijzen opnieuw laden",
    help: [
      ["Waar vind ik mijn pakketten?", "Meld je aan met hetzelfde account. Open je verzameling op de marktplaats en installeer het pakket in KALKI."],
      ["Hoe zeg ik mijn abonnement op?", "Stop de verlenging via de facturering in je account. Je houdt toegang tot het einde van de betaalde periode."],
      ["Waarom hoort KALKI me niet?", "Controleer de microfoonrechten in Windows en de microfoon en spreektoets in de spraakinstellingen van KALKI."],
      ["Wat als de cloud bezet is?", "Wacht even en verdeel lange opdrachten in kleinere stappen. Offline opdrachten blijven werken."],
    ],
  },
} as const satisfies Record<LocaleCode, Sections>;
