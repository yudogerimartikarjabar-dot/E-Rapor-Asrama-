import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  PlugZap,
  RotateCcw,
  Save,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { SupabaseConfig } from '../types/erapor';
import { DEFAULT_SUPABASE_CONFIG, SUPABASE_SQL_SCRIPT, validateSupabaseConfig } from '../utils/supabaseSync';

interface SupabaseConfigTabProps {
  config: SupabaseConfig;
  onSaveConfig: (cfg: SupabaseConfig) => void;
  onResetConfig: () => void;
  onTestConnection: (cfg: SupabaseConfig) => Promise<{ ok: boolean; message: string }>;
  onPushToSupabase: (cfg: SupabaseConfig) => Promise<void>;
  onPullFromSupabase: (cfg: SupabaseConfig) => Promise<void>;
}

export const SupabaseConfigTab: React.FC<SupabaseConfigTabProps> = ({
  config,
  onSaveConfig,
  onResetConfig,
  onTestConnection,
  onPushToSupabase,
  onPullFromSupabase,
}) => {
  const [url, setUrl] = useState(config.url);
  const [anonKey, setAnonKey] = useState(config.anonKey);
  const [autoSync, setAutoSync] = useState(config.autoSync);
  const [showKey, setShowKey] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [busyAction, setBusyAction] = useState<null | 'test' | 'push' | 'pull'>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setUrl(config.url);
    setAnonKey(config.anonKey);
    setAutoSync(config.autoSync);
  }, [config.url, config.anonKey, config.autoSync]);

  const currentDraft: SupabaseConfig = {
    url: url.trim(),
    anonKey: anonKey.trim(),
    autoSync,
    lastSyncAt: config.lastSyncAt,
  };

  const validation = validateSupabaseConfig(currentDraft);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(currentDraft);
  };

  const handleTest = async () => {
    setBusyAction('test');
    try {
      const res = await onTestConnection(currentDraft);
      setTestResult(res);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePush = async () => {
    setBusyAction('push');
    try {
      await onPushToSupabase(currentDraft);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePull = async () => {
    setBusyAction('pull');
    try {
      await onPullFromSupabase(currentDraft);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SCRIPT);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // fallback selection
      const textarea = document.createElement('textarea');
      textarea.value = SUPABASE_SQL_SCRIPT;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2500);
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([SUPABASE_SQL_SCRIPT], { type: 'text/sql;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = dlUrl;
    link.download = 'setup_erapor_supabase.sql';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(dlUrl);
  };

  return (
    <section className="space-y-6">
      {/* Bagian 1: Konfigurasi Koneksi Supabase */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
              <Database className="h-5 w-5 text-emerald-700" />
              <span>Konfigurasi Koneksi Database Supabase</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Masukkan <b>Supabase Project URL</b> dan <b>Anon Key / Publishable API Key</b> untuk menghubungkan dan menyinkronkan data E-Rapor ke cloud PostgreSQL Supabase.
            </p>
          </div>
          <div className="shrink-0 text-left sm:text-right">
            <p className="text-[11px] font-semibold text-slate-500">Status Kredensial</p>
            <p
              className={`text-xs font-bold ${
                validation.valid ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {validation.valid ? 'Siap Terhubung ke Supabase' : 'Mode Lokal (Belum Diatur)'}
            </p>
            {config.lastSyncAt && (
              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Sinkron terakhir: {new Date(config.lastSyncAt).toLocaleString('id-ID')}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="sb-url" className="mb-1 block text-xs font-bold text-slate-700 sm:text-sm">
                Supabase Project URL *
              </label>
              <input
                id="sb-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://kodeprojectanda.supabase.co"
                className="cell-blue w-full rounded-xl p-2.5 font-mono text-xs sm:text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Ditemukan di Supabase Dashboard → Project Settings → Data API (Project URL).
              </p>
            </div>

            <div>
              <label htmlFor="sb-anon" className="mb-1 block text-xs font-bold text-slate-700 sm:text-sm">
                Supabase Anon Key / Publishable API Key *
              </label>
              <div className="relative">
                <input
                  id="sb-anon"
                  type={showKey ? 'text' : 'password'}
                  value={anonKey}
                  onChange={(e) => setAnonKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9... atau sb_publishable_..."
                  className="cell-blue w-full rounded-xl py-2.5 pr-10 pl-3 font-mono text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Sembunyikan Anon Key' : 'Tampilkan Anon Key'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-blue-900"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Gunakan <b>anon / publishable key</b> untuk browser. Jangan masukkan <i>service_role secret key</i>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <input
              id="sb-autosync"
              type="checkbox"
              checked={autoSync}
              onChange={(e) => setAutoSync(e.target.checked)}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-blue-900"
            />
            <label htmlFor="sb-autosync" className="cursor-pointer leading-relaxed text-slate-700">
              <b>Sinkronisasi Otomatis (Auto-Sync)</b> — Kirim perubahan data secara otomatis ke Supabase di latar belakang setiap kali Admin atau Pembina menyimpan data di aplikasi.
            </label>
          </div>

          {testResult && (
            <div
              role="status"
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs font-medium ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-blue-800 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Simpan Konfigurasi</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleTest}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
              >
                <PlugZap className="h-3.5 w-3.5" />
                <span>{busyAction === 'test' ? 'Menguji...' : 'Tes Koneksi'}</span>
              </button>

              <button
                type="button"
                disabled={!validation.valid || busyAction !== null}
                onClick={handlePush}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span>{busyAction === 'push' ? 'Mengirim...' : 'Kirim Data ke Supabase (Push)'}</span>
              </button>

              <button
                type="button"
                disabled={!validation.valid || busyAction !== null}
                onClick={handlePull}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-sky-800 disabled:opacity-50 whitespace-nowrap"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                <span>{busyAction === 'pull' ? 'Menarik...' : 'Tarik Data dari Supabase (Pull)'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setUrl(DEFAULT_SUPABASE_CONFIG.url);
                setAnonKey(DEFAULT_SUPABASE_CONFIG.anonKey);
                setAutoSync(DEFAULT_SUPABASE_CONFIG.autoSync);
                setTestResult(null);
                onResetConfig();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-300 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset ke Default</span>
            </button>
          </div>
        </form>
      </div>

      {/* Bagian 2: Panduan & Skrip SQL Setup Supabase */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-blue-950">
              <Code2 className="h-5 w-5 text-blue-700" />
              <span>Skrip SQL Setup Tabel &amp; RLS Supabase</span>
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Salin dan jalankan skrip PostgreSQL di bawah ini pada menu <b>SQL Editor</b> di Dashboard Supabase Anda agar seluruh 9 tabel (termasuk skala penilaian dinamis &amp; aspek dinamis) serta view ringkasan terbentuk otomatis.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white shadow hover:bg-blue-800 whitespace-nowrap"
            >
              {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedSql ? 'Skrip SQL Tersalin' : 'Salin Skrip SQL'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh .sql</span>
            </button>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-blue-950">1. Buka SQL Editor</p>
            <p className="mt-1 text-slate-600">
              Masuk ke proyek Supabase Anda, lalu klik menu <b>SQL Editor → New query</b>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-blue-950">2. Jalankan Skrip SQL</p>
            <p className="mt-1 text-slate-600">
              Klik <b>Salin Skrip SQL</b> di atas, tempel ke editor Supabase, lalu klik <b>Run</b>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-blue-950">3. Ambil URL &amp; Anon Key</p>
            <p className="mt-1 text-slate-600">
              Buka <b>Project Settings → API</b>, salin <b>Project URL</b> dan <b>anon / public key</b>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="font-bold text-blue-950">4. Tes &amp; Push Data</p>
            <p className="mt-1 text-slate-600">
              Simpan pada form di atas, klik <b>Tes Koneksi</b>, lalu klik <b>Kirim Data (Push)</b>.
            </p>
          </div>
        </div>

        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Skrip ini mengaktifkan <b>Row Level Security (RLS)</b> pada 9 tabel utama (sekolah, pejabat, akun, siswa, indikator aspek dinamis, catatan harian, skor bulanan, catatan rapor, dan skala penilaian admin) sehingga Anon Key dapat langsung menyinkronkan data dari browser.
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-2 text-xs text-slate-300">
            <span className="font-mono font-semibold">setup_erapor_supabase.sql (PostgreSQL 15+)</span>
            <span className="text-[11px] text-slate-400">9 Tabel · View Aspek · Indeks · RLS Policy</span>
          </div>
          <pre
            aria-label="Skrip SQL Setup Supabase"
            className="max-h-[420px] overflow-auto p-4 font-mono text-xs leading-relaxed text-emerald-300"
          >
            <code>{SUPABASE_SQL_SCRIPT}</code>
          </pre>
        </div>
      </div>
    </section>
  );
};
