// Splits "MT|serial|signature" into its two parts.
// Returns null if the text is not in that format.
export function parseQr(text) {
  const parts = (text || "").trim().split("|");
  if (parts.length !== 3 || parts[0] !== "MT" || !parts[1] || !parts[2]) {
    return null;
  }
  return { serial: parts[1], signature: parts[2] };
}