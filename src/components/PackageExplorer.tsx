import React, { useMemo, useState } from 'react';
import { Check, Copy, Database, Download, FileCode2, FolderTree, ShieldCheck } from 'lucide-react';
import { PHP_PACKAGE_FILES, type PhpPackageFile } from '../data/phpPackageManifest';

export const PackageExplorer: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState<string>('messV2/db_config.php');
  const [copied, setCopied] = useState(false);

  const groupedFiles = useMemo(() => {
    const map = new Map<string, PhpPackageFile[]>();
    const order = ['Database & Core', 'Public View (/messV2)', 'Admin Panel (/admin)', 'Config & Security'];
    for (const g of order) map.set(g, []);
    for (const file of PHP_PACKAGE_FILES) {
      const list = map.get(file.group) || [];
      list.push(file);
      map.set(file.group, list);
    }
    return [...map.entries()].filter(([, list]) => list.length > 0);
  }, []);

  const activeFile = useMemo(
    () => PHP_PACKAGE_FILES.find((f) => f.path === selectedPath) || PHP_PACKAGE_FILES[0],
    [selectedPath]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalKb = useMemo(
    () => (PHP_PACKAGE_FILES.reduce((acc, f) => acc + f.sizeBytes, 0) / 1024).toFixed(1),
    []
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Deployment Quick-Start Strip */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <Database className="w-4 h-4" />
            <span>Production PHP 7.4 / 8.x + MySQL (PDO utf8mb4) Package</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Ready to Upload to <span className="font-mono text-base">thsite.top/messV2</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {PHP_PACKAGE_FILES.length} complete files ({totalKb} KB total) · Edit only{' '}
            <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">db_config.php</code>{' '}
            and tables auto-create on first visit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/messV2.zip"
            download="messV2.zip"
            className="px-4 py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold flex items-center gap-2 hover:opacity-95 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download messV2.zip</span>
          </a>
        </div>
      </div>

      {/* 3-Step Hosting Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">01. Upload &amp; Extract in /messV2</div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Upload <code className="font-mono">messV2.zip</code> directly inside your <code className="font-mono">htdocs/messV2/</code> folder on{' '}
            <code className="font-mono">thsite.top</code> and click Extract (files sit at the zip root).
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">02. Save db_config.php</div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Enter your 5 MySQL variables in <code className="font-mono">db_config.php</code> and save. All InnoDB tables auto-create and your initial backup auto-imports on first visit.
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">03. Live Immediately</div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Public View runs at <code className="font-mono">/messV2</code> and Admin Panel at <code className="font-mono">/messV2/admin</code> (default <code className="font-mono">admin</code> / <code className="font-mono">Messer@2026</code>).
          </p>
        </div>
      </div>

      {/* File Tree + Code Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Tree */}
        <aside className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-200 dark:border-slate-800">
            <FolderTree className="w-4 h-4 text-blue-600" />
            <span>Directory Tree (/messV2)</span>
          </div>

          {groupedFiles.map(([groupName, files]) => (
            <div key={groupName} className="space-y-1">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400 px-2 pt-1">{groupName}</div>
              {files.map((file) => {
                const active = file.path === activeFile.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-mono flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'bg-[#EDF3FC] dark:bg-[#172540] text-[#2563EB] dark:text-[#60A5FA] font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate">{file.path.replace(/^messV2\//, '')}</span>
                    <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">{file.lines}L</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Right Code Viewer */}
        <section className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <FileCode2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="font-mono text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeFile.path}
              </span>
              <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                · {activeFile.lines} lines · {(activeFile.sizeBytes / 1024).toFixed(1)} KB
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div className="bg-[#0F172A] text-slate-100 overflow-x-auto max-h-[68vh] overflow-y-auto p-4">
            <pre className="text-xs font-mono leading-relaxed whitespace-pre">
              <code>{activeFile.content}</code>
            </pre>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>PDO prepared statements · CSRF &amp; password_hash() · Protected .htaccess rules · Transactional MySQL sync</span>
          </div>
        </section>
      </div>
    </div>
  );
};
