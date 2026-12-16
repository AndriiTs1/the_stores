"use client";

import {
  createContext,
  useContext,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { User } from "@phosphor-icons/react";
import { StorefrontLink } from "@/components/storefront-navigation";
import {
  AccountPanel,
  openAccountPanel,
  useAccountPanelOpen,
} from "@/components/account-panel";

function useAccountControllerState() {
  const open = useAccountPanelOpen();
  const id = useId();
  const returnFocus = useRef<HTMLElement | null>(null);

  function openFrom(trigger: HTMLElement) {
    returnFocus.current = trigger;
    openAccountPanel();
  }

  return { open, id, returnFocus, openFrom };
}

const AccountContext = createContext<
  ReturnType<typeof useAccountControllerState> | null
>(null);

export function useAccountController() {
  const context = useContext(AccountContext);

  if (!context) {
    throw new Error(
      "AccountControllerProvider is required",
    );
  }

  return context;
}

export function AccountControllerProvider({
  children,
  content,
  title,
  closeLabel,
  base,
}: {
  children: ReactNode;
  content: ReactNode;
  title: string;
  closeLabel: string;
  base: string;
}) {
  const controller = useAccountControllerState();

  return (
    <AccountContext.Provider value={controller}>
      {children}
      <AccountPanel
        id={controller.id}
        open={controller.open}
        title={title}
        closeLabel={closeLabel}
        returnFocus={controller.returnFocus}
        base={base}
      >
        {content}
      </AccountPanel>
    </AccountContext.Provider>
  );
}

export function AccountHeaderButton({
  label,
  href,
}: {
  label: string;
  href: string;
}) {
  return (
    <StorefrontLink
      href={href}
      aria-label={label}
      className="group hidden size-11 shrink-0 items-center justify-center rounded-full text-foreground md:inline-flex"
    >
      <User
        aria-hidden
        size={22}
        weight="bold"
        className="transition-opacity group-hover:opacity-70"
      />
    </StorefrontLink>
  );
}
