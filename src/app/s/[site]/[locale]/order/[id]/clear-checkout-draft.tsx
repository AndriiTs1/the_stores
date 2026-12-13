"use client";

import { useEffect } from "react";
import {
  checkoutDraftKey,
  clearMatchingCheckoutDraft,
} from "@/lib/checkout-draft";

export function ClearCheckoutDraft({
  storeId,
  checkoutKey,
  complete,
}: {
  storeId: string;
  checkoutKey: string;
  complete: () => Promise<boolean>;
}) {
  useEffect(() => {
    let active = true;

    void complete()
      .then(confirmed => {
        if (active && confirmed) {
          clearMatchingCheckoutDraft(
            checkoutDraftKey(storeId),
            checkoutKey,
          );
        }
      })
      .catch(() => {
        // Preserve the draft if completion cannot be confirmed.
      });

    return () => {
      active = false;
    };
  }, [storeId, checkoutKey, complete]);

  return null;
}
