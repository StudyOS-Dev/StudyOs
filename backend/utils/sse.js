/**
 * Lightweight Server-Sent Events (SSE) helpers for streaming AI responses.
 */

/**
 * Sets standard SSE response headers and flushes immediately.
 */
function initSse(res) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }
}

/**
 * Emits a named SSE event with a JSON payload if the stream is still open.
 */
function sendSseEvent(res, event, data) {
  if (!res || res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  if (typeof res.flush === "function") {
    res.flush();
  }
}

/**
 * Sends periodic ": ping" SSE comment lines to keep proxies from timing out idle streams.
 */
function startHeartbeat(res, intervalMs = 15000) {
  const timer = setInterval(() => {
    if (!res || res.writableEnded || res.destroyed) {
      clearInterval(timer);
      return;
    }
    res.write(": ping\n\n");
    if (typeof res.flush === "function") {
      res.flush();
    }
  }, intervalMs);

  if (typeof timer.unref === "function") {
    timer.unref();
  }

  return {
    stop() {
      clearInterval(timer);
    }
  };
}

module.exports = {
  initSse,
  sendSseEvent,
  startHeartbeat
};
