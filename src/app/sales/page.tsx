'use client';
import { useAuth } from '../../components/AuthProvider';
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
  Plus,
  Search,
  SlidersHorizontal,
  Phone,
  MessageCircle,
  FileText,
  Sparkles,
  Clock,
  KeyRound,
  Handshake,
  BadgeCheck,
  UserCircle2,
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
  notes?: string;
  created_at: string;
  next_follow_up?: string;
}

export default function SalesWorkspacePage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('yunsopha299@gmail.com');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [todayStr, setTodayStr] = useState('');

  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newProject, setNewProject] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    setTodayStr(new Date().toISOString().split('T')[0]);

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

  const handleAddLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;

    const { data, error } = await supabase
      .from('leads')
      .insert([
        {
          full_name: newName,
          phone: newPhone,
          project_name: newProject || 'L Tower Condo',
          unit_code: newUnit || 'Unit TBD',
          status: 'new',
          notes: newNotes,
        },
      ])
      .select();

    if (!error && data) {
      setLeads((prev) => [data[0] as Lead, ...prev]);
      setNewName('');
      setNewPhone('');
      setNewProject('');
      setNewUnit('');
      setNewNotes('');
      setShowAddModal(false);
    }
  };

  const totalLeads = leads.length;
  const newLeadsCount = leads.filter((l) => l.status === 'new').length;
  const contactedCount = leads.filter((l) => l.status === 'contacted').length;
  const viewingCount = leads.filter((l) => l.status === 'viewing').length;
  const closedCount = leads.filter((l) => l.status === 'closed').length;
  const todayAppointments = todayStr
    ? leads.filter((l) => l.next_follow_up?.startsWith(todayStr)).length
    : 0;

  const filteredLeads = leads.filter((lead) => {
    const matchesStatus = statusFilter === 'all' || lead.status === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      lead.full_name?.toLowerCase().includes(q) ||
      lead.phone?.toLowerCase().includes(q) ||
      lead.project_name?.toLowerCase().includes(q) ||
      lead.notes?.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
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
        {/* Logo L Tower */}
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
              SALES WORKSPACE
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 py-6 space-y-1.5">
          <Link
            href="/sales"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#B8A390]/20 text-[#E5D7CA] font-medium border-l-4 border-[#B8A390]"
          >
            <Home className="w-5 h-5" />
            <span>ទំព័រដើម</span>
          </Link>
          <Link
            href="/units"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <Building2 className="w-5 h-5" />
            <span>បញ្ជីបន្ទប់ (Units)</span>
          </Link>
          <button
            onClick={() => setStatusFilter('all')}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <Users className="w-5 h-5" />
            <span>អតិថិជន (Leads)</span>
          </button>
          <button
            onClick={() => setStatusFilter('viewing')}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <Calendar className="w-5 h-5" />
            <span>ការណាត់ជួប</span>
          </button>
          <Link
            href="/admin"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Admin Dashboard</span>
          </Link>
        </nav>

        {/* Bottom User Profile */}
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
            SALES
          </span>
        </div>
      </header>

      {/* ==================== MAIN CONTENT ==================== */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-8 space-y-5 lg:space-y-6">
          {/* Desktop Top Greeting Header */}
          <div className="hidden lg:flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                សួស្តី, យុន សុផា
                <BadgeCheck className="w-6 h-6 text-[#B8A390]" />
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">{userEmail}</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 bg-[#B8A390] hover:bg-[#A28C78] text-white px-5 py-2.5 rounded-xl font-medium text-sm shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>បន្ថែមអតិថិជនថ្មី</span>
              </button>
              <button className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50">
                <Bell className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Mobile Greeting & Quick Actions */}
          <div className="lg:hidden space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#B8A390] flex items-center justify-center font-bold text-white text-base shrink-0">
                YS
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-1.5">
                  សួស្តី, យុន សុផា
                  <BadgeCheck className="w-5 h-5 text-[#B8A390]" />
                </h2>
                <p className="text-xs text-slate-500">គណនី៖ {userEmail}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/units"
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-800 shadow-xs"
              >
                <Building2 className="w-4 h-4 text-[#B8A390]" />
                Units Inventory
              </Link>
              <Link
                href="/admin"
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-800 shadow-xs"
              >
                <LayoutDashboard className="w-4 h-4 text-[#B8A390]" />
                Admin Dashboard
              </Link>
              <button
                onClick={() => setShowAddModal(true)}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#B8A390] hover:bg-[#A28C78] text-white text-sm font-medium shadow-xs"
              >
                <Plus className="w-4 h-4" />
                បន្ថែមអតិថិជនថ្មី
              </button>
              <button
                onClick={handleLogout}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-800 shadow-xs"
              >
                <LogOut className="w-4 h-4 text-slate-500" />
                ចាកចេញ
              </button>
            </div>
          </div>

          {/* ==================== STATS CARDS ==================== */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 lg:gap-4">
            <div
              onClick={() => setStatusFilter('all')}
              className={`bg-white p-4 rounded-2xl border-2 cursor-pointer transition shadow-xs ${
                statusFilter === 'all' ? 'border-[#B8A390]' : 'border-slate-200 hover:border-[#B8A390]/60'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Users className="w-6 h-6 text-[#B8A390]" />
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#B8A390]/15 text-[#7A6858]">
                  សរុប
                </span>
              </div>
              <p className="text-xs font-medium text-slate-500">Leads សរុប</p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">{totalLeads}</p>
              <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2.5 overflow-hidden">
                <div className="bg-[#B8A390] h-full rounded-full w-2/3"></div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs order-2 lg:order-3">
              <div className="flex items-center justify-between mb-2">
                <Clock className="w-6 h-6 text-amber-500" />
              </div>
              <p className="text-xs font-medium text-slate-500">ណាត់ថ្ងៃនេះ</p>
              <p className="text-2xl font-bold text-amber-500 mt-0.5">{todayAppointments}</p>
            </div>

            <div
              onClick={() => setStatusFilter('new')}
              className={`bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs order-3 lg:order-2 ${
                statusFilter === 'new' ? 'border-[#B8A390] ring-1 ring-[#B8A390]' : 'border-slate-200 hover:border-[#B8A390]/60'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Sparkles className="w-6 h-6 text-[#B8A390]" />
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#B8A390]/15 text-[#7A6858]">
                  ទើបចូល
                </span>
              </div>
              <p className="text-xs font-medium text-slate-500">Lead ថ្មី</p>
              <p className="text-2xl font-bold text-[#7A6858] mt-0.5">{newLeadsCount}</p>
            </div>

            <div
              onClick={() => setStatusFilter('viewing')}
              className={`bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs order-4 ${
                statusFilter === 'viewing' ? 'border-purple-500 ring-1 ring-purple-500' : 'border-slate-200 hover:border-purple-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <KeyRound className="w-6 h-6 text-purple-600" />
              </div>
              <p className="text-xs font-medium text-slate-500">ណាត់មើលបន្ទប់</p>
              <p className="text-2xl font-bold text-purple-600 mt-0.5">{viewingCount}</p>
            </div>

            <div
              onClick={() => setStatusFilter('closed')}
              className={`col-span-2 lg:col-span-1 bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs order-5 ${
                statusFilter === 'closed' ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Handshake className="w-6 h-6 text-emerald-600" />
              </div>
              <p className="text-xs font-medium text-slate-500">បិទការលក់បាន</p>
              <p className="text-2xl font-bold text-emerald-600 mt-0.5">{closedCount}</p>
            </div>
          </div>

          {/* ==================== SEARCH & FILTER PILLS ==================== */}
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ស្វែងរកឈ្មោះ លេខទូរស័ព្ទ គម្រោង ឬកំណត់ចំណាំ..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B8A390]"
                />
              </div>
              <button className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {[
                { key: 'all', label: `ទាំងអស់ (${totalLeads})` },
                { key: 'new', label: `ថ្មី (${newLeadsCount})` },
                { key: 'contacted', label: `កំពុងទំនាក់ទំនង (${contactedCount})` },
                { key: 'viewing', label: `ណាត់មើលបន្ទប់ (${viewingCount})` },
                { key: 'closed', label: `បិទការលក់ (${closedCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setStatusFilter(tab.key as 'all' | LeadStatus)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-[#B8A390] text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* ==================== LEADS LIST ==================== */}
          <div>
            <h3 className="text-base font-bold text-slate-900 mb-3">
              បញ្ជីអតិថិជន{' '}
              <span className="text-sm font-normal text-slate-500 ml-1">
                {filteredLeads.length} នាក់
              </span>
            </h3>

            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                កំពុងទាញទិន្នន័យ...
              </div>
            ) : filteredLeads.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                មិនមានទិន្នន័យអតិថិជនទេ។
              </div>
            ) : (
              <>
                <div className="space-y-3 lg:hidden">
                  {filteredLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-[#B8A390]/15 text-[#7A6858] flex items-center justify-center font-bold text-sm shrink-0">
                            {lead.full_name?.slice(0, 2) || 'អ'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-sm">{lead.full_name}</p>
                            <p className="text-xs text-slate-600">{lead.phone}</p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {lead.project_name || 'L Tower Condo'} - {lead.unit_code || 'Unit TBD'}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          {getStatusBadge(lead.status)}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 pt-2 border-t border-slate-100 text-xs font-medium text-slate-600">
                        <a href={`tel:${lead.phone}`} className="flex items-center gap-1.5 hover:text-[#7A6858]">
                          <Phone className="w-4 h-4" /> Call
                        </a>
                        <a
                          href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 hover:text-emerald-600"
                        >
                          <MessageCircle className="w-4 h-4" /> WhatsApp
                        </a>
                        <button className="flex items-center gap-1.5 hover:text-slate-900">
                          <FileText className="w-4 h-4" /> Notes
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-3.5 px-5">ឈ្មោះអតិថិជន</th>
                        <th className="py-3.5 px-4">លេខទូរស័ព្ទ</th>
                        <th className="py-3.5 px-4">គម្រោង & លេខបន្ទប់</th>
                        <th className="py-3.5 px-4">ស្ថានភាព</th>
                        <th className="py-3.5 px-5 text-right">សកម្មភាព</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredLeads.map((lead) => (
                        <tr key={lead.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#B8A390]/15 text-[#7A6858] flex items-center justify-center font-bold text-xs shrink-0">
                                {lead.full_name?.slice(0, 2) || 'អ'}
                              </div>
                              <span className="font-semibold text-slate-900">{lead.full_name}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{lead.phone}</td>
                          <td className="py-3.5 px-4 text-slate-600">
                            {lead.project_name || 'L Tower Condo'} - {lead.unit_code || 'Unit TBD'}
                          </td>
                          <td className="py-3.5 px-4">{getStatusBadge(lead.status)}</td>
                          <td className="py-3.5 px-5">
                            <div className="flex items-center justify-end gap-2">
                              <a
                                href={`tel:${lead.phone}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Phone className="w-3.5 h-3.5" /> Call
                              </a>
                              <a
                                href={`https://wa.me/${lead.phone.replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200"
                              >
                                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                              </a>
                              <button className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100">
                                <FileText className="w-3.5 h-3.5" /> Notes
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      {/* ==================== MOBILE BOTTOM NAVIGATION ==================== */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 px-2 py-2 flex items-center justify-around z-30">
        <Link href="/sales" className="flex flex-col items-center gap-1 text-[#B8A390] text-[10px] font-medium">
          <Home className="w-5 h-5" />
          <span>ទំព័រដើម</span>
        </Link>
        <Link href="/units" className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
          <Building2 className="w-5 h-5" />
          <span>បញ្ជីបន្ទប់</span>
        </Link>
        <button
          onClick={() => setStatusFilter('all')}
          className="flex flex-col items-center gap-1 text-slate-500 text-[10px]"
        >
          <Users className="w-5 h-5" />
          <span>អតិថិជន</span>
        </button>
        <button
          onClick={() => setStatusFilter('viewing')}
          className="flex flex-col items-center gap-1 text-slate-500 text-[10px]"
        >
          <Calendar className="w-5 h-5" />
          <span>ការណាត់ជួប</span>
        </button>
        <Link href="/admin" className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
          <UserCircle2 className="w-5 h-5" />
          <span>គណនី</span>
        </Link>
      </nav>

      {/* ==================== ADD LEAD MODAL ==================== */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">បន្ថែមអតិថិជនថ្មី</h3>
            <form onSubmit={handleAddLead} className="space-y-3">
              <input
                type="text"
                required
                placeholder="ឈ្មោះអតិថិជន *"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-[#B8A390] outline-none"
              />
              <input
                type="tel"
                required
                placeholder="លេខទូរស័ព្ទ *"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-[#B8A390] outline-none"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="គម្រោង (ឧ. L Tower 3)"
                  value={newProject}
                  onChange={(e) => setNewProject(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-[#B8A390] outline-none"
                />
                <input
                  type="text"
                  placeholder="លេខបន្ទប់ (ឧ. 12A-04)"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-[#B8A390] outline-none"
                />
              </div>
              <textarea
                placeholder="កំណត់ចំណាំ..."
                rows={3}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-[#B8A390] outline-none"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#B8A390] text-white text-sm font-medium hover:bg-[#A28C78]"
                >
                  រក្សាទុក
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}