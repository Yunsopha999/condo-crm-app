'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
import { getSalesThreadId } from '../../lib/telegramTopics';

interface Lead {
  id: string;
  name?: string | null;
  phone?: string | null;
  project?: string | null;
  source?: string | null;
  status?: string | null; // new | contacting | viewing | closed | lost
  notes?: string | null;
  assigned_to?: string | null;
  follow_up_date?: string | null;
  updated_at?: string | null;
  created_at?: string;
}

interface Profile {
  id: string;
  full_name?: string | null;
  email?: string | null;
  role?: string | null;
}

interface FollowUpLogRow {
  lead_id: string | null;
  sales_id: string | null;
  action_type?: string | null;
  note?: string | null;
  created_at: string;
}

export type DailyFollowUpStat = {
  salesId: string;
  totalActions: number; // ចំនួនដងសរុប (Follow up ប៉ុន្មានដង)
  uniqueLeads: number;  // ចំនួនភ្ញៀវ (ប៉ុន្មាននាក់)
};

const PROJECT_OPTIONS = ['L Tower 1', 'L Tower 2', 'L Tower 3'];
const SOURCE_OPTIONS = ['Telegram', 'Facebook Page', 'TikTok', 'Walk-in', 'Referral', 'Website', 'Other'];
const TABLE_PAGE_SIZE = 50;

const STATUS_OPTIONS = [
  { value: 'new', label: 'ថ្មី (New)', badge: 'bg-amber-50 text-amber-700 border-amber-200/80' },
  { value: 'contacting', label: 'កំពុងទំនាក់ទំនង', badge: 'bg-sky-50 text-sky-700 border-sky-200/80' },
  { value: 'viewing', label: 'ណាត់មើលបន្ទប់', badge: 'bg-purple-50 text-purple-700 border-purple-200/80' },
  { value: 'closed', label: 'បិទការលក់', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' },
  { value: 'lost', label: 'បាត់បង់', badge: 'bg-slate-100 text-slate-600 border-slate-200/80' },
];

const getInitials = (name?: string | null, email?: string | null) => {
  const source = (name || email || 'A').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const formatPhoneLink = (phone?: string | null) => (phone || '').replace(/[^\d+]/g, '');

const statusMeta = (status?: string | null) => {
  const s = (status || 'new').toLowerCase();
  return STATUS_OPTIONS.find((o) => o.value === s) || STATUS_OPTIONS[0];
};

const formatActionLabel = (actionType?: string | null) => {
  switch (actionType) {
    case 'create_lead':
      return '🆕 បន្ថែមថ្មី';
    case 'edit_lead':
      return '✏️ កែប្រែព័ត៌មាន';
    case 'next_follow_up':
      return '📅 ណាត់ Follow-up';
    case 'status_change':
      return '🔄 ប្តូរស្ថានភាព';
    case 'restored_follow_up':
      return '📌 ទិន្នន័យ Follow-up';
    default:
      return '📝 Follow-up';
  }
};

const formatDate = (iso?: string | null) => {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
};

const formatDateOnly = (iso?: string) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('km-KH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return new Date(iso).toLocaleDateString();
  }
};

const formatLogDateTime = (iso?: string) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('km-KH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(iso).toLocaleString();
  }
};

