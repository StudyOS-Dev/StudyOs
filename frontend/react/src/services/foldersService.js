import { apiRequest } from './api';

/**
 * Fetch all folders owned by the authenticated user.
 */
export async function listFolders() {
  const data = await apiRequest('/api/folders', { method: 'GET' });
  return Array.isArray(data?.folders) ? data.folders : [];
}

/**
 * Fetch a single folder by ID. Returns null on 404 or invalid ID (400).
 */
export async function getFolder(id) {
  if (!id) return null;
  try {
    const data = await apiRequest(`/api/folders/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
    return data?.folder || data || null;
  } catch (err) {
    if (err.status === 404 || err.status === 400) {
      return null;
    }
    throw err;
  }
}

/**
 * Non-blocking telemetry updating the folder's last-accessed timestamp.
 * Never throws to callers.
 */
export async function touchFolderAccess(id) {
  if (!id) return;
  try {
    await apiRequest(`/api/folders/${encodeURIComponent(id)}/access`, {
      method: 'POST',
      redirectOn401: false,
    });
  } catch {
    // Non-blocking telemetry; swallow errors
  }
}

/**
 * Create a new folder owned by the authenticated user.
 */
export async function createFolder(name) {
  const data = await apiRequest('/api/folders', {
    method: 'POST',
    body: { name },
  });
  return data?.folder || data;
}

/**
 * Rename/update an existing folder owned by the authenticated user via PATCH.
 */
export async function updateFolder(id, { name }) {
  const data = await apiRequest(`/api/folders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { name },
  });
  return data?.folder || data;
}

/**
 * Delete a folder (cascades resources & chats, preserves notes unfiled).
 */
export async function deleteFolder(id) {
  return apiRequest(`/api/folders/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
