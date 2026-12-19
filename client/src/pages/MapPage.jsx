import { useEffect, useMemo, useState } from 'react';
import MapView from '../components/MapView';
import Loader from '../components/Loader';
import Alert from '../components/Alert';
import { useMeta } from '../context/MetaContext';
import { getMapComplaints } from '../services/complaintService';
import { plural } from '../utils/format';

export default function MapPage() {
  const { statuses, statusColors } = useMeta();
  const [complaints, setComplaints] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getMapComplaints()
      .then((data) => { if (active) setComplaints(data.complaints); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const counts = useMemo(() => {
    const result = {};
    complaints.forEach((item) => { result[item.status] = (result[item.status] || 0) + 1; });
    return result;
  }, [complaints]);

  const visible = useMemo(() => (filter ? complaints.filter((item) => item.status === filter) : complaints), [complaints, filter]);

  return (
    <div className="page container">
      <div className="section-heading">
        <p className="eyebrow">LIVE MAP</p>
        <h1 className="page-title">Complaints on the map</h1>
        <p>Marker colour shows the current status — resolved complaints are green. Click a legend item to filter.</p>
      </div>

      <div className="legend" role="group" aria-label="Filter map by status">
        <button type="button" className={filter === '' ? 'legend__item is-active' : 'legend__item'} onClick={() => setFilter('')}>
          All <strong>{complaints.length}</strong>
        </button>
        {statuses.map((status) => (
          <button
            key={status}
            type="button"
            className={filter === status ? 'legend__item is-active' : 'legend__item'}
            onClick={() => setFilter(filter === status ? '' : status)}
          >
            <span className="legend__swatch" style={{ background: statusColors[status] }} />
            {status} <strong>{counts[status] || 0}</strong>
          </button>
        ))}
      </div>

      <Alert>{error}</Alert>
      {loading ? <Loader label="Loading map data…" /> : (
        <>
          <MapView complaints={visible} colors={statusColors} />
          <p className="map-note">
            Showing {plural(visible.length, 'pinned complaint')}. Only complaints submitted with a map pin appear here.
          </p>
        </>
      )}
    </div>
  );
}
