/** Keep timings independent of captions so switching languages never loses the scene. */
export const scenes = [
  ["bolt", 6, "KALKI  /  Windows"],
  ["mic", 9, "Voice + Chat"],
  ["start", 11, "Live Copilot   /   1 of 6"],
  ["sheet", 10, "Live Copilot   /   2 of 6"],
  ["result", 9, "Live Copilot   /   3 of 6"],
  ["act", 10, "Live Copilot   /   4 of 6"],
  ["draft", 11, "Live Copilot   /   5 of 6"],
  ["stop", 11, "Live Copilot   /   6 of 6"],
  ["vision", 9, "Screen Vision"],
  ["notch", 9, "Notch"],
  ["timer", 9, "Planner + Focus"],
  ["music", 9, "Music + Study Mode"],
  ["routine", 9, "Routines + Integrations"],
  ["pets", 9, "Bolt + Marketplace"],
  ["shield", 10, "Shield   /   Windows"],
  ["stack", 10, "Memory + Sync"],
  ["activity", 9, "Activities + Screen Time"],
  ["finish", 8, "KALKI   /   2.5.1"],
] as const;

export type Scene = typeof scenes[number][0];
export type Captions = Record<Scene, [title: string, text: string]>;

export const timeline = scenes.map(([id, duration, label], index) => ({
  id, duration, label, start: scenes.slice(0, index).reduce((sum, row) => sum + row[1], 0),
}));
export const duration = timeline.reduce((sum, scene) => sum + scene.duration, 0);
export const liveStart = timeline.findIndex(({ id }) => id === "start");
export const timecode = (t: number) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

export const english: Captions = {
  bolt: ["Meet Bolt.", "How many shipping labels do you need today? Follow Bolt as KALKI helps you check an order sheet and plan your afternoon."],
  mic: ["Say it or type it.", "Hold your talk key, say “Open Calculator” and release. Many PC commands run locally. Change your voice and language in Settings or type in Chat."],
  start: ["Start Live Copilot.", "On Pro or Ultra, connect to the internet and select Live Copilot on Home. Hide private windows first. Live can stream your mic and primary screen to the cloud."],
  sheet: ["“Show only paid orders.”", "With the sheet visible, ask “Where is the filter? Explain only.” Or ask Live to click the filter and choose Paid. Supported actions can run immediately."],
  result: ["“How many labels?”", "Ask a follow-up by voice or text. Live can read the filtered sheet. Check the visible rows before printing. A01 needs six labels and A03 needs four."],
  act: ["“Open File Explorer.”", "Live can open apps, scroll, click and type. Watch the active window. If a control is protected, finish that step yourself."],
  draft: ["Keep it a draft.", "Say “Draft only. Do not send.” Check the recipient. A send request or even “yes” after a recent draft can submit the message without another prompt."],
  stop: ["End the session.", "Interrupt cuts a reply short. Stop sharing hides your screen while the mic can stay on. Stop Live ends the session. It cannot undo completed actions."],
  vision: ["Just one question?", "On Pro or Ultra, Screen Vision sends a single screenshot for an answer. Hide sensitive details before asking about a toolbar or error."],
  notch: ["Stay in your window.", "Hover at the top edge for music, timers, quick settings, clipboard history and a file shelf. Pin it open or let it fold away."],
  timer: ["Set aside 25 minutes.", "Add a task, note or reminder in Planner. Start Focus to quiet notifications and keep the countdown in the notch."],
  music: ["Choose a soundtrack.", "Study Mode pairs a timer with six offline recordings. For other music, name your player. Spotify, Apple Music and YouTube may need a connection."],
  routine: ["One phrase, three steps.", "Create a routine to open notes, set the volume and start focus. Trigger it by voice or on a schedule. Connect a calendar to bring events into your day."],
  pets: ["Give Bolt a home.", "Drag a pet onto the desktop or dock it in the notch. Try 15 free palettes, change the scene or find more companions in the Marketplace."],
  shield: ["Check before you open.", "Use Shield to inspect a link, review clipboard warnings or run a Microsoft Defender scan. An unavailable check gives no verdict."],
  stack: ["Choose what follows you.", "Review, edit or delete memories. Account sync can carry your chats and preferences between PCs. Cloud requests still send relevant content when sync is off."],
  activity: ["See what changed.", "Review actions and failures in Activities. Undo supported changes. Screen Time groups local app use by category so you can review your day."],
  finish: ["Your turn.", "Start free on Windows or explore the Mac and Linux betas. Try the practice sheet on page 13 of the Product Book."],
};
