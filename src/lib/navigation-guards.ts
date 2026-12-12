/**
 * Navigation is allowed only when every registered guard allows it.
 */
export function canPassNavigationGuards(
  guards: Iterable<() => boolean>,
): boolean {
  for (const guard of guards) {
    if (!guard()) return false;
  }

  return true;
}
