/**
 * After an Undo, reload every list the undone action could have changed. Each reload runs even if
 * another fails. Returns the names of the ones that failed, so the screen can say so.
 */
export async function refreshAfterUndo(reloads: Record<"activity" | "switches" | "approvals" | "records", () => unknown>) {
  const names = Object.keys(reloads) as (keyof typeof reloads)[];
  const results = await Promise.allSettled(names.map(async (name) => reloads[name]()));
  return names.filter((_, index) => results[index].status === "rejected");
}
