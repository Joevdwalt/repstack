export function moveItem<T>(items: T[], from: number, direction: -1 | 1): boolean {
  const to = from + direction;
  if (!Number.isInteger(from) || from < 0 || from >= items.length || to < 0 || to >= items.length) return false;
  [items[from], items[to]] = [items[to], items[from]];
  return true;
}

export function moveControls(kind: "exercise" | "set", index: number, count: number): string {
  return (["up", "down"] as const).map(direction => {
    const disabled = direction === "up" ? index === 0 : index === count - 1;
    const label = `Move ${kind} ${index + 1} ${direction}`;
    return `<button type="button" class="reorder-button" data-act="${kind}-${direction}" aria-label="${label}" title="${label}"${disabled ? " disabled" : ""}><span aria-hidden="true">${direction === "up" ? "↑" : "↓"}</span></button>`;
  }).join("");
}
