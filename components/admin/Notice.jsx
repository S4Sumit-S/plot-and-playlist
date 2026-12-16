/** Green/red message box driven by the page's query string. */
export default function Notice({ ok, error }) {
  if (error)
    return (
      <div className="err" role="alert">
        {error}
      </div>
    );
  if (ok)
    return (
      <div className="ok" role="status">
        {ok}
      </div>
    );
  return null;
}
