import { api } from './api';

// First-time administrator setup (public until an administrator exists)
export const getSetupStatus = () => api.get('/admin/setup/status', { auth: false });
export const requestSetup = (body) => api.post('/admin/setup/request', body, { auth: false });
export const verifySetup = (body) => api.post('/admin/setup/verify', body, { auth: false });

// Complaint management (staff and administrator)
export const listManagedComplaints = (params) => api.get('/admin/complaints', { params });
export const updateComplaintStatus = (id, body) => api.patch(`/admin/complaints/${id}/status`, body);

// Administrator only
export const assignComplaint = (id, staffId) => api.patch(`/admin/complaints/${id}/assign`, { staffId });
export const deleteComplaint = (id) => api.del(`/admin/complaints/${id}`);
export const listStaff = () => api.get('/admin/staff');
export const createStaff = (body) => api.post('/admin/staff', body);
export const listUsers = (params) => api.get('/admin/users', { params });
export const setUserActive = (id, isActive) => api.patch(`/admin/users/${id}/active`, { isActive });
