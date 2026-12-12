export type CartSaveState = {
  scheduled: number;
  pending: number;
  inFlight: number;
  failed: number;
};

/** True only when no cart changes remain unconfirmed. */
export function isCartSaved(state: CartSaveState): boolean {
  return (
    state.scheduled === 0 &&
    state.pending === 0 &&
    state.inFlight === 0 &&
    state.failed === 0
  );
}
