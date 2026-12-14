/** The four corner brackets drawn on plates, frames and cards. */
export function Brackets() {
  return (
    <>
      <i className="br tl" />
      <i className="br tr" />
      <i className="br bl" />
      <i className="br rb" />
    </>
  );
}

/** A right-pointing arrow, for links that move within the site. */
export function Arrow({ className = 'arr' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 10" aria-hidden="true">
      <path d="M0 5h14M10 1l4 4-4 4" />
    </svg>
  );
}

/** An up-and-out arrow, for links that leave the site. */
export function ArrowOut() {
  return (
    <svg className="arr up" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M1 9l8-8M3 1h6v6" />
    </svg>
  );
}
