'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  Building2,
  Home,
  LayoutDashboard,
  LogOut,
  Search,
  BadgeCheck,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';

interface Unit {
  id: string;
  project_name?: string;
  unit_code?: string;
  floor?: string | number;
  size_sqm?: string | number;
  price?: number;
  status?: string;
}

export default function UnitsInventoryPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('yunsopha299@gmail.com');
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) setUserEmail(user.email);

      const { data, error } = await supabase
        .from('units')
        .select('*');

      if (!error && data) {
        setUnits(data as Unit[]);
      }
      setLoading(false);
    }
    loadData();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const filteredUnits = units.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      !q ||
      u.project_name?.toLowerCase().includes(q) ||
      u.unit_code?.toLowerCase().includes(q)
    );
  });

  const getStatusBadge = (status?: string) => {
    const s = (status || '').toLowerCase();
    if (s === 'available' || s === 'ទំនេរ') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" /> ទំនេរ
        </span>
      );
    }
    if (s === 'reserved' || s === 'booked' || s === 'កក់រួច') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
          <Clock className="w-3.5 h-3.5" /> កក់រួច
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-200 text-slate-700">
        <XCircle className="w-3.5 h-3.5" /> {status || 'លក់រួច'}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8F7F5] flex flex-col lg:flex-row font-sans text-slate-900">
      {/* ==================== DESKTOP SIDEBAR ==================== */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0B1528] text-white z-30">
        <div className="flex items-center gap-3 px-6 py-6 border-b border-slate-800/80">
          <img
            src="/ltower-logo.jpg"
            alt="L Tower Loft Condo"
            className="w-11 h-11 rounded-xl object-cover border border-[#B8A390]/40"
          />
          <div>
            <h1 className="font-bold tracking-wide text-base leading-none text-white">
              L TOWER CRM
            </h1>
            <span className="inline-block mt-1.5 text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded bg-[#B8A390]/20 text-[#D8C7B7] border border-[#B8A390]/40">
              UNITS INVENTORY
            </span>
          </div>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1.5">
          <Link
            href="/sales"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <Home className="w-5 h-5" />
            <span>ទំព័រដើម (Sales)</span>
          </Link>
          <Link
            href="/units"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#B8A390]/20 text-[#E5D7CA] font-medium border-l-4 border-[#B8A390]"
          >
            <Building2 className="w-5 h-5" />
            <span>បញ្ជីបន្ទប់ (Units)</span>
          </Link>
          <Link
            href="/admin"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Admin Dashboard</span>
          </Link>
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-full bg-[#B8A390] flex items-center justify-center font-bold text-sm text-white shrink-0">
              YS
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-semibold text-white truncate">យុន សុផា</p>
              <p className="text-xs text-slate-400 truncate">{userEmail}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-slate-300 hover:bg-red-500/10 hover:text-red-400 transition"
          >
            <LogOut className="w-4 h-4" />
            <span>ចាកចេញ</span>
          </button>
        </div>
      </aside>

      {/* ==================== MOBILE TOP BAR ==================== */}
      <header className="lg:hidden bg-[#0B1528] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30 border-b border-[#B8A390]/20">
        <div className="flex items-center gap-2.5">
          <img
            src="/ltower-logo.jpg"
            alt="L Tower Loft Condo"
            className="w-8 h-8 rounded-lg object-cover border border-[#B8A390]/40"
          />
          <span className="font-bold tracking-wide text-sm">L TOWER CRM</span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#B8A390]/20 text-[#D8C7B7] border border-[#B8A390]/40">
            UNITS
          </span>
        </div>
      </header>

      {/* ==================== MAIN CONTENT ==================== */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-8 space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              Units Inventory
              <BadgeCheck className="w-6 h-6 text-[#B8A390]" />
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              បញ្ជីបន្ទប់ខុនដូ L Tower 1, L Tower 2, និង L Tower 3
            </p>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកគម្រោង ឬលេខបន្ទប់..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B8A390]"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">កំពុងទាញទិន្នន័យ...</div>
            ) : filteredUnits.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                មិនទាន់មានទិន្នន័យបន្ទប់ក្នុងតារាង units នៅឡើយទេ។
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-5">គម្រោង</th>
                      <th className="py-3 px-4">លេខបន្ទប់</th>
                      <th className="py-3 px-4">ជាន់</th>
                      <th className="py-3 px-4">ទំហំ (sqm)</th>
                      <th className="py-3 px-4">តម្លៃ ($)</th>
                      <th className="py-3 px-5">ស្ថានភាព</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredUnits.map((unit) => (
                      <tr key={unit.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-semibold text-slate-900">
                          {unit.project_name || 'L Tower Condo'}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{unit.unit_code || '-'}</td>
                        <td className="py-3 px-4 text-slate-600">{unit.floor || '-'}</td>
                        <td className="py-3 px-4 text-slate-600">{unit.size_sqm || '-'}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {unit.price ? `$${unit.price.toLocaleString()}` : '-'}
                        </td>
                        <td className="py-3 px-5">{getStatusBadge(unit.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ==================== MOBILE BOTTOM NAVIGATION ==================== */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 px-2 py-2 flex items-center justify-around z-30">
        <Link href="/sales" className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
          <Home className="w-5 h-5" />
          <span>ទំព័រដើម</span>
        </Link>
        <Link href="/units" className="flex flex-col items-center gap-1 text-[#B8A390] text-[10px] font-medium">
          <Building2 className="w-5 h-5" />
          <span>បញ្ជីបន្ទប់</span>
        </Link>
        <Link href="/admin" className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
          <LayoutDashboard className="w-5 h-5" />
          <span>Admin</span>
        </Link>
        <button onClick={handleLogout} className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
          <LogOut className="w-5 h-5" />
          <span>ចាកចេញ</span>
        </button>
      </nav>
    </div>
  );
}