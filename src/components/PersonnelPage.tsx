import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  LogIn,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { Personnel, StaffRole } from '../types';
import {
  formatDynamicAge,
  formatIndonesianDate,
  normalizeBirthDateIso,
} from '../utils/calculations';
import { downloadPersonnelCardPdf } from '../utils/pdfExport';
import { getCurrentYearWib, getTodayWibIsoDate } from '../utils/wibTime';
import { AcademyLogo } from './AcademyLogo';
import { StudentBarcode } from './StudentBarcode';

interface PersonnelPageProps {
  personnel: Personnel[];
  activePersonnelId: string | null;
  onAddPersonnel: (person: Personnel) => void;
  onUpdatePersonnel?: (person: Personnel) => void;
  onDeletePersonnel: (id: string) => void;
  onLoginAsPersonnel: (person: Personnel) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

export const PersonnelPage: React.FC<PersonnelPageProps> = ({
  personnel,
  activePersonnelId,
  onAddPersonnel,
  onUpdatePersonnel,
  onDeletePersonnel,
  onLoginAsPersonnel,
  onNotify,
}) => {
  const [nama, setNama] = useState('');
  const [role, setRole] = useState<StaffRole>('Coach');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [noTelepon, setNoTelepon] = useState('');
  const [formError, setFormError] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | StaffRole>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cardTarget, setCardTarget] = useState<Personnel | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Personnel | null>(null);
  const [exportingCardPdf, setExportingCardPdf] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const generateNextBarcode = (targetRole: StaffRole): string => {
    const prefix = targetRole === 'Admin' ? 'ADM' : 'CCH';
    const year = String(getCurrentYearWib());
    const regex = new RegExp(`^${prefix}-${year}-(\\d+)$`);
    let maxNum = 0;
    personnel.forEach((p) => {
      const m = p.barcode_code.match(regex);
      if (m) {
        maxNum = Math.max(maxNum, Number(m[1]));
      }
    });
    return `${prefix}-${year}-${String(maxNum + 1).padStart(3, '0')}`;
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nama.trim();
    if (!cleaned) {
      setFormError('Nama lengkap personil wajib diisi.');
      return;
    }
    setFormError('');
    const barcodeCode = generateNextBarcode(role);
    const created: Personnel = {
      id: `per-${Date.now()}`,
      nama: cleaned,
      role,
      barcode_code: barcodeCode,
      created_at: getTodayWibIsoDate(),
      tanggal_lahir: normalizeBirthDateIso(tanggalLahir),
      no_telepon: noTelepon.trim() || undefined,
    };
    onAddPersonnel(created);
    onNotify(
      `Personil ${created.nama} (${created.role}) berhasil ditambahkan dengan kode ${barcodeCode}.`,
      'success'
    );
    setNama('');
    setTanggalLahir('');
    setNoTelepon('');
  };

