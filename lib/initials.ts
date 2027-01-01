/** First and last initials: "Amina Yusuf" is AY, "Musa" is M, nothing is "?". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  const last = words.length > 1 ? words[words.length - 1] : "";
  return [words[0], last].map((w) => [...w][0] ?? "").join("").toUpperCase();
}
