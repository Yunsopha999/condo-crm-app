'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';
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
  updated_at?: string | null;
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

interface FollowUpLogRow {
  lead_id: string | null;
  sales_id: string | null;
  action_type?: string | null;
  note?: string | null;
  created_at: string;
}

interface GroupedFollowUpRow {
  leadId: string;
  lead?: Lead;
  latestLog: FollowUpLogRow;
  logsInFilter: FollowUpLogRow[];
  totalCount: number;
  latestNote: string | null;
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

// ទាញ Leads លឿនបំផុត (យកតែ column ចាំបាច់ មិនទាញ notes វែងៗមកនាំឱ្យធ្ងន់)
async function fetchLeadsFast(): Promise<Lead[]> {
  const PAGE_SIZE = 1000;
  let all: Lead[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('leads')
      .select('id, name, phone, project, status, assigned_to, follow_up_date, updated_at, created_at')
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

export default function SalesWorkspacePage() {
  // Navigation Tab inside /sales
  const [activeTab, setActiveTab] = useState<'overview' | 'leads' | 'appointments' | 'followups'>('overview');
  const [followUpDateFilter, setFollowUpDateFilter] = useState<'today' | 'date' | 'all'>('today');
  const [followUpSelectedDate, setFollowUpSelectedDate] = useState('');
  const [followUpSearch, setFollowUpSearch] = useState('');
  const [dateBounds, setDateBounds] = useState<{ startOfToday: number; sevenDaysAgo: number } | null>(null);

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
  const [todayLogs, setTodayLogs] = useState<FollowUpLogRow[]>([]);
  const [allFollowUpLogs, setAllFollowUpLogs] = useState<FollowUpLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Admin Team Switcher
  const [selectedRepId, setSelectedRepId] = useState<string>('all'); // 'all' | 'unassigned' | profile.id

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [leadDateFilter, setLeadDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Add / Edit Lead Modal
  const [showModal, setShowModal] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formProject, setFormProject] = useState('L Tower 1');
  const [formStatus, setFormStatus] = useState('new');
  const [formAssignee, setFormAssignee] = useState('');
  const [formFollowUpDate, setFormFollowUpDate] = useState('');
  const [formCreatedDatePreview, setFormCreatedDatePreview] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Follow-up History Modal
  const [historyLead, setHistoryLead] = useState<Lead | null>(null);

  const isAdmin = userRole === 'admin';

  const flashNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 3500);
  };

  // Helper សម្រាប់កត់ត្រាប្រវត្តិ Follow-up ចូល Supabase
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
    setTodayLogs((prev) => [...prev, newLog]);
    setAllFollowUpLogs((prev) => [newLog, ...prev]);
  };

  const loadTodayLogs = async () => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const { data, error } = await supabase
      .from('follow_up_logs')
      .select('lead_id, sales_id, action_type, note, created_at')
      .gte('created_at', startOfToday.toISOString())
      .order('created_at', { ascending: false });
    if (!error && data) {
      setTodayLogs(data);
    }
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

      // ទាញទិន្នន័យទាំងអស់ព្រមគ្នាដោយប្រើ fetchLeadsFast
      const [leadsData, profilesRes, unitsRes] = await Promise.all([
        fetchLeadsFast(),
        role === 'admin'
          ? supabase
              .from('profiles')
              .select('id, full_name, email, role')
              .order('full_name', { ascending: true })
          : Promise.resolve({ data: [] as Profile[] }),
        supabase.from('units').select('id, project, status'),
        loadTodayLogs(),
        loadAllFollowUpLogs(),
      ]);

      setLeads(deduplicateLeadsById(leadsData || []));
      setCurrentPage(1);

