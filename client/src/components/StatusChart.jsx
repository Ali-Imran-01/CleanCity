/** Horizontal bar chart drawn with plain HTML/CSS (no chart library needed). */
export default function StatusChart({ byStatus = {}, statuses, colors }) {
  const max = Math.max(1, ...statuses.map((status) => byStatus[status] || 0));
  return (
    <div className="status-chart" role="list" aria-label="Complaints by status">
      {statuses.map((status) => {
        const count = byStatus[status] || 0;
        return (
          <div className="status-chart__row" role="listitem" key={status}>
            <span className="status-chart__label">{status}</span>
            <span className="status-chart__track">
              <span className="status-chart__bar" style={{ width: `${(count / max) * 100}%`, background: colors[status] }} />
            </span>
            <strong className="status-chart__count">{count}</strong>
          </div>
        );
      })}
    </div>
  );
}
