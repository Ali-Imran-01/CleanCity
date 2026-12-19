import { api } from './api';

/** Categories, statuses, status colours, provinces/cities and limits (single source of truth: the server). */
export const getMeta = () => api.get('/meta', { auth: false });
