'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type LeadStatus = 'new' | 'contacted' | 'viewing' | 'closed' | 'lost';

interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'sales';
}

interface Lead {
  id: string;
  name: string;
  phone: string;
  source: string;
  project: string;
  status: LeadStatus;
  next_follow_up: string | null;
  notes: string;
  user_id: string;
  created_at: string;
}

const STATUS_META: Record<LeadStatus, { label: string; bg: string; color: string; border: string }> = {
  new: { label: 'Lead ថ្មី', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  contacted: { label: 'បានទាក់ទង', bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
  viewing: { label: 'ណាត់មើលបន្ទប់', bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
  closed: { label: 'បិទការលក់បាន', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  lost: { label: 'បាត់បង់', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

export default function AdminDashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('');
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'today' | LeadStatus>('all');
  const [filterOwner, setFilterOwner] = useState('all');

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

      const { data: myProfile, error: profileErr } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .single();

      if (profileErr || myProfile?.role !== 'admin') {
        router.replace('/sales');
        return;
      }

      const [pRes, lRes] = await Promise.all([
        supabase.from('profiles').select('id, email, full_name, role').order('email'),
        supabase.from('leads').select('*').order('created_at', { ascending: false }),
      ]);

      if (pRes.error) setErrorMsg('មិនអាចទាញបញ្ជីបុគ្គលិកបានទេ៖ ' + pRes.error.message);
      else setProfiles((pRes.data as Profile[]) || []);

      if (lRes.error) setErrorMsg('មិនអាចទាញទិន្នន័យ Leads បានទេ៖ ' + lRes.error.message);
      else setLeads((lRes.data as Lead[]) || []);

      setLoading(false);
    };
    init();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  const handleAssignLead = async (leadId: string, newUserId: string) => {
    setErrorMsg('');
    const { error } = await supabase.from('leads').update({ user_id: newUserId }).eq('id', leadId);
    if (error) return setErrorMsg('ផ្ទេរ Lead មិនបានទេ៖ ' + error.message);
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, user_id: newUserId } : l)));
    notify('បានផ្ទេរ (Assign) Lead ជោគជ័យ');
  };

  const handleStatusChange = async (leadId: string, newStatus: LeadStatus) => {
    setErrorMsg('');
    const { error } = await supabase.from('leads').update({ status: newStatus }).eq('id', leadId);
    if (error) return setErrorMsg('កែស្ថានភាពមិនបានទេ៖ ' + error.message);
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l)));
    notify('បានផ្លាស់ប្តូរស្ថានភាព');
  };

  const handleDeleteLead = async (lead: Lead) => {
    if (!window.confirm('តើអ្នកពិតជាចង់លុប "' + lead.name + '" មែនទេ?')) return;
    setErrorMsg('');
    const { error } = await supabase.from('leads').delete().eq('id', lead.id);
    if (error) return setErrorMsg('លុបមិនបានទេ៖ ' + error.message);
    setLeads((prev) => prev.filter((l) => l.id !== lead.id));
    notify('បានលុបទិន្នន័យរួចរាល់');
  };

  const handleCopyPhone = (phoneNum: string) => {
    navigator.clipboard.writeText(phoneNum);
    notify('បានចម្លងលេខ ' + phoneNum);
  };

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>();
    profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [profiles]);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.project.toLowerCase().includes(q) ||
        (lead.notes || '').toLowerCase().includes(q);
      const matchOwner = filterOwner === 'all' || lead.user_id === filterOwner;
      if (filterStatus === 'today') {
        return (
          matchSearch &&
          matchOwner &&
          Boolean(today) &&
          lead.next_follow_up === today &&
          lead.status !== 'closed' &&
          lead.status !== 'lost'
        );
      }
      return matchSearch && matchOwner && (filterStatus === 'all' || lead.status === filterStatus);
    });
  }, [leads, search, filterStatus, filterOwner, today]);

  const handleExportCsv = () => {
    const nl = String.fromCharCode(10);
    const headers = ['Name', 'Phone', 'Source', 'Project', 'Status', 'Next Follow-up', 'Assigned To', 'Notes'];
    const esc = (v: string | null | undefined) => '"' + String(v ?? '').split('"').join('""') + '"';
    const rows = filteredLeads.map((l) => {
      const owner = profileMap.get(l.user_id);
      return [
        esc(l.name),
        esc(l.phone),
        esc(l.source),
        esc(l.project),
        esc(STATUS_META[l.status]?.label || l.status),
        esc(l.next_follow_up || ''),
        esc(owner?.full_name || owner?.email || ''),
        esc(l.notes || ''),
      ].join(',');
    });
    const csv = String.fromCharCode(0xfeff) + [headers.map(esc).join(','), ...rows].join(nl);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'condo-leads-' + (today || 'export') + '.csv';
    link.click();
    URL.revokeObjectURL(url);
    notify('បានទាញយក CSV (' + filteredLeads.length + ' ជួរ)');
  };

  const teamStats = useMemo(() => {
    return profiles.map((p) => {
      const userLeads = leads.filter((l) => l.user_id === p.id);
      const total = userLeads.length;
      const viewing = userLeads.filter((l) => l.status === 'viewing').length;
      const closed = userLeads.filter((l) => l.status === 'closed').length;
      const winRate = total > 0 ? Math.round((closed / total) * 100) : 0;
      return { ...p, total, viewing, closed, winRate };
    });
  }, [profiles, leads]);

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
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        កំពុងផ្ទុកទិន្នន័យ Admin Dashboard...
      </div>
    );
  }

  const todayCount = leads.filter(
    (l) => Boolean(today) && l.next_follow_up === today && l.status !== 'closed' && l.status !== 'lost'
  ).length;

  const stats: { label: string; value: number; color: string; filter: 'all' | 'today' | LeadStatus }[] = [
    { label: 'Leads សរុប (ក្រុម)', value: leads.length, color: '#0f172a', filter: 'all' },
    { label: 'ណាត់ថ្ងៃនេះ', value: todayCount, color: '#d97706', filter: 'today' },
    { label: 'Lead ថ្មី', value: leads.filter((l) => l.status === 'new').length, color: '#2563eb', filter: 'new' },
    { label: 'ណាត់មើលបន្ទប់', value: leads.filter((l) => l.status === 'viewing').length, color: '#7c3aed', filter: 'viewing' },
    { label: 'បិទការលក់បាន', value: leads.filter((l) => l.status === 'closed').length, color: '#059669', filter: 'closed' },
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
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0, zIndex: 10 }}>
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
            <button
              type="button"
              onClick={handleExportCsv}
              style={{
                background: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
                borderRadius: 10,
                padding: '10px 14px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Export CSV
            </button>
            <Link
              href="/sales"
              style={{
                background: '#2563eb',
                color: '#fff',
                borderRadius: 10,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Sales Workspace
            </Link>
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

      <main style={{ maxWidth: 1180, margin: '0 auto', padding: 24 }}>
        {toastMsg && (
          <div style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', borderRadius: 12, padding: '10px 16px', marginBottom: 16, fontSize: 14 }}>
            {toastMsg}
          </div>
        )}
        {errorMsg && (
          <div style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: 12, padding: '12px 16px', marginBottom: 16, fontSize: 14 }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 20 }}>
          {stats.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setFilterStatus(s.filter)}
              style={{
                textAlign: 'left',
                background: '#fff',
                border: filterStatus === s.filter ? '2px solid ' + s.color : '1px solid #e2e8f0',
                borderRadius: 14,
                padding: 16,
                cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: 13, color: '#64748b' }}>{s.label}</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: s.color, marginTop: 6 }}>{s.value}</div>
            </button>
          ))}
        </div>

        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>សង្ខេបសមិទ្ធផលក្រុមលក់</h2>
            {filterOwner !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterOwner('all')}
                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 8, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
              >
                បង្ហាញទាំងអស់
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            {teamStats.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setFilterOwner(filterOwner === m.id ? 'all' : m.id)}
                style={{
                  textAlign: 'left',
                  background: filterOwner === m.id ? '#eff6ff' : '#f8fafc',
                  border: filterOwner === m.id ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14,
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 14, color: '#0f172a' }}>{m.full_name || m.email}</div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{m.role.toUpperCase()}</div>
                <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 12 }}>
                  <span>សរុប: <strong>{m.total}</strong></span>
                  <span style={{ color: '#6d28d9' }}>មើល: <strong>{m.viewing}</strong></span>
                  <span style={{ color: '#047857' }}>បិទ: <strong>{m.closed}</strong></span>
                </div>
                <div style={{ marginTop: 8, height: 6, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: m.winRate + '%', height: '100%', background: '#059669' }} />
                </div>
              </button>
            ))}
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden' }}>
          <div style={{ padding: 16, borderBottom: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ស្វែងរក..." style={{ ...inputStyle, maxWidth: 320 }} />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select value={filterOwner} onChange={(e) => setFilterOwner(e.target.value)} style={{ ...inputStyle, width: 200 }}>
                <option value="all">បុគ្គលិកទាំងអស់</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name || p.email}</option>
                ))}
              </select>
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as 'all' | 'today' | LeadStatus)} style={{ ...inputStyle, width: 180 }}>
                <option value="all">ស្ថានភាពទាំងអស់</option>
                <option value="today">ណាត់ថ្ងៃនេះ</option>
                <option value="new">Lead ថ្មី</option>
                <option value="contacted">បានទាក់ទង</option>
                <option value="viewing">ណាត់មើលបន្ទប់</option>
                <option value="closed">បិទការលក់បាន</option>
                <option value="lost">បាត់បង់</option>
              </select>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px' }}>អតិថិជន</th>
                  <th style={{ padding: '12px 16px' }}>គម្រោង</th>
                  <th style={{ padding: '12px 16px' }}>ស្ថានភាព</th>
                  <th style={{ padding: '12px 16px' }}>Follow-up</th>
                  <th style={{ padding: '12px 16px' }}>Assign</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>លុប</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
                      មិនមានទិន្នន័យ Leads ទេ
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => {
                    const meta = STATUS_META[lead.status] || STATUS_META.new;
                    const isOverdue = Boolean(today) && lead.next_follow_up && lead.next_follow_up < today && lead.status !== 'closed' && lead.status !== 'lost';
                    const isToday = Boolean(today) && lead.next_follow_up === today;
                    return (
                      <tr key={lead.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: 600 }}>{lead.name}</div>
                          <div style={{ display: 'flex', gap: 8, fontSize: 12, color: '#64748b', marginTop: 4 }}>
                            <a href={'tel:' + lead.phone.replace(/\s+/g, '')} style={{ color: '#2563eb', textDecoration: 'none' }}>{lead.phone}</a>
                            <button type="button" onClick={() => handleCopyPhone(lead.phone)} style={{ background: '#f1f5f9', border: 'none', borderRadius: 6, padding: '2px 6px', fontSize: 11, cursor: 'pointer' }}>Copy</button>
                          </div>
                        </td>
                        <td style={{ padding: '14px 16px' }}>{lead.project}</td>
                        <td style={{ padding: '14px 16px' }}>
                          <select
                            value={lead.status}
                            onChange={(e) => handleStatusChange(lead.id, e.target.value as LeadStatus)}
                            style={{ background: meta.bg, color: meta.color, border: '1px solid ' + meta.border, borderRadius: 999, padding: '5px 10px', fontSize: 12, fontWeight: 600 }}
                          >
                            <option value="new">Lead ថ្មី</option>
                            <option value="contacted">បានទាក់ទង</option>
                            <option value="viewing">ណាត់មើលបន្ទប់</option>
                            <option value="closed">បិទការលក់បាន</option>
                            <option value="lost">បាត់បង់</option>
                          </select>
                        </td>
                        <td style={{ padding: '14px 16px', fontSize: 13, color: isOverdue ? '#b91c1c' : isToday ? '#b45309' : '#334155' }}>
                          {lead.next_follow_up || '-'}
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <select
                            value={lead.user_id || ''}
                            onChange={(e) => handleAssignLead(lead.id, e.target.value)}
                            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, maxWidth: 200 }}
                          >
                            {profiles.map((p) => (
                              <option key={p.id} value={p.id}>{p.full_name || p.email}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead)}
                            style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 8, padding: '6px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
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