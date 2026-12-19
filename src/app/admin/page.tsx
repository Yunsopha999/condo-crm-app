'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { CreateSalesForm } from '../../components/CreateSalesForm';
import {
  Building2,
  Home,
  Users,
  Calendar,
  LayoutDashboard,
  LogOut,
  BadgeCheck,
  Sparkles,
  Handshake,
  Search,
  Bell,
  Phone,
  MessageCircle,
  Trash2,
  Download,
  UserCheck,
  UserPlus,
  Globe,
  X,
} from 'lucide-react';

type LeadStatus = 'new' | 'contacted' | 'viewing' | 'closed';

interface Lead {
  id: string;
  full_name?: string;
  name?: string;
  customer_name?: string;
  phone: string;
  project_name?: string;
  unit_code?: string;
  source?: string;
  status: LeadStatus;
  assigned_to?: string;
  created_at?: string;
}

interface SalesUser {
  id: string;
  full_name?: string;
  email: string;
  role: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('yunsopha299@gmail.com');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [salesList, setSalesList] = useState<SalesUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unassigned' | LeadStatus>('all');
  const [showCreateSales, setShowCreateSales] = useState(false);

  const loadAllData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.email) setUserEmail(user.email);

    const [leadsRes, salesRes] = await Promise.all([
      supabase.from('leads').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').eq('role', 'sales'),
    ]);

    if (!leadsRes.error && leadsRes.data) {
      setLeads(leadsRes.data as Lead[]);
    }
    if (!salesRes.error && salesRes.data) {
      setSalesList(salesRes.data as SalesUser[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const handleDeleteLead = async (id: string) => {
    if (!confirm('តើបងពិតជាចង់លុប Lead នេះមែនទេ?')) return;
    const { error } = await supabase.from('leads').delete().eq('id', id);
    if (!error) {
      setLeads((prev) => prev.filter((l) => l.id !== id));
    }
  };

  const handleAssignLead = async (leadId: string, salesName: string) => {
    const value = salesName || null;
    const { error } = await supabase
      .from('leads')
      .update({ assigned_to: value })
      .eq('id', leadId);

    if (!error) {
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, assigned_to: salesName } : l))
      );
    } else {
      alert('មានបញ្ហាក្នុងការចាត់ចែង Lead៖ ' + error.message);
    }
  };

  const getDisplayName = (lead: Lead) =>
    lead.full_name || lead.name || lead.customer_name || 'មិនទាន់ដាក់ឈ្មោះ';

  const totalLeads = leads.length;
  const newLeads = leads.filter((l) => l.status === 'new').length;
  const contactedLeads = leads.filter((l) => l.status === 'contacted').length;
  const viewingLeads = leads.filter((l) => l.status === 'viewing').length;
  const closedLeads = leads.filter((l) => l.status === 'closed').length;
  const unassignedLeads = leads.filter((l) => !l.assigned_to).length;

  const filteredLeads = leads.filter((lead) => {
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'unassigned'
        ? !lead.assigned_to
        : lead.status === statusFilter;

    const q = searchQuery.toLowerCase();
    const displayName = getDisplayName(lead).toLowerCase();
    const matchesSearch =
      !q ||
      displayName.includes(q) ||
      lead.phone?.toLowerCase().includes(q) ||
      lead.project_name?.toLowerCase().includes(q) ||
      lead.assigned_to?.toLowerCase().includes(q);

    return matchesStatus && matchesSearch;
  });

  const handleExportCSV = () => {
    const headers = ['ឈ្មោះអតិថិជន', 'លេខទូរស័ព្ទ', 'គម្រោង', 'លេខបន្ទប់', 'ប្រភព', 'អ្នកទទួលបន្ទុក', 'ស្ថានភាព'];
    const rows = filteredLeads.map((l) => [
      `"${getDisplayName(l)}"`,
      `"${l.phone || ''}"`,
      `"${l.project_name || 'L Tower Condo'}"`,
      `"${l.unit_code || ''}"`,
      `"${l.source || ''}"`,
      `"${l.assigned_to || 'មិនទាន់ចាត់ចែង'}"`,
      `"${l.status || 'new'}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ltower-leads-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: LeadStatus) => {
    switch (status) {
      case 'new':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium bg-[#B8A390]/20 text-[#7A6858]">
            ថ្មី
          </span>
        );
      case 'contacted':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
            កំពុងទំនាក់ទំនង
          </span>
        );
      case 'viewing':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-700">
            ណាត់មើលបន្ទប់
          </span>
        );
      case 'closed':
        return (
          <span className="inline-flex items-center whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
            បិទការលក់
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            {status || 'ថ្មី'}
          </span>
        );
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-8 space-y-5">
          {/* Header & Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                Admin Dashboard
                <BadgeCheck className="w-6 h-6 text-[#B8A390]" />
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                របាយការណ៍លក់សរុប និងគ្រប់គ្រង Leads ទាំងអស់
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setShowCreateSales(!showCreateSales)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1528] hover:bg-slate-800 text-white text-sm font-medium shadow-xs transition cursor-pointer"
              >
                {showCreateSales ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                <span>{showCreateSales ? 'បិទ Form' : 'បង្កើតគណនី Sales'}</span>
              </button>
              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B8A390] hover:bg-[#A28C78] text-white text-sm font-medium shadow-xs transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
              <button className="hidden lg:inline-flex p-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50">
                <Bell className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Create Sales Form */}
          {showCreateSales && (
            <div className="pt-1">
              <CreateSalesForm />
            </div>
          )}

          {/* Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 lg:gap-4">
            <div
              onClick={() => setStatusFilter('all')}
              className={`bg-white p-4 rounded-2xl border-2 cursor-pointer transition shadow-xs ${
                statusFilter === 'all' ? 'border-[#B8A390]' : 'border-slate-200 hover:border-[#B8A390]/60'
              }`}
            >
              <Users className="w-6 h-6 text-[#B8A390] mb-2" />
              <p className="text-xs font-medium text-slate-500">Leads សរុប</p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">{totalLeads}</p>
            </div>
            <div
              onClick={() => setStatusFilter('new')}
              className={`bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs ${
                statusFilter === 'new' ? 'border-[#B8A390] ring-1 ring-[#B8A390]' : 'border-slate-200'
              }`}
            >
              <Sparkles className="w-6 h-6 text-[#B8A390] mb-2" />
              <p className="text-xs font-medium text-slate-500">Lead ថ្មី</p>
              <p className="text-2xl font-bold text-[#7A6858] mt-0.5">{newLeads}</p>
            </div>
            <div
              onClick={() => setStatusFilter('unassigned')}
              className={`bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs ${
                statusFilter === 'unassigned' ? 'border-amber-500 ring-1 ring-amber-500' : 'border-slate-200'
              }`}
            >
              <UserCheck className="w-6 h-6 text-amber-500 mb-2" />
              <p className="text-xs font-medium text-slate-500">អត់ទាន់ចាត់ចែង</p>
              <p className="text-2xl font-bold text-amber-600 mt-0.5">{unassignedLeads}</p>
            </div>
            <div
              onClick={() => setStatusFilter('viewing')}
              className={`bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs ${
                statusFilter === 'viewing' ? 'border-purple-500 ring-1 ring-purple-500' : 'border-slate-200'
              }`}
            >
              <Calendar className="w-6 h-6 text-purple-600 mb-2" />
              <p className="text-xs font-medium text-slate-500">ណាត់មើលបន្ទប់</p>
              <p className="text-2xl font-bold text-purple-600 mt-0.5">{viewingLeads}</p>
            </div>
            <div
              onClick={() => setStatusFilter('closed')}
              className={`col-span-2 lg:col-span-1 bg-white p-4 rounded-2xl border cursor-pointer transition shadow-xs ${
                statusFilter === 'closed' ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200'
              }`}
            >
              <Handshake className="w-6 h-6 text-emerald-600 mb-2" />
              <p className="text-xs font-medium text-slate-500">បិទការលក់បាន</p>
              <p className="text-2xl font-bold text-emerald-600 mt-0.5">{closedLeads}</p>
            </div>
          </div>

          {/* Sales Team List */}
          {salesList.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-slate-900">
                  បុគ្គលិកលក់ (Sales Team) — {salesList.length} នាក់
                </h3>
                <button
                  onClick={loadAllData}
                  className="text-xs text-[#7A6858] hover:underline cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {salesList.map((s) => (
                  <div
                    key={s.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="font-semibold text-slate-800">{s.full_name || s.email}</span>
                    <span className="text-slate-400">({s.email})</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Search & Status Filter Pills */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ស្វែងរកឈ្មោះអតិថិជន លេខទូរស័ព្ទ គម្រោង ឬឈ្មោះ Sales..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B8A390]"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { key: 'all', label: `ទាំងអស់ (${totalLeads})` },
                { key: 'new', label: `ថ្មី (${newLeads})` },
                { key: 'unassigned', label: `អត់ទាន់ចាត់ចែង (${unassignedLeads})` },
                { key: 'contacted', label: `កំពុងទំនាក់ទំនង (${contactedLeads})` },
                { key: 'viewing', label: `ណាត់មើលបន្ទប់ (${viewingLeads})` },
                { key: 'closed', label: `បិទការលក់ (${closedLeads})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setStatusFilter(tab.key as any)}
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

          {/* All Leads Overview Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                បញ្ជី Leads ទាំងអស់ ({filteredLeads.length})
              </h3>
            </div>
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">កំពុងទាញទិន្នន័យ...</div>
            ) : filteredLeads.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">មិនមានទិន្នន័យទេ។</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 whitespace-nowrap">
                      <th className="py-3.5 px-5">ឈ្មោះអតិថិជន</th>
                      <th className="py-3.5 px-4">លេខទូរស័ព្ទ</th>
                      <th className="py-3.5 px-4">គម្រោង</th>
                      <th className="py-3.5 px-4">ប្រភព</th>
                      <th className="py-3.5 px-4">អ្នកទទួលបន្ទុក</th>
                      <th className="py-3.5 px-4">ស្ថានភាព</th>
                      <th className="py-3.5 px-5 text-right">សកម្មភាព</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredLeads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-5 font-semibold text-slate-900 whitespace-nowrap">
                          {getDisplayName(lead)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                          {lead.phone}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                          {lead.project_name || 'L Tower Condo'} {lead.unit_code ? `- ${lead.unit_code}` : ''}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-xs">
                            <Globe className="w-3.5 h-3.5 text-slate-400" />
                            {lead.source || 'Facebook'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <select
                            value={lead.assigned_to || ''}
                            onChange={(e) => handleAssignLead(lead.id, e.target.value)}
                            className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer ${
                              lead.assigned_to
                                ? 'bg-slate-50 border-slate-200 text-slate-700'
                                : 'bg-amber-50 border-amber-200 text-amber-700'
                            }`}
                          >
                            <option value="">-- មិនទាន់ចាត់ចែង --</option>
                            {salesList.map((s) => {
                              const label = s.full_name || s.email;
                              return (
                                <option key={s.id} value={label}>
                                  {label}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {getStatusBadge(lead.status)}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <a
                              href={`tel:${lead.phone}`}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-[#7A6858]"
                              title="Call"
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                            <a
                              href={`https://wa.me/${(lead.phone || '').replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-600"
                              title="WhatsApp"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                            <button
                              onClick={() => handleDeleteLead(lead.id)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              title="លុប"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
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