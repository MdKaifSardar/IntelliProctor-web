/**
 * Safely isolates a JSON object from a string that might contain 
 * markdown blocks or trailing conversational text.
 */
export function extractJson(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start === -1 || end === -1 || end < start) {
    return text;
  }

  return text.substring(start, end + 1);
}
