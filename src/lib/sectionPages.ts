// Preserve tab order. Prefer the fewest pages, then the most even use of space.
// An unusually long label gets a page of its own.
export function sectionPages(widths: number[], available: number, gap: number) {
  const best = new Array<{ ends: number[]; waste: number }>(widths.length + 1)
  best[widths.length] = { ends: [], waste: 0 }
  for (let start = widths.length - 1; start >= 0; start--) {
    let used = 0
    for (let end = start + 1; end <= widths.length; end++) {
      used += widths[end - 1] + (end === start + 1 ? 0 : gap)
      if (used > available && end > start + 1) break
      const next = best[end]
      const waste = (available - used) ** 2 + next.waste
      const prior = best[start]
      if (
        !prior ||
        next.ends.length + 1 < prior.ends.length ||
        (next.ends.length + 1 === prior.ends.length && waste < prior.waste)
      )
        best[start] = { ends: [end, ...next.ends], waste }
    }
  }
  return best[0].ends
}
