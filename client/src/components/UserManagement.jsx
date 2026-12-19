import { useCallback, useEffect, useState } from 'react';
import Field from './Field';
import Pagination from './Pagination';
import Loader from './Loader';
import EmptyState from './EmptyState';
import Alert from './Alert';
import { useToast } from '../context/ToastContext';
import { createStaff, listUsers, setUserActive } from '../services/adminService';
import { formatDate } from '../utils/format';

const EMPTY_FORM = { name: '', email: '', password: '' };

/** Administrator tools: create staff accounts, search users and activate / deactivate accounts. */
export default function UserManagement() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');

  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ users: [], pagination: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await listUsers({ role, q: query, page, limit: 8 });
      setData({ users: response.users, pagination: response.pagination });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [role, query, page]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setFormError('');
    setCreating(true);
    try {
      const response = await createStaff(form);
      toast.success(`${response.user.name} can now log in as staff.`);
      setForm(EMPTY_FORM);
      setPage(1);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (user) => {
    try {
      const response = await setUserActive(user.id, user.isActive === false);
      toast.success(response.message);
      setData((current) => ({ ...current, users: current.users.map((item) => (item.id === user.id ? response.user : item)) }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const setField = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <section aria-label="User management">
      <form className="surface staff-form" onSubmit={handleCreate}>
        <h3 className="staff-form__title">Add a staff member</h3>
        <div className="staff-form__grid">
          <Field label="Full name" htmlFor="staff-name">
            <input id="staff-name" className="input" required minLength={2} maxLength={80} value={form.name} onChange={setField('name')} autoComplete="off" />
          </Field>
          <Field label="Email address" htmlFor="staff-email">
            <input id="staff-email" className="input" type="email" required value={form.email} onChange={setField('email')} autoComplete="off" />
          </Field>
          <Field label="Temporary password" htmlFor="staff-password" hint="8+ characters with a letter and a number.">
            <input id="staff-password" className="input" type="password" required minLength={8} maxLength={72} value={form.password} onChange={setField('password')} autoComplete="new-password" />
          </Field>
        </div>
        <Alert>{formError}</Alert>
        <button type="submit" className="button button--primary" disabled={creating}>{creating ? 'Creating…' : 'Create staff account'}</button>
      </form>

      <form className="toolbar" onSubmit={(event) => { event.preventDefault(); setQuery(search.trim()); setPage(1); }}>
        <input className="input toolbar__search" type="search" placeholder="Search by name or email" aria-label="Search users" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select className="input" aria-label="Filter by role" value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}>
          <option value="">All roles</option>
          <option value="citizen">Citizens</option>
          <option value="staff">Staff</option>
          <option value="admin">Administrators</option>
        </select>
        <button type="submit" className="button button--primary button--small">Search</button>
      </form>

      <Alert>{error}</Alert>
      {loading && !data.users.length ? <Loader label="Loading users…" /> : null}
      {!loading && !error && !data.users.length && <EmptyState title="No users found">Try a different search or role filter.</EmptyState>}

      {data.users.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td className="table__email">{user.email}</td>
                  <td><span className={`role-pill role-pill--${user.role}`}>{user.role}</span></td>
                  <td>{formatDate(user.createdAt, false)}</td>
                  <td>{user.isActive === false ? <span className="badge badge--rejected">Deactivated</span> : <span className="badge badge--resolved">Active</span>}</td>
                  <td className="table__actions">
                    {user.role !== 'admin' && (
                      <button type="button" className="button button--outline button--small" onClick={() => toggleActive(user)}>
                        {user.isActive === false ? 'Activate' : 'Deactivate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination pagination={data.pagination} onPageChange={setPage} />
    </section>
  );
}
