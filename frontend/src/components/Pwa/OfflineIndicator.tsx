import React, { useState } from 'react';
import { usePwa } from '../../context/PwaContext';
import { WifiOff, RefreshCw } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const { isOnline } = usePwa();
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      const res = await fetch('/api/health?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
      if (res.ok || res.status < 500) {
        window.location.reload();
      }
    } catch (err) {
      // Still offline
    } finally {
      setTimeout(() => setIsRetrying(false), 500);
    }
  };

  // When online, render nothing (no "Back online" popup)
  if (isOnline) return null;

  return (
    <aside
      aria-live="assertive"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[9990] w-[calc(100%-1.5rem)] max-w-md bg-navy-900 text-white p-3 rounded-2xl shadow-2xl border border-navy-800 flex items-center justify-between gap-3 text-xs animate-fade-in"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
          <WifiOff className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-white text-xs">Offline Mode</div>
          <div className="text-[11px] text-slate-300 truncate">
            Cached shell active. Reconnect to save new records.
          </div>
        </div>
      </div>

      <button
        onClick={handleRetry}
        disabled={isRetrying}
        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs shrink-0 flex items-center gap-1.5 transition-colors disabled:opacity-50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
        <span>Retry</span>
      </button>
    </aside>
  );
};
