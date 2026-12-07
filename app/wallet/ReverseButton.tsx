"use client";

import { useState, useTransition } from "react";
import { reverseAction } from "./actions";

export function ReverseButton({ entryId }: { entryId: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    setError(null);
    startTransition(async () => {
      const result = await reverseAction(entryId);
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <>
      <button type="button" className="small secondary" onClick={handleClick} disabled={isPending}>
        {isPending ? "Reversing…" : "Reverse"}
      </button>
      {error && <span className="note note-error"> {error}</span>}
    </>
  );
}
