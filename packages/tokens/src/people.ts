const PALETTE = ["#0e7490", "#7c3aed", "#047857", "#b45309", "#be123c", "#1d4ed8", "#4d7c0f", "#a21caf"];

/** Stały kolor dla tej samej osoby: z sumy kodów znaków adresu albo imienia. */
export function avatarColor(seed: string): string {
  let hash = 0;
  for (const char of seed.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length] ?? PALETTE[0]!;
}

/** Inicjały z imienia i nazwiska albo z adresu e-mail. */
export function initials(name: string): string {
  const words = name
    .replace(/<.*>/, "")
    .replace(/@.*/, "")
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words[words.length - 1]![0]] : [words[0]?.[0], words[0]?.[1]];
  return letters.filter(Boolean).join("").toUpperCase() || "?";
}
