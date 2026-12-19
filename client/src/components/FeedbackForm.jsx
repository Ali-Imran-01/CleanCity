import { useState } from 'react';
import StarRating from './StarRating';
import { submitFeedback } from '../services/complaintService';
import { useToast } from '../context/ToastContext';

export default function FeedbackForm({ complaintId, onSubmitted }) {
  const toast = useToast();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await submitFeedback(complaintId, { rating, comment });
      toast.success(data.message);
      onSubmitted?.(data.complaint);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="feedback-form" onSubmit={handleSubmit}>
      <strong>Rate this resolution</strong>
      <StarRating value={rating} onChange={setRating} label="Your rating" />
      <textarea
        className="input"
        rows={2}
        maxLength={500}
        placeholder="How was the service? (optional)"
        aria-label="Feedback comment"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      <button type="submit" className="button button--primary button--small" disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button>
    </form>
  );
}
