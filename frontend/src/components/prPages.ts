// How PR items are laid out on printed pages. Shared by the PR template and the
// page counters on the preview dialogs, so the "Page X of N" controls and the
// printout always agree.

export const PR_PAGE_BREAK_MARKER = "__PR_PAGE_BREAK__"

// Same grid as the PR table in the New/Update Request forms: 28 rows per page,
// the last one being TOTAL / SUB-TOTAL. From page 2 on, the first row is
// "BALANCED FORWARDED", so a page holds 27 items on page 1 and 26 after that.
export const PR_ROWS_PER_PAGE = 27
const PR_FIRST_PAGE_ITEMS = PR_ROWS_PER_PAGE
const PR_NEXT_PAGE_ITEMS = PR_ROWS_PER_PAGE - 1

export function isPrPageBreak(item: { description?: unknown } | null | undefined): boolean {
  return String(item?.description || "").trim() === PR_PAGE_BREAK_MARKER
}

/**
 * Splits PR items into printed pages. Saved page breaks are kept; a page that
 * still holds more items than fit is split further, so no item is ever hidden.
 */
export function splitPrPages<T extends { description?: unknown }>(rawItems: T[] | null | undefined): T[][] {
  const items = Array.isArray(rawItems) ? rawItems : []

  const groups: T[][] = [[]]
  for (const it of items) {
    if (isPrPageBreak(it)) groups.push([])
    else groups[groups.length - 1].push(it)
  }

  const pages: T[][] = []
  for (const group of groups) {
    let rest = group
    do {
      const capacity = pages.length === 0 ? PR_FIRST_PAGE_ITEMS : PR_NEXT_PAGE_ITEMS
      pages.push(rest.slice(0, capacity))
      rest = rest.slice(capacity)
    } while (rest.length > 0)
  }
  return pages
}
