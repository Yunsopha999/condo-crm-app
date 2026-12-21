'use client';

import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        setErrorMsg('អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ។ សូមពិនិត្យម្ដងទៀត!');
        return;
      }

      const user = data.user;
      if (!user) {
        setErrorMsg('មិនអាចទាញព័ត៌មានគណនីបានទេ។');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      const role = (
        profile?.role ||
        user.user_metadata?.role ||
        'sales'
      ).toLowerCase();

      if (role === 'admin') {
        window.location.href = '/admin';
      } else {
        window.location.href = '/sales';
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាបច្ចេកទេស។ សូមព្យាយាមម្ដងទៀត។');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-gradient-to-br from-[#233140] via-[#1c2734] to-[#131b24] flex items-center justify-center p-4">
      {/* Subtle Ambient Light */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-[#d8a567]/10 blur-[120px] rounded-full pointer-events-none" />

      {/* Login Card */}
      <div className="relative z-10 w-full max-w-[400px] rounded-2xl bg-[#27323f]/80 backdrop-blur-xl border border-white/10 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Top Gold Accent Glow Bar */}
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#f0c78e] to-transparent opacity-90" />

        <div className="p-8 sm:p-9">
          {/* Header: Logo + Brand */}
          <div className="flex items-center justify-center gap-3.5 mb-8">
            <img
              src="/ltower-logo.jpg"
              alt="L Tower Logo"
              className="w-11 h-11 rounded-xl object-cover border border-[#d8a567]/50 shadow-sm bg-white/95 flex-shrink-0"
            />
            <div className="text-left">
              <h1 className="text-xl font-bold tracking-wide text-white leading-tight">
                L TOWER CRM
              </h1>
              <p className="text-xs text-slate-300/80 mt-0.5">
                Sales &amp; Admin Portal
              </p>
            </div>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-400/30 text-red-200 text-xs">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-slate-200 mb-1.5">
                Email
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg bg-[#3c4856]/60 border border-slate-400/30 text-white placeholder:text-slate-400 focus:outline-none focus:border-[#d8a567] focus:ring-1 focus:ring-[#d8a567]/60 transition"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-medium text-slate-200 mb-1.5">
                Password
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 text-sm rounded-lg bg-[#3c4856]/60 border border-slate-400/30 text-white placeholder:text-slate-400 focus:outline-none focus:border-[#d8a567] focus:ring-1 focus:ring-[#d8a567]/60 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  )}
                </button>
              </div>
              <div className="flex justify-end mt-1.5">
                <span className="text-[11px] text-slate-300/80 hover:text-[#f0c78e] cursor-pointer transition">
                  Forgot password?
                </span>
              </div>
            </div>

            {/* Submit Button - Gold Gradient */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 rounded-lg bg-gradient-to-r from-[#ecc287] via-[#d9a463] to-[#c48d4e] hover:from-[#f3cf9a] hover:to-[#ce9757] text-[#1a222c] font-bold text-sm shadow-lg shadow-[#d9a463]/20 transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>{loading ? 'កំពុងចូលប្រព័ន្ធ...' : 'ចូលប្រព័ន្ធ'}</span>
              {!loading && <span>→</span>}
            </button>
          </form>

          {/* Footer */}
          <p className="text-center text-[11px] text-slate-400 mt-6">
            © 2026 L Tower
          </p>
        </div>
      </div>
    </div>
  );
}