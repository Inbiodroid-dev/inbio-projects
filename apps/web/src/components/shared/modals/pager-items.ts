export type PagerItem = number | "gap";

// Page numbers (1-based) to show, like a video site's pager: the first and last
// pages, the current one with its neighbours, and a gap where pages are hidden.
export function pagerItems(total: number, current: number): PagerItem[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set(
    [1, total, current - 1, current, current + 1].filter(
      (page) => page >= 1 && page <= total,
    ),
  );
  const sorted = [...pages].sort((a, b) => a - b);
  const items: PagerItem[] = [];
  for (const [index, page] of sorted.entries()) {
    const previous = sorted[index - 1];
    if (previous !== undefined && page - previous > 1) {
      items.push(page - previous === 2 ? page - 1 : "gap");
    }
    items.push(page);
  }
  return items;
}
