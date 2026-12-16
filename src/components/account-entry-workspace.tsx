import type { ReactNode } from "react";

/**
 * Fills the space between the header and the bottom of the screen at every width (phones included), so there is
 * no switch from top-aligned to centred at the md breakpoint. Free height is split 46 / 54 above and below the
 * content (an optical centre). On short screens (landscape phones, small windows) the content stays at the top:
 * nothing above the form moves while it grows or shrinks.
 * Below md the page's own padding (StorefrontMain) is the only side gutter.
 */
export function AccountEntryWorkspace({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex w-full min-w-0 flex-1 flex-col items-center md:py-6 md:pl-[max(1.5rem,env(safe-area-inset-left))] md:pr-[max(1.5rem,env(safe-area-inset-right))]">
      <div
        aria-hidden="true"
        className="min-h-0 shrink basis-0 grow-46 [@media(max-height:699px)]:grow-0"
      />
      <div className="@container w-full min-w-0 max-w-[450px] shrink-0">
        {children}
      </div>
      <div
        aria-hidden="true"
        className="min-h-0 shrink basis-0 grow-54"
      />
    </div>
  );
}
