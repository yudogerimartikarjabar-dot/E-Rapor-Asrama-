import React, { useState } from 'react';
import { AlertCircle, ArrowRight, Building2, Lock, User } from 'lucide-react';
import type { SchoolIdentity } from '../types/erapor';

interface LoginScreenProps {
  school: SchoolIdentity;
  errorMsg: string;
  onSubmit: (username: string, password: string) => void | Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ school, errorMsg, onSubmit }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit(username, password);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="bg-gradient-to-r from-blue-950 to-blue-900 p-6 text-center text-white sm:p-8">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-sky-400/30 bg-white/10 text-sky-200 shadow-lg">
            {school.Logo_URL ? (
              <img
                src={school.Logo_URL}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                className="h-full w-full bg-white object-contain p-1"
              />
            ) : (
              <Building2 className="h-8 w-8" />
            )}
          </div>
          <h1 className="text-lg font-bold leading-snug tracking-tight sm:text-xl text-balance">
            {school.Judul_Web || 'E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung'}
          </h1>
          <p className="mt-1.5 text-xs text-sky-200">
            {school.Subjudul_Web || 'Sistem Penilaian Terpadu · Permensos No. 9 Th. 2026'}
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-5 p-6 sm:p-8">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label htmlFor="login-username" className="mb-1.5 block text-xs font-bold text-slate-600">
              Username Akun
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <User className="h-4 w-4" />
              </span>
              <input
                id="login-username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                autoComplete="username"
                className="w-full rounded-xl border border-slate-300 py-3 pr-4 pl-10 text-sm font-medium outline-none transition focus:border-blue-800 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-bold text-slate-600">
              Kata Sandi
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <Lock className="h-4 w-4" />
              </span>
              <input
                id="login-password"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-300 py-3 pr-4 pl-10 text-sm font-medium outline-none transition focus:border-blue-800 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-900 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-900/20 transition hover:bg-blue-800 active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
          >
            <span>{submitting ? 'Menyinkronkan & Masuk...' : 'Masuk ke Aplikasi'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
