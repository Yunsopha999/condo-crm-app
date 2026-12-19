'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type UnitStatus = 'available' | 'reserved' | 'sold';

interface Unit {
  id: string;
  unit_no: string;
  project: string;
  unit_type: string;
  floor: string;
  size_sqm: number;
  price: number;
  status: UnitStatus;
  brochure_url: string;
  notes: string;
  created_at: string;
}

const STATUS_META: Record<
  UnitStatus,
  { label: string; bg: string; color: string; border: string }
> = {
  available: { label: 'ទំនេរ', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  reserved: { label: 'កក់រួច', bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
  sold: { label: 'លក់ហើយ', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

export default function UnitsInventoryPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [units, setUnits] = useState<Unit[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | UnitStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [unitNo, setUnitNo] = useState('');
  const [project, setProject] = useState('L Tower 3');
  const [unitType, setUnitType] = useState('1BR');
  const [floor, setFloor] = useState('');
  const [sizeSqm, setSizeSqm] = useState('');
  const [price, setPrice] = useState('');
  const [status, setStatus] = useState<UnitStatus>('available');
  const [brochureUrl, setBrochureUrl] = useState('');
  const [notes, setNotes] = useState('');

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  useEffect(() => {
    const init = async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.replace('/login');
        return;
      }
      setUserEmail(userData.user.email || '');

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .single();
      setIsAdmin(profile?.role === 'admin');

      const { data, error } = await supabase
        .from('units')
        .select('*')
        .order('project', { ascending: true })
        .order('unit_no', { ascending: true });

      if (error) {
        setErrorMsg('មិនអាចទាញបញ្ជីបន្ទប់បានទេ៖ ' + error.message);
      } else {
        setUnits((data as Unit[]) || []);
      }

      setLoading(false);
    };
    init();
  }, [router]);

  const resetForm = () => {
    setEditingId(null);
    setUnitNo('');
    setProject('L Tower 3');
    setUnitType('1BR');
    setFloor('');
    setSizeSqm('');
    setPrice('');
    setStatus('available');
    setBrochureUrl('');
    setNotes('');
  };

  const openEditForm = (u: Unit) => {
    setEditingId(u.id);
    setUnitNo(u.unit_no);
    setProject(u.project);
    setUnitType(u.unit_type);
    setFloor(u.floor || '');
    setSizeSqm(String(u.size_sqm || ''));
    setPrice(String(u.price || ''));
    setStatus(u.status);
    setBrochureUrl(u.brochure_url || '');
    setNotes(u.notes || '');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitNo.trim()) return;
    setSaving(true);
    setErrorMsg('');

    const payload = {
      unit_no: unitNo.trim(),
      project: project.trim() || 'L Tower 3',
      unit_type: unitType,
      floor: floor.trim(),
      size_sqm: Number(sizeSqm) || 0,
      price: Number(price) || 0,
      status,
      brochure_url: brochureUrl.trim(),
      notes: notes.trim(),
    };

    if (editingId) {
      const { data, error } = await supabase
        .from('units')
        .update(payload)
        .eq('id', editingId)
        .select()
        .single();
      setSaving(false);
      if (error) {
        setErrorMsg('កែប្រែមិនបានទេ៖ ' + error.message);
        return;
      }
      setUnits((prev) => prev.map((u) => (u.id === editingId ? (data as Unit) : u)));
      notify('បានកែប្រែព័ត៌មានបន្ទប់ជោគជ័យ');
    } else {
      const { data, error } = await supabase.from('units').insert([payload]).select().single();
      setSaving(false);
      if (error) {
        setErrorMsg('បន្ថែមបន្ទប់មិនបានទេ៖ ' + error.message);
        return;
      }
      setUnits((prev) => [data as Unit, ...prev]);
      notify('បានបន្ថែមបន្ទប់ថ្មីជោគជ័យ');
    }

    resetForm();
    setShowForm(false);
  };

  const handleStatusChange = async (id: string, newStatus: UnitStatus) => {
    setErrorMsg('');
    const { error } = await supabase.from('units').update({ status: newStatus }).eq('id', id);
    if (error) {
      setErrorMsg('កែស្ថានភាពមិនបានទេ៖ ' + error.message);
      return;
    }
    setUnits((prev) => prev.map((u) => (u.id === id ? { ...u, status: newStatus } : u)));
    notify('បានផ្លាស់ប្តូរស្ថានភាពបន្ទប់');
  };

  const handleDelete = async (u: Unit) => {
    if (!window.confirm('តើអ្នកពិតជាចង់លុបបន្ទប់ "' + u.unit_no + '" មែនទេ?')) return;
    setErrorMsg('');
    const { error } = await supabase.from('units').delete().eq('id', u.id);
    if (error) {
      setErrorMsg('លុបមិនបានទេ៖ ' + error.message);
      return;
    }
    setUnits((prev) => prev.filter((x) => x.id !== u.id));
    notify('បានលុបបន្ទប់រួចរាល់');
  };

  const handleCopyInfo = (u: Unit) => {
    const nl = String.fromCharCode(10);
    const lines = [
      u.project + ' - Unit ' + u.unit_no,
      'Type: ' + u.unit_type + (u.floor ? ' | Floor ' + u.floor : ''),
      'Size: ' + u.size_sqm + ' m2',
      'Price: $' + Number(u.price).toLocaleString(),
      'Status: ' + (STATUS_META[u.status]?.label || u.status),
    ];
    if (u.brochure_url) lines.push('Brochure: ' + u.brochure_url);
    navigator.clipboard.writeText(lines.join(nl));
    notify('បាន Copy ព័ត៌មាន ' + u.unit_no);
  };

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        u.unit_no.toLowerCase().includes(q) ||
        u.project.toLowerCase().includes(q) ||
        u.unit_type.toLowerCase().includes(q) ||
        (u.notes || '').toLowerCase().includes(q);
      return matchSearch && (filterStatus === 'all' || u.status === filterStatus);
    });
  }, [units, search, filterStatus]);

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
        កំពុងផ្ទុកបញ្ជីបន្ទប់...
      </div>
    );
  }

  const stats: { label: string; value: number; color: string; filter: 'all' | UnitStatus }[] = [
    { label: 'បន្ទប់សរុប', value: units.length, color: '#0f172a', filter: 'all' },
    { label: 'ទំនេរ', value: units.filter((u) => u.status === 'available').length, color: '#059669', filter: 'available' },
    { label: 'កក់រួច', value: units.filter((u) => u.status === 'reserved').length, color: '#d97706', filter: 'reserved' },
    { label: 'លក់ហើយ', value: units.filter((u) => u.status === 'sold').length, color: '#475569', filter: 'sold' },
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
          background: '#ffffff',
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
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em' }}>
              Units Inventory
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
              គណនី៖ {userEmail}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <Link
              href="/sales"
              style={{
                background: '#fff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: 10,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 500,
                textDecoration: 'none',
              }}
            >
              Sales Workspace
            </Link>
            {isAdmin && (
              <>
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
                <button
                  type="button"
                  onClick={() => {
                    if (showForm) {
                      resetForm();
                      setShowForm(false);
                    } else {
                      resetForm();
                      setShowForm(true);
                    }
                  }}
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
                  {showForm ? 'បិទ Form' : '+ បន្ថែមបន្ទប់ថ្មី'}
                </button>
              </>
            )}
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
                boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div style={{ fontSize: 13, color: '#64748b' }}>{s.label}</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: s.color, marginTop: 6 }}>
                {s.value}
              </div>
            </button>
          ))}
        </div>

        {isAdmin && showForm && (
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
              {editingId ? 'កែប្រែព័ត៌មានបន្ទប់' : 'បន្ថែមបន្ទប់ថ្មី'}
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 14,
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  លេខបន្ទប់ *
                </label>
                <input required value={unitNo} onChange={(e) => setUnitNo(e.target.value)} placeholder="A-1205" style={inputStyle} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  គម្រោង
                </label>
                <input value={project} onChange={(e) => setProject(e.target.value)} placeholder="L Tower 3" style={inputStyle} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ប្រភេទ
                </label>
                <select value={unitType} onChange={(e) => setUnitType(e.target.value)} style={inputStyle}>
                  <option>Studio</option>
                  <option>1BR</option>
                  <option>2BR</option>
                  <option>3BR</option>
                  <option>Penthouse</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ជាន់
                </label>
                <input value={floor} onChange={(e) => setFloor(e.target.value)} placeholder="12" style={inputStyle} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ទំហំ (m2)
                </label>
                <input type="number" step="0.01" value={sizeSqm} onChange={(e) => setSizeSqm(e.target.value)} placeholder="45" style={inputStyle} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  តម្លៃ ($)
                </label>
                <input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="55000" style={inputStyle} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  ស្ថានភាព
                </label>
                <select value={status} onChange={(e) => setStatus(e.target.value as UnitStatus)} style={inputStyle}>
                  <option value="available">ទំនេរ</option>
                  <option value="reserved">កក់រួច</option>
                  <option value="sold">លក់ហើយ</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Link Brochure
                </label>
                <input value={brochureUrl} onChange={(e) => setBrochureUrl(e.target.value)} placeholder="https://..." style={inputStyle} />
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                កំណត់ចំណាំ
              </label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="View ទីក្រុង..." style={inputStyle} />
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
                {saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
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
              placeholder="ស្វែងរកលេខបន្ទប់ គម្រោង ប្រភេទ..."
              style={{ ...inputStyle, maxWidth: 360 }}
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | UnitStatus)}
              style={{ ...inputStyle, maxWidth: 210 }}
            >
              <option value="all">ស្ថានភាពទាំងអស់</option>
              <option value="available">ទំនេរ</option>
              <option value="reserved">កក់រួច</option>
              <option value="sold">លក់ហើយ</option>
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left' }}>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>បន្ទប់ / គម្រោង</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>ប្រភេទ / ជាន់</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>ទំហំ</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>តម្លៃ</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600 }}>ស្ថានភាព</th>
                  <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>សកម្មភាព</th>
                </tr>
              </thead>
              <tbody>
                {filteredUnits.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: '#64748b' }}>
                      មិនមានបន្ទប់តាមលក្ខខណ្ឌនេះទេ
                    </td>
                  </tr>
                ) : (
                  filteredUnits.map((u) => {
                    const meta = STATUS_META[u.status] || STATUS_META.available;
                    return (
                      <tr key={u.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{u.unit_no}</div>
                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{u.project}</div>
                        </td>
                        <td style={{ padding: '14px 16px', color: '#334155' }}>
                          {u.unit_type}
                          {u.floor ? ' • ជាន់ ' + u.floor : ''}
                        </td>
                        <td style={{ padding: '14px 16px', color: '#334155' }}>{u.size_sqm} m2</td>
                        <td style={{ padding: '14px 16px', fontWeight: 600, color: '#0f172a' }}>
                          ${Number(u.price).toLocaleString()}
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          {isAdmin ? (
                            <select
                              value={u.status}
                              onChange={(e) => handleStatusChange(u.id, e.target.value as UnitStatus)}
                              style={{
                                background: meta.bg,
                                color: meta.color,
                                border: '1px solid ' + meta.border,
                                borderRadius: 999,
                                padding: '5px 10px',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <option value="available">ទំនេរ</option>
                              <option value="reserved">កក់រួច</option>
                              <option value="sold">លក់ហើយ</option>
                            </select>
                          ) : (
                            <span
                              style={{
                                background: meta.bg,
                                color: meta.color,
                                border: '1px solid ' + meta.border,
                                borderRadius: 999,
                                padding: '4px 10px',
                                fontSize: 12,
                                fontWeight: 600,
                              }}
                            >
                              {meta.label}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => handleCopyInfo(u)}
                            style={{
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              border: '1px solid #bfdbfe',
                              borderRadius: 8,
                              padding: '6px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                              marginRight: 6,
                            }}
                          >
                            Copy
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(u)}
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
                                onClick={() => handleDelete(u)}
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
                            </>
                          )}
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