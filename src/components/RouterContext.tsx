import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'neutral' | 'success' | 'warning' | 'error';
}

interface RouterContextValue {
  pathname: string;
  search: string;
  canGoBack: boolean;
  navigate: (to: string) => void;
  goBack: () => void;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [locationState, setLocationState] = useState(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    search: typeof window !== 'undefined' ? window.location.search : '',
  }));
  const [historyDepth, setHistoryDepth] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(to, window.location.origin);
    if (url.pathname === window.location.pathname && url.search === window.location.search) {
      return;
    }
    window.history.pushState({}, '', `${url.pathname}${url.search}`);
    setLocationState({ pathname: url.pathname, search: url.search });
    setHistoryDepth((prev) => prev + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goBack = useCallback(() => {
    if (historyDepth > 0) {
      window.history.back();
      setHistoryDepth((prev) => Math.max(0, prev - 1));
    } else {
      const parent = locationState.pathname.startsWith('/u/') ? '/' : '/';
      navigate(parent);
    }
  }, [historyDepth, locationState.pathname, navigate]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  return (
    <RouterContext.Provider
      value={{
        pathname: locationState.pathname,
        search: locationState.search,
        canGoBack: historyDepth > 0,
        navigate,
        goBack,
        showToast,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`rounded-xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-md transition-all ${
                toast.tone === 'error'
                  ? 'border-[#BB7154]/40 bg-[#FAF8F5]/95 text-[#8A3B21]'
                  : toast.tone === 'success'
                    ? 'border-[#5C6E6C]/35 bg-[#FAF8F5]/95 text-[#2E423F]'
                    : toast.tone === 'warning'
                      ? 'border-[#D2A96A]/50 bg-[#FAF8F5]/95 text-[#6D4E1D]'
                      : 'border-[#5C6E6C]/25 bg-white/90 text-[#1F2421]'
              }`}
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </RouterContext.Provider>
  );
}

export function useAppRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useAppRouter must be used inside RouterProvider');
  }
  return ctx;
}
