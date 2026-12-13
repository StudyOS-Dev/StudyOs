const DEFAULT_CONCURRENCY = 2;

/**
 * Creates a lightweight in-process async job queue with bounded concurrency
 * and deduplication so extraction jobs never block Express HTTP handlers.
 */
function createQueue(workerFn, concurrency = DEFAULT_CONCURRENCY) {
  const pendingIds = [];
  const queuedSet = new Set();
  let activeCount = 0;

  function drain() {
    try {
      while (activeCount < concurrency && pendingIds.length > 0) {
        const id = pendingIds.shift();
        queuedSet.delete(id);
        activeCount += 1;

        Promise.resolve()
          .then(() => workerFn(id))
          .catch((err) => {
            console.error("StudyOS Extraction Queue: Unhandled worker error:", {
              extractionId: id,
              error: err && err.message ? err.message : String(err)
            });
          })
          .finally(() => {
            activeCount = Math.max(0, activeCount - 1);
            setImmediate(drain);
          });
      }
    } catch (drainErr) {
      console.error("StudyOS Extraction Queue: Drain error:", drainErr && drainErr.message ? drainErr.message : drainErr);
    }
  }

  function enqueue(extractionId) {
    if (!extractionId) return;
    const key = String(extractionId);
    if (queuedSet.has(key)) return;
    queuedSet.add(key);
    pendingIds.push(key);
    setImmediate(drain);
  }

  function getStats() {
    return {
      queued: pendingIds.length,
      active: activeCount,
      concurrency
    };
  }

  return {
    enqueue,
    getStats
  };
}

module.exports = {
  createQueue,
  DEFAULT_CONCURRENCY
};
