import { useCallback, useEffect, useRef, useState } from 'react';
import ManageComplaintCard from './ManageComplaintCard';
import Pagination from './Pagination';
import Loader from './Loader';
import EmptyState from './EmptyState';
import Alert from './Alert';
import { useMeta } from '../context/MetaContext';
import { listManagedComplaints, listStaff } from '../services/adminService';

const EMPTY_FILTERS = { status: '', category: '', q: '' };

/** Filterable, paginated complaint list for staff (their assigned complaints) and administrators (all). */
export default function ComplaintManager({ role, onChanged }) {
  const { statuses, categories } = useMeta();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ complaints: [], pagination: null });
  const [staffList, setStaffList] = useState([]);
  const [staffReady, setStaffReady] = useState(role !== 'admin');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  // Administrators need the staff list for the "assign" drop-down.
  useEffect(() => {
    if (role !== 'admin') return;
    listStaff()
      .then((response) => setStaffList(response.staff))
      .catch(() => setStaffList([]))
      .finally(() => setStaffReady(true));
  }, [role]);

  const load = useCallback(async () => {
    const current = requestId.current + 1;
    requestId.current = current;
    setLoading(true);
    setError('');
    try {
      const response = await listManagedComplaints({ ...filters, page, limit: 6 });
      if (requestId.current !== current) return; // a newer request replaced this one
      setData({ complaints: response.complaints, pagination: response.pagination });
    } catch (err) {
      if (requestId.current === current) setError(err.message);
    } finally {
      if (requestId.current === current) setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    updateFilter('q', search.trim());
  };

  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setSearch('');
    setPage(1);
  };

  const handleChanged = (updated) => {
    setData((current) => ({
      ...current,
      complaints: current.complaints.map((item) => (item.id === updated.id ? updated : item))
    }));
    onChanged?.();
  };

  const handleDeleted = (id) => {
    onChanged?.();
    // Reload so the page is refilled (and an emptied last page moves back one page).
    if (data.complaints.length === 1 && page > 1) setPage(page - 1);
    else load();
  };

  const filtersActive = Boolean(filters.status || filters.category || filters.q);

  return (
    <section aria-label="Complaint management">
      <form className="toolbar" onSubmit={submitSearch}>
        <input
          className="input toolbar__search"
          type="search"
          placeholder="Search tracking ID, title, area or city"
          aria-label="Search complaints"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select className="input" aria-label="Filter by status" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <select className="input" aria-label="Filter by category" value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
          <option value="">All categories</option>
          {categories.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
        <button type="submit" className="button button--primary button--small">Search</button>
        {filtersActive && <button type="button" className="button button--outline button--small" onClick={clearFilters}>Clear</button>}
        <button type="button" className="button button--outline button--small" onClick={load}>Refresh ↻</button>
      </form>

      <Alert>{error}</Alert>
      {(loading || !staffReady) && !data.complaints.length ? <Loader label="Loading complaints…" /> : null}

      {!loading && !error && data.complaints.length === 0 && (
        <EmptyState title={filtersActive ? 'No complaints match these filters' : 'No complaints to review yet'}>
          {role === 'staff' && !filtersActive
            ? 'Complaints that the administrator assigns to you will appear here.'
            : 'Try changing or clearing the filters.'}
        </EmptyState>
      )}

      {staffReady && (
        <div className="complaint-list">
          {data.complaints.map((complaint) => (
            <ManageComplaintCard
              key={complaint.id}
              complaint={complaint}
              role={role}
              staffList={staffList}
              onChanged={handleChanged}
              onDeleted={handleDeleted}
            />
          ))}
        </div>
      )}
      <Pagination pagination={data.pagination} onPageChange={setPage} />
    </section>
  );
}
