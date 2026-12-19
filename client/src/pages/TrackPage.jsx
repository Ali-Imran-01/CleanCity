import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import StatusBadge from '../components/StatusBadge';
import Timeline from '../components/Timeline';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import { trackComplaint } from '../services/complaintService';
import { formatDate } from '../utils/format';

export default function TrackPage() {
  const { trackingId } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(trackingId || '');
  const [state, setState] = useState({ phase: 'idle', complaint: null, error: '' });

  const lookup = useCallback(async (id) => {
    setState({ phase: 'loading', complaint: null, error: '' });
    try {
      const data = await trackComplaint(id);
      setState({ phase: 'done', complaint: data.complaint, error: '' });
    } catch (error) {
      setState({ phase: 'error', complaint: null, error: error.message });
    }
  }, []);

  // Opening /track/CC-… (for example from the map or the "submitted" page) looks the complaint up immediately.
  useEffect(() => {
    if (trackingId) {
      setInput(trackingId);
      lookup(trackingId);
    } else {
      setState({ phase: 'idle', complaint: null, error: '' });
    }
  }, [trackingId, lookup]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const id = input.trim().toUpperCase();
    if (!id) return;
    if (trackingId && id === trackingId.toUpperCase()) lookup(id);
    else navigate(`/track/${encodeURIComponent(id)}`);
  };

  const { phase, complaint, error } = state;

  return (
    <div className="page container">
      <div className="section-heading">
        <p className="eyebrow">FOLLOW YOUR REPORT</p>
        <h1 className="page-title">Track your complaint</h1>
        <p>Enter the tracking ID you received after submitting your report.</p>
      </div>

      <form className="track-form" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="tracking-id">Tracking ID</label>
        <input
          id="tracking-id"
          className="input"
          placeholder="e.g. CC-20261129-A1B2C3"
          autoComplete="off"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          required
        />
        <button type="submit" className="button button--primary">Track status <span aria-hidden="true">→</span></button>
      </form>

      <div className="track-result" aria-live="polite">
        {phase === 'loading' && <Loader label="Searching for your complaint…" />}
        {phase === 'error' && <EmptyState title="Complaint not found">{error}</EmptyState>}
        {phase === 'done' && complaint && (
          <article className="surface track-card">
            <header className="track-card__head">
              <div>
                <h2 className="track-card__title">{complaint.title}</h2>
                <p className="complaint-card__id">{complaint.trackingId}</p>
              </div>
              <StatusBadge status={complaint.status} />
            </header>
            <ul className="meta-list">
              <li>{complaint.category}</li>
              <li>{complaint.area}, {complaint.city}, {complaint.province}</li>
              <li>Submitted {formatDate(complaint.createdAt)}</li>
              <li>Last updated {formatDate(complaint.updatedAt)}</li>
              {complaint.resolvedAt && <li>Resolved {formatDate(complaint.resolvedAt)}</li>}
            </ul>
            {complaint.staffNote && <p className="note-box"><strong>Update from the CleanCity team:</strong> {complaint.staffNote}</p>}
            <h3 className="track-card__subtitle">Progress</h3>
            <Timeline history={complaint.history} />
          </article>
        )}
      </div>
    </div>
  );
}
