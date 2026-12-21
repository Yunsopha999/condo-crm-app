'use client';

import React, { useState } from 'react';

interface CreateSalesFormProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function CreateSalesForm({ onSuccess, onCancel }: CreateSalesFormProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!fullName.trim() || !email.trim() || password.length < 6) {
      setErrorMsg('សូមបំពេញឈ្មោះ អ៊ីមែល និងពាក្យសម្ងាត់យ៉ាងតិច ៦ តួអក្សរ។');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/create-sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMsg(data?.error || data?.message || 'បរាជ័យក្នុងការបង្កើតគណនី');
        return;
      }

      setSuccessMsg(`បង្កើតគណនី "${fullName.trim()}" ជោគជ័យ!`);
      setFullName('');
      setEmail('');
      setPassword('');
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || 'fetch failed — សូមពិនិត្យ Server ឬ API route');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Title */}
        <h3 className="text-lg font-bold text-slate-900 mb-4">
          បង្កើតគណនីបុគ្គលិកលក់
        </h3>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Error Banner */}
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Success Banner */}
          {successMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
              ✅ {successMsg}
            </div>
          )}

          {/* Full Name */}
          <input
            type="text"
            required
            placeholder="ឈ្មោះបុគ្គលិក *"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#b59472]/35 focus:border-[#b59472] transition"
          />

          {/* Email */}
          <input
            type="email"
            required
            placeholder="អ៊ីមែល (Email) *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#b59472]/35 focus:border-[#b59472] transition"
          />

          {/* Password */}
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="ពាក្យសម្ងាត់ (យ៉ាងតិច ៦ តួអក្សរ) *"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-3.5 pr-14 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#b59472]/35 focus:border-[#b59472] transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              {showPassword ? 'លាក់' : 'បង្ហាញ'}
            </button>
          </div>

          <p className="text-[11px] text-slate-400 px-0.5">
            គណនីថ្មីនឹងទទួលបានសិទ្ធិ Sales ដោយស្វ័យប្រវត្តិ។
          </p>

          {/* Bottom Buttons (ដូច Modal បន្ថែមអតិថិជនថ្មី) */}
          <div className="flex items-center justify-end gap-2.5 pt-3">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition disabled:opacity-60"
              >
                បោះបង់
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#b59472] hover:bg-[#a1805f] rounded-xl shadow-sm transition disabled:opacity-60"
            >
              {loading ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CreateSalesForm;