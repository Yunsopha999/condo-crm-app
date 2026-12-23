'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
import { fetchAllLeads } from '../../lib/fetchAllLeads';
import { getSalesThreadId } from '../../lib/telegramTopics';

interface Lead {
  id: string;
  name?: string | null;
  phone?: string | null;
  project?: string | null;
  status?: string | null; // new | contacting | viewing | closed | lost
  notes?: string | null;
  assigned_to?: string | null;
  follow_up_date?: string | null;
  created_at?: string;
}

interface Profile {
  id: string;
  full_name?: string | null;
  email?: string | null;
  role?: string | null;
}

interface UnitLite {
  id: string;
  project?: string | null;
  status?: string | null;
}

const PROJECT_OPTIONS = ['L Tower 1', 'L Tower 2', 'L Tower 3'];
const TABLE_PAGE_SIZE = 100;

const STATUS_OPTIONS = [
  { value: 'new', label: 'ថ្មី (New)', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'contacting', label: 'កំពុងទំនាក់ទំនង', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  { value: 'viewing', label: 'ណាត់មើលបន្ទប់', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  { value: 'closed', label: 'បិទការលក់', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'lost', label: 'បាត់បង់ / មិនចាប់អារម្មណ៍', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
];

const getInitials = (name?: string | null, email?: string | null) => {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const formatPhoneLink = (phone?: string | null) => (phone || '').replace(/[^\d+]/g, '');

const statusMeta = (status?: string | null) => {
  const s = (status || 'new').toLowerCase();
  return STATUS_OPTIONS.find((o) => o.value === s) || STATUS_OPTIONS[0];
};

const deduplicateLeadsById = (rows: Lead[]): Lead[] => {
  const map = new Map<string, Lead>();
  rows.forEach((row, index) => {
    const key = row.id || `lead-${index}`;
    if (!map.has(key)) {
      map.set(key, row);
    }
  });
  return Array.from(map.values());
};

export default function SalesWorkspacePage() {
  // Navigation Tab inside /sales
  const [activeTab, setActiveTab] = useState<'overview' | 'leads' | 'appointments'>('overview');
  // Mobile Hamburger Menu State (សម្រាប់តែទូរស័ព្ទ)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // User state
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState('sales');

  // Data state
  const [leads, setLeads] = useState<Lead[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [units, setUnits] = useState<UnitLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Admin Team Switcher
  const [selectedRepId, setSelectedRepId] = useState<string>('all'); // 'all' | 'unassigned' | profile.id

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  // Add / Edit Lead Modal
  const [showModal, setShowModal] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formProject, setFormProject] = useState('L Tower 1');
  const [formStatus, setFormStatus] = useState('new');
  const [formAssignee, setFormAssignee] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const isAdmin = userRole === 'admin';

  const flashNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = '/login';
        return;
      }

      setUserId(user.id);
      setUserEmail(user.email || '');

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();

      const emailPrefix = (user.email || '').split('@')[0];
      const displayName =
        profile?.full_name?.trim() ||
        user.user_metadata?.full_name?.trim() ||
        emailPrefix ||
        'User';
      const role = (profile?.role || user.user_metadata?.role || 'sales').toLowerCase();

      setUserName(displayName);
      setUserRole(role);

      const leadsData = await fetchAllLeads(supabase);
      setLeads(deduplicateLeadsById(leadsData || []));
      setCurrentPage(1);

      if (role === 'admin') {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, full_name, email, role')
          .order('full_name', { ascending: true });
        setProfiles(profilesData || []);
      }

      const { data: unitsData } = await supabase.from('units').select('id, project, status');
      setUnits(unitsData || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាក្នុងការទាញទិន្នន័យ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, projectFilter, selectedRepId]);

  const salesTeam = useMemo(() => {
    const onlySales = profiles.filter((p) => (p.role || 'sales').toLowerCase() === 'sales');
    return onlySales.length > 0 ? onlySales : profiles;
  }, [profiles]);

  const getRepName = (repId?: string | null) => {
    if (!repId) return 'មិនទាន់ចែក (Unassigned)';
    const rep = profiles.find((p) => p.id === repId);
    return rep?.full_name || rep?.email?.split('@')[0] || 'Sales';
  };

  const scopedLeads = useMemo(() => {
    const base = !isAdmin || selectedRepId === 'all'
      ? leads
      : selectedRepId === 'unassigned'
      ? leads.filter((l) => !l.assigned_to)
      : leads.filter((l) => l.assigned_to === selectedRepId);
    return deduplicateLeadsById(base);
  }, [leads, isAdmin, selectedRepId]);

  const kpi = useMemo(() => {
    const total = scopedLeads.length;
    const newCount = scopedLeads.filter((l) => (l.status || 'new').toLowerCase() === 'new').length;
    const contacting = scopedLeads.filter((l) => (l.status || '').toLowerCase() === 'contacting').length;
    const viewing = scopedLeads.filter((l) => (l.status || '').toLowerCase() === 'viewing').length;
    const closed = scopedLeads.filter((l) => (l.status || '').toLowerCase() === 'closed').length;
    return { total, newCount, contacting, viewing, closed };
  }, [scopedLeads]);

  const unitSnapshot = useMemo(() => {
    return PROJECT_OPTIONS.map((proj) => {
      const pUnits = units.filter((u) => u.project === proj);
      const available = pUnits.filter(
        (u) => (u.status || 'available').toLowerCase() === 'available'
      ).length;
      return { project: proj, available, total: pUnits.length };
    });
  }, [units]);

  const followUpLeads = useMemo(() => {
    const unworked = scopedLeads.filter((l) => (l.status || 'new').toLowerCase() === 'new');
    const contacting = scopedLeads.filter((l) => (l.status || '').toLowerCase() === 'contacting');
    return deduplicateLeadsById([...unworked, ...contacting]).slice(0, 6);
  }, [scopedLeads]);

  const appointmentLeads = useMemo(() => {
    return deduplicateLeadsById(
      scopedLeads.filter((l) => (l.status || '').toLowerCase() === 'viewing')
    );
  }, [scopedLeads]);

  const filteredLeads = useMemo(() => {
    return scopedLeads.filter((l) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        (l.name || '').toLowerCase().includes(q) ||
        (l.phone || '').toLowerCase().includes(q) ||
        (l.project || '').toLowerCase().includes(q) ||
        (l.notes || '').toLowerCase().includes(q);
      const matchStatus =
        statusFilter === 'all' || (l.status || 'new').toLowerCase() === statusFilter;
      const matchProject = projectFilter === 'all' || l.project === projectFilter;
      return matchSearch && matchStatus && matchProject;
    });
  }, [scopedLeads, searchQuery, statusFilter, projectFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / TABLE_PAGE_SIZE));
  const paginatedLeads = useMemo(() => {
    const start = (currentPage - 1) * TABLE_PAGE_SIZE;
    return filteredLeads.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredLeads, currentPage]);

  const openAddModal = () => {
    setEditingLead(null);
    setFormName('');
    setFormPhone('');
    setFormProject('L Tower 1');
    setFormStatus('new');
    setFormAssignee(
      isAdmin && selectedRepId !== 'all' && selectedRepId !== 'unassigned'
        ? selectedRepId
        : userId
    );
    setFormNotes('');
    setShowModal(true);
  };

  const openEditModal = (lead: Lead) => {
    setEditingLead(lead);
    setFormName(lead.name || '');
    setFormPhone(lead.phone || '');
    setFormProject(lead.project || 'L Tower 1');
    setFormStatus((lead.status || 'new').toLowerCase());
    setFormAssignee(lead.assigned_to || '');
    setFormNotes(lead.notes || '');
    setShowModal(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      const payload: any = {
        name: formName.trim(),
        phone: formPhone.trim() || null,
        project: formProject,
        status: formStatus,
        notes: formNotes.trim() || null,
      };
      if (isAdmin) {
        payload.assigned_to = formAssignee || null;
      }

      if (editingLead) {
        const { error } = await supabase.from('leads').update(payload).eq('id', editingLead.id);
        if (error) {
          alert(`បរាជ័យក្នុងការកែប្រែ: ${error.message}`);
          return;
        }

        // Telegram Notification ពេលចុច "កែ" -> "រក្សាទុក"
        const targetRepName = isAdmin ? getRepName(payload.assigned_to) : userName || userEmail || 'Sales';
        const assigneeText = isAdmin
          ? `\n🧑‍💼 Sales: <b>${getRepName(payload.assigned_to)}</b>`
          : `\n🧑‍💼 កែប្រែដោយ: <b>${userName || userEmail || 'Sales'}</b>`;
        const notesText = payload.notes ? `\n📝 ចំណាំ: ${payload.notes}` : '';
        fetch('/api/telegram/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `✏️ <b>បានកែប្រែព័ត៌មានភ្ញៀវ</b>\n👤 ភ្ញៀវ: ${payload.name}\n📞 លេខ: ${payload.phone || 'N/A'}\n🏢 គម្រោង: ${payload.project || 'N/A'}\n📌 ស្ថានភាព: <b>${statusMeta(payload.status).label}</b>${assigneeText}${notesText}`,
            threadId: getSalesThreadId(targetRepName),
          }),
        }).catch(() => {});

        flashNotice(`✅ បានកែប្រែព័ត៌មាន ${payload.name} រួចរាល់!`);
      } else {
        const assignedTo = isAdmin ? formAssignee || null : userId || null;
        const { error } = await supabase.from('leads').insert({
          ...payload,
          assigned_to: assignedTo,
        });
        if (error) {
          alert(`បរាជ័យក្នុងការបន្ថែមអតិថិជន: ${error.message}`);
          return;
        }

        // Telegram Notification ពេលបន្ថែមអតិថិជនថ្មី
        const targetRepName = isAdmin ? getRepName(assignedTo) : userName || userEmail || 'Sales';
        const assigneeText = isAdmin
          ? `\n🧑‍💼 Sales: <b>${getRepName(assignedTo)}</b>`
          : `\n🧑‍💼 បន្ថែមដោយ: <b>${userName || userEmail || 'Sales'}</b>`;
        const notesText = payload.notes ? `\n📝 ចំណាំ: ${payload.notes}` : '';
        fetch('/api/telegram/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `🆕 <b>មានអតិថិជនថ្មី (New Lead)</b>\n👤 ភ្ញៀវ: ${payload.name}\n📞 លេខ: ${payload.phone || 'N/A'}\n🏢 គម្រោង: ${payload.project || 'N/A'}\n📌 ស្ថានភាព: <b>${statusMeta(payload.status).label}</b>${assigneeText}${notesText}`,
            threadId: getSalesThreadId(targetRepName),
          }),
        }).catch(() => {});

        flashNotice(`✅ បានបន្ថែមអតិថិជនថ្មី ${payload.name} រួចរាល់!`);
      }
      setShowModal(false);
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (leadId: string, newStatus: string) => {
    const { error } = await supabase.from('leads').update({ status: newStatus }).eq('id', leadId);
    if (error) {
      alert(`Error: ${error.message}`);
      return;
    }
    setLeads((prev) =>
      deduplicateLeadsById(prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l)))
    );
    flashNotice('✅ បានផ្លាស់ប្តូរស្ថានភាពរួចរាល់!');
    const updatedLead = leads.find((l) => l.id === leadId);
    const targetRepName = isAdmin
      ? getRepName(updatedLead?.assigned_to)
      : userName || userEmail || 'Sales';
    fetch('/api/telegram/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `🔄 <b>Sales Update ស្ថានភាពភ្ញៀវ</b>\n👤 ភ្ញៀវ: ${updatedLead?.name || 'N/A'}\n📞 លេខ: ${updatedLead?.phone || 'N/A'}\n📌 ស្ថានភាពថ្មី: <b>${statusMeta(newStatus).label}</b>\n🧑‍💼 កែប្រែដោយ: <b>${userName || userEmail || 'Sales'}</b>`,
        threadId: getSalesThreadId(targetRepName),
      }),
    }).catch(() => {});
  };

  const handleQuickReassign = async (leadId: string, newAssigneeId: string) => {
    const val = newAssigneeId || null;
    const { error } = await supabase.from('leads').update({ assigned_to: val }).eq('id', leadId);
    if (error) {
      alert(`មិនអាចផ្ទេរ Lead បានទេ: ${error.message}`);
      return;
    }
    setLeads((prev) =>
      deduplicateLeadsById(prev.map((l) => (l.id === leadId ? { ...l, assigned_to: val } : l)))
    );
    const reassignedLead = leads.find((l) => l.id === leadId);
    const assignee = profiles.find((pr) => pr.id === val);
    const repDisplayName = assignee?.full_name || assignee?.email || 'Unassigned';
    fetch('/api/telegram/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `📢 <b>មាន Lead ត្រូវបានផ្ទេរ/បែងចែក!</b>\n👤 ភ្ញៀវ: ${reassignedLead?.name || 'N/A'}\n📞 លេខ: ${reassignedLead?.phone || 'N/A'}\n🧑‍💼 Sales: <b>${repDisplayName}</b>`,
        threadId: getSalesThreadId(repDisplayName),
      }),
    }).catch(() => {});
    flashNotice('✅ បានផ្ទេរ Lead ទៅ Sales ថ្មីរួចរាល់!');
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] flex flex-col lg:flex-row text-slate-800">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#0f172a] text-slate-200 flex-shrink-0 flex flex-col lg:sticky lg:top-0 lg:h-screen">
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/ltower-logo.jpg"
              alt="L Tower Logo"
              className="w-10 h-10 rounded-xl object-cover border border-[#b59472]/50 shadow-sm bg-white flex-shrink-0"
            />
            <div className="min-w-0">
              <p className="font-bold text-white tracking-wide text-sm truncate">L TOWER CRM</p>
              <p className="text-[10px] text-[#d6b99a] uppercase tracking-wider">Sales Workspace</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl text-slate-200 hover:bg-slate-800 transition"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? (
              <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>

        <div className={`${mobileMenuOpen ? 'flex' : 'hidden'} lg:flex flex-col flex-1 overflow-y-auto`}>
          <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
            <p className="px-3 pt-1 pb-1.5 text-[11px] font-bold text-[#d6b99a] uppercase tracking-wider">
              ម៉ឺនុយមេ
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition ${
                activeTab === 'overview'
                  ? 'bg-[#b59472]/20 text-[#f1dcc3] font-medium border border-[#b59472]/30'
                  : 'hover:bg-slate-800/80 text-slate-300'
              }`}
            >
              <span>🏠</span>
              <span>ទំព័រដើម</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('leads');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition ${
                activeTab === 'leads'
                  ? 'bg-[#b59472]/20 text-[#f1dcc3] font-medium border border-[#b59472]/30'
                  : 'hover:bg-slate-800/80 text-slate-300'
              }`}
            >
              <span className="flex items-center gap-3">
                <span>👥</span>
                <span>អតិថិជន (Leads)</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-[#d6b99a]">
                {scopedLeads.length.toLocaleString()}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('appointments');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition ${
                activeTab === 'appointments'
                  ? 'bg-[#b59472]/20 text-[#f1dcc3] font-medium border border-[#b59472]/30'
                  : 'hover:bg-slate-800/80 text-slate-300'
              }`}
            >
              <span className="flex items-center gap-3">
                <span>📅</span>
                <span>ការណាត់ជួប</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-purple-300">
                {kpi.viewing.toLocaleString()}
              </span>
            </button>

            <Link
              href="/units"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
            >
              <span>🏢</span>
              <span>បញ្ជីបន្ទប់ (Units)</span>
            </Link>

            {isAdmin && (
              <>
                <p className="px-3 pt-4 pb-1.5 text-[11px] font-bold text-[#d6b99a] uppercase tracking-wider">
                  ផ្នែកគ្រប់គ្រង
                </p>
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
                >
                  <span>📊</span>
                  <span>Admin Dashboard</span>
                </Link>
              </>
            )}
          </nav>

          <div className="p-3 border-t border-slate-800/80 space-y-2 flex-shrink-0 bg-[#0f172a]">
            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-800/60">
              <div className="w-8 h-8 rounded-full bg-[#b59472] text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                {getInitials(userName, userEmail)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{userName || 'User'}</p>
                <p className="text-[10px] text-slate-400 truncate">{userEmail}</p>
              </div>
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold rounded uppercase ${
                  isAdmin ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {userRole}
              </span>
            </div>

            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut();
                window.location.href = '/login';
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-300 hover:text-red-200 hover:bg-red-500/15 border border-slate-700/80 rounded-xl transition"
            >
              <span>🚪</span>
              <span>ចាកចេញ (Logout)</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-7 overflow-x-hidden">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <span>សួស្តី, {userName || 'Sales'}</span>
                <span
                  title="Verified Account"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-sky-500 text-white shadow-sm flex-shrink-0"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-3.5 h-3.5"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin
                  ? `មើលការងារក្រុម Sales ទាំងមូល (${selectedRepId === 'all' ? 'All Team' : selectedRepId === 'unassigned' ? 'Unassigned' : getRepName(selectedRepId)})`
                  : userEmail}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <select
                  value={selectedRepId}
                  onChange={(e) => setSelectedRepId(e.target.value)}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#0f172a] text-[#f1dcc3] border border-[#b59472]/50 rounded-xl cursor-pointer focus:outline-none"
                >
                  <option value="all">👥 ក្រុមទាំងអស់ (All Team — {leads.length.toLocaleString()})</option>
                  <option value="unassigned">
                    ⚠️ មិនទាន់ចែក (Unassigned — {leads.filter((l) => !l.assigned_to).length.toLocaleString()})
                  </option>
                  {salesTeam.map((m) => (
                    <option key={m.id} value={m.id}>
                      👤 {m.full_name || m.email} ({leads.filter((l) => l.assigned_to === m.id).length.toLocaleString()})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={loadData}
                className="px-3.5 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition"
              >
                ↻ ផ្ទុកឡើងវិញ
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 text-xs font-semibold bg-[#b59472] text-white rounded-xl hover:bg-[#a1805f] transition shadow-sm"
              >
                + បន្ថែមអតិថិជនថ្មី
              </button>
            </div>
          </div>

          {noticeMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-sm font-medium">
              {noticeMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-sm">
              <strong>⚠️ ព័ត៌មានបច្ចេកទេស៖</strong> {errorMsg}
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
              <p className="text-[11px] text-slate-500">Leads សរុប</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{kpi.total.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-sm">
              <p className="text-[11px] text-amber-700">Lead ថ្មី (មិនទាន់ទាក់ទង)</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{kpi.newCount.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-sky-200/80 shadow-sm">
              <p className="text-[11px] text-sky-700">កំពុងទំនាក់ទំនង</p>
              <p className="text-2xl font-bold text-sky-600 mt-1">{kpi.contacting.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-purple-200/80 shadow-sm">
              <p className="text-[11px] text-purple-700">ណាត់មើលបន្ទប់</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{kpi.viewing.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm col-span-2 md:col-span-1">
              <p className="text-[11px] text-emerald-700">បិទការលក់បាន</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{kpi.closed.toLocaleString()}</p>
            </div>
          </div>

          {/* ================= TAB 1: OVERVIEW ================= */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-5">
                {/* Unworked / Follow-up Alerts */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <h2 className="font-bold text-slate-900 text-sm">
                      ⚡ ការងារត្រូវតាមដាន &amp; Lead ថ្មី (Unworked Alerts)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('leads')}
                      className="text-xs font-medium text-[#9c7954] hover:underline flex-shrink-0"
                    >
                      មើលទាំងអស់ →
                    </button>
                  </div>

                  {loading ? (
                    <p className="text-xs text-slate-400 py-6 text-center">កំពុងទាញទិន្នន័យ...</p>
                  ) : followUpLeads.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      🎉 មិនមាន Lead ថ្មី ឬកំពុងទំនាក់ទំនងដែលត្រូវតាមដានទេ!
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                      {followUpLeads.map((lead, idx) => {
                        const meta = statusMeta(lead.status);
                        const tel = formatPhoneLink(lead.phone);
                        const isNew = (lead.status || 'new').toLowerCase() === 'new';
                        return (
                          <div
                            key={`${lead.id}-${idx}`}
                            className="p-3 rounded-xl border border-slate-200/90 bg-slate-50/40 flex flex-col justify-between gap-2.5 min-w-0"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-start justify-between gap-1.5">
                                <p className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                                  {lead.name || 'No Name'}
                                </p>
                                <span
                                  className={`px-1.5 py-0.5 text-[9px] font-semibold rounded-full border flex-shrink-0 ${meta.badge}`}
                                >
                                  {isNew ? '⚠️ ' : ''}
                                  {meta.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {lead.project || 'L Tower'} {lead.phone ? `• ${lead.phone}` : ''}
                              </p>
                              {isAdmin && (
                                <p className="text-[10px] text-slate-500 truncate">
                                  👤 {getRepName(lead.assigned_to)}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {tel && (
                                <>
                                  <a
                                    href={`tel:${tel}`}
                                    className="flex-1 text-center px-1.5 py-1 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100 truncate"
                                  >
                                    📞 Call
                                  </a>
                                  <a
                                    href={`https://t.me/${tel}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex-1 text-center px-1.5 py-1 text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 rounded-lg hover:bg-sky-100 truncate"
                                  >
                                    TG
                                  </a>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(lead)}
                                className="px-2 py-1 text-[10px] font-medium bg-white text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 flex-shrink-0"
                              >
                                កែ
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recent Leads */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                  <h2 className="font-bold text-slate-900 text-sm mb-3">
                    👥 អតិថិជនថ្មីៗ (៥ នាក់ចុងក្រោយ)
                  </h2>
                  {scopedLeads.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">មិនទាន់មានទិន្នន័យអតិថិជនទេ</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2.5">ឈ្មោះ</th>
                            <th className="px-3 py-2.5">គម្រោង</th>
                            {isAdmin && <th className="px-3 py-2.5">Sales ទទួល</th>}
                            <th className="px-3 py-2.5">ស្ថានភាព</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {scopedLeads.slice(0, 5).map((l, idx) => (
                            <tr key={`${l.id}-${idx}`} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2.5 font-semibold text-slate-900">
                                {l.name}
                                <p className="text-[10px] font-normal text-slate-400">{l.phone || '-'}</p>
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">{l.project || '-'}</td>
                              {isAdmin && (
                                <td className="px-3 py-2.5 text-slate-600">
                                  {getRepName(l.assigned_to)}
                                </td>
                              )}
                              <td className="px-3 py-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                                    statusMeta(l.status).badge
                                  }`}
                                >
                                  {statusMeta(l.status).label}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column */}
              <div className="space-y-5">
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-slate-900 text-sm">
                      🏢 បន្ទប់ទំនេរ (Quick Snapshot)
                    </h2>
                    <Link
                      href="/units"
                      className="text-xs font-medium text-[#9c7954] hover:underline"
                    >
                      មើលទាំងអស់ →
                    </Link>
                  </div>
                  <div className="space-y-2.5">
                    {unitSnapshot.map((u) => (
                      <Link
                        key={u.project}
                        href="/units"
                        className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-[#b59472]/60 transition"
                      >
                        <span className="font-semibold text-sm text-slate-800">{u.project}</span>
                        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                          {u.available} ទំនេរ / {u.total}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-slate-900 text-sm">
                      📅 ណាត់មើលបន្ទប់ ({appointmentLeads.length.toLocaleString()})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('appointments')}
                      className="text-xs font-medium text-purple-700 hover:underline"
                    >
                      មើលទាំងអស់ →
                    </button>
                  </div>
                  {appointmentLeads.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      មិនទាន់មានការណាត់ជួបទេ
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {appointmentLeads.slice(0, 4).map((l, idx) => (
                        <div
                          key={`${l.id}-${idx}`}
                          className="p-2.5 rounded-xl bg-purple-50/60 border border-purple-100"
                        >
                          <p className="text-xs font-bold text-purple-900">{l.name}</p>
                          <p className="text-[11px] text-purple-700">
                            {l.project || 'L Tower'} {l.phone ? `• ${l.phone}` : ''}
                          </p>
                          {isAdmin && (
                            <p className="text-[10px] text-purple-600 mt-0.5 font-medium">
                              👤 Sales: {getRepName(l.assigned_to)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: ALL LEADS (WITH PAGINATION) ================= */}
          {activeTab === 'leads' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="ស្វែងរកឈ្មោះ លេខទូរស័ព្ទ គម្រោង ឬកំណត់ចំណាំ..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="md:col-span-2 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                  />
                  <select
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="all">គម្រោងទាំងអស់ (L1/L2/L3)</option>
                    {PROJECT_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { value: 'all', label: `ទាំងអស់ (${scopedLeads.length.toLocaleString()})` },
                    { value: 'new', label: `ថ្មី (${kpi.newCount.toLocaleString()})` },
                    { value: 'contacting', label: `កំពុងទំនាក់ទំនង (${kpi.contacting.toLocaleString()})` },
                    { value: 'viewing', label: `ណាត់មើលបន្ទប់ (${kpi.viewing.toLocaleString()})` },
                    { value: 'closed', label: `បិទការលក់ (${kpi.closed.toLocaleString()})` },
                  ].map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => setStatusFilter(tab.value)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
                        statusFilter === tab.value
                          ? 'bg-[#b59472] text-white border-[#b59472]'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-800">
                  បញ្ជីអតិថិជន ({filteredLeads.length.toLocaleString()} នាក់)
                </div>
                {loading ? (
                  <p className="p-10 text-center text-sm text-slate-400">កំពុងទាញទិន្នន័យ...</p>
                ) : filteredLeads.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-400">មិនមានទិន្នន័យអតិថិជនទេ</p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-xs uppercase tracking-wider">
                          <tr>
                            <th className="px-5 py-3">ឈ្មោះ &amp; ទូរស័ព្ទ</th>
                            <th className="px-4 py-3">គម្រោង</th>
                            {isAdmin && <th className="px-4 py-3">ផ្ទេរ / Assign Sales</th>}
                            <th className="px-4 py-3">ស្ថានភាព</th>
                            <th className="px-5 py-3 text-right">សកម្មភាព</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedLeads.map((lead, idx) => {
                            const tel = formatPhoneLink(lead.phone);
                            return (
                              <tr key={`${lead.id}-${idx}`} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3.5 whitespace-nowrap">
                                  <p className="font-bold text-slate-900">{lead.name || 'No Name'}</p>
                                  <p className="text-xs text-slate-500">{lead.phone || '-'}</p>
                                </td>
                                <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                                  {lead.project || '-'}
                                </td>
                                {isAdmin && (
                                  <td className="px-4 py-3.5 whitespace-nowrap">
                                    <select
                                      value={lead.assigned_to || ''}
                                      onChange={(e) => handleQuickReassign(lead.id, e.target.value)}
                                      className={`text-xs font-medium px-2.5 py-1.5 rounded-xl border cursor-pointer ${
                                        lead.assigned_to
                                          ? 'bg-white border-slate-200 text-slate-800'
                                          : 'bg-amber-50 border-amber-300 text-amber-800'
                                      }`}
                                    >
                                      <option value="">-- មិនទាន់ចែក --</option>
                                      {salesTeam.map((m) => (
                                        <option key={m.id} value={m.id}>
                                          {m.full_name || m.email}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                )}
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <select
                                    value={(lead.status || 'new').toLowerCase()}
                                    onChange={(e) => handleQuickStatus(lead.id, e.target.value)}
                                    className={`text-xs font-semibold px-2.5 py-1 rounded-full border bg-white cursor-pointer ${
                                      statusMeta(lead.status).badge
                                    }`}
                                  >
                                    {STATUS_OPTIONS.map((o) => (
                                      <option key={o.value} value={o.value}>
                                        {o.label}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {tel && (
                                      <a
                                        href={`tel:${tel}`}
                                        className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                                      >
                                        Call
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(lead)}
                                      className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100"
                                    >
                                      កែ
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        បង្ហាញជួរ{' '}
                        <strong>
                          {((currentPage - 1) * TABLE_PAGE_SIZE + 1).toLocaleString()} -{' '}
                          {Math.min(currentPage * TABLE_PAGE_SIZE, filteredLeads.length).toLocaleString()}
                        </strong>{' '}
                        នៃ <strong>{filteredLeads.length.toLocaleString()}</strong> Leads
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentPage === 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                        >
                          ← មុន
                        </button>
                        <span className="font-semibold text-slate-700">
                          ទំព័រ {currentPage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={currentPage === totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                        >
                          បន្ទាប់ →
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 3: TEAM APPOINTMENTS ================= */}
          {activeTab === 'appointments' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
              <h2 className="font-bold text-slate-900 text-base mb-4">
                📅 បញ្ជីការណាត់មើលបន្ទប់ ({appointmentLeads.length.toLocaleString()} នាក់)
              </h2>
              {appointmentLeads.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  មិនទាន់មានអតិថិជនណាត់មើលបន្ទប់ទេ
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {appointmentLeads.map((l, idx) => {
                    const tel = formatPhoneLink(l.phone);
                    return (
                      <div
                        key={`${l.id}-${idx}`}
                        className="p-4 rounded-2xl border border-purple-200/80 bg-purple-50/40 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{l.name}</p>
                            <p className="text-xs text-slate-600">{l.phone || '-'}</p>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-purple-100 text-purple-800 whitespace-nowrap">
                            {l.project || 'L Tower'}
                          </span>
                        </div>

                        {isAdmin && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-purple-200/80 text-[11px] font-semibold text-purple-800">
                            <span>👤 Sales ទទួល៖</span>
                            <span>{getRepName(l.assigned_to)}</span>
                          </div>
                        )}

                        {l.notes && <p className="text-xs text-slate-600">{l.notes}</p>}

                        <div className="flex items-center gap-2 pt-2">
                          {tel && (
                            <a
                              href={`tel:${tel}`}
                              className="flex-1 text-center py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                            >
                              📞 Call ភ្ញៀវ
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(l)}
                            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg"
                          >
                            កែ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <p className="text-center text-xs text-slate-400 pt-2">© 2026 L Tower</p>
        </div>
      </main>

      {/* Add / Edit Lead Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {editingLead ? 'កែប្រែព័ត៌មានអតិថិជន' : 'បន្ថែមអតិថិជនថ្មី'}
            </h3>
            <form onSubmit={handleSaveLead} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">ឈ្មោះអតិថិជន *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">លេខទូរស័ព្ទ</label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">គម្រោង</label>
                  <select
                    value={formProject}
                    onChange={(e) => setFormProject(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    {PROJECT_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ស្ថានភាព</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {isAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    បែងចែកឱ្យ Sales
                  </label>
                  <select
                    value={formAssignee}
                    onChange={(e) => setFormAssignee(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="">-- មិនទាន់ចែក (Unassigned) --</option>
                    {salesTeam.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name || m.email}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">កំណត់ចំណាំ</label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-xl"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold bg-[#b59472] text-white rounded-xl hover:bg-[#a1805f] disabled:opacity-60"
                >
                  {saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}