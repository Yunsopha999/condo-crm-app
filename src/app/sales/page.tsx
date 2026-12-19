'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type LeadStatus = 'new' | 'contacted' | 'viewing' | 'closed' | 'lost';

interface Lead {
  id: string;
  name: string;
  phone: string;
  source: string;
  project: string;
  status: LeadStatus;
  next_follow_up: string | null;
  notes: string;
  created_at: string;
}

const STATUS_META: Record<
  LeadStatus,
  { label: string; bg: string; color: string; border: string }
> = {
  new: { label: 'Lead ថ្មី', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  contacted: { label: 'បានទាក់ទង', bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
  viewing: { label: 'ណាត់មើលបន្ទប់', bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
  closed: { label: 'បិទការលក់បាន', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  lost: { label: 'បាត់បង់', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

export default function SalesWorkspacePage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('');
  const [userId, setUserId] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'today' | LeadStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Facebook Ads');
  const [project, setProject] = useState('L Tower 3 - 1BR');
  const [status, setStatus] = useState<LeadStatus>('new');
  const [nextFollowUp, setNextFollowUp] = useState('');
  const [notes, setNotes] = useState('');

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  useEffect(() => {
    setToday(new Date().toISOString().split('T')[0]);

    const init = async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.replace('/login');
        return;
      }
      setUserEmail(userData.user.email || '');
      setUserId(userData.user.id);

      const { data: profileData } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .single();
      setIsAdmin(profileData?.role === 'admin');

      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        setErrorMsg('មិនអាចទាញទិន្នន័យពី Database បានទេ៖ ' + error.message);
      } else {
        setLeads((data as Lead[]) || []);
      }
      setLoading(false);
    };
    init();
  }, [router]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setSource('Facebook Ads');
    setProject('L Tower 3 - 1BR');
    setStatus('new');
    setNextFollowUp('');
    setNotes('');
  };

  const openAddForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (lead: Lead) => {
    setEditingId(lead.id);
    setName(lead.name);
    setPhone(lead.phone);
    setSource(lead.source || 'Facebook Ads');
    setProject(lead.project || '');
    setStatus(lead.status);
    setNextFollowUp(lead.next_follow_up || '');
    setNotes(lead.notes || '');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    setSaving(true);
    setErrorMsg('');

    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      source,
      project: project.trim(),
      status,
      next_follow_up: nextFollowUp || null,
      notes: notes.trim(),
    };

    if (editingId) {
      const { data, error } = await supabase
        .from('leads')
        .update(payload)
        .eq('id', editingId)
        .select()
        .single();

      setSaving(false);
      if (error) {
        setErrorMsg('កែប្រែមិនបានទេ៖ ' + error.message);
        return;
      }
      setLeads((prev) => prev.map((l) => (l.id === editingId ? (data as Lead) : l)));
      notify('បានកែប្រែព័ត៌មានអតិថិជនជោគជ័យ');
    } else {
      const { data, error } = await supabase
        .from('leads')
        .insert([{ ...payload, user_id: userId }])
        .select()
        .single();

      setSaving(false);
      if (error) {
        setErrorMsg('រក្សាទុកមិនបានទេ៖ ' + error.message);
        return;
      }
      setLeads((prev) => [data as Lead, ...prev]);
      notify('បានបន្ថែមអតិថិជនថ្មីជោគជ័យ');
    }

    resetForm();
    setShowForm(false);
  };

  const handleStatusChange = async (id: string, newStatus: LeadStatus) => {
    setErrorMsg('');
    const { error } = await supabase.from('leads').update({ status: newStatus }).eq('id', id);

    if (error) {
      setErrorMsg('កែស្ថានភាពមិនបានទេ៖ ' + error.message);
      return;
    }

    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: newStatus } : l)));
    notify('បានផ្លាស់ប្តូរស្ថានភាព');
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (!window.confirm(`តើអ្នកពិតជាចង់លុប "${lead.name}" មែនទេ?`)) return;

    setErrorMsg('');
    const { error } = await supabase.from('leads').delete().eq('id', lead.id);

    if (error) {
      setErrorMsg('លុបមិនបានទេ៖ ' + error.message);
      return;
    }

    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    notify('បានលុបទិន្នន័យរួចរាល់');
  };

  const handleCopyPhone = (phoneNum: string) => {
    navigator.clipboard.writeText(phoneNum);
    notify(`បានចម្លងលេខ ${phoneNum}`);
  };

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.project.toLowerCase().includes(q) ||
        (lead.notes || '').toLowerCase().includes(q);

      if (filterStatus === 'today') {
        return (
          matchSearch &&
          !!today &&
          lead.next_follow_up === today &&
          lead.status !== 'closed' &&
          lead.status !== 'lost'
        );
      }
      const matchStatus = filterStatus === 'all' || lead.status === filterStatus;
      return matchSearch && matchStatus;
    });
  }, [leads, search, filterStatus, today]);

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f8fafc',
          color: '#475569',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        កំពុងផ្ទុកទិន្នន័យ...
      </div>
    );
  }

  const todayFollowUpCount = leads.filter(
    (l) => !!today && l.next_follow_up === today && l.status !== 'closed' && l.status !== 'lost'
  ).length;

  const stats = [
    { label: 'Leads សរុប', value: leads.length, color: '#0f172a', filter: 'all' as const },
    { label: 'ណាត់ថ្ងៃនេះ', value: todayFollowUpCount, color: '#d97706', filter: 'today' as const },
    {
      label: 'Lead ថ្មី',
      value: leads.filter((l) => l.status === 'new').length,
      color: '#2563eb',
      filter: 'new' as const,
    },
    {
      label: 'ណាត់មើលបន្ទប់',
      value: leads.filter((l) => l.status === 'viewing').length,
      color: '#7c3aed',
      filter: 'viewing' as const,
    },
    {
      label: 'បិទការលក់បាន',
      value: leads.filter((l) => l.status === 'closed').length,
      color: '#059669',
      filter: 'closed' as const,
    },
  ];

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: 10,
    border: '1px solid #cbd5e1',
    fontSize: 14,
    background: '#fff',
    color: '#0f172a',
    boxSizing: 'border-box',
    outline: 'none',
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
  <header
        style={{
          background: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid #e2e8f0',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            padding: '16px 24px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em' }}>
                Sales Workspace
              </h1>
              <span
                style={{
                  background: '#ecfdf5',
                  color: '#047857',
                  border: '1px solid #a7f3d0',
                  borderRadius: 999,
                  padding: '2px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                }}
              >
                SALES
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
              គណនី៖ {userEmail}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Link
              href="/units"
              style={{
                background: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 14,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Units Inventory
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                style={{
                  background: '#0f172a',
                  color: '#fff',
                  borderRadius: 10,
                  padding: '10px 14px',
                  fontSize: 14,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                Admin Dashboard
              </Link>
            )}
            <button
              type="button"
              onClick={() => (showForm ? (resetForm(), setShowForm(false)) : openAddForm())}
              style={{
                background: '#2563eb',
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {showForm ? 'បិទ Form' : '+ បន្ថែមអតិថិជនថ្មី'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              style={{
                background: '#fff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              ចាកចេញ
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '24px' }}>
        {toastMsg && (
          <div
            style={{
              background: '#ecfdf5',
              color: '#065f46',
              border: '1px solid #a7f3d0',
              borderRadius: 12,
              padding: '10px 16px',
              marginBottom: 16,
              fontSize: 14,
              fontWeight: 500,
            }}
          >
            {toastMsg}
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              background: '#fef2f2',
              color: '#b91c1c',
              border: '1px solid #fecaca',
              borderRadius: 12,
              padding: '12px 16px',
              marginBottom: 16,
              fontSize: 14,
            }}
          >
            {errorMsg}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 14,
            marginBottom: 20,
          }}
        >
          {stats.map((s) => {
            const active = filterStatus === s.filter;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => setFilterStatus(s.filter)}
                style={{
                  textAlign: 'left',
                  background: '#fff',
                  border: active ? `2px solid ${s.color}` : '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: 16,
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                }}
              >
                <div style={{ fontSize: 13, color: '#64748b' }}>{s.label}</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: s.color, marginTop: 6 }}>
                  {s.value}
                </div>
              </button>
            );
          })}
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            style={{
              background: '#fff',
              border: '1px solid #e2e8f0',
              borderRadius: 14,
              padding: 20,
              marginBottom: 20,
              boxShadow: '0 4px 14px rgba(15, 23, 42, 0.05)',
            }}
          >
            <h2 style={{ margin: '0 0 16px', fontSize: 17, fontWeight: 700 }}>
              {editingId ? 'កែប្រែព័ត៌មានអតិថិជន' : 'បន្ថែមអតិថិជនថ្មី'}
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 14,
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ឈ្មោះអតិថិជន *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ឧ. សុខ ដារ៉ា"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  លេខទូរស័ព្ទ *
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="ឧ. 012 345 678"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ប្រភព
                </label>
                <select value={source} onChange={(e) => setSource(e.target.value)} style={inputStyle}>
                  <option>Facebook Ads</option>
                  <option>TikTok</option>
                  <option>Telegram</option>
                  <option>Walk-in</option>
                  <option>Referral</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  គម្រោង / Unit
                </label>
                <input
                  value={project}
                  onChange={(e) => setProject(e.target.value)}
                  placeholder="ឧ. L Tower 3 - 1BR"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ស្ថានភាព
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LeadStatus)}
                  style={inputStyle}
                >
                  <option value="new">Lead ថ្មី</option>
                  <option value="contacted">បានទាក់ទង</option>
                  <option value="viewing">ណាត់មើលបន្ទប់</option>
                  <option value="closed">បិទការលក់បាន</option>
                  <option value="lost">បាត់បង់</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ថ្ងៃ Follow-up បន្ទាប់
                </label>
                <input
                  type="date"
                  value={nextFollowUp}
                  onChange={(e) => setNextFollowUp(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                កំណត់ចំណាំ
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ព័ត៌មានបន្ថែម ដូចជាតម្រូវការជាន់ ថវិកា ឬម៉ោងណាត់..."
                style={inputStyle}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                style={{
                  background: '#fff',
                  color: '#334155',
                  border: '1px solid #cbd5e1',
                  borderRadius: 10,
                  padding: '9px 14px',
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                បោះបង់
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{
                  background: saving ? '#93c5fd' : '#2563eb',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '9px 16px',
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: saving ? 'not-allowed' : 'pointer',
                }}
              >
                {saving
                  ? 'កំពុងរក្សាទុក...'
                  : editingId
                  ? 'រក្សាទុកការកែប្រែ'
                  : 'រក្សាទុកអតិថិជន'}
              </button>
            </div>
          </form>
        )}

        <div
          style={{
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            overflow: 'hidden',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
        >
          <div
            style={{
              padding: 16,
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              justifyContent: 'space-between',
            }}
          >
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ស្វែងរកឈ្មោះ លេខទូរស័ព្ទ គម្រោង ឬកំណត់ចំណាំ..."
              style={{ ...inputStyle, maxWidth: 360 }}
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | 'today' | LeadStatus)}
              style={{ ...inputStyle, maxWidth: 210 }}
            >
              <option value="all">ស្ថានភាពទាំងអស់</option>
              <option value="today">ណាត់ថ្ងៃនេះ</option>
              <option value="new">Lead ថ្មី</option>
              <option value="contacted">បានទាក់ទង</option>
              <option value="viewing">ណាត់មើលបន្ទប់</option>
              <option value="closed">បិទការលក់បាន</option>
              <option value="lost">បាត់បង់</option>
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>អតិថិជន</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>ប្រភព</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>គម្រោង / Unit</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>ស្ថានភាព</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>Follow-up</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>កំណត់ចំណាំ</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>
                    សកម្មភាព
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
                      មិនមានទិន្នន័យអតិថិជនតាមលក្ខខណ្ឌនេះទេ
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const meta = STATUS_META[lead.status] || STATUS_META.new;
                    const isOverdue =
                      !!today &&
                      lead.next_follow_up &&
                      lead.next_follow_up < today &&
                      lead.status !== 'closed' &&
                      lead.status !== 'lost';
                    const isToday = !!today && lead.next_follow_up === today;

                    return (
                      <tr key={lead.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{lead.name}</div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              fontSize: 12,
                              color: '#64748b',
                              marginTop: 4,
                            }}
                          >
                            <a
                              href={`tel:${lead.phone.replace(/\s+/g, '')}`}
                              style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 500 }}
                            >
                              {lead.phone}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyPhone(lead.phone)}
                              style={{
                                background: '#f1f5f9',
                                border: 'none',
                                borderRadius: 6,
                                padding: '2px 6px',
                                fontSize: 11,
                                color: '#475569',
                                cursor: 'pointer',
                              }}
                            >
                              Copy
                            </button>
                          </div>
                        </td>
                        <td style={{ padding: '14px 16px', color: '#334155' }}>{lead.source}</td>
                        <td style={{ padding: '14px 16px', color: '#0f172a' }}>{lead.project}</td>
                        <td style={{ padding: '14px 16px' }}>
                          <select
                            value={lead.status}
                            onChange={(e) =>
                              handleStatusChange(lead.id, e.target.value as LeadStatus)
                            }
                            style={{
                              background: meta.bg,
                              color: meta.color,
                              border: `1px solid ${meta.border}`,
                              borderRadius: 999,
                              padding: '5px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            <option value="new">Lead ថ្មី</option>
                            <option value="contacted">បានទាក់ទង</option>
                            <option value="viewing">ណាត់មើលបន្ទប់</option>
                            <option value="closed">បិទការលក់បាន</option>
                            <option value="lost">បាត់បង់</option>
                          </select>
                        </td>
                        <td style={{ padding: '14px 16px', fontSize: 13 }}>
                          {lead.next_follow_up ? (
                            <span
                              style={{
                                color: isOverdue ? '#b91c1c' : isToday ? '#b45309' : '#334155',
                                fontWeight: isOverdue || isToday ? 600 : 400,
                              }}
                            >
                              {lead.next_follow_up}
                              {isOverdue ? ' (ហួសថ្ងៃ)' : isToday ? ' (ថ្ងៃនេះ)' : ''}
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>-</span>
                          )}
                        </td>
                        <td
                          style={{
                            padding: '14px 16px',
                            color: '#475569',
                            maxWidth: 220,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                          title={lead.notes}
                        >
                          {lead.notes || '-'}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => openEditForm(lead)}
                            style={{
                              background: '#f8fafc',
                              color: '#334155',
                              border: '1px solid #cbd5e1',
                              borderRadius: 8,
                              padding: '6px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                              marginRight: 6,
                            }}
                          >
                            កែ
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead)}
                            style={{
                              background: '#fef2f2',
                              color: '#dc2626',
                              border: '1px solid #fecaca',
                              borderRadius: 8,
                              padding: '6px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            លុប
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}