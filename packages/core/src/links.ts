export function resolveLink(target: string, ids: readonly string[]): string | undefined {
  if (ids.includes(target)) return target;
  const basename = (value: string) => value.split(/[\\/]/).pop()!.replace(/\.md$/i, '');
  const name = basename(target);
  const matches = ids.filter((id) => basename(id) === name);
  return matches.length === 1 ? matches[0] : undefined;
}
