import StatusBadge from './StatusBadge';
import { formatDate } from '../utils/format';

export default function Timeline({ history = [] }) {
  if (!history.length) return null;
  return (
    <ol className="timeline">
      {history.map((entry, index) => (
        <li key={`${entry.status}-${entry.at}-${index}`} className="timeline__item">
          <span className="timeline__dot" aria-hidden="true" />
          <div className="timeline__body">
            <div className="timeline__head"><StatusBadge status={entry.status} /><time dateTime={entry.at}>{formatDate(entry.at)}</time></div>
            {entry.note && <p className="timeline__note">{entry.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
