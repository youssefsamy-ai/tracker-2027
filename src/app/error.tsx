"use client";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="max-w-prose space-y-4">
      <h1>This page couldn&apos;t load</h1>
      <p>
        If you&apos;re in a private window, or your browser blocks site storage, the tracker can&apos;t open its
        database. Try a normal window. Nothing has been deleted.
      </p>
      <p className="text-sm text-muted">Details: {error.message}</p>
      <button className="btn btn-primary" onClick={reset}>Try again</button>
    </div>
  );
}
