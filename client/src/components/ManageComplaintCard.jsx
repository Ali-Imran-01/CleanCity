import { useState } from 'react';
import ComplaintCard from './ComplaintCard';
import { useMeta } from '../context/MetaContext';
import { useToast } from '../context/ToastContext';
import { assignComplaint, deleteComplaint, updateComplaintStatus } from '../services/adminService';

const CLOSED = ['Resolved', 'Rejected'];

/** A complaint plus the controls a staff member or administrator may use on it. */
export default function ManageComplaintCard({ complaint, role, staffList, onChanged, onDeleted }) {
  const { statuses } = useMeta();
  const toast = useToast();
  const isAdmin = role === 'admin';

  const staffStatuses = ['In Progress', 'Resolved'];
  const [status, setStatus] = useState(isAdmin || staffStatuses.includes(complaint.status) ? complaint.status : 'In Progress');
  const [note, setNote] = useState(complaint.staffNote || '');
  const [staffId, setStaffId] = useState((complaint.assignedTo && complaint.assignedTo.id) || (staffList[0] ? staffList[0].id : ''));
  const [busy, setBusy] = useState(false);

  // "Assigned" is only set through the assign action, so it is offered just when it is the current value.
  const statusOptions = isAdmin
    ? statuses.filter((value) => value !== 'Assigned' || complaint.status === 'Assigned')
    : staffStatuses;

  const run = async (action, successMessage) => {
    setBusy(true);
    try {
      const data = await action();
      toast.success(successMessage || data.message);
      return data;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const data = await run(() => updateComplaintStatus(complaint.id, { status, note }));
    if (data) onChanged(data.complaint);
  };

  const assign = async () => {
    const data = await run(() => assignComplaint(complaint.id, staffId));
    if (data) {
      setStatus(data.complaint.status);
      onChanged(data.complaint);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete complaint ${complaint.trackingId}? This also removes its photo and cannot be undone.`)) return;
    const data = await run(() => deleteComplaint(complaint.id));
    if (data) onDeleted(complaint.id);
  };

  const canEditStatus = isAdmin || statusOptions.includes(complaint.status) || complaint.status === 'Assigned';
  const canAssign = isAdmin && !CLOSED.includes(complaint.status) && staffList.length > 0;

  return (
    <ComplaintCard complaint={complaint} showPeople>
      <div className="manage-controls">
        {canEditStatus && (
          <>
            <label className="manage-controls__label" htmlFor={`status-${complaint.id}`}>Status</label>
            <select id={`status-${complaint.id}`} className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
              {!statusOptions.includes(status) && <option value={status} disabled>{status}</option>}
              {statusOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <label className="manage-controls__label" htmlFor={`note-${complaint.id}`}>Public progress note</label>
            <input
              id={`note-${complaint.id}`}
              className="input"
              type="text"
              maxLength={500}
              placeholder={status === 'Rejected' ? 'Reason for rejecting (required)' : 'Visible to the citizen (optional)'}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <button type="button" className="button button--primary button--small" disabled={busy} onClick={save}>Save update</button>
          </>
        )}

        {canAssign && (
          <>
            <label className="manage-controls__label" htmlFor={`assign-${complaint.id}`}>Assign to staff</label>
            <select id={`assign-${complaint.id}`} className="input" value={staffId} onChange={(event) => setStaffId(event.target.value)}>
              {staffList.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select>
            <button type="button" className="button button--outline button--small" disabled={busy} onClick={assign}>Assign staff</button>
          </>
        )}

        {isAdmin && (
          <button type="button" className="button button--danger button--small" disabled={busy} onClick={remove}>Delete complaint</button>
        )}
      </div>
    </ComplaintCard>
  );
}
