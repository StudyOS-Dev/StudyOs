import { apiRequest } from './api';

export async function fetchFolders() {
  const data = await apiRequest('/api/folders', { method: 'GET' });
  return Array.isArray(data?.folders) ? data.folders : [];
}

export async function fetchFlashcardsLibrary(params = {}) {
  const query = new URLSearchParams();
  if (params.folderId && params.folderId !== 'all') query.set('folderId', params.folderId);
  if (params.subject && params.subject !== 'all') query.set('subject', params.subject);
  if (params.search && params.search.trim()) query.set('search', params.search.trim());
  if (params.sort) query.set('sort', params.sort);

  const qs = query.toString();
  return apiRequest(`/api/flashcards${qs ? `?${qs}` : ''}`, { method: 'GET' });
}

export async function fetchFlashcardDeck(deckId) {
  return apiRequest(`/api/flashcards/${encodeURIComponent(deckId)}`, { method: 'GET' });
}

export async function createFlashcardDeck(payload) {
  return apiRequest('/api/flashcards', {
    method: 'POST',
    body: payload,
  });
}

export async function generateFlashcardDeck(payload) {
  return apiRequest('/api/flashcards/generate', {
    method: 'POST',
    body: payload,
  });
}

export async function updateFlashcardDeck(deckId, payload) {
  return apiRequest(`/api/flashcards/${encodeURIComponent(deckId)}`, {
    method: 'PUT',
    body: payload,
  });
}

export async function deleteFlashcardDeck(deckId) {
  return apiRequest(`/api/flashcards/${encodeURIComponent(deckId)}`, {
    method: 'DELETE',
  });
}

export async function reviewFlashcard(deckId, cardId, status) {
  return apiRequest(
    `/api/flashcards/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(cardId)}/review`,
    {
      method: 'PATCH',
      body: { status },
    }
  );
}
