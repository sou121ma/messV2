import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { PackageExplorer } from './components/PackageExplorer';
import { PublicView } from './components/PublicView';
import { INITIAL_BACKUP_DATA } from './data/phpPackageManifest';
import { normalizeMesserHisabJson, type MesserHisabData } from './types/mess';

type WorkspaceMode = 'public' | 'admin' | 'files';

const STORAGE_KEY = 'messerhisab_v2_preview_state_v2';
const THEME_KEY = 'messerhisab_v2_theme';

function loadInitialData(): MesserHisabData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return normalizeMesserHisabJson(JSON.parse(saved));
    }
  } catch {
    // Fall back to attached backup JSON
  }
  return normalizeMesserHisabJson(INITIAL_BACKUP_DATA);
}

function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export default function App() {
  const [mode, setMode] = useState<WorkspaceMode>('public');
  const [data, setData] = useState<MesserHisabData>(loadInitialData);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(formatNowTime);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'DARK';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'DARK' : 'LIGHT');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const handleUpdateData = (updater: (prev: MesserHisabData) => MesserHisabData) => {
    setData((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    setLastSyncedAt(formatNowTime());
  };

  const handleResetToAttachedBackup = () => {
    const fresh = normalizeMesserHisabJson(INITIAL_BACKUP_DATA);
    setData(fresh);
    setLastSyncedAt(formatNowTime());
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const navLinks: Array<{ id: WorkspaceMode; label: string }> = [
    { id: 'public', label: 'Public View' },
    { id: 'admin', label: 'Admin Panel' },
    { id: 'files', label: 'PHP Files & Setup' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8 no-print">
        <button
          type="button"
          onClick={() => setMode('public')}
          className="text-base sm:text-lg font-extrabold tracking-tight text-[#0D244F] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          মেসের হিসাব V2
        </button>

        <nav className="flex items-center gap-4 sm:gap-7 overflow-x-auto" aria-label="Workspace Navigation">
          {navLinks.map((link) => {
            const active = mode === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => setMode(link.id)}
                className={`py-1 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0D244F] dark:border-blue-400 text-[#0D244F] dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <a
            href="/messV2.zip"
            download="messV2.zip"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download messV2.zip</span>
            <span className="sm:hidden">ZIP</span>
          </a>
        </div>
      </header>

      <main className="flex-1 min-w-0">
        {mode === 'public' && (
          <PublicView
            data={data}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            onGoToAdmin={() => setMode('admin')}
            lastSyncedAt={lastSyncedAt}
          />
        )}

        {mode === 'admin' && (
          <AdminPanel
            data={data}
            onUpdateData={handleUpdateData}
            onResetToAttachedBackup={handleResetToAttachedBackup}
            onSwitchToPublic={() => setMode('public')}
          />
        )}

        {mode === 'files' && <PackageExplorer />}
      </main>
    </div>
  );
}
