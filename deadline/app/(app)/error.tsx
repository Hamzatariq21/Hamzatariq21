'use client';
export default function Failed({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="card empty" role="alert">
      <h1>We could not load this screen</h1>
      <p>The saved data did not answer. Nothing has been lost. Wait a minute, then try again.</p>
      <button className="primary" onClick={() => reset()}>Try again</button>
    </section>
  );
}
