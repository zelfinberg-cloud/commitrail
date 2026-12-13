"use client";
import { useState } from "react";

export function CopyButton({ value, label = "Copy", className = "btn btn-secondary", testId }: { value: string; label?: string; className?: string; testId?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      data-testid={testId}
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          /* clipboard may be unavailable (insecure context); the value stays visible for manual copy */
        }
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}
