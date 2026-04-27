/**
 * Truncates a string to a specific number of words.
 * Useful for creating clean, scannable labels for long question texts.
 */
export const getTruncatedLabel = (text: string, wordCount: number = 3): string => {
  if (!text) return "";
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);
  if (words.length <= wordCount) return text;
  return words.slice(0, wordCount).join(" ") + "...";
};
