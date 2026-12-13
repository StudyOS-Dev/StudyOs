/**
 * Shared HTTP API client for StudyOS React pages.
 * Always sends same-origin Express session cookies (`studyos.sid`).
 */

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest(url, options = {}) {
  const { redirectOn401 = true, headers = {}, body, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined
      ? { body: isFormData || typeof body === 'string' ? body : JSON.stringify(body) }
      : {}),
    ...rest,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 401 && redirectOn401) {
    localStorage.removeItem('currentUser');
    sessionStorage.clear();
    window.location.replace('/login.html');
    throw new ApiError('Authentication required.', 401, data);
  }

  if (!response.ok) {
    throw new ApiError(
      (data && data.message) || `Request failed (${response.status})`,
      response.status,
      data
    );
  }

  return data;
}
