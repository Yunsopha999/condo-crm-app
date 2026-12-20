'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { CreateSalesForm } from '../../components/CreateSalesForm';

interface Profile {
  id: string;
  full_name?: string | null;
  email?: string | null;
  role?: string | null;
  created_at?: string;
}

interface Lead {
  id: string;
  name?: string | null;
  phone?: string | null;
  project?: string | null;
  status?: string | null;
  notes?: string | null;
  assigned_to?: string | null;
  created_at?: string;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'ទាំងអស់' },
  { value: 'new', label: 'ថ្មី (New)' },
  { value: 'contacted', label: 'កំពុងទំនាក់ទំនង' },
  { value: 'viewing', label: 'ណាត់មើលបន្ទប់' },
  { value: 'closed', label: 'បិទការលក់ (Closed)' },
];

export default function AdminDashboardPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [salesTeam, setSalesTeam] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [salesFilter, setSalesFilter] = useState('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setErrorMsg(null);
    const errors: string[] = [];

    try {
      // ១. ទាញយកបញ្ជី Sales / Profiles ទាំងអស់ (មិនប្រើ order created_at ដើម្បីកុំឱ្យ error)
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*');

      if (profilesError) {
        const msg = profilesError.message || JSON.stringify(profilesError);
        console.warn('Profiles fetch warning:', msg);
        errors.push(`Profiles: ${msg}`);
      } else {
        setSalesTeam(profilesData || []);
      }

      // ២. ទាញយក Leads ទាំងអស់
      const { data: leadsData, error: leadsError } = await supabase
        .from('leads')
        .select('*');

      if (leadsError) {
        const msg = leadsError.message || JSON.stringify(leadsError);
        console.warn('Leads fetch warning:', msg);
        errors.push(`Leads: ${msg}`);
      } else {
        setLeads(leadsData || []);
      }

      if (errors.length > 0) {
        setErrorMsg(errors.join(' | '));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាបច្ចេកទេសក្នុងការទាញទិន្នន័យ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // បែងចែក ឬផ្ទេរ Lead ឱ្យ Sales
  const handleAssignLead = async (leadId: string, newSalesId: string) => {
    const assignedValue = newSalesId === '' ? null : newSalesId;
    const { error } = await supabase
      .from('leads')
      .update({ assigned_to: assignedValue })
      .eq('id', leadId);

    if (error) {
      alert(`បរាជ័យក្នុងការបែងចែក Lead: ${error.message}`);
      return;
    }

    setLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId ? { ...lead, assigned_to: assignedValue } : lead
      )
    );
  };

  // ប្ដូរ Status របស់ Lead
  const handleStatusChange = async (leadId: string, newStatus: string) => {
    const { error } = await supabase
      .from('leads')
      .update({ status: newStatus })
      .eq('id', leadId);

    if (error) {
      alert(`បរាជ័យក្នុងការកែប្រែស្ថានភាព: ${error.message}`);
      return;
    }

    setLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId ? { ...lead, status: newStatus } : lead
      )
    );
  };

  // លុប Lead
  const handleDeleteLead = async (leadId: string) => {
    if (!confirm('តើបងពិតជាចង់លុបអតិថិជននេះមែនទេ?')) return;

    const { error } = await supabase.from('leads').delete().eq('id', leadId);
    if (error) {
      alert(`មិនអាចលុបបានទេ: ${error.message}`);
      return;
    }
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
  };

  // ច្រោះ (Filter) Leads
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        (lead.name || '').toLowerCase().includes(q) ||
        (lead.phone || '').toLowerCase().includes(q) ||
        (lead.project || '').toLowerCase().includes(q) ||
        (lead.notes || '').toLowerCase().includes(q);

      const matchStatus =
        statusFilter === 'all' ||
        (lead.status || 'new').toLowerCase() === statusFilter;

      const matchSales =
        salesFilter === 'all' ||
        (salesFilter === 'unassigned' && !lead.assigned_to) ||
        lead.assigned_to === salesFilter;

      return matchSearch && matchStatus && matchSales;
    });
  }, [leads, searchQuery, statusFilter, salesFilter]);

  // Export CSV
  const handleExportCSV = () => {
    const headers = [
      'ឈ្មោះ',
      'លេខទូរស័ព្ទ',
      'គម្រោង',
      'ស្ថានភាព',
      'អ្នកទទួលបន្ទុក',
      'កំណត់ចំណាំ',
    ];
    const rows = filteredLeads.map((lead) => {
      const owner = salesTeam.find((s) => s.id === lead.assigned_to);
      return [
        `"${(lead.name || '').replace(/"/g, '""')}"`,
        `"${(lead.phone || '').replace(/"/g, '""')}"`,
        `"${(lead.project || '').replace(/"/g, '""')}"`,
        `"${lead.status || 'new'}"`,
        `"${owner?.full_name || owner?.email || 'មិនទាន់ចែក'}"`,
        `"${(lead.notes || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `ltower-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  // គណនាស្ថិតិ
  const unassignedCount = leads.filter((l) => !l.assigned_to).length;
  const closedCount = leads.filter((l) => l.status === 'closed').length;

  return (
    <div className="min-h-screen bg-[#f8f9fb] p-4 md:p-8 text-slate-800">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
            <p className="text-sm text-slate-500">
              គ្រប់គ្រង Leads ទាំងអស់ និងក្រុម Sales របស់ L Tower CRM
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={fetchData}
              className="px-4 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
            >
              ↻ ផ្ទុកឡើងវិញ
            </button>
            <button
              onClick={handleExportCSV}
              className="px-4 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
            >
              ↓ Export CSV
            </button>
            <button
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="px-4 py-2 text-sm font-medium bg-[#b59472] text-white rounded-lg hover:opacity-90 transition shadow-sm"
            >
              {showCreateForm ? 'បិទទម្រង់បង្កើត Sales' : '+ បង្កើតគណនី Sales ថ្មី'}
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
            <strong>⚠️ ព័ត៌មានបច្ចេកទេសពី Supabase៖</strong> {errorMsg}
          </div>
        )}

        {/* Create Sales Form Panel */}
        {showCreateForm && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-lg font-semibold mb-4">បង្កើតគណនី Sales ថ្មី</h2>
            <CreateSalesForm />
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">Leads សរុប</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">{leads.length}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-sm">
            <p className="text-xs text-amber-600 font-medium">
              មិនទាន់បែងចែក (Unassigned)
            </p>
            <p className="text-3xl font-bold text-amber-600 mt-1">
              {unassignedCount}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <p className="text-xs text-slate-500 font-medium">សមាជិកក្រុម Sales</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">
              {salesTeam.length}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm">
            <p className="text-xs text-emerald-600 font-medium">
              បិទការលក់បាន (Closed)
            </p>
            <p className="text-3xl font-bold text-emerald-600 mt-1">
              {closedCount}
            </p>
          </div>
        </div>

        {/* Sales Team Visibility Section */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-slate-900">
              បញ្ជីគណនីក្រុម Sales ({salesTeam.length})
            </h2>
          </div>
          {salesTeam.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
              មិនទាន់មានទិន្នន័យក្នុងតារាង <code>profiles</code> ទេ។
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {salesTeam.map((member) => {
                const count = leads.filter(
                  (l) => l.assigned_to === member.id
                ).length;
                return (
                  <div
                    key={member.id}
                    className="p-4 rounded-xl border border-slate-100 bg-slate-50/80 flex items-center justify-between hover:border-[#b59472]/50 transition"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">
                        {member.full_name || 'គ្មានឈ្មោះ'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {member.email || member.id}
                      </p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-medium rounded-full bg-slate-200 text-slate-700 uppercase">
                        {member.role || 'sales'}
                      </span>
                    </div>
                    <div className="text-right pl-2">
                      <p className="text-xl font-bold text-slate-900">{count}</p>
                      <p className="text-[10px] text-slate-500">Leads</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Leads Management Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row gap-3">
            <input
              type="text"
              placeholder="ស្វែងរកឈ្មោះ លេខទូរស័ព្ទ គម្រោង..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <select
              value={salesFilter}
              onChange={(e) => setSalesFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">Sales ទាំងអស់</option>
              <option value="unassigned">មិនទាន់បែងចែក</option>
              {salesTeam.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name || s.email}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">អតិថិជន</th>
                  <th className="px-4 py-3 font-medium">លេខទូរស័ព្ទ</th>
                  <th className="px-4 py-3 font-medium">គម្រោង</th>
                  <th className="px-4 py-3 font-medium">ស្ថានភាព</th>
                  <th className="px-4 py-3 font-medium">បែងចែកឱ្យ Sales</th>
                  <th className="px-4 py-3 font-medium text-right">សកម្មភាព</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      កំពុងទាញទិន្នន័យ...
                    </td>
                  </tr>
                ) : filteredLeads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      មិនមានទិន្នន័យអតិថិជនទេ។
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {lead.name || '-'}
                      </td>
                      <td className="px-4 py-3">{lead.phone || '-'}</td>
                      <td className="px-4 py-3">{lead.project || '-'}</td>
                      <td className="px-4 py-3">
                        <select
                          value={lead.status || 'new'}
                          onChange={(e) =>
                            handleStatusChange(lead.id, e.target.value)
                          }
                          className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                        >
                          {STATUS_OPTIONS.filter((o) => o.value !== 'all').map(
                            (opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={lead.assigned_to || ''}
                          onChange={(e) =>
                            handleAssignLead(lead.id, e.target.value)
                          }
                          className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                        >
                          <option value="">-- មិនទាន់ចែក --</option>
                          {salesTeam.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.full_name || s.email}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleDeleteLead(lead.id)}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          លុប
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}