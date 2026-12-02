/**
 * Finds a "#channel" token being typed at the end of a title: a "#" at the
 * start or after whitespace, followed by non-space characters up to the end.
 * Returns where the "#" is and what follows it.
 */
export function findChannelToken(
  text: string
): { start: number; query: string } | null {
  const match = /(^|\s)#([^\s#]*)$/.exec(text);
  if (!match) return null;
  const start = match.index + match[1]!.length;
  return { start, query: match[2]! };
}
