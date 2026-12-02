import { useCallback, useEffect, useMemo, useState } from "react"

type Id = string | number

/**
 * Tracks a set of selected row ids for a table.
 * `allIds` is every row the user could select (e.g. the filtered list, across pages);
 * ids that disappear from it (deleted, filtered out, office changed) are dropped automatically.
 */
export function useRowSelection<T extends Id>(allIds: T[]) {
  const [selected, setSelected] = useState<Set<T>>(() => new Set())

  const allKey = allIds.join("\u0001")
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev
      const valid = new Set(allIds)
      const next = new Set([...prev].filter((id) => valid.has(id)))
      return next.size === prev.size ? prev : next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allKey])

  const isSelected = useCallback((id: T) => selected.has(id), [selected])

  const toggle = useCallback((id: T) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  /** Header checkbox: selects/unselects the given (usually visible-page) ids. */
  const togglePage = useCallback((pageIds: T[]) => {
    setSelected((prev) => {
      const next = new Set(prev)
      const allOn = pageIds.length > 0 && pageIds.every((id) => next.has(id))
      for (const id of pageIds) {
        if (allOn) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }, [])

  const selectAll = useCallback(() => setSelected(new Set(allIds)), [allIds])
  const clear = useCallback(() => setSelected(new Set()), [])

  const pageState = useCallback(
    (pageIds: T[]): { checked: boolean; indeterminate: boolean } => {
      const count = pageIds.filter((id) => selected.has(id)).length
      return { checked: pageIds.length > 0 && count === pageIds.length, indeterminate: count > 0 && count < pageIds.length }
    },
    [selected]
  )

  const selectedIds = useMemo(() => [...selected], [selected])

  return { selected, selectedIds, count: selected.size, isSelected, toggle, togglePage, selectAll, clear, pageState }
}

export type RowSelection<T extends Id> = ReturnType<typeof useRowSelection<T>>

/**
 * Calls DELETE `${baseUrl}/${id}` for each id (a few at a time) and reports how many
 * succeeded. Uses the existing single-delete endpoints so server-side checks still apply.
 */
export async function deleteManyByIds<T extends Id>(
  baseUrl: string,
  ids: T[],
  concurrency = 4
): Promise<{ deleted: T[]; failed: { id: T; message: string }[] }> {
  const token = localStorage.getItem("token")
  const deleted: T[] = []
  const failed: { id: T; message: string }[] = []
  let cursor = 0

  async function worker() {
    while (cursor < ids.length) {
      const id = ids[cursor++]
      try {
        const res = await fetch(`${baseUrl}/${encodeURIComponent(String(id))}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) {
          const text = await res.text().catch(() => "")
          let message = text
          try {
            const parsed = JSON.parse(text) as { message?: string; error?: string }
            message = parsed.message || parsed.error || text
          } catch {
            /* plain text */
          }
          failed.push({ id, message: message || `HTTP ${res.status}` })
        } else {
          deleted.push(id)
        }
      } catch (e) {
        failed.push({ id, message: e instanceof Error ? e.message : "Network error" })
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker))
  return { deleted, failed }
}
