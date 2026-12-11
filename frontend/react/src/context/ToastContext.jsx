import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const MAX_TOASTS = 4;
const DEFAULT_DURATION = 4000;

const ToastContext = createContext({
  success: () => {},
  error: () => {},
  info: () => {},
  dismiss: () => {},
});

function ToastItem({ toast, onDismiss }) {
  const { id, message, type, duration } = toast;
  const remainingRef = useRef(duration > 0 ? duration : 0);
  const startRef = useRef(Date.now());
  const timerRef = useRef(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (remainingRef.current <= 0) return;
    clearTimer();
    startRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      onDismiss(id);
    }, remainingRef.current);
  }, [clearTimer, id, onDismiss]);

  const pauseTimer = useCallback(() => {
    if (!timerRef.current) return;
    clearTimer();
    const elapsed = Date.now() - startRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
  }, [clearTimer]);

  useEffect(() => {
    startTimer();
    return clearTimer;
  }, [startTimer, clearTimer]);

  let colorClasses =
    'bg-[#222a3d]/95 border-[#434656]/40 text-[#dae2fd] shadow-2xl';
  let iconColor = 'text-[#b8c3ff]';
  let Icon = Info;

  if (type === 'success') {
    Icon = CheckCircle2;
    colorClasses =
      'bg-[#222a3d]/95 border-[#b8c3ff]/40 text-[#dae2fd] shadow-[0_10px_30px_rgba(46,91,255,0.18)]';
    iconColor = 'text-[#b8c3ff]';
  } else if (type === 'error') {
    Icon = AlertCircle;
    colorClasses =
      'bg-[#93000a]/90 border-[#ffb4ab]/50 text-[#ffdad6] shadow-[0_10px_30px_rgba(255,180,171,0.18)]';
    iconColor = 'text-[#ffb4ab]';
  }

  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      aria-atomic="true"
      onMouseEnter={pauseTimer}
      onMouseLeave={startTimer}
      onFocus={pauseTimer}
      onBlur={startTimer}
      className={`px-4 py-3 rounded-2xl text-xs flex items-center gap-3 backdrop-blur-xl border pointer-events-auto transition-all duration-200 ${colorClasses}`}
    >
      <div
        className="w-6 h-6 rounded-lg bg-[#2d3449]/60 flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        <Icon className={`w-4 h-4 ${iconColor}`} aria-hidden="true" />
      </div>
      <span className="flex-1 leading-relaxed break-words">{message}</span>
      <button
        type="button"
        onClick={() => onDismiss(id)}
        title="Dismiss"
        aria-label="Dismiss notification"
        className="p-1 hover:opacity-80 text-[#c4c5d9] transition-opacity rounded-lg cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounterRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((type, message, options = {}) => {
    if (!message) return null;
    idCounterRef.current += 1;
    const id = `toast-${Date.now()}-${idCounterRef.current}`;
    const duration =
      typeof options.duration === 'number' ? options.duration : DEFAULT_DURATION;

    setToasts((prev) => {
      const next = [...prev, { id, type, message: String(message), duration }];
      return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
    });
    return id;
  }, []);

  const value = useMemo(
    () => ({
      success: (message, options) => pushToast('success', message, options),
      error: (message, options) => pushToast('error', message, options),
      info: (message, options) => pushToast('info', message, options),
      dismiss,
    }),
    [pushToast, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        id="toast-container"
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-6 left-6 z-[9999] flex flex-col gap-2 pointer-events-none max-w-sm w-[calc(100vw-3rem)] sm:w-full"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
