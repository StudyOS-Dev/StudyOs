import { apiRequest } from './api';

export async function listFolderExtractions(folderId, { signal } = {}) {
  return apiRequest(`/api/folders/${encodeURIComponent(folderId)}/extractions`, {
    signal,
  });
}

export async function extractResource(id, { force = true } = {}) {
  return apiRequest(`/api/resources/${encodeURIComponent(id)}/extract`, {
    method: 'POST',
    body: { force },
  });
}