      if (role === 'admin' && profilesRes.data) {
        setProfiles(profilesRes.data);
      }
      if (unitsRes.data) {
        setUnits(unitsRes.data);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាក្នុងការទាញទិន្នន័យ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    setDateBounds({
      startOfToday: startOfToday.getTime(),
      sevenDaysAgo: now.getTime() - 7 * 24 * 60 * 60 * 1000,
    });
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, projectFilter, selectedRepId, leadDateFilter]);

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
    const base =
      !isAdmin || selectedRepId === 'all'
        ? leads
        : selectedRepId === 'unassigned'
        ? leads.filter((l) => !l.assigned_to)
        : leads.filter((l) => l.assigned_to === selectedRepId);
    return deduplicateLeadsById(base);
  }, [leads, isAdmin, selectedRepId]);

  // ស្ថិតិ Follow-up ថ្ងៃនេះ (បែងចែកដាច់ដោយឡែកតាម Sales ម្នាក់ៗ)
  const todayFollowUpSummary = useMemo(() => {
    const scopedLogs = isAdmin
      ? selectedRepId === 'all'
        ? todayLogs
        : selectedRepId === 'unassigned'
        ? []
        : todayLogs.filter((row) => row.sales_id === selectedRepId)
      : todayLogs.filter((row) => row.sales_id === userId);

    const uniqueLeadIds = new Set<string>();
    scopedLogs.forEach((row) => {
      if (row.lead_id) uniqueLeadIds.add(row.lead_id);
    });

    return {
      totalActions: scopedLogs.length,
      uniqueLeads: uniqueLeadIds.size,
    };
  }, [todayLogs, isAdmin, selectedRepId, userId]);

  // រាប់ចំនួនដង និងប្រវត្តិ Follow-up តាម Lead ម្នាក់ៗ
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

  // ទិន្នន័យសម្រាប់តារាង Follow-up (ភ្ជាប់ជាមួយព័ត៌មានភ្ញៀវ)
  const leadMap = useMemo(() => {
    const map = new Map<string, Lead>();
    leads.forEach((l) => map.set(l.id, l));
    return map;
  }, [leads]);

  const filteredFollowUpRows = useMemo(() => {
    const q = followUpSearch.toLowerCase().trim();

    return allFollowUpLogs.filter((log) => {
      if (!log.lead_id) return false;

      // Filter តាម Sales
      if (isAdmin) {
        if (selectedRepId === 'unassigned') return false;
        if (selectedRepId !== 'all' && log.sales_id !== selectedRepId) return false;
      } else if (log.sales_id !== userId) {
        return false;
      }

      // Filter តាមកាលបរិច្ឆេទ (គណនាតែពេល Client ready)
      if (followUpDateFilter === 'today' && dateBounds) {
        const logTime = new Date(log.created_at).getTime();
        if (logTime < dateBounds.startOfToday) return false;
      } else if (followUpDateFilter === 'date' && followUpSelectedDate) {
        const d = new Date(log.created_at);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const logDateStr = `${yyyy}-${mm}-${dd}`;
        if (logDateStr !== followUpSelectedDate) return false;
      }

      // Search តាមឈ្មោះភ្ញៀវ លេខទូរស័ព្ទ ឬ Note
      if (q) {
        const lead = leadMap.get(log.lead_id);
        const matchName = (lead?.name || '').toLowerCase().includes(q);
        const matchPhone = (lead?.phone || '').toLowerCase().includes(q);
        const matchNote = (log.note || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchNote) return false;
      }
      return true;
    });
  }, [
    allFollowUpLogs,
    isAdmin,
    selectedRepId,
    userId,
    followUpDateFilter,
    followUpSelectedDate,
    followUpSearch,
    leadMap,
    dateBounds,
  ]);

  // Group តាមភ្ញៀវ (1 ភ្ញៀវ = 1 ជួរ) សម្រាប់តារាង Follow-up ឱ្យស្អាតដូចតារាង Leads
  const groupedFollowUpRows = useMemo<GroupedFollowUpRow[]>(() => {
    const map = new Map<string, GroupedFollowUpRow>();

    filteredFollowUpRows.forEach((log) => {
      if (!log.lead_id) return;
      const existing = map.get(log.lead_id);
      const rawNote = (log.note || '').trim();
      const isGenericNote =
        !rawNote ||
        rawNote === 'កែប្រែព័ត៌មានភ្ញៀវ' ||
        rawNote === 'បន្ថែមអតិថិជនថ្មី' ||
        rawNote === 'លុបថ្ងៃ Follow-up';

      if (!existing) {
        const allLogsForLead = followUpHistoryByLead.get(log.lead_id) || [];
        const latestRealNote =
          allLogsForLead.find((r) => {
            const n = (r.note || '').trim();
            return (
              n &&
              n !== 'កែប្រែព័ត៌មានភ្ញៀវ' &&
              n !== 'បន្ថែមអតិថិជនថ្មី' &&
              n !== 'លុបថ្ងៃ Follow-up'
            );
          })?.note || null;

        map.set(log.lead_id, {
          leadId: log.lead_id,
          lead: leadMap.get(log.lead_id),
          latestLog: log,
          logsInFilter: [log],
          totalCount: allLogsForLead.length || 1,
          latestNote: !isGenericNote ? rawNote : latestRealNote,
        });
      } else {
        existing.logsInFilter.push(log);
        if (new Date(log.created_at).getTime() > new Date(existing.latestLog.created_at).getTime()) {
          existing.latestLog = log;
        }
        if (!existing.latestNote && !isGenericNote) {
          existing.latestNote = rawNote;
        }
      }
    });

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.latestLog.created_at).getTime() - new Date(a.latestLog.created_at).getTime()
    );
  }, [filteredFollowUpRows, followUpHistoryByLead, leadMap]);

  // ចម្រាញ់ Leads តាមថ្ងៃ Follow-up និងគម្រោងសិន (ដើម្បីយកទៅរាប់លេខលើប៊ូតុង Status)
  const dateAndSearchLeads = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return scopedLeads.filter((l) => {
      const matchSearch =
        !q ||
        (l.name || '').toLowerCase().includes(q) ||
        (l.phone || '').toLowerCase().includes(q) ||
        (l.project || '').toLowerCase().includes(q);
      const matchProject = projectFilter === 'all' || l.project === projectFilter;

      // Filter តាមថ្ងៃ Follow-up
      let matchDate = true;
      if (leadDateFilter) {
        if (!l.follow_up_date) {
          matchDate = false;
        } else {
          const d = new Date(l.follow_up_date);
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          matchDate = `${yyyy}-${mm}-${dd}` === leadDateFilter;
        }
      }

      return matchSearch && matchProject && matchDate;
    });
  }, [scopedLeads, searchQuery, projectFilter, leadDateFilter]);

  // រាប់ចំនួនលេខ Status និងភ្ញៀវមិនទាន់ Follow-up
  const leadTabCounts = useMemo(() => {
    const isNotFollowedUp = (l: Lead) => {
      const st = (l.status || 'new').toLowerCase();
      if (st === 'closed' || st === 'lost') return false;
      const logs = followUpHistoryByLead.get(l.id) || [];
      return logs.length === 0 && !l.follow_up_date;
    };

    return {
      all: dateAndSearchLeads.length,
      notFollowedUp: dateAndSearchLeads.filter(isNotFollowedUp).length,
      new: dateAndSearchLeads.filter((l) => (l.status || 'new').toLowerCase() === 'new').length,
      contacting: dateAndSearchLeads.filter((l) => (l.status || '').toLowerCase() === 'contacting').length,
      viewing: dateAndSearchLeads.filter((l) => (l.status || '').toLowerCase() === 'viewing').length,
      closed: dateAndSearchLeads.filter((l) => (l.status || '').toLowerCase() === 'closed').length,
    };
  }, [dateAndSearchLeads, followUpHistoryByLead]);

  const filteredLeads = useMemo(() => {
    if (statusFilter === 'all') return dateAndSearchLeads;
    if (statusFilter === 'not_followed_up') {
      return dateAndSearchLeads.filter((l) => {
        const st = (l.status || 'new').toLowerCase();
        if (st === 'closed' || st === 'lost') return false;
        const logs = followUpHistoryByLead.get(l.id) || [];
        return logs.length === 0 && !l.follow_up_date;
      });
    }
    return dateAndSearchLeads.filter(
      (l) => (l.status || 'new').toLowerCase() === statusFilter
    );
  }, [dateAndSearchLeads, statusFilter, followUpHistoryByLead]);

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
    setFormStatus((lead.status || 'new').toLowerCase());
    setFormAssignee(lead.assigned_to || '');
    setFormFollowUpDate(lead.follow_up_date ? lead.follow_up_date.split('T')[0] : '');
    setFormCreatedDatePreview('');
    setFormNotes(lead.notes || '');
    setShowModal(true);

    // ទាញ notes របស់ភ្ញៀវនាក់នេះតែម្នាក់គត់ពេលបើកផ្ទាំងកែប្រែ
    const { data } = await supabase
      .from('leads')
      .select('notes')
      .eq('id', lead.id)
      .single();
    if (data && data.notes !== undefined) {
      setFormNotes(data.notes || '');
    }
  };

  // មុខងារលុបភ្ញៀវ (សម្រាប់តែ Admin ប៉ុណ្ណោះ)
  const handleDeleteLead = async (lead: Lead) => {
    if (!isAdmin) return;
    if (!confirm(`តើបងពិតជាចង់លុបភ្ញៀវ "${lead.name || lead.phone || 'នេះ'}" ចេញពីប្រព័ន្ធមែនទេ?`)) {
      return;
    }
    const { error } = await supabase.from('leads').delete().eq('id', lead.id);
    if (error) {
      alert(`មិនអាចលុបបានទេ: ${error.message}`);
      return;
    }
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    setTodayLogs((prev) => prev.filter((log) => log.lead_id !== lead.id));
    setAllFollowUpLogs((prev) => prev.filter((log) => log.lead_id !== lead.id));
    flashNotice(`✅ បានលុបភ្ញៀវ "${lead.name || 'នេះ'}" រួចរាល់!`);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const isoFollowUp =
        editingLead && formFollowUpDate ? `${formFollowUpDate}T12:00:00.000Z` : null;
      const payload: any = {
        name: formName.trim(),
        phone: formPhone.trim() || null,
        project: formProject,
        status: formStatus,
        follow_up_date: isoFollowUp,
        notes: formNotes.trim() || null,
        updated_at: nowIso,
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

        // កំណត់ថាជា Sales ម្នាក់ណាពិតប្រាកដ
        const targetSalesId = isAdmin ? payload.assigned_to || userId : userId;

        const noteLogText = [
          formFollowUpDate ? `ណាត់ Follow-up ថ្ងៃ ${formFollowUpDate}` : '',
          payload.notes ? `ចំណាំ: ${payload.notes}` : 'កែប្រែព័ត៌មានភ្ញៀវ',
        ]
          .filter(Boolean)
          .join(' • ');

        await logFollowUpActivity(editingLead.id, targetSalesId, 'edit_lead', noteLogText);

        // ១. រាប់ចំនួនដងសរុបដែលភ្ញៀវនេះត្រូវបាន Follow-up
        const { count: leadTotalCount } = await supabase
          .from('follow_up_logs')
          .select('id', { count: 'exact', head: true })
          .eq('lead_id', editingLead.id);

        // ២. រាប់សរុបថ្ងៃនេះរបស់ Sales ម្នាក់នោះដាច់ដោយឡែក
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const { data: myTodayLogs } = await supabase
          .from('follow_up_logs')
          .select('lead_id')
          .eq('sales_id', targetSalesId)
          .gte('created_at', startOfToday.toISOString());

        const todayActions = myTodayLogs?.length || 1;
        const todayUniqueLeads =
          new Set((myTodayLogs || []).map((r) => r.lead_id).filter(Boolean)).size || 1;

        const targetRepName = isAdmin
          ? getRepName(payload.assigned_to)
          : userName || userEmail || 'Sales';
        const assigneeText = isAdmin
          ? `\n🧑‍💼 Sales: <b>${getRepName(payload.assigned_to)}</b>`
          : `\n🧑‍💼 កែប្រែដោយ: <b>${userName || userEmail || 'Sales'}</b>`;
        const followUpLine = formFollowUpDate
          ? `\n🗓 ថ្ងៃ Follow-up: <b>${formFollowUpDate}</b>`
          : '';
        const notesText = payload.notes ? `\n📝 ចំណាំ: ${payload.notes}` : '';

        fetch('/api/telegram/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `📅 <b>Follow-up ភ្ញៀវ (កែប្រែព័ត៌មាន)</b>\n👤 ភ្ញៀវ: ${payload.name}\n📞 លេខ: ${payload.phone || 'N/A'}\n🏢 គម្រោង: ${payload.project || 'N/A'}\n📌 ស្ថានភាព: <b>${statusMeta(payload.status).label}</b>${followUpLine}\n🔁 ភ្ញៀវនេះ Follow-up បាន: <b>${leadTotalCount ?? 1} ដង</b>\n📊 សរុបថ្ងៃនេះ: <b>${todayUniqueLeads} នាក់ (${todayActions} ដង)</b>${assigneeText}${notesText}`,
            threadId: getSalesThreadId(targetRepName),
          }),
        }).catch(() => {});

        flashNotice(`✅ បានកែប្រែព័ត៌មាន ${payload.name} រួចរាល់!`);
      } else {
        const assignedTo = isAdmin ? formAssignee || null : userId || null;
        const { data: inserted, error } = await supabase
          .from('leads')
          .insert({
            ...payload,
            follow_up_date: null,
            created_at: nowIso,
            assigned_to: assignedTo,
          })
          .select('id')
          .single();

        if (error) {
          alert(`បរាជ័យក្នុងការបន្ថែមអតិថិជន: ${error.message}`);
          return;
        }

        if (inserted?.id) {
          const targetSalesId = isAdmin ? assignedTo || userId : userId;
          await logFollowUpActivity(
            inserted.id,
            targetSalesId,
            'create_lead',
            payload.notes ? `បន្ថែមថ្មី • ចំណាំ: ${payload.notes}` : 'បន្ថែមអតិថិជនថ្មី'
          );
        }

        const createdDate = formatTelegramDateTime(nowIso);
        const targetRepName = isAdmin ? getRepName(assignedTo) : userName || userEmail || 'Sales';
        const assigneeText = isAdmin
          ? `\n🧑‍💼 Sales: <b>${getRepName(assignedTo)}</b>`
          : `\n🧑‍💼 បន្ថែមដោយ: <b>${userName || userEmail || 'Sales'}</b>`;
        const notesText = payload.notes ? `\n📝 ចំណាំ: ${payload.notes}` : '';

        fetch('/api/telegram/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `🆕 <b>មានអតិថិជនថ្មី (New Lead)</b>\n📅 ថ្ងៃខែឆ្នាំ: <b>${createdDate}</b>\n👤 ភ្ញៀវ: ${payload.name}\n📞 លេខ: ${payload.phone || 'N/A'}\n🏢 គម្រោង: ${payload.project || 'N/A'}\n📌 ស្ថានភាព: <b>${statusMeta(payload.status).label}</b>${assigneeText}${notesText}`,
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

  const handleSetFollowUpDate = async (leadId: string, dateValue: string) => {
    const isoDate = dateValue ? `${dateValue}T12:00:00.000Z` : null;
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('leads')
      .update({ follow_up_date: isoDate, updated_at: nowIso })
      .eq('id', leadId);

    if (error) {
      alert(`មិនអាចកំណត់ថ្ងៃ Follow-up បានទេ: ${error.message}`);
      return;
    }

    setLeads((prev) =>
      deduplicateLeadsById(
        prev.map((l) => (l.id === leadId ? { ...l, follow_up_date: isoDate, updated_at: nowIso } : l))
      )
    );

    const updatedLead = leads.find((l) => l.id === leadId);
    // កំណត់ថាជា Sales ម្នាក់ណាពិតប្រាកដ
    const targetSalesId = isAdmin ? updatedLead?.assigned_to || userId : userId;

    await logFollowUpActivity(
      leadId,
      targetSalesId,
      'next_follow_up',
      dateValue ? `ណាត់ Follow-up ថ្ងៃ ${dateValue}` : 'លុបថ្ងៃ Follow-up'
    );

    // ១. រាប់ចំនួនដងសរុបដែលភ្ញៀវនេះត្រូវបាន Follow-up (ពីតារាង follow_up_logs)
    const { count: leadTotalCount } = await supabase
      .from('follow_up_logs')
      .select('id', { count: 'exact', head: true })
      .eq('lead_id', leadId);

    // ២. រាប់សរុបថ្ងៃនេះរបស់ Sales ម្នាក់នោះដាច់ដោយឡែក
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const { data: myTodayLogs } = await supabase
      .from('follow_up_logs')
      .select('lead_id')
      .eq('sales_id', targetSalesId)
      .gte('created_at', startOfToday.toISOString());

    const todayActions = myTodayLogs?.length || 1;
    const todayUniqueLeads =
      new Set((myTodayLogs || []).map((r) => r.lead_id).filter(Boolean)).size || 1;

    // ៣. ផ្ញើសារចូល Telegram Topic របស់ Sales
    const targetRepName = isAdmin
      ? getRepName(updatedLead?.assigned_to)
      : userName || userEmail || 'Sales';

    fetch('/api/telegram/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `📅 <b>Follow-up ភ្ញៀវ</b>\n👤 ភ្ញៀវ: ${updatedLead?.name || 'N/A'}\n📞 លេខ: ${updatedLead?.phone || 'N/A'}\n🏢 គម្រោង: ${updatedLead?.project || 'L Tower'}\n🗓 ថ្ងៃ Follow-up: <b>${dateValue || 'បានលុប'}</b>\n🔁 ភ្ញៀវនេះ Follow-up បាន: <b>${leadTotalCount ?? 1} ដង</b>\n📊 សរុបថ្ងៃនេះ: <b>${todayUniqueLeads} នាក់ (${todayActions} ដង)</b>\n🧑‍💼 Sales: <b>${targetRepName}</b>`,
        threadId: getSalesThreadId(targetRepName),
      }),
    }).catch(() => {});

    flashNotice('✅ បានកត់ត្រាថ្ងៃ Follow-up រួចរាល់!');
  };

  const handleQuickStatus = async (leadId: string, newStatus: string) => {
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('leads')
      .update({ status: newStatus, updated_at: nowIso })
      .eq('id', leadId);
    if (error) {
      alert(`Error: ${error.message}`);
      return;
    }
    setLeads((prev) =>
      deduplicateLeadsById(
        prev.map((l) => (l.id === leadId ? { ...l, status: newStatus, updated_at: nowIso } : l))
      )
    );
    const updatedLead = leads.find((l) => l.id === leadId);
    const targetSalesId = isAdmin ? updatedLead?.assigned_to || userId : userId;
    await logFollowUpActivity(
      leadId,
      targetSalesId,
      'status_change',
      `ប្តូរស្ថានភាពជា ${statusMeta(newStatus).label}`
    );
    flashNotice('✅ បានផ្លាស់ប្តូរស្ថានភាពរួចរាល់!');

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

  const allLeadLogs = historyLead ? followUpHistoryByLead.get(historyLead.id) || [] : [];
  // ចម្រាញ់យកតែ Story / Note ពិតប្រាកដដែល Sales បានកត់ត្រា
  const activeNoteStories = allLeadLogs.filter((log) => {
    const n = (log.note || '').trim();
    if (!n) return false;
    // លាក់សារស្វ័យប្រវត្តិទូទៅ បង្ហាញតែ Note ពិតប្រាកដ
    if (
      n === 'កែប្រែព័ត៌មានភ្ញៀវ' ||
      n === 'បន្ថែមអតិថិជនថ្មី' ||
      n === 'លុបថ្ងៃ Follow-up'
    ) {
      return false;
    }
    return true;
  });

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
            {mobileMenuOpen ? '✕' : '☰'}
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

            <button
              type="button"
              onClick={() => {
                setActiveTab('followups');
                setMobileMenuOpen(false);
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
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-emerald-300">
                {todayFollowUpSummary.totalActions}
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
              <h1 className="text-2xl font-bold text-slate-900">សួស្តី, {userName || 'Sales'}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdmin
                  ? `មើលការងារក្រុម Sales ទាំងមូល (${
                      selectedRepId === 'all'
                        ? 'All Team'
                        : selectedRepId === 'unassigned'
                        ? 'Unassigned'
                        : getRepName(selectedRepId)
                    })`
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

          {/* KPI Cards + Today Follow-up Stats */}
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
              <p className="text-[11px] text-slate-500">Leads សរុប</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{kpi.total.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-sm">
              <p className="text-[11px] text-amber-700">Lead ថ្មី</p>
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
            <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-sm">
              <p className="text-[11px] text-emerald-700">បិទការលក់បាន</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{kpi.closed.toLocaleString()}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-[#b59472]/50 shadow-sm">
              <p className="text-[11px] text-[#9c7954] font-semibold">Follow up ថ្ងៃនេះ</p>
              <p className="text-xl font-bold text-slate-900 mt-1">
                {todayFollowUpSummary.totalActions} ដង
              </p>
              <p className="text-[11px] text-emerald-700 font-medium">
                ភ្ញៀវ {todayFollowUpSummary.uniqueLeads} នាក់
              </p>
            </div>
          </div>

          {/* ================= TAB 1: OVERVIEW ================= */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-5">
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {followUpLeads.map((lead, idx) => {
                        const meta = statusMeta(lead.status);
                        const alert = getFollowUpAlert(lead);
                        const tel = formatPhoneLink(lead.phone);
                        const leadLogs = followUpHistoryByLead.get(lead.id) || [];
                        return (
                          <div
                            key={`${lead.id}-${idx}`}
                            className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/40 flex flex-col justify-between gap-2.5 min-w-0"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex items-start justify-between gap-1.5">
                                <p className="font-semibold text-sm text-slate-900 truncate">
                                  {lead.name || 'No Name'}
                                </p>
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border flex-shrink-0 ${meta.badge}`}
                                >
                                  {meta.label}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {alert && (
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded-full border ${alert.badge}`}
                                  >
                                    {alert.label}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setHistoryLead(lead)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full border border-[#b59472]/50 bg-[#b59472]/10 text-[#8a6a47] hover:bg-[#b59472]/20 transition"
                                >
                                  🔁 {leadLogs.length} ដង
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {lead.project || 'L Tower'} {lead.phone ? `• ${lead.phone}` : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {tel && (
                                <a
                                  href={`tel:${tel}`}
                                  className="flex-1 text-center px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                                >
                                  📞 Call
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setHistoryLead(lead)}
                                className="px-2.5 py-1 text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 rounded-lg hover:bg-amber-100"
                              >
                                Note
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(lead)}
                                className="px-2.5 py-1 text-[11px] font-medium bg-white text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100"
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
              </div>

              <div className="space-y-5">
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-bold text-slate-900 text-sm">🏢 បន្ទប់ទំនេរ (Quick Snapshot)</h2>
                    <Link href="/units" className="text-xs font-medium text-[#9c7954] hover:underline">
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
              </div>
            </div>
          )}

          {/* ================= TAB 2: ALL LEADS ================= */}
          {activeTab === 'leads' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    type="text"
                    placeholder="ស្វែងរកឈ្មោះ លេខទូរស័ព្ទ ឬគម្រោង..."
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

                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={leadDateFilter}
                      onChange={(e) => setLeadDateFilter(e.target.value)}
                      className={`w-full px-3 py-2.5 text-sm border rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#b59472]/40 ${
                        leadDateFilter
                          ? 'bg-[#b59472]/10 border-[#b59472] text-[#8a6a47] font-semibold'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                      title="ជ្រើសរើសថ្ងៃ Follow-up"
                    />
                    {leadDateFilter && (
                      <button
                        type="button"
                        onClick={() => setLeadDateFilter('')}
                        className="px-2.5 py-2.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition flex-shrink-0"
                        title="សម្អាតថ្ងៃ (បង្ហាញទាំងអស់)"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { value: 'all', label: `ទាំងអស់ (${leadTabCounts.all.toLocaleString()})` },
                    { value: 'not_followed_up', label: `⏳ មិនទាន់ Follow-up (${leadTabCounts.notFollowedUp.toLocaleString()})` },
                    { value: 'new', label: `ថ្មី (${leadTabCounts.new.toLocaleString()})` },
                    { value: 'contacting', label: `កំពុងទំនាក់ទំនង (${leadTabCounts.contacting.toLocaleString()})` },
                    { value: 'viewing', label: `ណាត់មើលបន្ទប់ (${leadTabCounts.viewing.toLocaleString()})` },
                    { value: 'closed', label: `បិទការលក់ (${leadTabCounts.closed.toLocaleString()})` },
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
                            <th className="px-4 py-3">Follow-up / ប្រវត្តិ Note</th>
                            <th className="px-4 py-3">ស្ថានភាព</th>
                            <th className="px-5 py-3 text-right">សកម្មភាព</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {paginatedLeads.map((lead, idx) => {
                            const tel = formatPhoneLink(lead.phone);
                            const alert = getFollowUpAlert(lead);
                            const leadLogs = followUpHistoryByLead.get(lead.id) || [];
                            const latestNote = leadLogs.find((r) => r.note)?.note;
                            return (
                              <tr key={`${lead.id}-${idx}`} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3.5 whitespace-nowrap">
                                  <p className="font-bold text-slate-900">{lead.name || 'No Name'}</p>
                                  <p className="text-xs text-slate-500">{lead.phone || '-'}</p>
                                  {lead.created_at && (
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      📅 បង្កើត: {formatDateOnly(lead.created_at)}
                                    </p>
                                  )}
                                  {alert && (
                                    <span
                                      className={`mt-1 inline-block px-2 py-0.5 text-[10px] font-semibold rounded-full border ${alert.badge}`}
                                    >
                                      {alert.label}
                                    </span>
                                  )}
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
                                <td className="px-4 py-3.5 min-w-[200px]">
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="date"
                                        value={lead.follow_up_date ? lead.follow_up_date.split('T')[0] : ''}
                                        onChange={(e) => handleSetFollowUpDate(lead.id, e.target.value)}
                                        className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setHistoryLead(lead)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg border border-[#b59472]/50 bg-[#b59472]/10 text-[#8a6a47] hover:bg-[#b59472]/20 whitespace-nowrap transition"
                                        title="ចុចមើលប្រវត្តិ Follow-up & Note"
                                      >
                                        🔁 {leadLogs.length} ដង
                                      </button>
                                    </div>
                                    {latestNote && (
                                      <p
                                        onClick={() => setHistoryLead(lead)}
                                        className="text-[11px] text-slate-500 truncate max-w-[220px] cursor-pointer hover:text-slate-800"
                                        title={latestNote}
                                      >
                                        📝 {latestNote}
                                      </p>
                                    )}
                                  </div>
                                </td>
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
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteLead(lead)}
                                        className="px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100 transition"
                                      >
                                        លុប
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
                    const leadLogs = followUpHistoryByLead.get(l.id) || [];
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
                        <button
                          type="button"
                          onClick={() => setHistoryLead(l)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full border border-[#b59472]/50 bg-white text-[#8a6a47] hover:bg-[#b59472]/10"
                        >
                          🔁 Follow-up {leadLogs.length} ដង (មើល Note)
                        </button>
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
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLead(l)}
                              className="px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100 transition"
                            >
                              លុប
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 4: FOLLOW-UP LOG TABLE (GROUPED BY LEAD) ================= */}
          {activeTab === 'followups' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
                <input
                  type="text"
                  placeholder="ស្វែងរកឈ្មោះភ្ញៀវ លេខទូរស័ព្ទ ឬ Note..."
                  value={followUpSearch}
                  onChange={(e) => setFollowUpSearch(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFollowUpDateFilter('today');
                      setFollowUpSelectedDate('');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
                      followUpDateFilter === 'today'
                        ? 'bg-[#b59472] text-white border-[#b59472]'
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
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition cursor-pointer ${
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
                    className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition ${
                      followUpDateFilter === 'all'
                        ? 'bg-[#b59472] text-white border-[#b59472]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ទាំងអស់
                  </button>
                </div>
              </div>

              {/* Grouped Table */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-sm text-slate-800">
                    📋 តារាង Follow-up តាមភ្ញៀវ ({groupedFollowUpRows.length.toLocaleString()} នាក់ •{' '}
                    {filteredFollowUpRows.length.toLocaleString()} ដង)
                  </h2>
                </div>

                {groupedFollowUpRows.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-400">
                    មិនមានសកម្មភាព Follow-up នៅក្នុងចន្លោះពេលនេះទេ
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-xs uppercase tracking-wider">
                        <tr>
                          <th className="px-5 py-3">ឈ្មោះ &amp; ទូរស័ព្ទ</th>
                          <th className="px-4 py-3">គម្រោង</th>
                          {isAdmin && <th className="px-4 py-3">Sales</th>}
                          <th className="px-4 py-3">Follow-up / ប្រវត្តិ Note</th>
                          <th className="px-4 py-3">ស្ថានភាព</th>
                          <th className="px-5 py-3 text-right">សកម្មភាព</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {groupedFollowUpRows.map((row) => {
                          const lead = row.lead;
                          const tel = formatPhoneLink(lead?.phone);
                          const alert = lead ? getFollowUpAlert(lead) : null;
                          const cleanLatestNote = row.latestNote
                            ? row.latestNote.replace(/^.*ចំណាំ:\s*/, '')
                            : null;

                          return (
                            <tr key={row.leadId} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3.5 whitespace-nowrap">
                                <p className="font-bold text-slate-900">{lead?.name || 'No Name'}</p>
                                <p className="text-xs text-slate-500">{lead?.phone || '-'}</p>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  🕒 ចុងក្រោយ: {formatLogDateTime(row.latestLog.created_at)}
                                </p>
                                {alert && (
                                  <span
                                    className={`mt-1 inline-block px-2 py-0.5 text-[10px] font-semibold rounded-full border ${alert.badge}`}
                                  >
                                    {alert.label}
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                                {lead?.project || '-'}
                              </td>

                              {isAdmin && (
                                <td className="px-4 py-3.5 whitespace-nowrap text-xs font-medium text-slate-700">
                                  {getRepName(lead?.assigned_to || row.latestLog.sales_id)}
                                </td>
                              )}

                              <td className="px-4 py-3.5 min-w-[220px]">
                                <div className="flex flex-col gap-1.5">
                                  <div className="flex items-center gap-1.5">
                                    {lead && (
                                      <input
                                        type="date"
                                        value={lead.follow_up_date ? lead.follow_up_date.split('T')[0] : ''}
                                        onChange={(e) => handleSetFollowUpDate(lead.id, e.target.value)}
                                        className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white"
                                      />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => lead && setHistoryLead(lead)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-lg border border-[#b59472]/50 bg-[#b59472]/10 text-[#8a6a47] hover:bg-[#b59472]/20 whitespace-nowrap transition"
                                      title="ចុចមើលប្រវត្តិ Follow-up & Note"
                                    >
                                      🔁 {row.totalCount} ដង
                                    </button>
                                  </div>
                                  {cleanLatestNote && (
                                    <p
                                      onClick={() => lead && setHistoryLead(lead)}
                                      className="text-[11px] text-slate-500 truncate max-w-[240px] cursor-pointer hover:text-slate-800"
                                      title={cleanLatestNote}
                                    >
                                      📝 {cleanLatestNote}
                                    </p>
                                  )}
                                </div>
                              </td>

                              <td className="px-4 py-3.5 whitespace-nowrap">
                                {lead ? (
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
                                ) : (
                                  '-'
                                )}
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
                                  {lead && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(lead)}
                                      className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100"
                                    >
                                      កែ
                                    </button>
                                  )}
                                  {isAdmin && lead && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLead(lead)}
                                      className="px-2.5 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100 transition"
                                    >
                                      លុប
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

      {/* Follow-up History & Notes Modal (Read-only) */}
      {historyLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  📝 Story &amp; Note របស់ភ្ញៀវ
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  👤 <strong>{historyLead.name || 'No Name'}</strong>{' '}
                  {historyLead.phone ? `• ${historyLead.phone}` : ''} • 🔁 Follow-up{' '}
                  <strong className="text-[#9c7954]">{allLeadLogs.length} ដង</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryLead(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {activeNoteStories.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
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
                      {isAdmin && log.sales_id && (
                        <span>Sales: {getRepName(log.sales_id)}</span>
                      )}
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
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {editingLead ? 'កែប្រែព័ត៌មានអតិថិជន' : 'បន្ថែមអតិថិជនថ្មី'}
            </h3>
            <form onSubmit={handleSaveLead} className="space-y-3">
              {!editingLead && formCreatedDatePreview && (
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                  <span>📅 ថ្ងៃបង្កើតភ្ញៀវថ្មី</span>
                  <strong className="text-slate-900">{formatDateOnly(formCreatedDatePreview)}</strong>
                </div>
              )}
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
              {editingLead && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ថ្ងៃ Follow-up ភ្ញៀវ</label>
                  <input
                    type="date"
                    value={formFollowUpDate}
                    onChange={(e) => setFormFollowUpDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              )}
              {isAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">បែងចែកឱ្យ Sales</label>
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
                <label className="block text-xs font-medium text-slate-600 mb-1">កំណត់ចំណាំ (Note)</label>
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