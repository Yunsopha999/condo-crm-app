'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../../lib/supabase';

interface Unit {
  id: string;
  unit_no?: string | null;
  unit_code: string;
  project?: string | null;
  floor?: string | number | null;
  unit_type?: string | null;
  size_sqm?: number | null;
  direction?: string | null;
  sale_price?: number | null;
  rent_price?: number | null;
  status?: string | null; // available | booked | sold | rented
  image_url?: string | null;
  notes?: string | null;
  held_by_lead_id?: string | null;
  held_by_lead_name?: string | null;
  created_at?: string;
}

interface LeadLite {
  id: string;
  name?: string | null;
  phone?: string | null;
  project?: string | null;
}

const PROJECT_INFO = [
  { name: 'L Tower 1', prefix: 'L1-', location: 'បឹងទំពុន ២ (ផ្លូវ 69BT)' },
  { name: 'L Tower 2', prefix: 'L2-', location: 'ទួលទំពូង ២ (ផ្លូវ 454)' },
  { name: 'L Tower 3', prefix: 'L3-', location: 'មហាវិថីព្រះមុនីវង្ស' },
];
const PROJECT_OPTIONS = PROJECT_INFO.map((p) => p.name);
const TYPE_OPTIONS = [
  'Studio',
  '1 Bedroom',
  '2 Bedrooms',
  '3 Bedrooms',
  'Loft Studio',
  'Loft 1 Bedroom',
  'Loft 2 Bedrooms',
  'Penthouse',
];
const STATUS_OPTIONS = [
  { value: 'available', label: 'នៅទំនេរ (Available)' },
  { value: 'booked', label: 'កក់រួច (Booked)' },
  { value: 'sold', label: 'លក់រួច (Sold)' },
  { value: 'rented', label: 'ជួលរួច (Rented)' },
];

const getInitials = (name?: string | null, email?: string | null) => {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
};

const formatMoney = (val?: number | null) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '-';
  return `$${Math.round(Number(val)).toLocaleString()}`;
};

