"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getStoreAdminAccess } from "@/lib/authorization";
import {
  getAllowedOrderTransitions,
  hasStorePermission,
} from "@/lib/store-role-policy";
import { cancelOrderSafely } from "@/lib/orders";
import { getStore } from "@/lib/tenant";
import { orderStatusSchema, productUpdateSchema, toFieldErrors, type FieldErrors } from "@/lib/validation";

export type ProductFormState = { fieldErrors?: FieldErrors; savedAt?: number };

/** Turn flat form names ("prices.<id>", "stock.<id>") into the nested shape of productUpdateSchema. */
function productFormInput(formData: FormData) {
  const input: Record<string, unknown> = { prices: {}, stock: {} };
  for (const [key, value] of formData) {
    if (typeof value !== "string" || key.startsWith("$")) continue;
    const [group, id] = key.split(".", 2);
    if ((group === "prices" || group === "stock") && id) (input[group] as Record<string, string>)[id] = value;
    else input[key] = value;
  }
  return input;
}

export async function updateProduct(
  site: string,
  productId: string,
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const store = await getStore(site);
  const access = await getStoreAdminAccess(store.id);

  if (!access.allowed) throw new Error(access.reason);

  if (
    !hasStorePermission(access.role, "products.update") ||
    !hasStorePermission(access.role, "products.managePrices") ||
    !hasStorePermission(access.role, "inventory.adjust")
  ) {
    throw new Error("FORBIDDEN");
  }

  const product = await db.product.findFirst({
    where: { id: productId, storeId: store.id },
    include: { variants: { include: { inventory: true } } },
  });
  if (!product) throw new Error("Product not found");

  const parsed = productUpdateSchema.safeParse(productFormInput(formData));
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };
  const { status, title_de, title_fr, title_it, title_en, prices, stock } = parsed.data;
  const title = { de: title_de, fr: title_fr ?? "", it: title_it ?? "", en: title_en ?? "" };

  await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id: product.id }, data: { status, title } });

    for (const v of product.variants) {
      const price = prices[v.id];
      if (price != null && price !== v.price) {
        await tx.productVariant.update({ where: { id: v.id }, data: { price } });
      }
      for (const level of v.inventory) {
        const qty = stock[level.id];
        if (qty != null && qty !== level.quantity) {
          await tx.inventoryLevel.update({ where: { id: level.id }, data: { quantity: qty } });
        }
      }
    }
  });

  revalidatePath("/", "layout");
  return { savedAt: Date.now() };
}

export async function setOrderStatus(site: string, orderId: string, formData: FormData) {
  const store = await getStore(site);
  const access = await getStoreAdminAccess(store.id);

  if (!access.allowed) throw new Error(access.reason);

  if (
    !hasStorePermission(access.role, "orders.read") ||
    (
      !hasStorePermission(access.role, "orders.process") &&
      !hasStorePermission(access.role, "orders.cancel")
    )
  ) {
    throw new Error("FORBIDDEN");
  }

  const status = orderStatusSchema.parse(formData.get("status"));

  if (
    status === "CANCELLED" &&
    !hasStorePermission(access.role, "orders.cancel")
  ) {
    throw new Error("FORBIDDEN");
  }

  if (
    status === "FULFILLED" &&
    !hasStorePermission(access.role, "orders.process")
  ) {
    throw new Error("FORBIDDEN");
  }
  const order = await db.order.findFirst({ where: { id: orderId, storeId: store.id } });
  if (!order) throw new Error("Order not found");

  if (status === order.status) return;

  const transitions = getAllowedOrderTransitions(
    access.role,
    order.status,
  );

  if (!transitions.some((allowed) => allowed === status)) {
    throw new Error("INVALID_ORDER_STATUS_TRANSITION");
  }

  if (status === "CANCELLED" && order.status === "PENDING") {
    const cancelled = await cancelOrderSafely(store.id, order.id);
    if (!cancelled) throw new Error("ORDER_CANCELLATION_NOT_CONFIRMED");
  } else if (status === "FULFILLED" && order.status === "PAID") {
    const result = await db.order.updateMany({
      where: {
        id: order.id,
        storeId: store.id,
        status: "PAID",
      },
      data: { status: "FULFILLED" },
    });

    if (result.count !== 1) {
      throw new Error("ORDER_STATUS_CHANGED");
    }
  } else {
    throw new Error("INVALID_ORDER_STATUS_TRANSITION");
  }
  revalidatePath("/", "layout");
}
