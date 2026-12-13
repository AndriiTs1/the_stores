type CompletionOrder = {
  storeId: string;
  status: string;
  checkoutKey: string | null;
};

export function canCompleteCheckout(
  order: CompletionOrder,
  storeId: string,
  currentCheckoutKey: string | null | undefined,
): boolean {
  return (
    Boolean(storeId) &&
    order.storeId === storeId &&
    (
      order.status === "PAID" ||
      order.status === "FULFILLED"
    ) &&
    Boolean(order.checkoutKey) &&
    Boolean(currentCheckoutKey) &&
    order.checkoutKey === currentCheckoutKey
  );
}
