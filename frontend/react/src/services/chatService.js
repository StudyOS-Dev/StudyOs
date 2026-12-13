import { ApiError, apiRequest } from './api';

export function normalizeAttachment(a) {
  if (!a || typeof a !== 'object') return null;
  return {
    id: a.id || (a._id ? String(a._id) : ''),
    type: a.type,
    itemId: a.itemId,
    name: a.name || 'Untitled',
    mimeType: a.mimeType || '',
  };
}

export function normalizeMessage(m) {
  if (!m) return null;
  return {
    id: m.id || (m._id ? String(m._id) : ''),
    role: m.role,
    content: m.content || '',
    timestamp: m.timestamp || new Date().toISOString(),
    isSimulated: Boolean(m.isSimulated),
    citations: Array.isArray(m.citations) ? m.citations : [],
    notices: Array.isArray(m.notices) ? m.notices : [],
    isIncomplete: Boolean(m.isIncomplete),
    model: m.model || undefined,
    usage: m.usage || undefined,
  };
}

export function normalizeConversation(c) {
  if (!c) return null;
  return {
    id: c.id || (c._id ? String(c._id) : ''),
    folderId: c.folderId || (c.folder ? String(c.folder) : ''),
    title: c.title || 'New Chat',
    titleManuallySet: Boolean(c.titleManuallySet),
    messageCount:
      typeof c.messageCount === 'number'
        ? c.messageCount
        : Array.isArray(c.messages)
        ? c.messages.length
        : 0,
    attachments: Array.isArray(c.attachments)
      ? c.attachments.map(normalizeAttachment).filter(Boolean)
      : [],
    messages: Array.isArray(c.messages)
      ? c.messages.map(normalizeMessage).filter(Boolean)
      : [],
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export function isFlashcardGenerationPrompt(text) {
  if (!text || typeof text !== 'string') return false;
  const lower = text.toLowerCase();
  if (!/\bflash\s*cards?\b/i.test(lower)) return false;
  return /\b(create|generate|make|build|turn|convert|produce|give|prepare)\b/i.test(lower);
}

export function mapFriendlyAiError(errPayload) {
  const code = errPayload?.code;
  if (code === 'RATE_LIMITED') {
    const wait = errPayload.retryAfterSeconds
      ? ` Try again in ${errPayload.retryAfterSeconds}s.`
      : '';
    return `Rate limit reached.${wait}`;
  }
  if (code === 'AI_BUSY') {
    return errPayload.message || 'Gemini is busy right now. Please try again in a moment.';
  }
  if (code === 'AI_NOT_CONFIGURED') {
    return 'AI assistant is not configured on the server yet.';
  }
  if (code === 'AI_QUOTA') {
    return (
      errPayload.message ||
      'The AI service is busy or the quota was reached. Try again shortly.'
    );
  }
  if (code === 'AI_BLOCKED') {
    return errPayload.message || "I can't help with that request.";
  }
  if (code === 'RESPONSE_IN_PROGRESS') {
    return 'A response is already being generated for this conversation.';
  }
  return errPayload?.message || 'Error generating response. Please try again.';
}

export async function getConversationsByFolder(folderId, { signal } = {}) {
  if (!folderId) return [];
  try {
    const data = await apiRequest(
      `/api/folders/${encodeURIComponent(folderId)}/conversations`,
      { method: 'GET', signal }
    );
    const rawList = Array.isArray(data?.conversations) ? data.conversations : [];
    return rawList.map(normalizeConversation).filter(Boolean);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function getConversationById(conversationId, { signal } = {}) {
  if (!conversationId) return null;
  try {
    const raw = await apiRequest(
      `/api/conversations/${encodeURIComponent(conversationId)}`,
      { method: 'GET', signal }
    );
    return normalizeConversation(raw);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function createConversation(folderId, title) {
  if (!folderId) {
    throw new Error('A valid folder ID is required to create a conversation.');
  }

  const payload = {};
  if (typeof title === 'string' && title.trim().length > 0) {
    payload.title = title.trim();
  }

  const raw = await apiRequest(
    `/api/folders/${encodeURIComponent(folderId)}/conversations`,
    {
      method: 'POST',
      body: payload,
    }
  );
  return normalizeConversation(raw);
}

export async function addMessage(conversationId, role, content, isSimulated = false) {
  if (!conversationId) throw new Error('Conversation ID required.');
  if (!content || !content.trim()) throw new Error('Message content cannot be empty.');
  if (role !== 'user' && role !== 'assistant') {
    throw new Error("Message role must be 'user' or 'assistant'.");
  }

  const data = await apiRequest(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: 'POST',
      body: {
        role,
        content: content.trim(),
        isSimulated: Boolean(isSimulated),
      },
    }
  );

  const savedMessage = normalizeMessage(data?.message);
  const updatedConversation = data?.conversation
    ? normalizeConversation(data.conversation)
    : null;
  const conversationTitle =
    data?.conversationTitle || (updatedConversation ? updatedConversation.title : 'New Chat');

  return {
    ...savedMessage,
    conversationTitle,
    conversation: updatedConversation,
  };
}

export async function renameConversation(conversationId, title) {
  if (!conversationId) throw new Error('Conversation ID required.');
  if (!title || !title.trim()) throw new Error('Title cannot be empty.');

  const trimmed = title.trim();
  if (trimmed.length > 120) throw new Error('Title cannot exceed 120 characters.');

  const raw = await apiRequest(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    body: { title: trimmed },
  });
  return normalizeConversation(raw);
}

export async function updateAttachments(conversationId, attachments) {
  if (!conversationId) throw new Error('Conversation ID required.');
  if (!Array.isArray(attachments)) throw new Error('Attachments must be an array.');

  const raw = await apiRequest(
    `/api/conversations/${encodeURIComponent(conversationId)}/attachments`,
    {
      method: 'PUT',
      body: { attachments },
    }
  );
  return normalizeConversation(raw);
}

export async function deleteConversation(conversationId) {
  if (!conversationId) return false;
  try {
    await apiRequest(`/api/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
    });
    return true;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return false;
    }
    throw err;
  }
}

function redirectUnauthorized() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('currentUser');
    sessionStorage.clear();
  } catch {
    // Ignore storage errors
  }
  window.location.replace('/login.html');
}

/**
 * Streams an AI response from POST /api/conversations/:id/respond over SSE
 * with JSON fallback, ping comment handling, trailing buffer flush, and 401 redirect.
 */
export async function respond(conversationId, message, callbacks = {}) {
  const { onStatus, onMeta, onDelta, onDone, onError, signal } = callbacks;

  const notifyError = (errPayload) => {
    if (typeof onError === 'function') {
      onError(errPayload);
    }
  };

  const applyDonePayload = (payload) => {
    const userMessage = payload?.userMessage ? normalizeMessage(payload.userMessage) : null;
    const assistantMessage = payload?.message ? normalizeMessage(payload.message) : null;

    if (typeof onDone === 'function') {
      onDone({
        ...payload,
        userMessage,
        message: assistantMessage,
      });
    }
  };

  let response;
  try {
    response = await fetch(
      `/api/conversations/${encodeURIComponent(conversationId)}/respond`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        credentials: 'same-origin',
        signal,
        body: JSON.stringify({ message, stream: true }),
      }
    );
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    notifyError({
      code: 'NETWORK_ERROR',
      message: 'Could not reach the StudyOS server. Check your connection and try again.',
    });
    return;
  }

  if (response.status === 401) {
    redirectUnauthorized();
    return;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  // JSON fallback (server non-streaming response or JSON error payload)
  if (contentType.includes('application/json') || !response.body) {
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (!response.ok) {
      notifyError({
        status: response.status,
        code: payload.code || 'HTTP_ERROR',
        message: payload.message || `Request failed with status ${response.status}.`,
        retryAfterSeconds: payload.retryAfterSeconds,
      });
      return;
    }

    applyDonePayload(payload);
    return;
  }

  if (!response.ok) {
    notifyError({
      status: response.status,
      code: 'HTTP_ERROR',
      message: `Request failed with status ${response.status}.`,
    });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let sawDone = false;
  let sawError = false;
  let donePayload = null;

  function dispatchFrame(rawFrame) {
    const lines = rawFrame.split('\n');
    let eventName = 'message';
    const dataLines = [];

    for (const line of lines) {
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;

    let parsed;
    try {
      parsed = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }

    if (eventName === 'status' && typeof onStatus === 'function') {
      onStatus(parsed);
    } else if (eventName === 'meta' && typeof onMeta === 'function') {
      onMeta(parsed);
    } else if (eventName === 'delta' && typeof onDelta === 'function') {
      onDelta(parsed);
    } else if (eventName === 'done') {
      sawDone = true;
      donePayload = parsed;
    } else if (eventName === 'error') {
      sawError = true;
      notifyError(parsed);
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');

      let separatorIndex;
      while ((separatorIndex = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);
        if (frame.trim()) {
          dispatchFrame(frame);
        }
      }
    }

    buffer = (buffer + decoder.decode()).replace(/\r\n/g, '\n');
    if (buffer.trim()) {
      dispatchFrame(buffer);
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    if (signal && signal.aborted) return;
    if (!sawDone && !sawError) {
      notifyError({
        code: 'STREAM_ERROR',
        message: 'Connection interrupted while streaming the response.',
      });
      return;
    }
  }

  if (sawDone && donePayload !== null) {
    applyDonePayload(donePayload);
    return;
  }

  if (!sawDone && !sawError && !(signal && signal.aborted)) {
    notifyError({
      code: 'STREAM_ENDED',
      message: 'The response stream ended unexpectedly. Please try again.',
    });
  }
}
