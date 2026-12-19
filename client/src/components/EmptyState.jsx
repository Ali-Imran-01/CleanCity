export default function EmptyState({ title, children, action }) {
  return (
    <div className="empty-state">
      {title && <h3 className="empty-state__title">{title}</h3>}
      {children && <p className="empty-state__text">{children}</p>}
      {action}
    </div>
  );
}
