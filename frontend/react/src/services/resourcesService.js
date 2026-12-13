import { apiRequest } from './api';
import { getRouteHref } from '../config/routes';

export const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB per file

export const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
  '.md',
  '.pptx',
  '.ppt',
  '.ppsx',
];

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
  'text/x-markdown',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
]);

export const FILE_ACCEPT_ATTR =
  '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.pptx,.ppt,.ppsx,application/pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.slideshow';

/**
 * Formats a byte size into a human-readable string matching legacy resources-service.js.
 */
export function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

/**
 * Classifies a file or resource object into one of:
 * 'pdf' | 'image' | 'markdown' | 'text' | 'presentation' | 'other'
 */
export function getFileCategory(item) {
  const name = String(item?.name || item?.originalName || '').toLowerCase();
  const mime = String(item?.type || item?.mimeType || '').toLowerCase();

  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (
    mime.startsWith('image/') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp')
  ) {
    return 'image';
  }
  if (mime === 'text/markdown' || mime === 'text/x-markdown' || name.endsWith('.md')) {
    return 'markdown';
  }
  if (mime === 'text/plain' || name.endsWith('.txt')) {
    return 'text';
  }
  if (
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    name.endsWith('.pptx') ||
    name.endsWith('.ppt') ||
    name.endsWith('.ppsx')
  ) {
    return 'presentation';
  }
  return 'other';
}

/**
 * Validates a File before upload using legacy client-side size and type rules.
 */
export function validateFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds the 25 MB limit (${formatFileSize(file.size)}). Please choose a smaller file.`,
    };
  }

  const name = String(file.name || '').toLowerCase();
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? name.slice(dotIdx) : '';
  const mime = String(file.type || '').toLowerCase();

  const isExtensionAllowed = ext ? ALLOWED_EXTENSIONS.includes(ext) : false;
  const isMimeAllowed = mime ? ALLOWED_MIME_TYPES.has(mime) : false;

  if (!isExtensionAllowed && !isMimeAllowed) {
    return {
      valid: false,
      error: `Unsupported file type "${ext || mime}". Supported formats: PDF, PNG, JPG, JPEG, WEBP, TXT, MD, PPT, PPTX, PPSX.`,
    };
  }

  return { valid: true };
}

export function getPreviewUrl(id) {
  return `/api/resources/${encodeURIComponent(id)}/preview`;
}

export function getDownloadUrl(id) {
  return `/api/resources/${encodeURIComponent(id)}/download`;
}

export async function listResources(folderId, { signal } = {}) {
  const data = await apiRequest(`/api/folders/${encodeURIComponent(folderId)}/resources`, {
    signal,
  });
  return Array.isArray(data) ? data : Array.isArray(data?.resources) ? data.resources : [];
}

export async function uploadResource(folderId, file, { signal } = {}) {
  const validation = validateFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const formData = new FormData();
  formData.append('file', file, file.name || 'upload');

  const data = await apiRequest(`/api/folders/${encodeURIComponent(folderId)}/resources`, {
    method: 'POST',
    body: formData,
    signal,
  });
  return data?.resource || data;
}

export async function deleteResource(id) {
  return apiRequest(`/api/resources/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

async function fetchRawPreview(id, { signal } = {}) {
  const response = await fetch(getPreviewUrl(id), {
    credentials: 'same-origin',
    signal,
  });

  if (response.status === 401 && typeof window !== 'undefined') {
    window.location.href = getRouteHref('login');
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const json = await response.json();
      if (json?.message) message = json.message;
    } catch {
      // Ignore non-JSON error bodies
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return response;
}

export async function fetchResourceBlob(id, { signal } = {}) {
  const response = await fetchRawPreview(id, { signal });
  return response.blob();
}

export async function fetchResourceText(id, { signal } = {}) {
  const response = await fetchRawPreview(id, { signal });
  return response.text();
}
