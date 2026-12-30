'use client';

import './globals.css';

/** Last resort when the root layout itself fails, so it depends on nothing else. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en-IN">
      <body>
        <title>Something went wrong | GIMT.Store</title>
        <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
          <h1 className="text-2xl">Something went wrong</h1>
          <p className="mt-2 max-w-md">The store could not start. Please try again in a moment.</p>
          {error.digest && <p className="mt-1 text-xs text-ink-500">Code: {error.digest}</p>}
          <button type="button" onClick={retry} className="mt-6 min-h-11 rounded-[10px] bg-btn px-6 font-semibold text-white">
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
