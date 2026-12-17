export type InputTokenType =
  | "text"
  | "space"
  | "shift"
  | "enter"
  | "click"
  | "backspace";

export interface InputToken {
  type: InputTokenType;
  value: string;
}

/**
 * Reconstructs only the typed text, numbers, symbols, spaces, and newlines
 * in their exact chronological order (excluding modifier/action tags like shift/click).
 */
export function buildPlainTextFromTokens(tokens: InputToken[]): string {
  let out = "";
  for (const token of tokens) {
    if (token.type === "text") {
      out += token.value;
    } else if (token.type === "space") {
      out += " ";
    } else if (token.type === "enter") {
      out += "\n";
    }
  }
  return out;
}

/**
 * Returns true only if the token list contains at least one typed character
 * (letter, number, or symbol). Clicks, shifts, spaces, and enters alone do not
 * count as starting a text input cycle.
 */
export function hasTextInput(tokens: InputToken[]): boolean {
  return tokens.some((token) => token.type === "text" && token.value.length > 0);
}

const VALID_TOKEN_TYPES = new Set<InputTokenType>([
  "text",
  "space",
  "shift",
  "enter",
  "click",
  "backspace",
]);

export function sanitizeTokens(raw: unknown): InputToken[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: InputToken[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const type = (item as { type?: unknown }).type;
    const value = (item as { value?: unknown }).value;
    if (
      typeof type === "string" &&
      VALID_TOKEN_TYPES.has(type as InputTokenType) &&
      typeof value === "string"
    ) {
      cleaned.push({
        type: type as InputTokenType,
        value: value.slice(0, 100000),
      });
    }
  }
  return cleaned;
}
