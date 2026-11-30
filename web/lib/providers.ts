/** Sign-in providers the desktop app may ask for directly (its own buttons). Shared by server and client. */
export const DESKTOP_PROVIDERS = ["oauth_google", "oauth_github", "oauth_discord", "oauth_microsoft"] as const;
export type DesktopProvider = (typeof DESKTOP_PROVIDERS)[number];
