# កំណត់ទីតាំង folder ស្វ័យប្រវត្តិ (src/ ឬ ផ្ទាល់)
if [ -d "src/app" ]; then
  APP_DIR="src/app"
  COMP_DIR="src/components"
else
  APP_DIR="app"
  COMP_DIR="components"
fi

# ១. បង្កើត API Route: /api/admin/create-sales/route.ts
mkdir -p "$APP_DIR/api/admin/create-sales"
cat << 'EOF' > "$APP_DIR/api/admin/create-sales/route.ts"
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'ខ្វះ NEXT_PUBLIC_SUPABASE_URL ឬ SUPABASE_SERVICE_ROLE_KEY ក្នុង Environment Variables' },
        { status: 500 }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const { fullName, email, password } = await req.json();

    if (!fullName || !email || !password) {
      return NextResponse.json({ error: 'សូមបំពេញព័ត៌មានឱ្យគ្រប់គ្រាន់' }, { status: 400 });
    }

    // ១. បង្កើតគណនីក្នុង Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: 'sales' },
    });

    if (authError) {
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    // ២. បញ្ចូលតួនាទី role = 'sales' ទៅតារាង profiles
    await supabaseAdmin.from('profiles').upsert({
      id: authData.user.id,
      full_name: fullName,
      email,
      role: 'sales',
    });

    return NextResponse.json({ success: true, user: authData.user });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
EOF

# ២. បង្កើត UI Component: CreateSalesForm.tsx
mkdir -p "$COMP_DIR"
cat << 'EOF' > "$COMP_DIR/CreateSalesForm.tsx"
'use client';

import { useState } from 'react';

export function CreateSalesForm() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatus(null);

    try {
      const res = await fetch('/api/admin/create-sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password }),
      });

      const data = await res.json();

      if (res.ok) {
        setStatus({
          type: 'success',
          text: `បង្កើតគណនី Sales សម្រាប់ "${fullName}" បានជោគជ័យ!`,
        });
        setFullName('');
        setEmail('');
        setPassword('');
      } else {
        setStatus({
          type: 'error',
          text: data.error || 'មិនអាចបង្កើតគណនីបានទេ សូមពិនិត្យម្តងទៀត។',
        });
      }
    } catch {
      setStatus({
        type: 'error',
        text: 'មានបញ្ហាក្នុងការតភ្ជាប់ទៅកាន់ Server។',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden max-w-lg w-full">
      {/* Header */}
      <div className="bg-slate-900 px-6 py-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
        </div>
        <div>
          <h2 className="text-base font-bold text-white leading-tight">
            បង្កើតគណនីបុគ្គលិកលក់
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Create New Sales Account (L Tower CRM)
          </p>
        </div>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="p-6 space-y-5">
        {status && (
          <div
            className={`px-4 py-3 rounded-xl text-sm font-medium flex items-start gap-2.5 border ${
              status.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <span className="shrink-0 mt-0.5">
              {status.type === 'success' ? '✅' : '⚠️'}
            </span>
            <span>{status.text}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">
            ឈ្មោះពេញ <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            placeholder="ឧ. សុខា (Sokha)"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className="w-full px-4 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">
            អ៊ីមែល (Email) <span className="text-rose-500">*</span>
          </label>
          <input
            type="email"
            placeholder="ឧ. sokha@ltower.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full px-4 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-slate-700">
            ពាក្យសម្ងាត់ (Password) <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="យ៉ាងតិច 6 ខ្ទង់"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full pl-4 pr-14 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded"
            >
              {showPassword ? 'លាក់' : 'មើល'}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            គណនីថ្មីនឹងទទួលបានសិទ្ធិ <span className="font-semibold text-slate-700">Sales</span> ដោយស្វ័យប្រវត្តិ។
          </p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm py-3 rounded-xl transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {loading ? 'កំពុងបង្កើតគណនី...' : '+ បង្កើតគណនី Sales'}
        </button>
      </form>
    </div>
  );
}
EOF

echo "✅ បង្កើត route.ts និង CreateSalesForm.tsx រួចរាល់ 100%!"