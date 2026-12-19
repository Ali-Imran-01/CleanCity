import StatusBadge from './StatusBadge';
import Timeline from './Timeline';
import { assetUrl } from '../services/api';
import { formatDate } from '../utils/format';

/** Shows one complaint. Anything passed as children appears in the side panel (actions, feedback…). */
export default function ComplaintCard({ complaint, showPeople = false, children }) {
  const c = complaint;
  const photo = c.imageUrl ? assetUrl(c.imageUrl) : '';
  return (
    <article className="complaint-card">
      <div className="complaint-card__main">
        <header className="complaint-card__head">
          <div>
            <h3 className="complaint-card__title">{c.title}</h3>
            <p className="complaint-card__id">{c.trackingId}</p>
          </div>
          <StatusBadge status={c.status} />
        </header>

        <ul className="meta-list">
          <li>{c.category}</li>
          <li>{c.area}, {c.city}, {c.province}</li>
          <li>Submitted {formatDate(c.createdAt)}</li>
        </ul>

        {c.address && <p className="complaint-card__address">Landmark / address: {c.address}</p>}
        <p className="complaint-card__description">{c.description}</p>

        {photo && (
          <a className="complaint-card__photo-link" href={photo} target="_blank" rel="noopener noreferrer">
            <img className="complaint-card__photo" src={photo} alt={`Photo attached to complaint ${c.trackingId}`} loading="lazy" />
          </a>
        )}

        {c.staffNote && <p className="note-box"><strong>Update from the CleanCity team:</strong> {c.staffNote}</p>}

        {showPeople && (
          <p className="complaint-card__people">
            Reported by {c.submittedBy ? `${c.submittedBy.name} (${c.submittedBy.email})` : 'a deleted user'}
            {c.assignedTo ? ` · Assigned to ${c.assignedTo.name}` : ' · Not assigned yet'}
          </p>
        )}

        {c.history && c.history.length > 0 && (
          <details className="complaint-card__history">
            <summary>View progress timeline</summary>
            <Timeline history={c.history} />
          </details>
        )}
      </div>
      {children && <aside className="complaint-card__side">{children}</aside>}
    </article>
  );
}
