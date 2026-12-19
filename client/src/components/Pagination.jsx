export default function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.pages <= 1) return null;
  const { page, pages, total } = pagination;
  return (
    <nav className="pagination" aria-label="Pagination">
      <button type="button" className="button button--outline button--small" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>← Previous</button>
      <span className="pagination__info">Page {page} of {pages} · {total} total</span>
      <button type="button" className="button button--outline button--small" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>Next →</button>
    </nav>
  );
}