const statusBadgeClass = (status?: string | null) => {
  switch ((status || 'available').toLowerCase()) {
    case 'available':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'booked':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'sold':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'rented':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
};

const statusLabel = (status?: string | null) => {
  const s = (status || 'available').toLowerCase();
  return STATUS_OPTIONS.find((o) => o.value === s)?.label || 'នៅទំនេរ (Available)';
};

const deduplicateById = <T extends { id?: string | null }>(rows: T[]): T[] => {
  const map = new Map<string, T>();
  rows.forEach((row, idx) => {
    const key = row.id || `row-${idx}`;
    if (!map.has(key)) map.set(key, row);
  });
  return Array.from(map.values());
};

export default function UnitsInventoryPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Mobile Hamburger Menu State
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // User state
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState('sales');

  // Data state
  const [units, setUnits] = useState<Unit[]>([]);
  const [leads, setLeads] = useState<LeadLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [maxPrice, setMaxPrice] = useState('');

  // Add / Edit Modal (Admin only)
  const [showModal, setShowModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formProject, setFormProject] = useState('L Tower 1');
  const [formFloor, setFormFloor] = useState('');
  const [formType, setFormType] = useState('1 Bedroom');
  const [formSize, setFormSize] = useState('');
  const [formDirection, setFormDirection] = useState('');
  const [formSalePrice, setFormSalePrice] = useState('');
  const [formRentPrice, setFormRentPrice] = useState('');
  const [formStatus, setFormStatus] = useState('available');
  const [formImage, setFormImage] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // CSV Import state
  const [importing, setImporting] = useState(false);

  // Hold / Reserve Unit Modal
  const [holdUnit, setHoldUnit] = useState<Unit | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [holdingSaving, setHoldingSaving] = useState(false);

  // Payment Calculator Modal
  const [calcUnit, setCalcUnit] = useState<Unit | null>(null);
  const [calcPrice, setCalcPrice] = useState(0);
  const [downPercent, setDownPercent] = useState(20);
  const [annualRate, setAnnualRate] = useState(8);
  const [years, setYears] = useState(15);

  // Floor Plan / Image Preview Modal
  const [previewUnit, setPreviewUnit] = useState<Unit | null>(null);

  const isAdmin = userRole === 'admin';

  const flashNotice = (msg: string) => {
    setNoticeMsg(msg);
    setTimeout(() => setNoticeMsg(null), 4000);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setPreviewUnit(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

      setUserEmail(user.email || '');

      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();

      const role = (profile?.role || user.user_metadata?.role || 'sales').toLowerCase();
      setUserName(
        profile?.full_name ||
          user.user_metadata?.full_name ||
          user.email?.split('@')[0] ||
          'User'
      );
      setUserRole(role);

      const { data: unitsData, error: unitsError } = await supabase
        .from('units')
        .select('*')
        .order('unit_code', { ascending: true });

      if (unitsError) {
        setErrorMsg(unitsError.message);
      } else {
        setUnits(deduplicateById(unitsData || []));
      }

      let leadsQuery = supabase
        .from('leads')
        .select('id, name, phone, project')
        .order('created_at', { ascending: false })
        .limit(200);

      if (role !== 'admin') {
        leadsQuery = leadsQuery.eq('assigned_to', user.id);
      }

      const { data: leadsData } = await leadsQuery;
      setLeads(deduplicateById(leadsData || []));
    } catch (err: any) {
      setErrorMsg(err?.message || 'មានបញ្ហាក្នុងការទាញទិន្នន័យ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredUnits = useMemo(() => {
    return deduplicateById(units).filter((u) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        (u.unit_code || '').toLowerCase().includes(q) ||
        String(u.floor || '').toLowerCase().includes(q) ||
        (u.project || '').toLowerCase().includes(q) ||
        (u.held_by_lead_name || '').toLowerCase().includes(q);
      const matchProject = projectFilter === 'all' || u.project === projectFilter;
      const matchType = typeFilter === 'all' || u.unit_type === typeFilter;
      const matchStatus =
        statusFilter === 'all' || (u.status || 'available').toLowerCase() === statusFilter;
      const matchPrice =
        !maxPrice ||
        (u.sale_price !== null &&
          u.sale_price !== undefined &&
          Number(u.sale_price) <= Number(maxPrice));

      return matchSearch && matchProject && matchType && matchStatus && matchPrice;
    });
  }, [units, searchQuery, projectFilter, typeFilter, statusFilter, maxPrice]);

  const projectStats = useMemo(() => {
    return PROJECT_INFO.map((p) => {
      const projUnits = units.filter((u) => u.project === p.name);
      const available = projUnits.filter(
        (u) => (u.status || 'available').toLowerCase() === 'available'
      ).length;
      return { ...p, total: projUnits.length, available };
    });
  }, [units]);

  const counts = useMemo(() => {
    const scope =
      projectFilter === 'all' ? units : units.filter((u) => u.project === projectFilter);
    return {
      total: scope.length,
      available: scope.filter((u) => (u.status || 'available').toLowerCase() === 'available').length,
      booked: scope.filter((u) => (u.status || '').toLowerCase() === 'booked').length,
      soldOrRented: scope.filter((u) =>
        ['sold', 'rented'].includes((u.status || '').toLowerCase())
      ).length,
    };
  }, [units, projectFilter]);

  const handleExportCSV = () => {
    const headers = [
      'unit_code',
      'project',
      'floor',
      'unit_type',
      'size_sqm',
      'direction',
      'sale_price',
      'rent_price',
      'status',
      'image_url',
      'notes',
    ];
    const escapeCell = (val: any) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const rows = filteredUnits.map((u) =>
      headers.map((h) => escapeCell((u as any)[h])).join(',')
    );
    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ltower-units-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(`✅ បាន Export ${filteredUnits.length.toLocaleString()} យូនីតចេញជា CSV រួចរាល់!`);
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

      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const rowsToInsert = lines
        .slice(1)
        .map((line) => {
          const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
          const obj: Record<string, any> = {};
          headers.forEach((h, i) => {
            obj[h] = cols[i] ?? '';
          });
          const code = obj.unit_code || obj.unit_no || '';
          const rawStatus = (obj.status || 'available').toLowerCase();
          const safeStatus = ['available', 'booked', 'sold', 'rented'].includes(rawStatus)
            ? rawStatus
            : 'available';

          return {
            unit_no: code || null,
            unit_code: code,
            project: obj.project || 'L Tower 1',
            floor: obj.floor || null,
            unit_type: obj.unit_type || '1 Bedroom',
            size_sqm: obj.size_sqm ? Number(obj.size_sqm) : null,
            direction: obj.direction || null,
            sale_price: obj.sale_price ? Number(obj.sale_price) : null,
            rent_price: obj.rent_price ? Number(obj.rent_price) : null,
            status: safeStatus,
            image_url: obj.image_url || null,
            notes: obj.notes || null,
          };
        })
        .filter((r) => r.unit_code);

      if (rowsToInsert.length === 0) {
        alert('រកមិនឃើញ column unit_code ក្នុង CSV ទេ។');
        return;
      }

      const { error } = await supabase.from('units').insert(rowsToInsert);
      if (error) {
        alert(`បរាជ័យក្នុងការ Import CSV: ${error.message}`);
        return;
      }
      flashNotice(`✅ បាន Import បន្ទប់ថ្មីចំនួន ${rowsToInsert.length.toLocaleString()} យូនីតជោគជ័យ!`);
      loadData();
    } catch (err: any) {
      alert(`Error Import CSV: ${err?.message}`);
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopyUnit = async (unit: Unit) => {
    const unitTitle = unit.unit_code || (unit.floor ? `ជាន់ទី ${unit.floor}` : 'Unit');
    const lines = [
      `🏢 ${unit.project || 'L Tower'} — បន្ទប់ ${unitTitle}`,
      `• ជាន់៖ ${unit.floor ?? '-'} | ប្រភេទ៖ ${unit.unit_type || '-'}`,
      `• ទំហំ៖ ${unit.size_sqm ? `${unit.size_sqm} sqm` : '-'} | ទិស៖ ${unit.direction || '-'}`,
      unit.sale_price ? `• តម្លៃលក់៖ ${formatMoney(unit.sale_price)}` : null,
      unit.rent_price ? `• តម្លៃជួល៖ ${formatMoney(unit.rent_price)}/ខែ` : null,
      `• ស្ថានភាព៖ ${statusLabel(unit.status)}`,
      unit.notes ? `• កំណត់ចំណាំ៖ ${unit.notes}` : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      flashNotice(`✅ បាន Copy ព័ត៌មានបន្ទប់ ${unitTitle} រួចរាល់!`);
    } catch {
      alert('មិនអាច Copy បានទេ។');
    }
  };

  const openHoldModal = (unit: Unit) => {
    setHoldUnit(unit);
    setSelectedLeadId(unit.held_by_lead_id || '');
  };

  const handleConfirmHold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdUnit) return;
    setHoldingSaving(true);
    try {
      const lead = leads.find((l) => l.id === selectedLeadId);
      const { error } = await supabase
        .from('units')
        .update({
          status: 'booked',
          held_by_lead_id: lead ? lead.id : null,
          held_by_lead_name: lead
            ? `${lead.name || 'ភ្ញៀវ'}${lead.phone ? ` (${lead.phone})` : ''}`
            : null,
        })
        .eq('id', holdUnit.id);

      if (error) {
        alert(`មិនអាច Hold បន្ទប់បានទេ: ${error.message}`);
        return;
      }
      flashNotice(`✅ បានកក់/Hold បន្ទប់ ${holdUnit.unit_code} រួចរាល់!`);
      setHoldUnit(null);
      loadData();
    } finally {
      setHoldingSaving(false);
    }
  };

  const handleReleaseHold = async (unit: Unit) => {
    if (!confirm(`តើបងចង់ដោះលែងបន្ទប់ ${unit.unit_code} ឱ្យទំនេរវិញមែនទេ?`)) return;
    const { error } = await supabase
      .from('units')
      .update({
        status: 'available',
        held_by_lead_id: null,
        held_by_lead_name: null,
      })
      .eq('id', unit.id);
    if (error) {
      alert(`Error: ${error.message}`);
      return;
    }
    flashNotice(`✅ បានដោះលែងបន្ទប់ ${unit.unit_code} ទៅជាទំនេរវិញហើយ!`);
    loadData();
  };

  const openCalcModal = (unit: Unit) => {
    setCalcUnit(unit);
    setCalcPrice(Number(unit.sale_price || 65000));
    setDownPercent(20);
    setAnnualRate(8);
    setYears(15);
  };

  const calcResult = useMemo(() => {
    const downAmount = (calcPrice * downPercent) / 100;
    const loanAmount = Math.max(0, calcPrice - downAmount);
    const months = Math.max(1, years * 12);
    const monthlyRate = annualRate / 100 / 12;
    const monthlyPayment =
      monthlyRate === 0
        ? loanAmount / months
        : (loanAmount * (monthlyRate * Math.pow(1 + monthlyRate, months))) /
          (Math.pow(1 + monthlyRate, months) - 1);
    return { downAmount, loanAmount, months, monthlyPayment };
  }, [calcPrice, downPercent, annualRate, years]);

  const handleCopyCalculation = async () => {
    if (!calcUnit) return;
    const text = [
      `📊 សម្រង់តម្លៃបង់រំលស់ — ${calcUnit.project || 'L Tower'} (${calcUnit.unit_code})`,
      `• តម្លៃបន្ទប់៖ ${formatMoney(calcPrice)}`,
      `• ប្រាក់កក់ (${downPercent}%)៖ ${formatMoney(calcResult.downAmount)}`,
      `• ប្រាក់កម្ចីនៅសល់៖ ${formatMoney(calcResult.loanAmount)}`,
      `• រយៈពេល៖ ${years} ឆ្នាំ (${calcResult.months} ខែ) | ការប្រាក់៖ ${annualRate}%/ឆ្នាំ`,
      `• បង់ប្រចាំខែប៉ាន់ស្មាន៖ ${formatMoney(calcResult.monthlyPayment)}/ខែ`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      flashNotice('✅ បាន Copy សម្រង់តម្លៃបង់រំលស់រួចរាល់!');
    } catch {
      alert('មិនអាច Copy បានទេ។');
    }
  };

  const openAddModal = () => {
    const defaultProj = projectFilter !== 'all' ? projectFilter : 'L Tower 1';
    const defaultPrefix = PROJECT_INFO.find((p) => p.name === defaultProj)?.prefix || 'L1-';
    setEditingUnit(null);
    setFormCode(defaultPrefix);
    setFormProject(defaultProj);
    setFormFloor('');
    setFormType('1 Bedroom');
    setFormSize('');
    setFormDirection('');
    setFormSalePrice('');
    setFormRentPrice('');
    setFormStatus('available');
    setFormImage('');
    setFormNotes('');
    setShowModal(true);
  };

  const openEditModal = (unit: Unit) => {
    setEditingUnit(unit);
    setFormCode(unit.unit_code || '');
    setFormProject(unit.project || 'L Tower 1');
    setFormFloor(unit.floor !== null && unit.floor !== undefined ? String(unit.floor) : '');
    setFormType(unit.unit_type || '1 Bedroom');
    setFormSize(unit.size_sqm !== null && unit.size_sqm !== undefined ? String(unit.size_sqm) : '');
    setFormDirection(unit.direction || '');
    setFormSalePrice(unit.sale_price ? String(unit.sale_price) : '');
    setFormRentPrice(unit.rent_price ? String(unit.rent_price) : '');
    setFormStatus((unit.status || 'available').toLowerCase());
    setFormImage(unit.image_url || '');
    setFormNotes(unit.notes || '');
    setShowModal(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim()) return;
    setSaving(true);
    try {
      const payload = {
        unit_no: formCode.trim(),
        unit_code: formCode.trim(),
        project: formProject,
        floor: formFloor.trim() || null,
        unit_type: formType,
        size_sqm: formSize ? Number(formSize) : null,
        direction: formDirection.trim() || null,
        sale_price: formSalePrice ? Number(formSalePrice) : null,
        rent_price: formRentPrice ? Number(formRentPrice) : null,
        status: formStatus,
        image_url: formImage.trim() || null,
        notes: formNotes.trim() || null,
      };

      if (editingUnit) {
        const { error } = await supabase.from('units').update(payload).eq('id', editingUnit.id);
        if (error) {
          alert(`បរាជ័យក្នុងការកែប្រែ: ${error.message}`);
          return;
        }
        flashNotice(`✅ កែប្រែបន្ទប់ ${payload.unit_code} ជោគជ័យ!`);
      } else {
        const { error } = await supabase.from('units').insert(payload);
        if (error) {
          alert(`បរាជ័យក្នុងការបន្ថែមបន្ទប់: ${error.message}`);
          return;
        }
        flashNotice(`✅ បន្ថែមបន្ទប់ ${payload.unit_code} ជោគជ័យ!`);
      }
      setShowModal(false);
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUnit = async (unit: Unit) => {
    const label = unit.unit_code || (unit.floor ? `ជាន់ទី ${unit.floor}` : 'បន្ទប់នេះ');
    if (!confirm(`តើបងពិតជាចង់លុប "${label}" មែនទេ?`)) return;
    const { error } = await supabase.from('units').delete().eq('id', unit.id);
    if (error) {
      alert(`មិនអាចលុបបានទេ: ${error.message}`);
      return;
    }
    setUnits((prev) => prev.filter((u) => u.id !== unit.id));
    flashNotice(`✅ បានលុប ${label} ជោគជ័យ!`);
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    projectFilter !== 'all' ||
    typeFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(maxPrice);

  const resetFilters = () => {
    setSearchQuery('');
    setProjectFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setMaxPrice('');
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] flex flex-col lg:flex-row text-slate-800 relative">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close Menu Backdrop"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[1px] lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#0f172a] text-slate-200 flex-shrink-0 flex flex-col lg:sticky lg:top-0 lg:h-screen z-40">
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/ltower-logo.jpg"
              alt="L Tower Logo"
              className="w-10 h-10 rounded-xl object-cover border border-[#b59472]/50 shadow-sm bg-white flex-shrink-0"
            />
            <div className="min-w-0">
              <p className="font-bold text-white tracking-wide text-sm truncate">L TOWER CRM</p>
              <p className="text-[10px] text-[#d6b99a] uppercase tracking-wider">Units Inventory</p>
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
            <Link
              href="/sales?tab=overview"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
            >
              <span>🏠</span>
              <span>ទំព័រដើម</span>
            </Link>
            <Link
              href="/sales?tab=leads"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
            >
              <span>👥</span>
              <span>អតិថិជន (Leads)</span>
            </Link>
            <Link
              href="/sales?tab=appointments"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
            >
              <span>📅</span>
              <span>ការណាត់ជួប</span>
            </Link>
            <Link
              href="/sales?tab=followups"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-slate-800/80 text-slate-300 text-sm transition"
            >
              <span>📋</span>
              <span>តារាង Follow-up</span>
            </Link>
            <Link
              href="/units"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#b59472]/20 text-[#f1dcc3] font-medium text-sm border border-[#b59472]/30"
            >
              <span className="flex items-center gap-3">
                <span>🏢</span>
                <span>បញ្ជីបន្ទប់ (Units)</span>
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-800 text-[#d6b99a] tabular-nums">
                {units.length.toLocaleString()}
              </span>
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

          <div className="p-3 border-t border-slate-800/80 space-y-2 bg-[#0f172a]">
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
                <span>បញ្ជីបន្ទប់ (Units Inventory)</span>
                <span
                  title="Synced Inventory"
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
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {isAdmin
                  ? 'គ្រប់គ្រងស្តុកបន្ទប់ទាំង ៣ គម្រោង (L Tower 1, 2, 3)'
                  : 'ឆែកបន្ទប់នៅទំនេរ, កក់បន្ទប់, គិតលេខបង់រំលស់ និង Copy ព័ត៌មានផ្ញើភ្ញៀវ'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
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
                    className="px-3.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-100 transition disabled:opacity-60"
                  >
                    {importing ? 'កំពុង Import...' : '↑ Import CSV'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="px-3.5 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-100 transition"
                  >
                    ↓ Export CSV
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={loadData}
                className="px-3.5 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition"
              >
                ↻ ផ្ទុកឡើងវិញ
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={openAddModal}
                  className="px-4 py-2 text-xs font-semibold bg-[#b59472] text-white rounded-xl hover:bg-[#a1805f] transition shadow-sm"
                >
                  + បន្ថែមបន្ទប់ថ្មី
                </button>
              )}
            </div>
          </div>

          {noticeMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-2xl text-sm font-medium">
              {noticeMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-sm">
              <strong>⚠️ ព័ត៌មានបច្ចេកទេស៖</strong> {errorMsg}
            </div>
          )}

          {/* Project Breakdown Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {projectStats.map((proj) => {
              const active = projectFilter === proj.name;
              return (
                <button
                  key={proj.name}
                  type="button"
                  onClick={() => setProjectFilter(active ? 'all' : proj.name)}
                  className={`text-left p-4 rounded-2xl border transition shadow-sm flex items-center justify-between gap-3 ${
                    active
                      ? 'bg-[#0f172a] text-white border-[#b59472] ring-2 ring-[#b59472]/30'
                      : 'bg-white text-slate-800 border-slate-200/80 hover:border-[#b59472]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          active ? 'bg-[#b59472] text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {proj.prefix.replace('-', '')}
                      </span>
                      <p className="font-bold text-sm truncate">{proj.name}</p>
                    </div>
                    <p
                      className={`text-xs mt-1 truncate ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {proj.location}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0 tabular-nums">
                    <p
                      className={`text-xl font-bold leading-none ${
                        active ? 'text-emerald-300' : 'text-emerald-600'
                      }`}
                    >
                      {proj.available.toLocaleString()}
                    </p>
                    <p
                      className={`text-[10px] mt-1 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      ទំនេរ / {proj.total.toLocaleString()} សរុប
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  បន្ទប់សរុប {projectFilter !== 'all' ? `(${projectFilter})` : ''}
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">
                  {counts.total.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-lg">
                🏢
              </div>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-200/80 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-emerald-700">នៅទំនេរ (Available)</p>
                <p className="text-2xl sm:text-3xl font-bold text-emerald-600 mt-1 tabular-nums">
                  {counts.available.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-50 flex items-center justify-center text-lg">
                ✅
              </div>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-200/80 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-amber-700">កក់រួច (Booked)</p>
                <p className="text-2xl sm:text-3xl font-bold text-amber-600 mt-1 tabular-nums">
                  {counts.booked.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center text-lg">
                ⏳
              </div>
            </div>
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-rose-200/80 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-rose-700">លក់/ជួលរួច</p>
                <p className="text-2xl sm:text-3xl font-bold text-rose-600 mt-1 tabular-nums">
                  {counts.soldOrRented.toLocaleString()}
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-rose-50 flex items-center justify-center text-lg">
                🔒
              </div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="ស្វែងរកលេខបន្ទប់ ជាន់ ឬឈ្មោះភ្ញៀវ..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
              />
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">គម្រោងទាំងអស់</option>
                {PROJECT_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">ប្រភេទបន្ទប់ទាំងអស់</option>
                {TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">ស្ថានភាពទាំងអស់</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                placeholder="តម្លៃលក់អតិបរមា ($)"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#b59472]/40"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                បង្ហាញ <strong>{filteredUnits.length.toLocaleString()}</strong> បន្ទប់
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold text-[#9c7954] hover:underline"
                >
                  សម្អាតតម្រង (Reset)
                </button>
              )}
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-sm text-slate-400">
              កំពុងទាញទិន្នន័យ...
            </div>
          ) : filteredUnits.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-14 text-center text-slate-400">
              <p className="text-2xl mb-2">🏢</p>
              <p className="text-sm font-medium text-slate-500">មិនមានទិន្នន័យបន្ទប់ទេ</p>
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredUnits.map((unit) => {
                  const st = (unit.status || 'available').toLowerCase();
                  return (
                    <div
                      key={unit.id}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 text-base">
                            {unit.unit_code || (unit.floor ? `ជាន់ទី ${unit.floor}` : '-')}
                          </p>
                          <p className="text-xs text-slate-500">
                            {unit.project || '-'} {unit.floor ? `• ជាន់ទី ${unit.floor}` : ''}{' '}
                            {unit.direction ? `• ${unit.direction}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 text-[10px] font-semibold rounded-full border whitespace-nowrap ${statusBadgeClass(
                            unit.status
                          )}`}
                        >
                          {statusLabel(unit.status)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-xl">
                        <span className="text-slate-600">
                          {unit.unit_type || '-'} {unit.size_sqm ? `• ${unit.size_sqm} sqm` : ''}
                        </span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatMoney(unit.sale_price)}
                        </span>
                      </div>

                      {unit.held_by_lead_name && (
                        <p className="text-xs text-amber-700 font-medium">
                          👤 កក់ដោយ៖ {unit.held_by_lead_name}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => openCalcModal(unit)}
                          className="px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg"
                        >
                          គិតលុយ
                        </button>
                        {st === 'available' ? (
                          <button
                            type="button"
                            onClick={() => openHoldModal(unit)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg"
                          >
                            Hold
                          </button>
                        ) : st === 'booked' && isAdmin ? (
                          <button
                            type="button"
                            onClick={() => handleReleaseHold(unit)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg"
                          >
                            ដោះលែង
                          </button>
                        ) : null}
                        {unit.image_url && (
                          <button
                            type="button"
                            onClick={() => setPreviewUnit(unit)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg"
                          >
                            ប្លង់/រូប
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyUnit(unit)}
                          className="px-2.5 py-1.5 text-[11px] font-medium text-[#9c7954] bg-[#b59472]/10 border border-[#b59472]/30 rounded-lg"
                        >
                          Copy
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(unit)}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                            >
                              កែ
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUnit(unit)}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg"
                            >
                              លុប
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-xs uppercase tracking-wider">
                      <tr>
                        <th className="px-5 py-3.5 font-semibold">លេខបន្ទប់</th>
                        <th className="px-4 py-3.5 font-semibold">គម្រោង / ជាន់</th>
                        <th className="px-4 py-3.5 font-semibold">ប្រភេទ / ទំហំ</th>
                        <th className="px-4 py-3.5 font-semibold">តម្លៃលក់ / ជួល</th>
                        <th className="px-4 py-3.5 font-semibold">ស្ថានភាព &amp; អ្នកកក់</th>
                        <th className="px-5 py-3.5 font-semibold text-right">សកម្មភាព</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUnits.map((unit) => {
                        const st = (unit.status || 'available').toLowerCase();
                        return (
                          <tr key={unit.id} className="hover:bg-slate-50/80 transition">
                            <td className="px-5 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                              {unit.unit_code || (unit.floor ? `ជាន់ទី ${unit.floor}` : '-')}
                            </td>
                            <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                              <div className="font-medium">{unit.project || '-'}</div>
                              <div className="text-xs text-slate-400">
                                {unit.floor ? `ជាន់ទី ${unit.floor}` : ''}{' '}
                                {unit.direction ? `• ${unit.direction}` : ''}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                              <div>{unit.unit_type || '-'}</div>
                              <div className="text-xs text-slate-400">
                                {unit.size_sqm ? `${unit.size_sqm} sqm` : '-'}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap tabular-nums">
                              <div className="font-semibold text-slate-900">
                                {formatMoney(unit.sale_price)}
                              </div>
                              {unit.rent_price && (
                                <div className="text-xs text-slate-500">
                                  ជួល {formatMoney(unit.rent_price)}/ខែ
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${statusBadgeClass(
                                  unit.status
                                )}`}
                              >
                                {statusLabel(unit.status)}
                              </span>
                              {unit.held_by_lead_name && (
                                <div className="text-[11px] text-amber-700 font-medium mt-1">
                                  👤 {unit.held_by_lead_name}
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openCalcModal(unit)}
                                  className="px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition"
                                >
                                  គិតលុយ
                                </button>
                                {st === 'available' ? (
                                  <button
                                    type="button"
                                    onClick={() => openHoldModal(unit)}
                                    className="px-2.5 py-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition"
                                  >
                                    Hold
                                  </button>
                                ) : st === 'booked' && isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() => handleReleaseHold(unit)}
                                    className="px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition"
                                  >
                                    ដោះលែង
                                  </button>
                                ) : null}
                                {unit.image_url && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewUnit(unit)}
                                    className="px-2.5 py-1.5 text-[11px] font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition"
                                  >
                                    ប្លង់/រូប
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyUnit(unit)}
                                  className="px-2.5 py-1.5 text-[11px] font-medium text-[#9c7954] bg-[#b59472]/10 border border-[#b59472]/30 rounded-lg hover:bg-[#b59472]/20 transition"
                                >
                                  Copy
                                </button>
                                {isAdmin && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(unit)}
                                      className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition"
                                    >
                                      កែ
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUnit(unit)}
                                      className="px-2.5 py-1.5 text-[11px] font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100 transition"
                                    >
                                      លុប
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          <p className="text-center text-xs text-slate-400 pt-2">© 2026 L Tower</p>
        </div>
      </main>

      {/* Modal: Hold / Reserve Unit */}
      {holdUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6">
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Hold / កក់បន្ទប់ {holdUnit.unit_code}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {holdUnit.project} • ជ្រើសរើសអតិថិជនពី Leads ដើម្បីភ្ជាប់ការកក់បន្ទប់
            </p>
            <form onSubmit={handleConfirmHold} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ជ្រើសរើសអតិថិជន (Lead)
                </label>
                <select
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  <option value="">-- មិនទាន់ជ្រើសរើស (Hold ទូទៅ) --</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name || 'No Name'} {l.phone ? `— ${l.phone}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHoldUnit(null)}
                  className="px-4 py-2 text-sm border border-slate-200 rounded-xl"
                >
                  បោះបង់
                </button>
                <button
                  type="submit"
                  disabled={holdingSaving}
                  className="px-5 py-2 text-sm font-semibold bg-amber-600 text-white rounded-xl hover:bg-amber-700 disabled:opacity-60"
                >
                  {holdingSaving ? 'កំពុងរក្សាទុក...' : 'បញ្ជាក់ការ Hold'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Payment Calculator */}
      {calcUnit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                គណនាបង់រំលស់ — {calcUnit.unit_code}
              </h3>
              <p className="text-xs text-slate-500">{calcUnit.project}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  តម្លៃបន្ទប់ ($)
                </label>
                <input
                  type="number"
                  value={calcPrice}
                  onChange={(e) => setCalcPrice(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ប្រាក់កក់ (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={downPercent}
                  onChange={(e) => setDownPercent(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ការប្រាក់ (%/ឆ្នាំ)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={annualRate}
                  onChange={(e) => setAnnualRate(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  រយៈពេលបង់ (ឆ្នាំ)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={years}
                  onChange={(e) => setYears(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0f172a] text-white space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between text-xs text-slate-300">
                <span>ប្រាក់កក់ ({downPercent}%)</span>
                <span>{formatMoney(calcResult.downAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>ប្រាក់កម្ចីនៅសល់</span>
                <span>{formatMoney(calcResult.loanAmount)}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-700">
                <span className="text-xs text-[#f1dcc3]">បង់ប្រចាំខែប៉ាន់ស្មាន</span>
                <span className="text-xl font-bold text-[#f1dcc3]">
                  {formatMoney(calcResult.monthlyPayment)}/ខែ
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCalcUnit(null)}
                className="px-4 py-2 text-sm border border-slate-200 rounded-xl"
              >
                បិទ
              </button>
              <button
                type="button"
                onClick={handleCopyCalculation}
                className="px-5 py-2 text-sm font-semibold bg-[#b59472] text-white rounded-xl hover:bg-[#a1805f]"
              >
                Copy សម្រង់តម្លៃ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Floor Plan / Image Preview */}
      {previewUnit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-sm p-4"
          onClick={() => setPreviewUnit(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  {previewUnit.project} — {previewUnit.unit_code}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewUnit.unit_type} • {previewUnit.size_sqm ? `${previewUnit.size_sqm} sqm` : '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewUnit(null)}
                className="px-3 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                ✕ បិទ
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center p-2">
              <img
                src={previewUnit.image_url || ''}
                alt={previewUnit.unit_code}
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Admin Add / Edit Unit Modal */}
      {isAdmin && showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              {editingUnit ? `កែប្រែបន្ទប់ ${editingUnit.unit_code || ''}` : 'បន្ថែមបន្ទប់ថ្មី'}
            </h3>
            <form onSubmit={handleSaveUnit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    លេខបន្ទប់ (Unit Code) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ឧ. L1-12A"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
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
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ជាន់ទី</label>
                  <input
                    type="text"
                    placeholder="ឧ. 12"
                    value={formFloor}
                    onChange={(e) => setFormFloor(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    ប្រភេទបន្ទប់
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                  >
                    {TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ទំហំ (sqm)</label>
                  <input
                    type="number"
                    placeholder="ឧ. 45"
                    value={formSize}
                    onChange={(e) => setFormSize(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    ទិស (Direction)
                  </label>
                  <input
                    type="text"
                    placeholder="ឧ. កើត / East"
                    value={formDirection}
                    onChange={(e) => setFormDirection(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">តម្លៃលក់ ($)</label>
                  <input
                    type="number"
                    placeholder="ឧ. 65000"
                    value={formSalePrice}
                    onChange={(e) => setFormSalePrice(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    តម្លៃជួល ($/ខែ)
                  </label>
                  <input
                    type="number"
                    placeholder="ឧ. 450"
                    value={formRentPrice}
                    onChange={(e) => setFormRentPrice(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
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

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  លីងរូបភាព / ប្លង់បន្ទប់ (Image URL)
                </label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={formImage}
                  onChange={(e) => setFormImage(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  កំណត់ចំណាំ
                </label>
                <textarea
                  rows={2}
                  placeholder="ព័ត៌មានបន្ថែម..."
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