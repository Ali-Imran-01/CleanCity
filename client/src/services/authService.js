import { api } from './api';

export const register = (body) => api.post('/auth/register', body, { auth: false });
export const login = (body) => api.post('/auth/login', body, { auth: false });
export const verifyAdminOtp = (body) => api.post('/auth/admin/verify-otp', body, { auth: false });
export const resendAdminOtp = (body) => api.post('/auth/admin/resend-otp', body, { auth: false });
export const verifyEmail = (body) => api.post('/auth/verify-email', body, { auth: false });
export const resendVerification = (body) => api.post('/auth/resend-verification', body, { auth: false });
export const forgotPassword = (body) => api.post('/auth/forgot-password', body, { auth: false });
export const resetPassword = (body) => api.post('/auth/reset-password', body, { auth: false });
export const getMe = () => api.get('/auth/me');
