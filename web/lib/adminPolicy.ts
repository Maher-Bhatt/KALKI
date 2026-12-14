export function activeAdminAccount(sessionId: string, user: { id: string; banned: boolean; locked: boolean }) {
  return Boolean(sessionId) && sessionId === user.id && user.banned === false && user.locked === false;
}

export function maskContact(value: string) {
  const at = value.lastIndexOf("@");
  if (at < 1 || at === value.length - 1) return "Private account";
  return value[0] + "•••@" + value.slice(at + 1);
}

/** Quote cells and ensure spreadsheet apps treat imported labels as plain text. */
export function csvCell(value: string | number | null) {
  const text = String(value ?? "");
  const safe = /^[\s\uFEFF]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
