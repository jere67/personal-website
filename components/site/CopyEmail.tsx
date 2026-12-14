'use client';

import { useEffect, useState } from 'react';

/** Copies the email address and says so for a moment. */
export function CopyEmail({ email }: { email: string }) {
  const [label, setLabel] = useState('Copy');

  useEffect(() => {
    if (label === 'Copy') return;
    const reset = setTimeout(() => setLabel('Copy'), 1600);
    return () => clearTimeout(reset);
  }, [label]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setLabel('Copied');
    } catch {
      setLabel('Failed');
    }
  }

  return (
    <button type="button" className="copy" aria-label="Copy email address" onClick={copy}>
      {label}
    </button>
  );
}
