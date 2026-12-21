"use client";

export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "sans-serif", padding: "2rem" }}>
        <main>
          <h1>Something went wrong</h1>
          <p>Lunexa could not load. Try again.</p>
          <button onClick={retry}>Try again</button>
        </main>
      </body>
    </html>
  );
}
