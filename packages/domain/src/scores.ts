/**
 * Scores arrive from the API already truncated to two decimals as text
 * (PostgREST returns numeric as JSON numbers which lose precision beyond
 * ~15 digits, so views cast to ::text). Render as-is; never re-parse or
 * round. The only allowed transform is padding to two decimals.
 */
export function scoreText(score: string): string {
  const trimmed = score.trim();
  if (/^-?\d+$/.test(trimmed)) return `${trimmed}.00`;
  return trimmed;
}
