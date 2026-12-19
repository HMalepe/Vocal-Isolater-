"use client";

/** Last-resort boundary: replaces the root layout, so it must render its own <html>. */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{ background: "#07080B", color: "#EDEFF5", fontFamily: "system-ui, sans-serif" }}
      >
        <main
          role="alert"
          style={{ maxWidth: 420, margin: "96px auto", padding: 16, textAlign: "center" }}
        >
          <h1 style={{ fontSize: 24 }}>Stemcraft hit a problem.</h1>
          <p style={{ color: "#8B93A7" }}>Reload to get back to your tracks.</p>
          <button
            onClick={reset}
            style={{
              marginTop: 16,
              padding: "10px 18px",
              borderRadius: 10,
              border: 0,
              background: "#8B5CF6",
              color: "#fff",
              fontSize: 15,
            }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
