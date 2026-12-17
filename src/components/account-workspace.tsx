import type { ReactNode } from "react";

export function AccountWorkspace({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-center px-0 py-4 md:px-8 md:py-8">
      <div className="mx-auto w-full min-w-0 max-w-[840px]">
        {children}
      </div>
    </div>
  );
}
