// Wraps every page and is re-created on each navigation, so each new page fades and rises in
// instead of appearing all at once. The header and footer (in layout.js) stay still.
export default function Template({ children }) {
  return <div className="page-in">{children}</div>;
}
