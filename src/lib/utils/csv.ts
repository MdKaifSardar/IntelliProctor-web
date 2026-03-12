/**
 * Parse a CSV string of candidate emails.
 * Accepts formats:
 *   - One email per line
 *   - Comma-separated
 *   - CSV with header row (email column)
 * Returns deduplicated, validated email list.
 */
export function parseCandidateCSV(raw: string): {
  valid: string[];
  invalid: string[];
} {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];

  // Split by newlines, then by commas
  const lines = raw.split(/[\r\n]+/).filter((l) => l.trim());

  for (const line of lines) {
    const parts = line.split(",").map((p) => p.trim().toLowerCase());
    for (const part of parts) {
      // Skip header-like values
      if (
        !part ||
        part === "email" ||
        part === "e-mail" ||
        part === "email address"
      )
        continue;

      // Remove surrounding quotes
      const cleaned = part.replace(/^["']|["']$/g, "");

      if (seen.has(cleaned)) continue;
      seen.add(cleaned);

      if (emailRegex.test(cleaned)) {
        valid.push(cleaned);
      } else {
        invalid.push(cleaned);
      }
    }
  }

  return { valid, invalid };
}
