import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ComplaintCard from '../components/ComplaintCard';
import FeedbackForm from '../components/FeedbackForm';
import StarRating from '../components/StarRating';
import Pagination from '../components/Pagination';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import Alert from '../components/Alert';
import { useMeta } from '../context/MetaContext';
import { getMyComplaints } from '../services/complaintService';

export default function MyComplaintsPage() {
  const { statuses } = useMeta();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ complaints: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getMyComplaints({ status, page })
      .then((response) => { if (active) setData({ complaints: response.complaints, pagination: response.pagination }); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, page]);

  const replaceComplaint = (updated) => {
    setData((current) => ({ ...current, complaints: current.complaints.map((item) => (item.id === updated.id ? updated : item)) }));
  };

  return (
    <div className="page container">
      <div className="page-head">
        <div>
          <p className="eyebrow">YOUR ACTIVITY</p>
          <h1 className="page-title">My complaints</h1>
          <p className="page-lead">Review the reports submitted from your account.</p>
        </div>
        <div className="page-head__actions">
          <select className="input" aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <Link className="button button--primary" to="/report">New report</Link>
        </div>
      </div>

      <Alert>{error}</Alert>
      {loading && <Loader label="Loading your complaints…" />}
      {!loading && !error && data.complaints.length === 0 && (
        <EmptyState title={status ? 'No complaints with this status' : 'No complaints yet'}>
          {status ? 'Try another status filter.' : 'Your reports will appear here after you submit one.'}
        </EmptyState>
      )}

      {!loading && (
        <div className="complaint-list">
          {data.complaints.map((complaint) => (
            <ComplaintCard key={complaint.id} complaint={complaint}>
              {complaint.status === 'Resolved' && (
                complaint.feedback && complaint.feedback.rating
                  ? (
                    <div className="feedback-done">
                      <strong>Your rating</strong>
                      <StarRating value={complaint.feedback.rating} />
                      {complaint.feedback.comment && <p>{complaint.feedback.comment}</p>}
                    </div>
                  )
                  : <FeedbackForm complaintId={complaint.id} onSubmitted={replaceComplaint} />
              )}
            </ComplaintCard>
          ))}
        </div>
      )}
      <Pagination pagination={data.pagination} onPageChange={setPage} />
    </div>
  );
}
