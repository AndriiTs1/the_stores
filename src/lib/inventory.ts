import type { Prisma } from "@/generated/prisma/client";

export type StockAllocation = {
  levelId: string;
  quantity: number;
};

type InventoryWithLocation = { quantity: number; location: { sellsOnline: boolean } };

/** Stock that can be sold online = sum over locations flagged sellsOnline. */
export function onlineStock(inventory: InventoryWithLocation[]) {
  return inventory.reduce((sum, i) => sum + (i.location.sellsOnline ? i.quantity : 0), 0);
}

export const inventoryInclude = {
  inventory: { include: { location: { select: { sellsOnline: true } } } },
} satisfies Prisma.ProductVariantInclude;

/**
 * Take `quantity` units of a variant from online locations, largest stock first.
 * Must run inside a transaction. Returns false if there is not enough stock.
 */
export async function reserveStock(
  tx: Prisma.TransactionClient,
  storeId: string,
  variantId: string,
  quantity: number,
  allocation?: StockAllocation[],
): Promise<boolean> {
  if (
    !storeId ||
    !variantId ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0
  ) return false;

  const levels = await tx.inventoryLevel.findMany({
    where: {
      variantId,
      variant: {
        product: { storeId, status: "ACTIVE" },
      },
      location: { storeId, sellsOnline: true },
      quantity: { gt: 0 },
    },
    orderBy: { quantity: "desc" },
  });
  if (
    levels.reduce((sum, level) => sum + level.quantity, 0) <
    quantity
  ) return false;

  // Calculate the distribution before acquiring inventory write locks.
  const planned: StockAllocation[] = [];
  let left = quantity;

  for (const level of [...levels].sort((a, b) =>
    b.quantity - a.quantity || a.id.localeCompare(b.id)
  )) {
    if (left === 0) break;

    const take = Math.min(level.quantity, left);
    planned.push({ levelId: level.id, quantity: take });
    left -= take;
  }

  if (left !== 0) return false;

  // Reservation and restoration acquire inventory locks in the same order.
  for (const entry of [...planned].sort((a, b) =>
    a.levelId.localeCompare(b.levelId)
  )) {
    const take = entry.quantity;
    // Conditional update guards against two checkouts racing for the last item.
    const res = await tx.inventoryLevel.updateMany({
      where: {
        id: entry.levelId,
        variantId,
        variant: {
          product: { storeId, status: "ACTIVE" },
        },
        location: { storeId, sellsOnline: true },
        quantity: { gte: take },
      },
      data: { quantity: { decrement: take } },
    });
    // The caller must roll back the transaction on failure.
    if (res.count !== 1) return false;
  }

  allocation?.push(...planned);
  return true;
}

/**
 * Restore only the original reserved inventory records.
 * Must run inside the order cancellation transaction.
 */
export async function releaseStock(
  tx: Prisma.TransactionClient,
  storeId: string,
  variantId: string,
  quantity: number,
  allocation: unknown,
) {
  if (
    !storeId ||
    !variantId ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    !Array.isArray(allocation) ||
    allocation.length === 0
  ) {
    throw new Error("INVALID_STOCK_ALLOCATION");
  }

  const entries: StockAllocation[] = [];
  const seen = new Set<string>();
  let total = 0;

  for (const entry of allocation) {
    if (
      !entry ||
      typeof entry !== "object" ||
      typeof entry.levelId !== "string" ||
      !entry.levelId ||
      seen.has(entry.levelId) ||
      !Number.isSafeInteger(entry.quantity) ||
      entry.quantity <= 0
    ) {
      throw new Error("INVALID_STOCK_ALLOCATION");
    }

    seen.add(entry.levelId);
    total += entry.quantity;

    entries.push({
      levelId: entry.levelId,
      quantity: entry.quantity,
    });
  }

  if (total !== quantity) {
    throw new Error("INVALID_STOCK_ALLOCATION");
  }

  for (const entry of entries.sort((a, b) =>
    a.levelId.localeCompare(b.levelId)
  )) {
    const restored = await tx.inventoryLevel.updateMany({
      where: {
        id: entry.levelId,
        variantId,
        variant: { product: { storeId } },
        location: { storeId },
      },
      data: {
        quantity: { increment: entry.quantity },
      },
    });

    if (restored.count !== 1) {
      throw new Error("STOCK_RESTORE_FAILED");
    }
  }
}
