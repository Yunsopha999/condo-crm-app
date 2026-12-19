'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  Building2,
  Home,
  Users,
  Calendar,
  LayoutDashboard,
  LogOut,
  BadgeCheck,
  UserCircle2,
  Sparkles,
  Handshake,
  Search,
  UserPlus,
  Bell,
} from 'lucide-react';

type LeadStatus = 'new' | 'contacted' | 'viewing' | 'closed';

interface Lead {
  id: string;
  full_name: string;
  phone: string;
  project_name?: string;
  unit_code?: string;
  status: LeadStatus;
  assigned_to?: string;
  created_at: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('yunsopha299@gmail.com');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) setUserEmail(user.email);

      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setLeads(data as Lead[]);
      }
      setLoading(false);
    }
    loadData();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const totalLeads = leads.length;
  const newLeads = leads.filter((l) => l.status === 'new').length;
  const viewingLeads = leads.filter((l) => l.status === 'viewing').length;
  const closedLeads = leads.filter((l) => l.status === 'closed').length;

  const filteredLeads = leads.filter((lead) => {
    const q = searchQuery.toLowerCase();
    return (
      !q ||
      lead.full_name?.toLowerCase().includes(q) ||
      lead.phone?.toLowerCase().includes(q) ||
      lead.project_name?.toLowerCase().includes(q)
    );
  });

  const getStatusBadge = (status: LeadStatus) => {
    switch (status) {
      case 'new':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#B8A390]/20 text-[#7A6858]">ថ្មី</span>;
      case 'contacted':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">កំពុងទំនាក់ទំនង</span>;
      case 'viewing':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700">ណាត់មើលបន្ទប់</span>;
      case 'closed':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">បិទការលក់</span>;
    }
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
              ADMIN PANEL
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
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <Building2 className="w-5 h-5" />
            <span>បញ្ជីបន្ទប់ (Units)</span>
          </Link>
          <Link
            href="/admin"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#B8A390]/20 text-[#E5D7CA] font-medium border-l-4 border-[#B8A390]"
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
            ADMIN
          </span>
        </div>
      </header>

      {/* ==================== MAIN CONTENT ==================== */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-8 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                Admin Dashboard
                <BadgeCheck className="w-6 h-6 text-[#B8A390]" />
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                របាយការណ៍លក់សរុប និងគ្រប់គ្រង Leads ទាំងអស់
              </p>
            </div>
            <div className="hidden lg:flex items-center gap-3">
              <button className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50">
                <Bell className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <Users className="w-6 h-6 text-[#B8A390] mb-2" />
              <p className="text-xs font-medium text-slate-500">Leads សរុប</p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">{totalLeads}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <Sparkles className="w-6 h-6 text-[#B8A390] mb-2" />
              <p className="text-xs font-medium text-slate-500">Lead ថ្មី</p>
              <p className="text-2xl font-bold text-[#7A6858] mt-0.5">{newLeads}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <Calendar className="w-6 h-6 text-purple-600 mb-2" />
              <p className="text-xs font-medium text-slate-500">ណាត់មើលបន្ទប់</p>
              <p className="text-2xl font-bold text-purple-600 mt-0.5">{viewingLeads}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <Handshake className="w-6 h-6 text-emerald-600 mb-2" />
              <p className="text-xs font-medium text-slate-500">បិទការលក់បាន</p>
              <p className="text-2xl font-bold text-emerald-600 mt-0.5">{closedLeads}</p>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរកឈ្មោះអតិថិជន លេខទូរស័ព្ទ ឬគម្រោង..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B8A390]"
            />
          </div>

          {/* All Leads Overview Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">បញ្ជី Leads ទាំងអស់ ({filteredLeads.length})</h3>
            </div>
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">កំពុងទាញទិន្នន័យ...</div>
            ) : filteredLeads.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">មិនមានទិន្នន័យទេ។</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-5">ឈ្មោះអតិថិជន</th>
                      <th className="py-3 px-4">លេខទូរស័ព្ទ</th>
                      <th className="py-3 px-4">គម្រោង</th>
                      <th className="py-3 px-4">ស្ថានភាព</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredLeads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-semibold text-slate-900">{lead.full_name}</td>
                        <td className="py-3 px-4 text-slate-600">{lead.phone}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {lead.project_name || 'L Tower Condo'} {lead.unit_code ? `- ${lead.unit_code}` : ''}
                        </td>
                        <td className="py-3 px-4">{getStatusBadge(lead.status)}</td>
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
        <Link href="/units" className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
          <Building2 className="w-5 h-5" />
          <span>បញ្ជីបន្ទប់</span>
        </Link>
        <Link href="/admin" className="flex flex-col items-center gap-1 text-[#B8A390] text-[10px] font-medium">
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