// ម៉ោង និងថ្ងៃខែឆ្នាំសម្រាប់ផ្ញើចូល Telegram (Asia/Phnom_Penh)
const formatTelegramDateTime = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleString('en-GB', {
    timeZone: 'Asia/Phnom_Penh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const getFollowUpAlert = (lead: Lead) => {
  const status = (lead.status || 'new').toLowerCase();
  if (status === 'closed' || status === 'lost') return null;

  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  if (lead.follow_up_date) {
    const raw = lead.follow_up_date.split('T')[0];
    const target = new Date(lead.follow_up_date);
    const targetKey = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? raw
      : `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(
          target.getDate()
        ).padStart(2, '0')}`;

    if (targetKey < todayKey) {
      return { label: '⚠️ ហួសថ្ងៃ Follow-up', badge: 'bg-red-50 text-red-700 border-red-200' };
    }
    if (targetKey === todayKey) {
      return { label: '🔔 ត្រូវ Follow-up ថ្ងៃនេះ', badge: 'bg-amber-50 text-amber-800 border-amber-300' };
    }
  }

  const refDate = lead.updated_at || lead.created_at;
  if (refDate) {
    const days = (now.getTime() - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24);
    if (days >= 3) {
      return {
        label: `⏰ ខានទាក់ទង ${Math.floor(days)} ថ្ងៃ`,
        badge: 'bg-orange-50 text-orange-700 border-orange-200',
      };
    }
  }
  return null;
};

// ទាញ Leads លឿនបំផុត (យកតែ column ចាំបាច់ មិនទាញ notes វែងៗមកនាំឱ្យធ្ងន់)
async function fetchLeadsFast(): Promise<Lead[]> {
  const PAGE_SIZE = 1000;
  let all: Lead[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('leads')
      .select('id, name, phone, project, source, status, assigned_to, follow_up_date, updated_at, created_at')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    if (!data || data.length === 0) break;
    all = all.concat(data);

    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return all;
}

// ទាញស្ថិតិ «ថ្ងៃនេះ Follow up ប៉ុន្មានដង និងប៉ុន្មាននាក់»
async function fetchTodayFollowUpStats(): Promise<DailyFollowUpStat[]> {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from('follow_up_logs')
    .select('sales_id, lead_id, created_at')
    .gte('created_at', startOfToday.toISOString());

  if (error || !data) {
    console.warn('Could not fetch today follow-up stats:', error?.message || error);
    return [];
  }

  const statsMap = new Map<string, { actions: number; leadSet: Set<string> }>();

  for (const row of data) {
    if (!row.sales_id) continue;
    if (!statsMap.has(row.sales_id)) {
      statsMap.set(row.sales_id, { actions: 0, leadSet: new Set() });
    }
    const entry = statsMap.get(row.sales_id)!;
    entry.actions += 1;
    if (row.lead_id) {
      entry.leadSet.add(row.lead_id);
    }
  }

  return Array.from(statsMap.entries()).map(([salesId, entry]) => ({
    salesId,
    totalActions: entry.actions,
    uniqueLeads: entry.leadSet.size,
  }));
}

// Parse a single CSV line safely (supports quoted fields containing commas)
const parseCSVLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
};

export default function AdminDashboardPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Navigation tab inside /admin
  const [activeTab, setActiveTab] = useState<'overview' | 'followups'>('overview');
  const [followUpDateFilter, setFollowUpDateFilter] = useState<'today' | 'date' | 'all'>('today');
  const [followUpSelectedDate, setFollowUpSelectedDate] = useState('');
  const [followUpSearch, setFollowUpSearch] = useState('');
  const [followUpSalesFilter, setFollowUpSalesFilter] = useState('all');
  const [dateBounds, setDateBounds] = useState<{ startOfToday: number } | null>(null);

  // Mobile Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [adminId, setAdminId] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');

  const [leads, setLeads] = useState<Lead[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [todayStats, setTodayStats] = useState<DailyFollowUpStat[]>([]);
  const [allFollowUpLogs, setAllFollowUpLogs] = useState<FollowUpLogRow[]>([]);
  const [unitsCount, setUnitsCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [importing, setImporting] = useState(false);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [leadDateFilter, setLeadDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Bulk Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSalesId, setBulkSalesId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Add / Edit Lead Modal
  const [showModal, setShowModal] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formProject, setFormProject] = useState('L Tower 1');
  const [formSource, setFormSource] = useState('Facebook Page');
  const [formStatus, setFormStatus] = useState('new');
  const [formAssignee, setFormAssignee] = useState('');
  const [formFollowUpDate, setFormFollowUpDate] = useState('');
  const [formCreatedDatePreview, setFormCreatedDatePreview] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Follow-up History Modal
  const [historyLead, setHistoryLead] = useState<Lead | null>(null);

  const hasActiveLeadFilters =
    searchQuery.trim() !== '' ||
    projectFilter !== 'all' ||
    sourceFilter !== 'all' ||
    statusFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    leadDateFilter !== '';

  const resetLeadFilters = () => {
    setSearchQuery('');
    setProjectFilter('all');
    setSourceFilter('all');
    setStatusFilter('all');
    setAssigneeFilter('all');
    setLeadDateFilter('');
  };

  const flashNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 5000);
  };

  const getRepName = (repId?: string | null) => {
    if (!repId) return 'មិនទាន់ចែក (Unassigned)';
    const rep = profiles.find((p) => p.id === repId);
    return rep?.full_name || rep?.email?.split('@')[0] || 'Sales';
  };

  const sendTelegram = async (message: string, salesName?: string | null) => {
    try {
      const threadId = getSalesThreadId(salesName);
      const res = await fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, threadId }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.error('Telegram API Error:', res.status, errText);
        setErrorMsg(`Telegram Bot មិនអាចផ្ញើសារបានទេ (Status ${res.status}): ${errText}`);
      }
    } catch (err: any) {
      console.error('Telegram Fetch Error:', err);
      setErrorMsg(`Telegram Fetch Error: ${err?.message || 'Unknown error'}`);
    }
  };

  const logFollowUpActivity = async (
    leadId: string,
    salesId: string,
    actionType: string,
    note?: string
  ) => {
    if (!salesId) return;
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('follow_up_logs').insert({
      lead_id: leadId,
      sales_id: salesId,
      action_type: actionType,
      note: note || null,
    });
    if (error) {
      console.error('Error logging follow-up:', error?.message || error);
      return;
    }
    const newLog: FollowUpLogRow = {
      lead_id: leadId,
      sales_id: salesId,
      action_type: actionType,
      note: note || null,
      created_at: nowIso,
    };
    setAllFollowUpLogs((prev) => [newLog, ...prev]);

    fetchTodayFollowUpStats().then(setTodayStats).catch(() => {});
  };

  const loadAllFollowUpLogs = async () => {
    const { data, error } = await supabase
      .from('follow_up_logs')
      .select('lead_id, sales_id, action_type, note, created_at')
      .order('created_at', { ascending: false })
      .limit(5000);
    if (!error && data) {
      setAllFollowUpLogs(data);
    }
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

      setAdminId(user.id);
      setAdminEmail(user.email || '');

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();

      const role = (myProfile?.role || user.user_metadata?.role || 'sales').toLowerCase();
      if (role !== 'admin') {
        window.location.href = '/sales';
        return;
      }

      setAdminName(
        myProfile?.full_name?.trim() ||
          user.user_metadata?.full_name?.trim() ||
          (user.email || '').split('@')[0] ||
          'Admin'
      );

      const [leadsData, profilesRes, statsData, unitsRes] = await Promise.all([
        fetchLeadsFast(),
        supabase
          .from('profiles')
          .select('id, full_name, email, role')
          .order('full_name', { ascending: true }),
        fetchTodayFollowUpStats(),
        supabase.from('units').select('*', { count: 'exact', head: true }),
        loadAllFollowUpLogs(),
      ]);

      setLeads(leadsData || []);
      setProfiles(profilesRes.data || []);
      setTodayStats(statsData || []);
      setUnitsCount(unitsRes.count || 0);
      setSelectedIds([]);
      setCurrentPage(1);
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាក្នុងការទាញទិន្នន័យ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    setDateBounds({ startOfToday: startOfToday.getTime() });
    loadData();
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, projectFilter, statusFilter, sourceFilter, assigneeFilter, leadDateFilter]);

  const salesTeam = useMemo(() => {
    const onlySales = profiles.filter((p) => (p.role || 'sales').toLowerCase() === 'sales');
    return onlySales.length > 0 ? onlySales : profiles;
  }, [profiles]);

  const teamTodaySummary = useMemo(() => {
    const totalActions = todayStats.reduce((sum, s) => sum + s.totalActions, 0);
    const totalUniqueLeads = todayStats.reduce((sum, s) => sum + s.uniqueLeads, 0);
    return { totalActions, totalUniqueLeads };
  }, [todayStats]);

  const followUpHistoryByLead = useMemo(() => {
    const map = new Map<string, FollowUpLogRow[]>();
    allFollowUpLogs.forEach((row) => {
      if (!row.lead_id) return;
      const list = map.get(row.lead_id) || [];
      list.push(row);
      map.set(row.lead_id, list);
    });
    return map;
  }, [allFollowUpLogs]);

  const leadMap = useMemo(() => {
    const map = new Map<string, Lead>();
    leads.forEach((l) => map.set(l.id, l));
    return map;
  }, [leads]);

  const funnel = useMemo(() => {
    const total = leads.length;
    const contacting = leads.filter((l) =>
      ['contacting', 'viewing', 'closed'].includes((l.status || '').toLowerCase())
    ).length;
    const viewing = leads.filter((l) =>
      ['viewing', 'closed'].includes((l.status || '').toLowerCase())
    ).length;
    const closed = leads.filter((l) => (l.status || '').toLowerCase() === 'closed').length;
    const unassigned = leads.filter((l) => !l.assigned_to).length;
    const pct = (val: number) => (total === 0 ? 0 : Math.round((val / total) * 100));

    return {
      total,
      contacting,
      viewing,
      closed,
      unassigned,
      contactingPct: pct(contacting),
      viewingPct: pct(viewing),
      closedPct: pct(closed),
    };
  }, [leads]);

  const leaderboard = useMemo(() => {
    return salesTeam
      .map((member) => {
        const myLeads = leads.filter((l) => l.assigned_to === member.id);
        const total = myLeads.length;
        const viewing = myLeads.filter((l) => (l.status || '').toLowerCase() === 'viewing').length;
        const closed = myLeads.filter((l) => (l.status || '').toLowerCase() === 'closed').length;
        const rate = total === 0 ? 0 : Math.round((closed / total) * 100);
        const stat = todayStats.find((s) => s.salesId === member.id);
        return {
          ...member,
          displayName: member.full_name || member.email?.split('@')[0] || 'Sales',
          total,
          viewing,
          closed,
          rate,
          todayActions: stat?.totalActions ?? 0,
          todayUniqueLeads: stat?.uniqueLeads ?? 0,
        };
      })
      .sort((a, b) => b.closed - a.closed || b.rate - a.rate || b.total - a.total);
  }, [salesTeam, leads, todayStats]);

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        (l.name || '').toLowerCase().includes(q) ||
        (l.phone || '').toLowerCase().includes(q) ||
        (l.project || '').toLowerCase().includes(q) ||
        (l.source || '').toLowerCase().includes(q);
      const matchProject = projectFilter === 'all' || l.project === projectFilter;
      const matchSource = sourceFilter === 'all' || (l.source || 'Other') === sourceFilter;
      const matchAssignee =
        assigneeFilter === 'all'
          ? true
          : assigneeFilter === 'unassigned'
          ? !l.assigned_to
          : l.assigned_to === assigneeFilter;

      let matchStatus = true;
      if (statusFilter === 'not_followed_up') {
        const st = (l.status || 'new').toLowerCase();
        if (st === 'closed' || st === 'lost') {
          matchStatus = false;
        } else {
          const logs = followUpHistoryByLead.get(l.id) || [];
          matchStatus = logs.length === 0 && !l.follow_up_date;
        }
      } else if (statusFilter !== 'all') {
        matchStatus = (l.status || 'new').toLowerCase() === statusFilter;
      }

      let matchDate = true;
      if (leadDateFilter) {
        if (!l.follow_up_date) {
          matchDate = false;
        } else {
          const raw = l.follow_up_date.split('T')[0];
          matchDate = raw === leadDateFilter;
        }
      }

      return matchSearch && matchProject && matchStatus && matchSource && matchAssignee && matchDate;
    });
  }, [leads, searchQuery, projectFilter, statusFilter, sourceFilter, assigneeFilter, leadDateFilter, followUpHistoryByLead]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / TABLE_PAGE_SIZE));
  const paginatedLeads = useMemo(() => {
    const start = (currentPage - 1) * TABLE_PAGE_SIZE;
    return filteredLeads.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredLeads, currentPage]);

  const filteredFollowUpRows = useMemo(() => {
    const q = followUpSearch.toLowerCase().trim();
    return allFollowUpLogs.filter((log) => {
      if (!log.lead_id) return false;
      if (followUpSalesFilter !== 'all' && log.sales_id !== followUpSalesFilter) return false;

      if (followUpDateFilter === 'today' && dateBounds) {
        if (new Date(log.created_at).getTime() < dateBounds.startOfToday) return false;
      } else if (followUpDateFilter === 'date' && followUpSelectedDate) {
        const d = new Date(log.created_at);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        if (`${yyyy}-${mm}-${dd}` !== followUpSelectedDate) return false;
      }

      if (q) {
        const lead = leadMap.get(log.lead_id);
        const matchName = (lead?.name || '').toLowerCase().includes(q);
        const matchPhone = (lead?.phone || '').toLowerCase().includes(q);
        const matchNote = (log.note || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchNote) return false;
      }
      return true;
    });
  }, [allFollowUpLogs, followUpSalesFilter, followUpDateFilter, followUpSelectedDate, followUpSearch, leadMap, dateBounds]);

  const allPageSelected =
    paginatedLeads.length > 0 && paginatedLeads.every((l) => selectedIds.includes(l.id));

  const toggleSelectAll = () => {
    if (allPageSelected) {
      const pageSet = new Set(paginatedLeads.map((l) => l.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...paginatedLeads.map((l) => l.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openAddModal = () => {
    setEditingLead(null);
    setFormName('');
    setFormPhone('');
    setFormProject('L Tower 1');
    setFormSource('Facebook Page');
    setFormStatus('new');
    setFormAssignee('');
    setFormFollowUpDate('');
    setFormCreatedDatePreview(new Date().toISOString());
    setFormNotes('');
    setShowModal(true);
  };

  const openEditModal = async (lead: Lead) => {
    setEditingLead(lead);
    setFormName(lead.name || '');
    setFormPhone(lead.phone || '');
    setFormProject(lead.project || 'L Tower 1');
    setFormSource(lead.source || 'Facebook Page');
    setFormStatus((lead.status || 'new').toLowerCase());
    setFormAssignee(lead.assigned_to || '');
    setFormFollowUpDate(lead.follow_up_date ? lead.follow_up_date.split('T')[0] : '');
    setFormCreatedDatePreview('');
    setFormNotes(lead.notes || '');
    setShowModal(true);

    const { data } = await supabase
      .from('leads')
      .select('notes')
      .eq('id', lead.id)
      .single();
    if (data && data.notes !== undefined) {
      setFormNotes(data.notes || '');
    }
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const isoFollowUp =
        editingLead && formFollowUpDate ? `${formFollowUpDate}T12:00:00.000Z` : null;

      const payload = {
        name: formName.trim(),
        phone: formPhone.trim() || null,
        project: formProject,
        source: formSource,
        status: formStatus,
        follow_up_date: isoFollowUp,
        notes: formNotes.trim() || null,
        assigned_to: formAssignee || null,
        updated_at: nowIso,
      };

      const notesText = payload.notes ? `\n📝 ចំណាំ: ${payload.notes}` : '';
      const repName = getRepName(payload.assigned_to);
      const targetSalesId = payload.assigned_to || adminId;

      if (editingLead) {
        const { error } = await supabase.from('leads').update(payload).eq('id', editingLead.id);
        if (error) {
          alert(`បរាជ័យក្នុងការកែប្រែ: ${error.message}`);
          return;
        }

        const noteLogText = [
          formFollowUpDate ? `ណាត់ Follow-up ថ្ងៃ ${formFollowUpDate}` : '',
          payload.notes ? `ចំណាំ: ${payload.notes}` : 'កែប្រែព័ត៌មានភ្ញៀវ',
        ]
          .filter(Boolean)
          .join(' • ');

        await logFollowUpActivity(editingLead.id, targetSalesId, 'edit_lead', noteLogText);

        await sendTelegram(
          `✏️ <b>Admin បានកែប្រែព័ត៌មានភ្ញៀវ</b>\n👤 ភ្ញៀវ: ${payload.name}\n📞 លេខ: ${payload.phone || 'N/A'}\n🏢 គម្រោង: ${payload.project || 'N/A'}\n📌 ស្ថានភាព: <b>${statusMeta(payload.status).label}</b>${
            formFollowUpDate ? `\n🗓 ថ្ងៃ Follow-up: <b>${formFollowUpDate}</b>` : ''
          }\n🧑‍💼 Sales: <b>${repName}</b>${notesText}`,
          repName
        );

        flashNotice(`✅ បានកែប្រែព័ត៌មាន ${payload.name} រួចរាល់!`);
      } else {
        const { data: inserted, error } = await supabase
          .from('leads')
          .insert({
            ...payload,
            follow_up_date: null,
            created_at: nowIso,
          })
          .select('id')
          .single();
        if (error) {
          alert(`បរាជ័យក្នុងការបន្ថែមអតិថិជន: ${error.message}`);
          return;
        }

        if (inserted?.id) {
          await logFollowUpActivity(
            inserted.id,
            targetSalesId,
            'create_lead',
            payload.notes ? `បន្ថែមថ្មី • ចំណាំ: ${payload.notes}` : 'បន្ថែមអតិថិជនថ្មី'
          );
        }

        const createdDate = formatTelegramDateTime(nowIso);

        await sendTelegram(
          `🆕 <b>Admin បានបន្ថែមអតិថិជនថ្មី</b>\n📅 ថ្ងៃខែឆ្នាំ: <b>${createdDate}</b>\n👤 ភ្ញៀវ: ${payload.name}\n📞 លេខ: ${payload.phone || 'N/A'}\n🏢 គម្រោង: ${payload.project || 'N/A'}\n📌 ស្ថានភាព: <b>${statusMeta(payload.status).label}</b>\n🧑‍💼 Sales: <b>${repName}</b>${notesText}`,
          repName
        );

        flashNotice(`✅ បានបន្ថែមអតិថិជនថ្មី ${payload.name} រួចរាល់!`);
      }

      setShowModal(false);
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSetFollowUpDate = async (leadId: string, dateValue: string) => {
    const isoDate = dateValue ? `${dateValue}T12:00:00.000Z` : null;
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('leads')
      .update({ follow_up_date: isoDate, updated_at: nowIso })
      .eq('id', leadId);

    if (error) {
      alert(`មិនអាចកំណត់ថ្ងៃ Follow-up ភ្ញៀវបានទេ: ${error.message}`);
      return;
    }

    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, follow_up_date: isoDate, updated_at: nowIso } : l))
    );

    const updatedLead = leads.find((l) => l.id === leadId);
    const targetSalesId = updatedLead?.assigned_to || adminId;
    await logFollowUpActivity(
      leadId,
      targetSalesId,
      'next_follow_up',
      dateValue ? `ណាត់ Follow-up ថ្ងៃ ${dateValue}` : 'លុបថ្ងៃ Follow-up'
    );

    const repName = getRepName(updatedLead?.assigned_to);
    await sendTelegram(
      `📅 <b>Admin កំណត់ថ្ងៃ Follow-up</b>\n👤 ភ្ញៀវ: ${updatedLead?.name || 'N/A'}\n📞 លេខ: ${updatedLead?.phone || 'N/A'}\n🏢 គម្រោង: ${updatedLead?.project || 'L Tower'}\n🗓 ថ្ងៃ Follow-up: <b>${dateValue || 'បានលុប'}</b>\n🧑‍💼 Sales: <b>${repName}</b>`,
      repName
    );

    flashNotice('✅ បានកត់ត្រាថ្ងៃ Follow-up ភ្ញៀវរួចរាល់!');
  };

  const handleAssignLead = async (leadId: string, newAssigneeId: string) => {
    const val = newAssigneeId || null;
    const { error } = await supabase
      .from('leads')
      .update({ assigned_to: val })
      .eq('id', leadId);

    if (error) {
      alert(`មិនអាចបែងចែក Lead បានទេ: ${error.message}`);
      return;
    }

    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, assigned_to: val } : l))
    );

    const lead = leads.find((l) => l.id === leadId);
    const repName = getRepName(val);
    await sendTelegram(
      `📢 <b>Admin បានផ្ទេរ/បែងចែក Lead!</b>\n👤 ភ្ញៀវ: ${lead?.name || 'N/A'}\n📞 លេខ: ${lead?.phone || 'N/A'}\n🧑‍💼 Sales: <b>${repName}</b>`,
      repName
    );

    flashNotice('✅ បានបែងចែក Lead រួចរាល់!');
  };

  const handleBulkAssign = async () => {
    if (selectedIds.length === 0) return;
    if (!bulkSalesId) {
      alert('សូមជ្រើសរើសបុគ្គលិក Sales ជាមុនសិន!');
      return;
    }
    setBulkBusy(true);
    try {
      const targetAssignee = bulkSalesId === '__unassigned__' ? null : bulkSalesId;
      const { error } = await supabase
        .from('leads')
        .update({ assigned_to: targetAssignee })
        .in('id', selectedIds);

      if (error) {
        alert(`បរាជ័យក្នុងការផ្ទេរ Lead: ${error.message}`);
        return;
      }

      setLeads((prev) =>
        prev.map((l) =>
          selectedIds.includes(l.id) ? { ...l, assigned_to: targetAssignee } : l
        )
      );

      const repName = getRepName(targetAssignee);
      await sendTelegram(
        `📢 <b>Admin បានផ្ទេរ Leads ជាក្រុម (Bulk Assign)</b>\n🔢 ចំនួន: <b>${selectedIds.length} នាក់</b>\n🧑‍💼 Sales: <b>${repName}</b>`,
        repName
      );

      flashNotice(`✅ បានផ្ទេរ Leads ចំនួន ${selectedIds.length} នាក់រួចរាល់!`);
      setSelectedIds([]);
      setBulkSalesId('');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (!confirm(`តើបងពិតជាចង់លុប Lead "${lead.name || lead.phone || 'នេះ'}" មែនទេ?`)) {
      return;
    }
    const { error } = await supabase.from('leads').delete().eq('id', lead.id);
    if (error) {
      alert(`មិនអាចលុបបានទេ: ${error.message}`);
      return;
    }
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    setSelectedIds((prev) => prev.filter((id) => id !== lead.id));
    flashNotice(`✅ បានលុប Lead "${lead.name || 'នេះ'}" រួចរាល់!`);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`តើបងពិតជាចង់លុប Leads ចំនួន ${selectedIds.length} នាក់មែនទេ?`)) {
      return;
    }
    setBulkBusy(true);
    try {
      const { error } = await supabase.from('leads').delete().in('id', selectedIds);
      if (error) {
        alert(`មិនអាចលុបបានទេ: ${error.message}`);
        return;
      }
      setLeads((prev) => prev.filter((l) => !selectedIds.includes(l.id)));
      flashNotice(`✅ បានលុប Leads ចំនួន ${selectedIds.length} នាក់រួចរាល់!`);
      setSelectedIds([]);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleAutoAssign = async () => {
    const unassignedLeads = leads.filter((l) => !l.assigned_to);
    if (unassignedLeads.length === 0) {
      flashNotice('🎉 មិនមាន Lead ដែលមិនទាន់ចែក (Unassigned) ទេ!');
      return;
    }
    if (salesTeam.length === 0) {
      alert('មិនមានគណនី Sales ក្នុងប្រព័ន្ធទេ។');
      return;
    }
    if (
      !confirm(
        `តើបងចង់បែងចែក Lead ចំនួន ${unassignedLeads.length} នាក់ ទៅឱ្យក្រុម Sales ទាំង ${salesTeam.length} នាក់ ដោយស្មើភាពគ្នា (Round-Robin) មែនទេ?`
      )
    ) {
      return;
    }

    setAssigning(true);
    try {
      const buckets: Record<string, string[]> = {};
      salesTeam.forEach((m) => (buckets[m.id] = []));
      unassignedLeads.forEach((lead, i) => {
        const member = salesTeam[i % salesTeam.length];
        buckets[member.id].push(lead.id);
      });

      const CHUNK = 500;
      for (const memberId of Object.keys(buckets)) {
        const ids = buckets[memberId];
        for (let i = 0; i < ids.length; i += CHUNK) {
          await supabase
            .from('leads')
            .update({ assigned_to: memberId })
            .in('id', ids.slice(i, i + CHUNK));
        }
      }

      await sendTelegram(
        `⚡ <b>Admin បាន Auto-Assign Leads</b>\n🔢 ចំនួន: <b>${unassignedLeads.length} នាក់</b>\n👥 បែងចែកស្មើភាពទៅ Sales: <b>${salesTeam.length} នាក់</b>`
      );

      flashNotice(
        `✅ បានបែងចែក ${unassignedLeads.length} Leads ទៅឱ្យក្រុម Sales ដោយស្វ័យប្រវត្តិរួចរាល់!`
      );
      loadData();
    } catch (err: any) {
      alert(`Error: ${err?.message}`);
    } finally {
      setAssigning(false);
    }
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        alert('ឯកសារ CSV មិនមានទិន្នន័យគ្រប់គ្រាន់ទេ។');
        return;
      }

      const headers = parseCSVLine(lines[0]).map((h) =>
        h.replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim().toLowerCase()
      );

      let autoAssignedCount = 0;

      const rowsToInsert = lines
        .slice(1)
        .map((line) => {
          const cols = parseCSVLine(line);
          const obj: Record<string, any> = {};
          headers.forEach((h, i) => {
            obj[h] = (cols[i] ?? '').replace(/^"|"$/g, '').trim();
          });

          const rawStatus = (obj.status || 'new').toLowerCase();
          const safeStatus = ['new', 'contacting', 'viewing', 'closed', 'lost'].includes(rawStatus)
            ? rawStatus
            : 'new';

          let salesEmail = (
            obj.assigned_to_email ||
            obj.sales_email ||
            obj.email ||
            ''
          ).toLowerCase().trim();

          if (salesEmail === 'bormeyltower@gmail.com') {
            const hasDoubleR = profiles.some(
              (p) => (p.email || '').toLowerCase().trim() === 'borrmeyltower@gmail.com'
            );
            if (hasDoubleR) salesEmail = 'borrmeyltower@gmail.com';
          }

          const matchedRep = salesEmail
            ? profiles.find((p) => (p.email || '').toLowerCase().trim() === salesEmail)
            : null;

          if (matchedRep) autoAssignedCount++;

          const phoneVal = (obj.phone || obj.phone_number || '').trim() || 'N/A';

          return {
            name: obj.name || obj.full_name || obj.customer_name || 'No Name',
            phone: phoneVal,
            project: obj.project || 'L Tower 1',
            source: obj.source || 'Facebook Page',
            status: safeStatus,
            notes: obj.notes || null,
            assigned_to: matchedRep ? matchedRep.id : null,
          };
        })
        .filter((r) => r.name !== 'No Name' || r.phone !== 'N/A');

      if (rowsToInsert.length === 0) {
        alert('រកមិនឃើញ column name ឬ phone ក្នុងឯកសារ CSV ទេ។');
        return;
      }

      const BATCH_SIZE = 500;
      for (let i = 0; i < rowsToInsert.length; i += BATCH_SIZE) {
        const batch = rowsToInsert.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from('leads').insert(batch);
        if (error) {
          alert(`បរាជ័យក្នុងការ Import CSV (ជួរ ${i + 1}): ${error.message}`);
          return;
        }
      }

      await sendTelegram(
        `📥 <b>Admin បាន Import CSV Leads ថ្មី</b>\n🔢 សរុប: <b>${rowsToInsert.length} នាក់</b>${
          autoAssignedCount > 0 ? `\n🧑‍💼 Auto-Assign តាម Email: <b>${autoAssignedCount} នាក់</b>` : ''
        }`
      );

      if (autoAssignedCount > 0) {
        flashNotice(
          `✅ បាន Import Leads ថ្មីចំនួន ${rowsToInsert.length} នាក់ (បែងចែកចូលគណនី Sales ដោយស្វ័យប្រវត្តិ ${autoAssignedCount} នាក់)!`
        );
      } else {
        flashNotice(`✅ បាន Import Leads ថ្មីចំនួន ${rowsToInsert.length} នាក់ជោគជ័យ!`);
      }
      loadData();
    } catch (err: any) {
      alert(`Error Import CSV: ${err?.message}`);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportCSV = () => {
    const headers = ['name', 'phone', 'project', 'source', 'status', 'assigned_to', 'created_at', 'notes'];
    const escapeCell = (val: any) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const rows = filteredLeads.map((l) =>
      headers
        .map((h) => {
          if (h === 'assigned_to') {
            const rep = profiles.find((p) => p.id === l.assigned_to);
            return escapeCell(rep?.full_name || rep?.email || 'Unassigned');
          }
          if (h === 'created_at') {
            return escapeCell(formatDate(l.created_at));
          }
          return escapeCell((l as any)[h]);
        })
        .join(',')
    );
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ltower-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(`✅ បាន Export ${filteredLeads.length} Leads ចេញជា CSV!`);
  };

  const allLeadLogs = historyLead ? followUpHistoryByLead.get(historyLead.id) || [] : [];
  const activeNoteStories = allLeadLogs.filter((log) => {
    const n = (log.note || '').trim();
    if (!n) return false;
    if (n === 'កែប្រែព័ត៌មានភ្ញៀវ' || n === 'បន្ថែមអតិថិជនថ្មី' || n === 'លុបថ្ងៃ Follow-up') {
      return false;
    }
    return true;
  });

  const sidebarContent = (
    <>
      <div className="p-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/ltower-logo.jpg"
            alt="L Tower Logo"
            className="w-10 h-10 rounded-xl object-cover border border-[#b59472]/50 shadow-sm bg-white flex-shrink-0"
          />
          <div className="min-w-0">
            <p className="font-bold text-white tracking-wide text-sm truncate">L TOWER CRM</p>
            <p className="text-[10px] text-[#d6b99a] uppercase tracking-wider">Admin Dashboard</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-2 rounded-xl text-slate-300 hover:bg-slate-800 transition"
          aria-label="Close Menu"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
        <p className="px-3 pt-1 pb-1.5 text-[11px] font-bold text-[#d6b99a] uppercase tracking-wider">
          ម៉ឺនុយមេ
        </p>
        <Link
          href="/sales?tab=overview"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
        >
          <span>🏠</span>
          <span>ទំព័រដើម</span>
        </Link>
        <Link
          href="/sales?tab=leads"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
        >
          <span className="flex items-center gap-3">
            <span>👥</span>
            <span>អតិថិជន (Leads)</span>
          </span>
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-[#d6b99a] tabular-nums">
            {leads.length.toLocaleString()}
          </span>
        </Link>
        <Link
          href="/sales?tab=appointments"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
        >
          <span>📅</span>
          <span>ការណាត់ជួប</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            setActiveTab('followups');
            setDrawerOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition ${
            activeTab === 'followups'
              ? 'bg-[#b59472]/20 text-[#f1dcc3] font-medium border border-[#b59472]/30'
              : 'hover:bg-slate-800/80 text-slate-300'
          }`}
        >
          <span className="flex items-center gap-3">
            <span>📋</span>
            <span>តារាង Follow-up</span>
          </span>
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-emerald-300 tabular-nums">
            {teamTodaySummary.totalActions}
          </span>
        </button>
        <Link
          href="/units"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
        >
          <span className="flex items-center gap-3">
            <span>🏢</span>
            <span>បញ្ជីបន្ទប់ (Units)</span>
          </span>
          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-emerald-300 tabular-nums">
            {unitsCount}
          </span>
        </Link>

        <p className="px-3 pt-4 pb-1.5 text-[11px] font-bold text-[#d6b99a] uppercase tracking-wider">
          ផ្នែកគ្រប់គ្រង
        </p>
        <button
          type="button"
          onClick={() => {
            setActiveTab('overview');
            setDrawerOpen(false);
          }}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition ${
            activeTab === 'overview'
              ? 'bg-[#b59472]/20 text-[#f1dcc3] font-medium border border-[#b59472]/30'
              : 'hover:bg-slate-800/80 text-slate-300'
          }`}
        >
          <span className="flex items-center gap-3">
            <span>📊</span>
            <span>Admin Dashboard</span>
          </span>
        </button>
      </nav>

      <div className="p-3 border-t border-slate-800/80 space-y-2 flex-shrink-0 bg-[#0f172a]">
        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-slate-800/60">
          <div className="w-8 h-8 rounded-full bg-[#b59472] text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
            {getInitials(adminName, adminEmail)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{adminName || 'Admin'}</p>
            <p className="text-[10px] text-slate-400 truncate">{adminEmail}</p>
          </div>
          <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-emerald-500/20 text-emerald-300 uppercase">
            admin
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
    </>
  );

  return (
    <div className="min-h-screen bg-[#f4f6f9] flex flex-col lg:flex-row text-slate-800">
      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#0f172a] text-white px-4 py-3 flex items-center justify-between border-b border-slate-800/80 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/ltower-logo.jpg"
            alt="L Tower Logo"
            className="w-9 h-9 rounded-xl object-cover border border-[#b59472]/50 bg-white flex-shrink-0"
          />
          <div className="min-w-0">
            <p className="font-bold text-sm tracking-wide truncate">L TOWER CRM</p>
            <p className="text-[10px] text-[#d6b99a] uppercase tracking-wider">Admin Workspace</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="p-2 rounded-xl text-slate-200 hover:bg-slate-800 transition"
          aria-label="Open Navigation Menu"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-6 h-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-[#0f172a] text-slate-200 flex flex-col h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#0f172a] text-slate-200 flex-shrink-0 flex-col sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-7 overflow-x-hidden">
        <div className="max-w-7xl mx-auto space-y-5">
          {/* Header */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Admin Dashboard &amp; Leads Control
                </h1>
                <span
                  title="Verified Admin Account"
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
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Import/Export CSV (Auto-Assign តាម Email), Bulk Assign, និងតាមដានក្រុម Sales ({salesTeam.length} នាក់)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleImportCSV}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition disabled:opacity-60"
              >
                {importing ? 'កំពុង Import...' : '↑ Import CSV'}
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition"
              >
                ↓ Export CSV
              </button>
              <button
                type="button"
                onClick={loadData}
                className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 hover:border-slate-300 transition"
              >
                ↻ ផ្ទុកឡើងវិញ
              </button>
              <button
                type="button"
                disabled={assigning || funnel.unassigned === 0}
                onClick={handleAutoAssign}
                className="px-4 py-2 text-xs font-semibold bg-[#0f172a] text-[#f1dcc3] rounded-xl hover:bg-slate-800 transition disabled:opacity-50 shadow-sm"
              >
                {assigning ? 'កំពុងបែងចែក...' : `⚡ Auto-Assign (${funnel.unassigned})`}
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
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-sm font-medium shadow-sm">
              {noticeMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-sm shadow-sm">
              <strong>⚠️ ព័ត៌មានបច្ចេកទេស៖</strong> {errorMsg}
            </div>
          )}

          {/* Top KPI Summary */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 border-l-4 border-l-slate-800 shadow-sm">
              <p className="text-[11px] font-semibold text-slate-500">Leads សរុប</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {funnel.total.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-amber-200/80 border-l-4 border-l-amber-500 shadow-sm">
              <p className="text-[11px] font-semibold text-amber-700">មិនទាន់ចែក (Unassigned)</p>
              <p className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">
                {funnel.unassigned.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-purple-200/80 border-l-4 border-l-purple-500 shadow-sm">
              <p className="text-[11px] font-semibold text-purple-700">ណាត់មើលបន្ទប់</p>
              <p className="text-2xl font-bold text-purple-600 mt-1 tabular-nums">
                {funnel.viewing.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 border-l-4 border-l-emerald-500 shadow-sm">
              <p className="text-[11px] font-semibold text-emerald-700">បិទការលក់បាន</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1 tabular-nums">
                {funnel.closed.toLocaleString()}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#b59472]/50 border-l-4 border-l-[#b59472] shadow-sm">
              <p className="text-[11px] font-semibold text-[#9c7954]">Conversion Rate</p>
              <p className="text-2xl font-bold text-[#9c7954] mt-1 tabular-nums">
                {funnel.closedPct}%
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-sky-200/80 border-l-4 border-l-sky-500 shadow-sm">
              <p className="text-[11px] font-semibold text-sky-700">Follow-up ថ្ងៃនេះ</p>
              <p className="text-2xl font-bold text-sky-700 mt-1 tabular-nums">
                {teamTodaySummary.totalActions}{' '}
                <span className="text-xs font-medium text-sky-600">ដង</span>
              </p>
              <p className="text-[11px] text-emerald-700 font-semibold mt-0.5 tabular-nums">
                ភ្ញៀវ {teamTodaySummary.totalUniqueLeads} នាក់
              </p>
            </div>
          </div>

          {activeTab === 'overview' && (
            <>
              {/* Conversion Funnel & Sales Leaderboard */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-5">
                  <div>
                    <h2 className="font-bold text-slate-900 text-sm">📈 Conversion Funnel</h2>
                    <p className="text-xs text-slate-500 mt-0.5">លំហូរពី Lead ថ្មី រហូតដល់បិទការលក់</p>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs font-medium mb-1.5">
                        <span className="text-slate-700">Leads សរុប</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {funnel.total.toLocaleString()} (100%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-[#0f172a] rounded-full transition-all" style={{ width: '100%' }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-medium mb-1.5">
                        <span className="text-sky-700">បានទាក់ទង (Contacted+)</span>
                        <span className="font-bold text-sky-700 tabular-nums">
                          {funnel.contacting.toLocaleString()} ({funnel.contactingPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-sky-50 overflow-hidden">
                        <div
                          className="h-full bg-sky-500 rounded-full transition-all"
                          style={{ width: `${funnel.contactingPct}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-medium mb-1.5">
                        <span className="text-purple-700">ណាត់មើលបន្ទប់ (Viewing+)</span>
                        <span className="font-bold text-purple-700 tabular-nums">
                          {funnel.viewing.toLocaleString()} ({funnel.viewingPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-purple-50 overflow-hidden">
                        <div
                          className="h-full bg-purple-500 rounded-full transition-all"
                          style={{ width: `${funnel.viewingPct}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-medium mb-1.5">
                        <span className="text-emerald-700">បិទការលក់ (Closed)</span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {funnel.closed.toLocaleString()} ({funnel.closedPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-emerald-50 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all"
                          style={{ width: `${funnel.closedPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-slate-900 text-sm">
                        🏆 Sales Leaderboard &amp; Follow-up ថ្ងៃនេះ
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        ចំណាត់ថ្នាក់លក់ដាច់ និងសកម្មភាព Follow-up ប្រចាំថ្ងៃ
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#8a6a47] bg-[#b59472]/15 px-3 py-1 rounded-full">
                      {salesTeam.length} នាក់
                    </span>
                  </div>
                  {loading ? (
                    <p className="p-8 text-center text-xs text-slate-400">កំពុងទាញទិន្នន័យ...</p>
                  ) : (
                    <div className="overflow-x-auto flex-1">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3 font-semibold">#</th>
                            <th className="px-4 py-3 font-semibold">ឈ្មោះ Sales</th>
                            <th className="px-4 py-3 text-center font-semibold">Leads សរុប</th>
                            <th className="px-4 py-3 text-center font-semibold text-sky-700">Follow-up (ដង)</th>
                            <th className="px-4 py-3 text-center font-semibold text-emerald-700">ភ្ញៀវ (នាក់)</th>
                            <th className="px-4 py-3 text-center font-semibold">ណាត់មើល</th>
                            <th className="px-4 py-3 text-center font-semibold">បិទការលក់</th>
                            <th className="px-4 py-3 text-right font-semibold">Rate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {leaderboard.map((m, idx) => (
                            <tr key={m.id} className="hover:bg-slate-50/80 transition">
                              <td className="px-4 py-3 font-bold text-sm">
                                {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-bold text-slate-900">{m.displayName}</p>
                                <p className="text-[11px] text-slate-400">{m.email}</p>
                              </td>
                              <td className="px-4 py-3 text-center font-semibold text-slate-700 tabular-nums">
                                {m.total.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-center font-bold text-sky-600 tabular-nums">
                                {m.todayActions} ដង
                              </td>
                              <td className="px-4 py-3 text-center font-bold text-emerald-600 tabular-nums">
                                {m.todayUniqueLeads} នាក់
                              </td>
                              <td className="px-4 py-3 text-center font-semibold text-purple-700 tabular-nums">
                                {m.viewing.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-center font-bold text-emerald-700 tabular-nums">
                                {m.closed.toLocaleString()}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold tabular-nums">
                                  {m.rate}%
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

              {/* Bulk Action Bar */}
              {selectedIds.length > 0 && (
                <div className="bg-[#0f172a] text-white p-4 rounded-2xl shadow-lg flex flex-wrap items-center justify-between gap-3 border border-[#b59472]/50">
                  <div className="text-sm font-semibold text-[#f1dcc3]">
                    ✓ បានជ្រើសរើស {selectedIds.length} Leads
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bulkSalesId}
                      onChange={(e) => setBulkSalesId(e.target.value)}
                      className="px-3 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-600 rounded-xl focus:outline-none"
                    >
                      <option value="">-- ជ្រើសរើស Sales ដើម្បីផ្ទេរ --</option>
                      <option value="__unassigned__">ដកចេញ (Unassigned)</option>
                      {salesTeam.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name || m.email}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={bulkBusy || !bulkSalesId}
                      onClick={handleBulkAssign}
                      className="px-4 py-2 text-xs font-semibold bg-[#b59472] text-white rounded-xl hover:bg-[#a1805f] disabled:opacity-50 transition"
                    >
                      ផ្ទេរទៅ Sales
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleBulkDelete}
                      className="px-3.5 py-2 text-xs font-semibold bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 transition"
                    >
                      លុបទាំងអស់ ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="px-3 py-2 text-xs text-slate-300 hover:text-white transition"
                    >
                      បោះបង់
                    </button>
                  </div>
                </div>
              )}

              {/* Leads Management Table */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 space-y-3 bg-slate-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-bold text-slate-900 text-sm">
                      📋 បញ្ជីគ្រប់គ្រងអតិថិជន (Leads Management)
                    </h2>
                    <div className="flex items-center gap-2">
                      {hasActiveLeadFilters && (
                        <button
                          type="button"
                          onClick={resetLeadFilters}
                          className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 border border-red-200/80 px-2.5 py-1 rounded-lg transition"
                        >
                          ✕ សម្អាត Filter
                        </button>
                      )}
                      <span className="text-xs font-semibold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded-lg tabular-nums">
                        {filteredLeads.length.toLocaleString()} Leads
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                    <input
                      type="text"
                      placeholder="🔍 ស្វែងរកឈ្មោះ លេខ គម្រោង..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="px-3.5 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                    />
                    <select
                      value={projectFilter}
                      onChange={(e) => setProjectFilter(e.target.value)}
                      className="px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                    >
                      <option value="all">គម្រោងទាំងអស់</option>
                      {PROJECT_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <select
                      value={sourceFilter}
                      onChange={(e) => setSourceFilter(e.target.value)}
                      className="px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                    >
                      <option value="all">ប្រភពទាំងអស់</option>
                      {SOURCE_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                    >
                      <option value="all">ស្ថានភាពទាំងអស់</option>
                      <option value="not_followed_up">⏳ មិនទាន់ Follow-up</option>
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={assigneeFilter}
                      onChange={(e) => setAssigneeFilter(e.target.value)}
                      className="px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                    >
                      <option value="all">អ្នកទទួលទាំងអស់</option>
                      <option value="unassigned">មិនទាន់ចែក (Unassigned)</option>
                      {salesTeam.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name || m.email}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={leadDateFilter}
                        onChange={(e) => setLeadDateFilter(e.target.value)}
                        className={`w-full px-3 py-2 text-xs sm:text-sm border rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#b59472]/40 ${
                          leadDateFilter
                            ? 'bg-[#b59472]/10 border-[#b59472] text-[#8a6a47] font-semibold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                        title="Filter តាមថ្ងៃ Follow-up"
                      />
                      {leadDateFilter && (
                        <button
                          type="button"
                          onClick={() => setLeadDateFilter('')}
                          className="px-2 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition flex-shrink-0"
                          title="សម្អាតថ្ងៃ"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {loading ? (
                  <p className="p-12 text-center text-sm text-slate-400">កំពុងទាញទិន្នន័យ...</p>
                ) : filteredLeads.length === 0 ? (
                  <p className="p-12 text-center text-sm text-slate-400">មិនមានទិន្នន័យ Leads ទេ</p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider">
                          <tr>
                            <th className="px-4 py-3.5 w-10">
                              <input
                                type="checkbox"
                                checked={allPageSelected}
                                onChange={toggleSelectAll}
                                className="w-4 h-4 rounded accent-[#b59472] cursor-pointer"
                              />
                            </th>
                            <th className="px-4 py-3.5">អតិថិជន</th>
                            <th className="px-4 py-3.5">គម្រោង</th>
                            <th className="px-4 py-3.5">ប្រភព</th>
                            <th className="px-4 py-3.5">Follow-up / ប្រវត្តិ Note</th>
                            <th className="px-4 py-3.5">ស្ថានភាព</th>
                            <th className="px-4 py-3.5">បែងចែកឱ្យ Sales</th>
                            <th className="px-4 py-3.5 text-right">សកម្មភាព</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedLeads.map((lead) => {
                            const isChecked = selectedIds.includes(lead.id);
                            const alert = getFollowUpAlert(lead);
                            const leadLogs = followUpHistoryByLead.get(lead.id) || [];
                            const latestNote = leadLogs.find((r) => r.note)?.note;
                            return (
                              <tr
                                key={lead.id}
                                className={`transition ${
                                  isChecked ? 'bg-[#b59472]/10' : 'hover:bg-slate-50/80'
                                }`}
                              >
                                <td className="px-4 py-3.5">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleSelectOne(lead.id)}
                                    className="w-4 h-4 rounded accent-[#b59472] cursor-pointer"
                                  />
                                </td>
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <p className="font-bold text-slate-900">{lead.name || 'No Name'}</p>
                                  <p className="text-xs text-slate-500 mt-0.5">{lead.phone || '-'}</p>
                                  {lead.created_at && (
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      📅 {formatDate(lead.created_at)}
                                    </p>
                                  )}
                                  {alert && (
                                    <span
                                      className={`mt-1.5 inline-block px-2 py-0.5 text-[10px] font-semibold rounded-full border ${alert.badge}`}
                                    >
                                      {alert.label}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 text-slate-700 font-medium whitespace-nowrap">
                                  {lead.project || '-'}
                                </td>
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <span className="px-2.5 py-0.5 text-[11px] font-medium rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80">
                                    {lead.source || 'Other'}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 min-w-[210px]">
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="date"
                                        value={lead.follow_up_date ? lead.follow_up_date.split('T')[0] : ''}
                                        onChange={(e) => handleSetFollowUpDate(lead.id, e.target.value)}
                                        className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white focus:outline-none focus:ring-1 focus:ring-[#b59472]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setHistoryLead(lead)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg border border-[#b59472]/50 bg-[#b59472]/10 text-[#8a6a47] hover:bg-[#b59472]/20 whitespace-nowrap transition"
                                        title="ចុចមើលប្រវត្តិ Follow-up & Note"
                                      >
                                        🔁 {leadLogs.length} ដង
                                      </button>
                                    </div>
                                    {latestNote && (
                                      <p
                                        onClick={() => setHistoryLead(lead)}
                                        className="text-[11px] text-slate-500 truncate max-w-[230px] cursor-pointer hover:text-slate-800 transition"
                                        title={latestNote}
                                      >
                                        📝 {latestNote}
                                      </p>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border ${
                                      statusMeta(lead.status).badge
                                    }`}
                                  >
                                    {statusMeta(lead.status).label}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <select
                                    value={lead.assigned_to || ''}
                                    onChange={(e) => handleAssignLead(lead.id, e.target.value)}
                                    className={`text-xs font-medium px-2.5 py-1.5 rounded-xl border cursor-pointer focus:outline-none ${
                                      lead.assigned_to
                                        ? 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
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
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(lead)}
                                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
                                    >
                                      កែ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLead(lead)}
                                      className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 border border-red-200/80 rounded-lg hover:bg-red-100 transition"
                                    >
                                      លុប
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Bar */}
                    <div className="px-4 py-3.5 border-t border-slate-100 bg-slate-50/40 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        បង្ហាញជួរ{' '}
                        <strong className="text-slate-700 tabular-nums">
                          {((currentPage - 1) * TABLE_PAGE_SIZE + 1).toLocaleString()} -{' '}
                          {Math.min(currentPage * TABLE_PAGE_SIZE, filteredLeads.length).toLocaleString()}
                        </strong>{' '}
                        នៃ <strong className="text-slate-700 tabular-nums">{filteredLeads.length.toLocaleString()}</strong> Leads
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentPage === 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium transition"
                        >
                          ← មុន
                        </button>
                        <span className="font-semibold text-slate-700 tabular-nums px-1">
                          ទំព័រ {currentPage} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={currentPage === totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium transition"
                        >
                          បន្ទាប់ →
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* ================= TAB 2: FOLLOW-UP LOG TABLE ================= */}
          {activeTab === 'followups' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                <input
                  type="text"
                  placeholder="🔍 ស្វែងរកឈ្មោះភ្ញៀវ លេខទូរស័ព្ទ ឬ Note..."
                  value={followUpSearch}
                  onChange={(e) => setFollowUpSearch(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={followUpSalesFilter}
                    onChange={(e) => setFollowUpSalesFilter(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white focus:outline-none"
                  >
                    <option value="all">Sales ទាំងអស់</option>
                    {salesTeam.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name || m.email}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setFollowUpDateFilter('today');
                      setFollowUpSelectedDate('');
                    }}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition ${
                      followUpDateFilter === 'today'
                        ? 'bg-[#b59472] text-white border-[#b59472] shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ថ្ងៃនេះ
                  </button>

                  <input
                    type="date"
                    value={followUpSelectedDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFollowUpSelectedDate(val);
                      setFollowUpDateFilter(val ? 'date' : 'today');
                    }}
                    className={`px-3 py-2 text-xs font-semibold rounded-xl border transition cursor-pointer ${
                      followUpDateFilter === 'date'
                        ? 'bg-[#b59472] text-white border-[#b59472]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setFollowUpDateFilter('all');
                      setFollowUpSelectedDate('');
                    }}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition ${
                      followUpDateFilter === 'all'
                        ? 'bg-[#b59472] text-white border-[#b59472] shadow-sm'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ទាំងអស់
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/40">
                  <h2 className="font-bold text-sm text-slate-800">
                    📋 ប្រវត្តិ Follow-up របស់ផ្នែកលក់
                  </h2>
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full tabular-nums">
                    {filteredFollowUpRows.length.toLocaleString()} ដង
                  </span>
                </div>

                {filteredFollowUpRows.length === 0 ? (
                  <p className="p-12 text-center text-sm text-slate-400">
                    មិនមានសកម្មភាព Follow-up នៅក្នុងចន្លោះពេលនេះទេ
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3.5 whitespace-nowrap">ម៉ោង / កាលបរិច្ឆេទ</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">អតិថិជន</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">គម្រោង</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">សកម្មភាព</th>
                          <th className="px-4 py-3.5 min-w-[230px]">ចំណាំ (Note)</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Sales</th>
                          <th className="px-4 py-3.5 text-right whitespace-nowrap">សកម្មភាព</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredFollowUpRows.map((log, i) => {
                          const lead = log.lead_id ? leadMap.get(log.lead_id) : undefined;
                          const tel = formatPhoneLink(lead?.phone);
                          const cleanNote = (log.note || '-').replace(/^.*ចំណាំ:\s*/, '');
                          return (
                            <tr key={`${log.lead_id}-${log.created_at}-${i}`} className="hover:bg-slate-50/80 transition">
                              <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-500">
                                {formatLogDateTime(log.created_at)}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <p className="font-bold text-slate-900">{lead?.name || 'No Name'}</p>
                                <p className="text-xs text-slate-500">{lead?.phone || '-'}</p>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 font-medium">
                                {lead?.project || '-'}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span className="inline-block px-2.5 py-1 text-[11px] font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200/80">
                                  {formatActionLabel(log.action_type)}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                                {cleanNote}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap text-xs font-semibold text-slate-700">
                                {getRepName(log.sales_id)}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {tel && (
                                    <a
                                      href={`tel:${tel}`}
                                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition"
                                    >
                                      Call
                                    </a>
                                  )}
                                  {lead && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(lead)}
                                      className="px-3 py-1.5 text-xs font-semibold bg-white text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition"
                                    >
                                      កែ
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          <p className="text-center text-xs text-slate-400 pt-2">© 2026 L Tower</p>
        </div>
      </main>

      {/* Follow-up History & Notes Modal */}
      {historyLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  📝 Story &amp; Note របស់ភ្ញៀវ
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  👤 <strong className="text-slate-800">{historyLead.name || 'No Name'}</strong>{' '}
                  {historyLead.phone ? `• ${historyLead.phone}` : ''} • 🔁 Follow-up{' '}
                  <strong className="text-[#9c7954]">{allLeadLogs.length} ដង</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryLead(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {activeNoteStories.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  មិនទាន់មាន Note ដែល Sales បានកត់ត្រាសម្រាប់ភ្ញៀវនេះទេ
                </div>
              ) : (
                activeNoteStories.map((log, i) => (
                  <div
                    key={`${log.lead_id}-${log.created_at}-${i}`}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                  >
                    <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {(log.note || '').replace(/^.*ចំណាំ:\s*/, '')}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
                      <span>{formatLogDateTime(log.created_at)}</span>
                      {log.sales_id && <span className="font-medium text-slate-500">Sales: {getRepName(log.sales_id)}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Lead Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">
                {editingLead ? 'កែប្រែព័ត៌មានអតិថិជន' : 'បន្ថែមអតិថិជនថ្មី'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveLead} className="space-y-3.5">
              {!editingLead && formCreatedDatePreview && (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                  <span>📅 ថ្ងៃបង្កើតភ្ញៀវថ្មី</span>
                  <strong className="text-slate-900">{formatDateOnly(formCreatedDatePreview)}</strong>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">ឈ្មោះអតិថិជន *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">លេខទូរស័ព្ទ</label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">គម្រោង</label>
                  <select
                    value={formProject}
                    onChange={(e) => setFormProject(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                  >
                    {PROJECT_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ប្រភព (Source)</label>
                  <select
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                  >
                    {SOURCE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ស្ថានភាព</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    បែងចែកឱ្យ Sales
                  </label>
                  <select
                    value={formAssignee}
                    onChange={(e) => setFormAssignee(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                  >
                    <option value="">-- មិនទាន់ចែក --</option>
                    {salesTeam.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name || m.email}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {editingLead && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ថ្ងៃ Follow-up ភ្ញៀវ</label>
                  <input
                    type="date"
                    value={formFollowUpDate}
                    onChange={(e) => setFormFollowUpDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">កំណត់ចំណាំ</label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-xl hover:bg-slate-50 transition"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold bg-[#b59472] text-white rounded-xl hover:bg-[#a1805f] disabled:opacity-60 transition shadow-sm"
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