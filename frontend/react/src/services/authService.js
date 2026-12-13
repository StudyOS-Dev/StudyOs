import { apiRequest } from './api';

export async function getCurrentUser() {
  return apiRequest('/api/auth/me', {
    method: 'GET',
    cache: 'no-store',
    redirectOn401: false,
  });
}

export async function getAuthProviders() {
  return apiRequest('/api/auth/providers', {
    method: 'GET',
    redirectOn401: false,
  });
}

export async function login(identifier, password) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: { identifier, password },
    redirectOn401: false,
  });
}

export async function signup({ name, email, username, password, confirmPassword }) {
  return apiRequest('/api/auth/signup', {
    method: 'POST',
    body: { name, email, username, password, confirmPassword },
    redirectOn401: false,
  });
}

export async function verifyOtp({ email, otp, code }) {
  return apiRequest('/api/auth/verify-otp', {
    method: 'POST',
    body: { email, otp: otp ?? code },
    redirectOn401: false,
  });
}

export async function resendOtp({ email }) {
  return apiRequest('/api/auth/resend-otp', {
    method: 'POST',
    body: { email },
    redirectOn401: false,
  });
}

export async function forgotPassword({ email }) {
  return apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: { email },
    redirectOn401: false,
  });
}

export async function validateResetToken(token) {
  return apiRequest(`/api/auth/reset-password?token=${encodeURIComponent(token)}`, {
    method: 'GET',
    cache: 'no-store',
    redirectOn401: false,
  });
}

export async function resetPassword({ token, password, confirmPassword }) {
  return apiRequest('/api/auth/reset-password', {
    method: 'POST',
    body: { token, password, confirmPassword },
    redirectOn401: false,
  });
}

export async function logout() {
  const res = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });

  if (res.ok || res.status === 401) {
    localStorage.removeItem('currentUser');
    sessionStorage.clear();
    window.location.replace('/login.html');
    return;
  }

  const err = await res.json().catch(() => ({}));
  throw new Error(err.message || 'Logout failed.');
}
