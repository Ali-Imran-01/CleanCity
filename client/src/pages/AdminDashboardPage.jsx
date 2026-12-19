import { useCallback, useEffect, useState } from 'react';
import ComplaintManager from '../components/ComplaintManager';
import UserManagement from '../components/UserManagement';
import StatusChart from '../components/StatusChart';
import { useAuth } from '../context/AuthContext';
import { useMeta } from '../context/MetaContext';
import { getStats } from '../services/complaintService';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { statuses, statusColors } = useMeta();
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('complaints');
  const isAdmin = user.role === 'admin';

  const loadStats = useCallback(() => {
    getStats().then((data) => setStats(data.stats)).catch(() => {});
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);

  const cards = [
    { label: 'Total complaints', value: stats ? stats.total : '—' },
    { label: 'In progress', value: stats ? stats.inProgress : '—' },
    { label: 'Resolved', value: stats ? stats.resolved : '—' },
    { label: 'Rejected', value: stats ? stats.rejected : '—' }
  ];

  return (
    <div className="page container">
      <div className="page-head">
        <div>
          <p className="eyebrow">{isAdmin ? 'ADMINISTRATION' : 'STAFF WORKSPACE'}</p>
          <h1 className="page-title">{isAdmin ? 'Admin dashboard' : 'My assigned complaints'}</h1>
          <p className="page-lead">
            {isAdmin
              ? 'Review reports, assign staff, update statuses and manage accounts.'
              : 'Update the progress of the complaints assigned to you. Citizens see your public note.'}
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        {cards.map((card) => (
          <div className="kpi" key={card.label}><strong>{card.value}</strong><span>{card.label}</span></div>
        ))}
      </div>

      {stats && (
        <div className="surface surface--wide dashboard-chart">
          <h2 className="dashboard-chart__title">Complaints by status</h2>
          <StatusChart byStatus={stats.byStatus} statuses={statuses} colors={statusColors} />
        </div>
      )}

      {isAdmin && (
        <div className="tabs" role="tablist" aria-label="Dashboard sections">
          <button type="button" role="tab" aria-selected={tab === 'complaints'} className={tab === 'complaints' ? 'tabs__tab is-active' : 'tabs__tab'} onClick={() => setTab('complaints')}>Complaints</button>
          <button type="button" role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'tabs__tab is-active' : 'tabs__tab'} onClick={() => setTab('users')}>Users &amp; staff</button>
        </div>
      )}

      {tab === 'complaints' || !isAdmin
        ? <ComplaintManager role={user.role} onChanged={loadStats} />
        : <UserManagement />}
    </div>
  );
}
