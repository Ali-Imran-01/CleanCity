import { api } from './api';

export const getStats = () => api.get('/complaints/stats', { auth: false });
export const getMapComplaints = (params) => api.get('/complaints/map', { params, auth: false });
export const trackComplaint = (trackingId) => api.get(`/complaints/track/${encodeURIComponent(trackingId)}`, { auth: false });
/** `formData` is a FormData object so the optional photo travels as multipart/form-data. */
export const createComplaint = (formData) => api.post('/complaints', formData);
export const getMyComplaints = (params) => api.get('/complaints/mine', { params });
export const submitFeedback = (id, body) => api.post(`/complaints/${id}/feedback`, body);
