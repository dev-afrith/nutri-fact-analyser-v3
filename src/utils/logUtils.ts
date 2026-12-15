export const DEFAULT_FOOD_LOG_LIMIT = 3;

export function sliceVisibleEntries<T>(
  entries: T[],
  expanded: boolean,
  limit: number = DEFAULT_FOOD_LOG_LIMIT
): {
  visibleEntries: T[];
  hasOverflow: boolean;
  hiddenCount: number;
} {
  if (limit <= 0) {
    return {
      visibleEntries: expanded ? entries : [],
      hasOverflow: entries.length > 0,
      hiddenCount: entries.length,
    };
  }
  const hasOverflow = entries.length > limit;
  const visibleEntries = expanded || !hasOverflow ? entries : entries.slice(0, limit);
  const hiddenCount = hasOverflow ? entries.length - limit : 0;

  return {
    visibleEntries,
    hasOverflow,
    hiddenCount,
  };
}
