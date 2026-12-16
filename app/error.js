'use client';

export default function ErrorPage({ reset }) {
  return (
    <div className="wrap">
      <div className="panel coming">
        <span className="phase">Something went wrong</span>
        <h2>We hit a plot twist</h2>
        <p>Please try again. If it keeps happening, check that the database is running.</p>
        <div style={{ marginTop: 22 }}>
          <button className="btn btn-p" onClick={() => reset()}>
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}
