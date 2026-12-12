"use client";

import Link from "next/link";
import { canPassNavigationGuards } from "@/lib/navigation-guards";
import {
  createContext,
  useContext,
  useRef,
  useCallback,
  type ComponentProps,
  type ReactNode,
} from "react";

type NavigationGuard = () => boolean;

type NavigationContextValue = {
  register: (guard: NavigationGuard) => () => void;
  canNavigate: () => boolean;
};

const NavigationContext = createContext<NavigationContextValue>({
  register: () => () => {},
  canNavigate: () => true,
});

export function StorefrontNavigationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const guards = useRef(new Set<NavigationGuard>());

  const register = useCallback((guard: NavigationGuard) => {
    guards.current.add(guard);

    return () => {
      guards.current.delete(guard);
    };
  }, []);

  const canNavigate = useCallback(() => {
    return canPassNavigationGuards(guards.current);
  }, []);

  return (
    <NavigationContext.Provider value={{ register, canNavigate }}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useStorefrontNavigation() {
  return useContext(NavigationContext);
}

export function StorefrontLink({
  onNavigate,
  onClick,
  ...props
}: ComponentProps<typeof Link>) {
  const { canNavigate } = useStorefrontNavigation();

  return (
    <Link
      {...props}
      onClick={(event) => {
        const sameTab =
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey &&
          (!props.target || props.target === "_self") &&
          !event.currentTarget.hasAttribute("download");

        if (sameTab && !canNavigate()) {
          event.preventDefault();
          return;
        }

        onClick?.(event);
      }}
      onNavigate={(event) => {
        if (!canNavigate()) {
          event.preventDefault();
          return;
        }

        onNavigate?.(event);
      }}
    />
  );
}
