import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import type { Student, TuitionPayment } from '../types';
import {
  AGE_GROUPS,
  DEFAULT_MONTHLY_FEE,
  MONTH_NAMES,
  PAYMENT_YEARS,
} from '../types';

const PAYMENT_NOTE_STORAGE_KEY = 'sgba_parent_group_payment_note_v1';

type ReminderScope = 'CURRENT_UNPAID' | 'CURRENT_OR_ARREARS';
type GroupByMode = 'NONE' | 'KU' | 'KELAS';

interface ParentGroupReminderModalProps {
  open: boolean;
  onClose: () => void;
  students: Student[];
  payments: TuitionPayment[];
  initialMonth: number;
  initialYear: number;
  initialKuFilter: string;
  initialKelasFilter: string;
  availableClasses: string[];
  dueDay: number;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function makePaymentKey(nomorId: string, tahun: number, bulan: number): string {
  return `${nomorId}_${tahun}_${bulan}`;
}

function readSavedPaymentNote(): string {
  try {
    return localStorage.getItem(PAYMENT_NOTE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function savePaymentNote(note: string): void {
  try {
    localStorage.setItem(PAYMENT_NOTE_STORAGE_KEY, note);
  } catch {
    // Ignore storage quota errors
  }
}

interface UnpaidStudentItem {
  student: Student;
  currentPaid: boolean;
  priorUnpaidMonths: number[];
  totalUnpaidMonths: number;
  totalEstimate: number;
}

export const ParentGroupReminderModal: React.FC<ParentGroupReminderModalProps> = ({
  open,
  onClose,
  students,
  payments,
  initialMonth,
  initialYear,
  initialKuFilter,
  initialKelasFilter,
  availableClasses,
  dueDay,
  onNotify,
}) => {
  const [bulan, setBulan] = useState<number>(initialMonth);
  const [tahun, setTahun] = useState<number>(initialYear);
  const [kuFilter, setKuFilter] = useState<string>(initialKuFilter);
  const [kelasFilter, setKelasFilter] = useState<string>(initialKelasFilter);
  const [scope, setScope] = useState<ReminderScope>('CURRENT_UNPAID');
  const [groupBy, setGroupBy] = useState<GroupByMode>('KU');
  const [includePriorArrears, setIncludePriorArrears] = useState<boolean>(true);
  const [includeNominal, setIncludeNominal] = useState<boolean>(true);
  const [includeDueDate, setIncludeDueDate] = useState<boolean>(true);
  const [paymentNote, setPaymentNote] = useState<string>(() => readSavedPaymentNote());
  const [customDraft, setCustomDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Sync defaults each time modal opens
  useEffect(() => {
    if (!open) return;
    setBulan(initialMonth);
    setTahun(initialYear);
    setKuFilter(initialKuFilter);
    setKelasFilter(initialKelasFilter);
    setGroupBy(initialKuFilter === 'ALL' && initialKelasFilter === 'ALL' ? 'KU' : 'NONE');
    setCustomDraft(null);
    setCopied(false);
  }, [open, initialMonth, initialYear, initialKuFilter, initialKelasFilter]);

  const paymentKeySet = useMemo(() => {
    const set = new Set<string>();
    payments.forEach((p) => set.add(p.unique_key));
    return set;
  }, [payments]);

  const targetItems = useMemo<UnpaidStudentItem[]>(() => {
    const list: UnpaidStudentItem[] = [];
    students.forEach((student) => {
      if (kuFilter !== 'ALL' && student.kelompok !== kuFilter) return;
      if (kelasFilter !== 'ALL' && (student.kelas || '') !== kelasFilter) return;

      const currentPaid = paymentKeySet.has(
        makePaymentKey(student.nomor_id, tahun, bulan)
      );

      const priorUnpaidMonths: number[] = [];
      for (let m = 1; m < bulan; m++) {
        if (!paymentKeySet.has(makePaymentKey(student.nomor_id, tahun, m))) {
          priorUnpaidMonths.push(m);
        }
      }

      const includeStudent =
        scope === 'CURRENT_UNPAID'
          ? !currentPaid
          : !currentPaid || priorUnpaidMonths.length > 0;

      if (!includeStudent) return;

      const totalUnpaidMonths = priorUnpaidMonths.length + (currentPaid ? 0 : 1);
      list.push({
        student,
        currentPaid,
        priorUnpaidMonths,
        totalUnpaidMonths,
        totalEstimate: totalUnpaidMonths * DEFAULT_MONTHLY_FEE,
      });
    });

    return list.sort((a, b) => a.student.nama.localeCompare(b.student.nama, 'id-ID'));
  }, [students, paymentKeySet, kuFilter, kelasFilter, tahun, bulan, scope]);

  const totalEstimateAll = useMemo(() => {
    return targetItems.reduce((sum, item) => {
      if (includePriorArrears) return sum + item.totalEstimate;
      return sum + (item.currentPaid ? 0 : DEFAULT_MONTHLY_FEE);
    }, 0);
  }, [targetItems, includePriorArrears]);

  const monthLabel = MONTH_NAMES[bulan - 1] || 'Januari';

  const generatedMessage = useMemo(() => {
    if (targetItems.length === 0) return '';

    const scopeParts: string[] = [];
    if (kuFilter !== 'ALL') scopeParts.push(kuFilter);
    if (kelasFilter !== 'ALL') scopeParts.push(`Kelas ${kelasFilter}`);
    const scopeLabel = scopeParts.length > 0 ? ` (${scopeParts.join(' · ')})` : '';

    const headerLines = [
      `Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu Orang Tua/Wali Atlet *SGBA (Semen Gresik Basketball Academy)*${scopeLabel},`,
      '',
      `Semoga Bapak/Ibu sekeluarga selalu dalam keadaan sehat. Mohon izin mengingatkan dengan hormat terkait administrasi iuran bulanan periode *${monthLabel} ${tahun}*${
        includeNominal ? ` sebesar *${formatRupiah(DEFAULT_MONTHLY_FEE)}/bulan*` : ''
      }${includeDueDate ? ` (jatuh tempo tgl ${dueDay} ${monthLabel} ${tahun})` : ''}.`,
      '',
      `Berikut daftar atlet yang pembayaran iurannya belum tercatat pada sistem kami:`,
      '',
    ];

    const formatRowLine = (index: number, item: UnpaidStudentItem): string => {
      const { student, currentPaid, priorUnpaidMonths, totalEstimate } = item;
      const metaParts: string[] = [];
      if (groupBy !== 'KU' && kuFilter === 'ALL') {
        metaParts.push(student.kelompok);
      }
      if (groupBy !== 'KELAS' && kelasFilter === 'ALL' && student.kelas?.trim()) {
        metaParts.push(student.kelas.trim());
      }
      const metaSuffix = metaParts.length > 0 ? ` (${metaParts.join(' - ')})` : '';

      const detailParts: string[] = [];
      if (includePriorArrears && priorUnpaidMonths.length > 0) {
        const shortPrior = priorUnpaidMonths
          .map((m) => MONTH_NAMES[m - 1].slice(0, 3))
          .join(', ');
        if (currentPaid) {
          detailParts.push(`tunggakan: ${shortPrior}`);
        } else {
          detailParts.push(`+ tunggakan: ${shortPrior}`);
        }
      }
      if (includeNominal && includePriorArrears && item.totalUnpaidMonths > 1) {
        detailParts.push(`total ${formatRupiah(totalEstimate)}`);
      }
      const detailSuffix =
        detailParts.length > 0 ? ` — _${detailParts.join(' · ')}_` : '';

      return `${index}. ${student.nama}${metaSuffix}${detailSuffix}`;
    };

    const bodyLines: string[] = [];

    if (groupBy === 'NONE') {
      targetItems.forEach((item, idx) => {
        bodyLines.push(formatRowLine(idx + 1, item));
      });
    } else {
      const grouped = new Map<string, UnpaidStudentItem[]>();
      targetItems.forEach((item) => {
        const key =
          groupBy === 'KU'
            ? item.student.kelompok || 'Lainnya'
            : item.student.kelas?.trim() || 'Tanpa Kelas';
        const arr = grouped.get(key) || [];
        arr.push(item);
        grouped.set(key, arr);
      });

      const sortedKeys = Array.from(grouped.keys()).sort((a, b) => {
        if (groupBy === 'KU') {
          const idxA = AGE_GROUPS.indexOf(a as (typeof AGE_GROUPS)[number]);
          const idxB = AGE_GROUPS.indexOf(b as (typeof AGE_GROUPS)[number]);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
        }
        return a.localeCompare(b, 'id-ID');
      });

      sortedKeys.forEach((groupName, gIdx) => {
        const items = grouped.get(groupName) || [];
        if (gIdx > 0) bodyLines.push('');
        bodyLines.push(`*${groupName}* (${items.length} atlet)`);
        items.forEach((item, idx) => {
          bodyLines.push(formatRowLine(idx + 1, item));
        });
      });
    }

    const footerLines: string[] = [
      '',
      `Total belum lunas: *${targetItems.length} atlet*`,
    ];

    if (paymentNote.trim()) {
      footerLines.push('', `*Info Pembayaran:*`, paymentNote.trim());
    }

    footerLines.push(
      '',
      `Apabila Bapak/Ibu sudah melakukan pembayaran namun nama putra/putrinya masih tercantum pada daftar di atas, mohon berkenan mengonfirmasi kepada Admin dengan melampirkan bukti transfer agar segera kami perbarui.`,
      '',
      `Terima kasih banyak atas perhatian, dukungan, dan kerja sama Bapak/Ibu.`,
      `Salam hangat,`,
      `*Admin SGBA (Semen Gresik Basketball Academy)*`
    );

    return [...headerLines, ...bodyLines, ...footerLines].join('\n');
  }, [
    targetItems,
    kuFilter,
    kelasFilter,
    monthLabel,
    tahun,
    includeNominal,
    includeDueDate,
    dueDay,
    groupBy,
    includePriorArrears,
    paymentNote,
  ]);

  const effectiveMessage = customDraft !== null ? customDraft : generatedMessage;
  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(effectiveMessage)}`;

  const handlePaymentNoteChange = (val: string) => {
    setPaymentNote(val);
    savePaymentNote(val);
    setCustomDraft(null);
  };

  const handleCopyMessage = async () => {
    if (!effectiveMessage.trim()) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(effectiveMessage);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopied(true);
      onNotify(
        `Pesan pengingat Grup Orang Tua (${targetItems.length} siswa · ${monthLabel} ${tahun}) disalin ke clipboard.`,
        'success'
      );
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = effectiveMessage;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        onNotify(
          `Pesan pengingat Grup Orang Tua (${targetItems.length} siswa · ${monthLabel} ${tahun}) disalin ke clipboard.`,
          'success'
        );
        window.setTimeout(() => setCopied(false), 2200);
      } catch {
        onNotify('Gagal menyalin pesan. Silakan salin manual dari kotak pratinjau.', 'error');
      }
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-[#142157] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                Ingatkan Iuran di Grup Orang Tua
              </h3>
              <p className="text-[11px] text-blue-200 truncate">
                Rekap otomatis daftar siswa belum lunas periode {monthLabel} {tahun} siap kirim ke WhatsApp Grup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-blue-100 hover:bg-white/10 transition-colors shrink-0"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Period & Target Group Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-[#F5F7FC] border border-slate-200">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Bulan
              </label>
              <select
                value={bulan}
                onChange={(e) => {
                  setBulan(Number(e.target.value));
                  setCustomDraft(null);
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-[#C8232C]"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Tahun
              </label>
              <select
                value={tahun}
                onChange={(e) => {
                  setTahun(Number(e.target.value));
                  setCustomDraft(null);
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-bold font-mono text-slate-900 focus:outline-none focus:border-[#C8232C]"
              >
                {PAYMENT_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Filter KU (Grup)
              </label>
              <select
                value={kuFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setKuFilter(val);
                  if (val !== 'ALL' && groupBy === 'KU') setGroupBy('NONE');
                  setCustomDraft(null);
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua KU</option>
                {AGE_GROUPS.map((ku) => (
                  <option key={ku} value={ku}>
                    {ku}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Filter Kelas
              </label>
              <select
                value={kelasFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setKelasFilter(val);
                  if (val !== 'ALL' && groupBy === 'KELAS') setGroupBy('NONE');
                  setCustomDraft(null);
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua Kelas</option>
                {availableClasses.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Formatting & Grouping Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Cakupan & Pengelompokan Daftar
              </p>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setScope('CURRENT_UNPAID');
                    setCustomDraft(null);
                  }}
                  className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${
                    scope === 'CURRENT_UNPAID'
                      ? 'bg-white text-[#142157] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Belum Lunas {monthLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('CURRENT_OR_ARREARS');
                    setCustomDraft(null);
                  }}
                  className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${
                    scope === 'CURRENT_OR_ARREARS'
                      ? 'bg-white text-[#142157] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  + Tunggakan Lalu
                </button>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                  Urutkan:
                </span>
                {(
                  [
                    { id: 'KU', label: 'Per KU' },
                    { id: 'KELAS', label: 'Per Kelas' },
                    { id: 'NONE', label: 'Daftar Tunggal' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setGroupBy(mode.id);
                      setCustomDraft(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      groupBy === mode.id
                        ? 'bg-[#142157] text-white border-[#142157]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Detail Isi Pesan
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePriorArrears}
                  onChange={(e) => {
                    setIncludePriorArrears(e.target.checked);
                    setCustomDraft(null);
                  }}
                  className="rounded border-slate-300 text-[#142157] focus:ring-[#142157]"
                />
                <span>Sertakan keterangan tunggakan bulan sebelumnya</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeNominal}
                  onChange={(e) => {
                    setIncludeNominal(e.target.checked);
                    setCustomDraft(null);
                  }}
                  className="rounded border-slate-300 text-[#142157] focus:ring-[#142157]"
                />
                <span>
                  Tampilkan nominal iuran ({formatRupiah(DEFAULT_MONTHLY_FEE)}/bulan)
                </span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeDueDate}
                  onChange={(e) => {
                    setIncludeDueDate(e.target.checked);
                    setCustomDraft(null);
                  }}
                  className="rounded border-slate-300 text-[#142157] focus:ring-[#142157]"
                />
                <span>
                  Cantumkan jatuh tempo (tgl {dueDay} {monthLabel} {tahun})
                </span>
              </label>
            </div>
          </div>

          {/* Optional Persistent Bank / Payment Info */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Info Rekening / Catatan Pembayaran (Opsional — tersimpan otomatis untuk bulan berikutnya)
            </label>
            <input
              type="text"
              value={paymentNote}
              onChange={(e) => handlePaymentNoteChange(e.target.value)}
              placeholder="Contoh: Transfer BCA 1234567890 a.n. Bendahara SGBA (kirim bukti ke Admin)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#C8232C]"
            />
          </div>

          {/* Message Preview / Editor */}
          {targetItems.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-1.5">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-emerald-900">
                Semua Siswa Sudah Lunas!
              </p>
              <p className="text-xs text-emerald-700">
                Tidak ada siswa aktif yang belum lunas pada periode{' '}
                <strong>
                  {monthLabel} {tahun}
                </strong>{' '}
                untuk filter yang dipilih.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#142157]">
                  Pratinjau Pesan Grup WhatsApp (Dapat diedit sebelum dikirim)
                </label>
                {customDraft !== null && (
                  <button
                    type="button"
                    onClick={() => setCustomDraft(null)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C8232C] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Template Otomatis
                  </button>
                )}
              </div>
              <textarea
                rows={11}
                value={effectiveMessage}
                onChange={(e) => setCustomDraft(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-[13px] leading-relaxed font-sans text-slate-800 focus:outline-none focus:border-emerald-600"
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 tabular-nums">
            {targetItems.length > 0 ? (
              <>
                <strong className="text-[#C8232C]">{targetItems.length} siswa</strong> belum lunas
                {' · '}Estimasi{' '}
                <strong className="font-mono text-slate-900">
                  {formatRupiah(totalEstimateAll)}
                </strong>
              </>
            ) : (
              <span className="text-emerald-700 font-semibold">
                0 siswa belum lunas ({monthLabel} {tahun})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors"
            >
              Tutup
            </button>

            <button
              type="button"
              disabled={targetItems.length === 0}
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#142157] hover:bg-slate-800 disabled:opacity-45 disabled:pointer-events-none text-white text-xs font-bold shadow-xs transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  Teks Disalin!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Salin Teks Grup WA
                </>
              )}
            </button>

            {targetItems.length > 0 ? (
              <a
                href={waShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                title="Buka WhatsApp lalu pilih Grup Orang Tua untuk mengirim pesan"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Kirim ke Grup WhatsApp
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 opacity-45 text-white text-xs font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Kirim ke Grup WhatsApp
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
