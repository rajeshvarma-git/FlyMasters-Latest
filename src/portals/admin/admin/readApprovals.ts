export interface ApprovalQueue<T, D> {
  transfers?: T[];
  deletions?: D[];
  count?: number;
}

// The transfers endpoint caps its visible list. Count requests, not the cases in each transfer.
export async function readApprovals<T, D>(get: <R>(path: string) => Promise<R>): Promise<ApprovalQueue<T, D>> {
  const [work,accounts] = await Promise.allSettled([
    get<{items:T[]; total?:number}>("/super/transfer-requests?status=pending"),
    get<D[]>("/config/deletion-requests"),
  ]);
  const transfers = work.status === "fulfilled" ? work.value : undefined;
  const deletions = accounts.status === "fulfilled" ? accounts.value : undefined;
  return {
    transfers: transfers?.items,
    deletions,
    count: transfers && deletions ? (transfers.total ?? transfers.items.length) + deletions.length : undefined,
  };
}
