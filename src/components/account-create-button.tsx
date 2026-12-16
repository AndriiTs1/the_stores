"use client";

import { useState } from "react";

export function AccountCreateButton({
  label,
  notice,
}: {
  label: string;
  notice: string;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex h-12 w-full items-center justify-center rounded-xl border border-line bg-background text-sm font-semibold transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      >
        {label}
      </button>

      {expanded && (
        <p role="status" className="text-center text-sm text-muted">
          {notice}
        </p>
      )}
    </div>
  );
}
