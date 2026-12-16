/**
 * Builds a URL-safe slug from a display name.
 */
export function generateSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Returns a unique slug derived from `name`.
 * If the base slug is taken, appends `-2`, `-3`, ... until free.
 */
export async function ensureUniqueSlug(
  name: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = generateSlug(name) || 'item';
  if (!(await isTaken(base))) {
    return base;
  }

  let suffix = 2;
  while (await isTaken(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}
