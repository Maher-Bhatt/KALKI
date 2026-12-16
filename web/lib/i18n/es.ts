import type { LocalizedPageContent } from "./types.ts";

export const ES_CONTENT: LocalizedPageContent = {
  code: "es",
  nativeName: "Español",
  englishName: "Spanish",
  ogLocale: "es_ES",
  homeLabel: "Inicio",
  breadcrumbName: "Asistente de voz IA en español",

  heroStatusRight: "Windows 10 · 11 · Gratis",
  heroBadgeText: "Música por app, detección inteligente de enlaces y tour con tu mascota",
  heroTitleStart: "Tu escritorio,",
  heroTitleAccent: "con vida.",
  heroIntro:
    "KALKI es el asistente de IA que vive en tu PC con Windows. Mantén una tecla y habla. Música, temporizadores y ajustes rápidos esperan en un notch superior, y una mascota te acompaña en la barra de tareas.",
  ctaDownload: "Descargar para Windows",
  ctaWatchReel: "Verlo en acción",
  heroSubnote: "Gratis · Windows 10 y 11 · Sin claves API",
  scrollLabel: "Desplazar",
  storePrefix: "Consíguelo en",
  storeComingSoon: "Próximamente en Microsoft Store",
  stageAriaLabel: "KALKI en un escritorio Windows: el notch superior, una escena animada y Bolt",
  notchPill: { nowPlaying: "Reproduciendo", listening: "Escuchando…", timer: "Temporizador" },

  marqueeWords: ["Pulsa para hablar", "El notch", "Escenas en vivo", "Mascotas", "Planificador", "Shield"],

  reelEyebrow: "Demostración",
  reelTitleStart: "App real. ",
  reelTitleAccent: "Sin montajes.",
  reelIntro: "Treinta segundos grabados directamente de KALKI: voz, el notch, doce escenas y toda la pandilla.",
  reelCopy: {
    label: "Grabado desde la app · sin montajes",
    play: "Ver vídeo",
    pause: "Pausar",
    ariaVideo: "Vídeo de KALKI: voz, notch, escenas en vivo y mascotas de escritorio",
    ariaPlay: "Reproducir vídeo",
    ariaPause: "Pausar vídeo",
  },

  facts: [
    { n: 12, label: "Escenas en vivo", note: "Desde Campfire Night hasta Deep Space. Campfire es gratis." },
    { n: 6, label: "Mascotas de escritorio", note: "Bolt, gato, perro, zorro, conejo y panda. Todos bailan." },
    { n: 15, label: "Paletas de color", note: "El notch y la ventana principal siguen el estilo que elijas." },
    { n: 12, label: "Mosaicos del notch", note: "Música, enfoque, próximo evento, portapapeles, estado del PC y más." },
  ],

  newEyebrow: "Novedades 2.4.1",
  newTitleStart: "Más listo, ",
  newTitleAccent: "seguro",
  newTitleEnd: " y cercano.",
  newIntro: "La actualización en cuatro líneas. El resto está en el registro de cambios.",
  newBadgePrefix: "Nuevo",
  newItems: [
    { title: "La música va donde tú digas", text: "“Pon lo-fi en Spotify”, “…en YouTube” o “…en Apple Music”: KALKI abre esa aplicación exacta." },
    { title: "Caza los enlaces falsos", text: "El análisis detecta marcas suplantadas, enlaces acortados y dominios recién creados antes del clic." },
    { title: "Un recorrido con tu mascota", text: "¿Nuevo en KALKI? Tu mascota te guía en voz alta por cada pantalla. Repítelo desde Ajustes." },
    { title: "Actualizaciones transparentes", text: "Consulta qué ha cambiado, sigue la barra de descarga y recibe un aviso cuando esté lista." },
  ],
  newLinkChangelog: "Registro completo",
  newLinkProofs: "Probar Shield 2.4.1 y música",

  voiceEyebrow: "Voz",
  voiceTitleStart: "Mantén una tecla. ",
  voiceTitleAccent: "Dilo.",
  voiceTitleEnd: " Suelta.",
  voiceIntro:
    "Cualquier tecla o botón del ratón puede ser tu botón para hablar. Órdenes como “sube el volumen a 40”, “abre Spotify” o “temporizador de 10 minutos” funcionan sin conexión. Las preguntas van a KALKI Cloud con voces neurales en español, inglés y 7 idiomas más.",
  voiceBullets: [
    "“Ponlo en Spotify, YouTube o Apple Music” abre ese reproductor directamente",
    "Comandos sin conexión para volumen, brillo, multimedia, apps, temporizadores y energía",
    "Voces regionales naturales en 9 idiomas sin necesidad de claves API",
  ],
  voiceLinkGlobal: "Voz global e idiomas",
  voiceLinkHindi: "Comandos en hindi y hinglish",
  voiceHoldToTalk: "Pulsa para hablar",
  voiceDemoLines: [
    ["“Abre Spotify”", "Abriendo Spotify."],
    ["“Volumen al 40”", "Volumen ajustado al 40."],
    ["“Temporizador de 10 minutos”", "Temporizador de 10 minutos activo."],
  ],

  notchEyebrow: "El notch",
  notchTitleStart: "Todo, a ",
  notchTitleAccent: "un gesto",
  notchTitleEnd: " de distancia.",
  notchIntro:
    "Una discreta píldora arriba de la pantalla que se despliega al pasar el cursor con música, temporizadores y controles. Adopta tu paleta y escena, y se oculta si ves algo en pantalla completa. Prueba un estilo:",
  notchDemo: {
    nowPlaying: "Reproduciendo",
    songTitle: "Tu música, desde cualquier reproductor",
    lyricsHint: "♪ letras sincronizadas aquí",
    timer: "Temporizador",
    timerLabel: "Pasta",
    holdToTalk: "Pulsa para hablar",
    volume: "Volumen",
    brightness: "Brillo",
    focus: "Enfoque",
    groupLabel: "Elige una paleta o escena para cambiar el color del notch",
    lookNames: {
      ember: "Noche Ámbar",
      rose: "Cuarzo Rosa",
      pookie: "Rosa Pookie",
      rain: "Lluvia Nocturna",
      aurora: "Auroras Boreales",
    },
  },
  notchLink: "Ver cómo funciona el notch en Windows",

  dayEyebrow: "Un día con KALKI",
  dayTitleStart: "No añade tareas a tu día. ",
  dayTitleAccent: "Te las quita de encima.",
  dayIntro: "Siete momentos de un día cualquiera y cómo te ayuda KALKI en cada uno.",
  moments: [
    { time: "8:00", problem: "Te despertaste tarde. ¿Qué toca hoy?", say: "Resumen del día.", win: "Tu agenda de un vistazo", scene: "golden" },
    { time: "9:30", problem: "Examen en dos días. El móvil no para.", say: "Enfoque de 25 minutos.", win: "No molestar activo, reloj arriba", scene: "blizzard" },
    { time: "11:00", problem: "Diez cosas pendientes y cero memoria.", say: "Recuérdame llamar a Sofía.", win: "Tarea y aviso en una frase", scene: "sakura" },
    { time: "13:30", problem: "Un “amigo” te envía un enlace raro.", say: "¿Es seguro este enlace?", win: "Analizado antes de abrirlo", scene: "matrix" },
    { time: "16:00", problem: "Saliendo de casa con las manos ocupadas.", say: "¿Qué tiempo hace?", win: "Respondido en voz alta", scene: "rain" },
    { time: "19:00", problem: "Día largo. Toca desconectar.", say: "Pon algo tranquilo en Spotify.", win: "Música en el notch, mascota bailando", scene: "synthwave", pet: "fox" },
    { time: "23:30", problem: "Por fin cierras el ordenador.", say: "Bloquea mi PC.", win: "Bloqueado. Tu mascota descansa.", scene: "space", pet: "cat" },
  ],

  scenesEyebrow: "Escenas en vivo",
  scenesTitleStart: "Un escritorio con ",
  scenesTitleAccent: "atmósfera propia.",
  scenesIntro:
    "Doce escenas ilustradas a mano que se mueven suavemente detrás de la ventana de KALKI. Campfire Night es gratis para todos; Pro desbloquea 5 escenas y Ultra las 12. Pasa el ratón por encima para verlas cobrar vida.",
  sceneCards: {
    campfire: { name: "Campfire Night", blurb: "Noche pixel art, luna llena y hoguera crepitante." },
    pookie: { name: "Pookie Pink", blurb: "Cielo rosado, nubes suaves, corazones y destellos." },
    rain: { name: "Midnight Rain", blurb: "Lluvia diagonal y reflejos nocturnos de la ciudad." },
    synthwave: { name: "Neon Drive", blurb: "Sol retro sobre una cuadrícula de neón infinita." },
    aurora: { name: "Northern Lights", blurb: "Cintas de aurora boreal sobre cumbres nevadas." },
    sakura: { name: "Sakura Dusk", blurb: "Atardecer rosado, montaña serena y pétalos cayendo." },
  },
  scenesMorePrefix: "Y 6 escenas más:",
  scenesMoreNames: "Amber Horizon, Deep Space, Bioluminescent Sea, Cyber Matrix, Obsidian Forge, Frost Cabin.",
  scenesLink: "Todas las escenas y paletas",

  petsEyebrow: "Mascotas de escritorio",
  petsTitleStart: "Conoce a ",
  petsTitleAccent: "la pandilla.",
  petsIntro:
    "Bolt pasea por la barra de tareas, baila al ritmo de tu música, duerme cuando descansas y se acopla en el notch. Vístelos con sudadera, gafas, reloj y zapatillas. Pro añade gato y perro; Ultra suma zorro, conejo y panda.",
  petNames: { bolt: "Bolt", cat: "Gato", dog: "Perro", fox: "Zorro", bunny: "Conejo", panda: "Panda" },
  petsLink: "Conoce a las 6 mascotas",

  everydayEyebrow: "Cada día",
  everydayTitle: "Todo lo demás, en una sola ventana serena.",
  everyday: [
    { icon: "calendar", title: "Organiza tu día", text: "Tareas, agenda y recordatorios en una barra rápida, sesiones de enfoque y rutinas." },
    { icon: "shield", title: "Shield", text: "Análisis con Defender, detector de enlaces falsos, guardia del portapapeles y cuarentena cifrada." },
    { icon: "clock", title: "Tiempo de pantalla", text: "Uso por app y categoría guardado en tu PC. Nunca se registran títulos de ventanas." },
    { icon: "bolt", title: "Controla tu PC", text: "Volumen, brillo, programas y energía por voz, con Deshacer si cambias de idea." },
    { icon: "music", title: "Música a tu ritmo", text: "Letras sincronizadas, listas, “ponlo en Spotify / YouTube / Apple Music” y mascota bailarina." },
    { icon: "lock", title: "Local primero", text: "Los comandos diarios corren en tu PC. Solo lo necesario viaja a la nube, con total transparencia." },
  ],
  everydayLink: "Todas las funciones",

  pricingEyebrow: "Precios",
  pricingTitleStart: "Gratis en tu PC. ",
  pricingTitleAccent: "Más",
  pricingTitleEnd: " cuando quieras.",
  pricingIntro:
    "Cada plan ejecuta la app completa en tu PC. Pro y Ultra amplían los mensajes de IA y turnos de voz diarios, y añaden mascotas y escenas. Cancela cuando quieras.",
  pricingCardCopy: {
    mostPopular: "Más popular",
    forever: "Plan gratuito",
    perMonth: "/ mes",
    outsideIndiaLabel: "fuera de la India / mes",
    inIndiaLabel: "en la India / mes",
    comparePlans: "Comparar planes",
    planLines: {
      free: ["30 mensajes IA · 15 turnos de voz al día", "Voz en inglés alojada, Bolt, Campfire Night y 15 paletas"],
      pro: ["250 mensajes IA · 100 turnos de voz al día", "3 mascotas, 5 escenas, Vision y Live Copilot"],
      ultra: ["800 mensajes IA · 350 turnos de voz al día", "Las 6 mascotas, 12 escenas y 15 paletas"],
    },
  },

  faqEyebrow: "Preguntas",
  faqTitle: "Lo que conviene saber",
  faqs: [
    {
      q: "¿KALKI es gratis?",
      a: "Sí. La app, el notch, Bolt, la escena Campfire, los comandos de voz sin conexión y todo lo que funciona en tu PC son gratis, con 30 mensajes IA y 15 turnos de voz al día. Pro y Ultra amplían esos límites y añaden mascotas y escenas.",
    },
    {
      q: "¿En qué versiones de Windows funciona?",
      a: "Windows 10 y Windows 11 de 64 bits — disponible en Microsoft Store (v2.4.1) y mediante instalador directo.",
    },
    {
      q: "¿Necesito mi propia clave API de IA?",
      a: "No. KALKI Cloud responde tus consultas dentro de la cuota diaria de tu plan. No hace falta configurar nada.",
    },
    {
      q: "¿Tiene KALKI relación con la película homónima?",
      a: "No. KALKI (getkalki.xyz) es un software independiente de escritorio para Windows sin relación con ninguna película.",
    },
    {
      q: "¿Qué sale de mi PC?",
      a: "Solo lo indispensable para la nube: tu cuenta, los mensajes que envías a la IA en la nube y tus chats sincronizados si activas la sincronización (cifrados por cuenta).",
    },
  ],
  faqMorePrefix: "Más detalles en las ",
  faqLinkLabel: "preguntas frecuentes",
  faqMoreMid: " o en la ",
  supportLinkLabel: "página de soporte",
  faqMoreSuffix: ".",
  languagesTitle: "Ver en otros idiomas",

  ctaTitleStart: "Dale vida a ",
  ctaTitleAccent: "tu escritorio.",
  ctaIntro: "KALKI es gratis para Windows 10 y 11. Inicia sesión, elige tu tecla y di hola.",
  ctaPlans: "Ver planes",

  planLabels: { free: "Free", pro: "Pro", ultra: "Ultra" },
};
