// Some device responses contain literal control characters inside JSON strings.
// Escape only those characters; do not guess missing keys/quotes or change values.
// Callers must still enforce their complete schema and exact source grounding.
export function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    try {
      let quoted = false;
      let escaped = false;
      let normalized = "";
      for (const char of text) {
        if (quoted && char.charCodeAt(0) < 32) {
          if (escaped)
            throw new Error("Ambiguous JSON escape in model response.");
          normalized += JSON.stringify(char).slice(1, -1);
          continue;
        }
        normalized += char;
        if (escaped) {
          escaped = false;
          continue;
        }
        if (quoted && char === "\\") {
          escaped = true;
          continue;
        }
        if (char === '"') quoted = !quoted;
      }
      return JSON.parse(normalized);
    } catch {
      throw new Error("The AI response was not valid JSON. Try again.");
    }
  }
}