  const handleCopy = async (person: Personnel) => {
    try {
      await navigator.clipboard.writeText(person.barcode_code);
      setCopiedId(person.id);
      onNotify(`Kode ${person.barcode_code} disalin ke clipboard.`, 'success');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === person.id ? null : cur));
      }, 1800);
    } catch {
      onNotify(`Kode barcode: ${person.barcode_code}`, 'success');
    }
  };

  const handleDownloadSvg = (person: Personnel) => {
    const container = cardRef.current;
    if (!container) return;
    const svg = container.querySelector('svg[aria-label^="Barcode ID"]');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode-${person.barcode_code}-${person.nama.replace(/\s+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnel.filter((p) => {
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (
        q &&
        !(
          p.nama.toLowerCase().includes(q) ||
          p.barcode_code.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [personnel, search, roleFilter]);

  const counts = useMemo(() => {
    const admin = personnel.filter((p) => p.role === 'Admin').length;
    const coach = personnel.filter((p) => p.role === 'Coach').length;
    return { admin, coach, total: personnel.length };
  }, [personnel]);

  return (
    <div className="space-y-5">
      {/* Add Personnel Card */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Tambah Personil Baru (Admin / Coach)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sistem otomatis membuat kode barcode CODE128 unik ({generateNextBarcode(role)})
            </p>
          </div>
          <p className="text-xs text-slate-500 tabular-nums">
            Total {counts.total} Personil · {counts.admin} Admin · {counts.coach} Coach
          </p>
        </div>

        <form onSubmit={handleAdd} className="space-y-3">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={nama}
                onChange={(e) => {
                  setNama(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Contoh: Coach Dimas Santoso"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Peran
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                {(['Admin', 'Coach'] as StaffRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      role === r
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Lahir
              </label>
              <input
                type="date"
                value={tanggalLahir}
                onChange={(e) => setTanggalLahir(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#C8232C]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. WhatsApp
              </label>
              <input
                type="tel"
                value={noTelepon}
                onChange={(e) => setNoTelepon(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#C8232C]"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Buat Barcode
              </button>
            </div>
          </div>

          <p className="text-xs text-red-600 font-medium">
            * mandatory harus diisi
          </p>
        </form>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama personil atau kode barcode..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 self-start sm:self-auto">
          {(['ALL', 'Admin', 'Coach'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setRoleFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                roleFilter === tab
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'ALL' ? 'Semua' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Personnel Barcode Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200/80 text-center text-sm text-slate-500">
          Tidak ada personil yang sesuai dengan filter pencarian.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 no-print">
          {filtered.map((person) => {
            const isCurrent = person.id === activePersonnelId;
            return (
              <div
                key={person.id}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col justify-between ${
                  isCurrent ? 'border-[#C8232C]' : 'border-slate-200/80'
                }`}
              >
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          person.role === 'Admin'
                            ? 'bg-red-50 text-[#C8232C]'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {person.role === 'Admin' ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <UserCheck className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {person.nama}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {person.role} · Dibuat {formatIndonesianDate(person.created_at)}
                        </p>
                      </div>
                    </div>
                    {isCurrent && (
                      <span className="text-[10px] font-bold text-[#C8232C] shrink-0">
                        Sesi Aktif
                      </span>
                    )}
                  </div>

                  {/* Optional Birth Date & WhatsApp quick inputs for Birthday Wishes */}
                  {onUpdatePersonnel && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Tgl Lahir {person.tanggal_lahir ? `(${formatDynamicAge(person.tanggal_lahir)})` : ''}
                        </label>
                        <input
                          type="date"
                          value={normalizeBirthDateIso(person.tanggal_lahir) || ''}
                          onChange={(e) =>
                            onUpdatePersonnel({
                              ...person,
                              tanggal_lahir: normalizeBirthDateIso(e.target.value),
                            })
                          }
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-700 focus:outline-none focus:border-[#C8232C]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          No. WhatsApp
                        </label>
                        <input
                          type="tel"
                          value={person.no_telepon || ''}
                          onChange={(e) =>
                            onUpdatePersonnel({
                              ...person,
                              no_telepon: e.target.value.trim() || undefined,
                            })
                          }
                          placeholder="08xxxxxxxxxx"
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-700 focus:outline-none focus:border-[#C8232C]"
                        />
                      </div>
                    </div>
                  )}

                  {/* CODE128 Visual Barcode */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-3 flex justify-center">
                    <StudentBarcode
                      value={person.barcode_code}
                      height={40}
                      width={1.5}
                      fontSize={11}
                    />
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(person)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                    >
                      {copiedId === person.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      Salin Kode
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardTarget(person)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Cetak / Unduh
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoginAsPersonnel(person)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-semibold text-[#C8232C] transition-colors"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Coba Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (personnel.length <= 1) {
                          onNotify(
                            'Minimal harus tersisa satu akun personil agar sistem tetap dapat diakses.',
                            'error'
                          );
                          return;
                        }
                        setDeleteTarget(person);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title="Hapus Personil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Staff Barcode Modal */}
      {cardTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setCardTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 no-print">
              <h3 className="text-base font-bold text-slate-900">
                Kartu Akses Barcode Personil
              </h3>
              <button
                type="button"
                onClick={() => setCardTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-slate-50">
              <div
                ref={cardRef}
                className="rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm"
              >
                <div className="bg-[#142157] px-5 py-4 text-white flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <AcademyLogo size="sm" variant="shield" />
                    <div>
                      <p className="text-sm font-extrabold tracking-wider leading-tight">
                        SGBA
                      </p>
                      <p className="text-[10px] text-blue-200">
                        Semen Gresik Basketball Academy · {cardTarget.role}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#FCA5A5]">
                    {cardTarget.role}
                  </span>
                </div>
                <div className="h-1 bg-[#C8232C]" />
                <div className="p-5 text-center space-y-1">
                  <p className="text-xs text-slate-500">Nama Personil</p>
                  <p className="text-lg font-extrabold text-[#142157]">
                    {cardTarget.nama}
                  </p>
                  <p className="text-xs font-mono font-semibold text-[#C8232C]">
                    {cardTarget.barcode_code}
                  </p>
                </div>
                <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex justify-center">
                  <StudentBarcode
                    value={cardTarget.barcode_code}
                    height={48}
                    width={1.8}
                    fontSize={12}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 no-print">
              <button
                type="button"
                onClick={() => handleDownloadSvg(cardTarget)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh SVG
              </button>
              <button
                type="button"
                disabled={exportingCardPdf}
                onClick={async () => {
                  if (!cardTarget || exportingCardPdf) return;
                  setExportingCardPdf(true);
                  try {
                    const filename = await downloadPersonnelCardPdf(cardTarget);
                    onNotify(`Berhasil mengunduh PDF Kartu Personil: ${filename}`, 'success');
                  } catch {
                    onNotify('Gagal membuat file PDF Kartu Personil.', 'error');
                  } finally {
                    setExportingCardPdf(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-xs font-semibold text-white"
              >
                {exportingCardPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {exportingCardPdf ? 'Menyiapkan PDF...' : 'Cetak / Unduh PDF'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">Hapus Personil?</h3>
              <p className="text-xs text-slate-600 mt-1">
                Akun <strong>{deleteTarget.nama}</strong> ({deleteTarget.barcode_code}) tidak
                akan lagi dapat digunakan untuk login barcode.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePersonnel(deleteTarget.id);
                  onNotify(`Personil ${deleteTarget.nama} berhasil dihapus.`, 'success');
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
