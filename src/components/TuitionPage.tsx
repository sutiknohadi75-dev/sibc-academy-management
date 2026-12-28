import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileEdit,
  MessageCircle,
  Search,
  Undo2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type {
  PaymentMethod,
  Student,
  TuitionPayment,
  UserRole,
} from '../types';
import {
  AGE_GROUPS,
  DEFAULT_MONTHLY_FEE,
  MONTH_NAMES,
  PAYMENT_METHODS,
  PAYMENT_YEARS,
} from '../types';
import { formatIndonesianDate } from '../utils/calculations';
import {
  getCurrentMonthWib,
  getCurrentWibTime,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';
import { TuitionImportModal } from './TuitionImportModal';

interface TuitionPageProps {
  students: Student[];
  payments: TuitionPayment[];
  role: UserRole;
  actorName: string;
  onUpsertPayment: (payment: TuitionPayment) => void;
  onBulkUpsertPayments: (
    records: TuitionPayment[]
  ) => Promise<{ syncedToSupabase: boolean }> | { syncedToSupabase: boolean };
  onDeletePayment: (uniqueKey: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

type TuitionStatusFilter = 'ALL' | 'PAID' | 'UNPAID' | 'ARREARS';

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function makePaymentKey(nomorId: string, tahun: number, bulan: number): string {
  return `${nomorId}_${tahun}_${bulan}`;
}

function buildPoliteWhatsAppMessage(params: {
  student: Student;
  bulan: number;
  tahun: number;
  currentPaid: boolean;
  priorUnpaidMonths: number[];
  monthlyFee: number;
}): string {
  const { student, bulan, tahun, currentPaid, priorUnpaidMonths, monthlyFee } = params;
  const bulanNama = MONTH_NAMES[bulan - 1];

  // Case A: Only current month (no prior arrears)
  if (priorUnpaidMonths.length === 0) {
    return [
      `Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu Orang Tua/Wali dari *${student.nama}* (${student.kelompok}),`,
      '',
      `Semoga Bapak/Ibu sekeluarga selalu dalam keadaan sehat. Mohon izin mengingatkan dengan hormat terkait administrasi iuran bulanan *SGBA (Semen Gresik Basketball Academy)* periode *${bulanNama} ${tahun}* sebesar *${formatRupiah(monthlyFee)}*.`,
      '',
      `Apabila Bapak/Ibu sudah melakukan pembayaran, mohon abaikan pesan ini dan berkenan mengirimkan bukti transfer agar dapat kami catat.`,
      '',
      `Terima kasih banyak atas perhatian, dukungan, dan kerja sama Bapak/Ibu selama ini. Salam hangat, *Admin SGBA (Semen Gresik Basketball Academy)*.`,
    ].join('\n');
  }

  // Case B: Has prior unpaid months
  const daftarBulanTunggakan = priorUnpaidMonths
    .map((m) => `${MONTH_NAMES[m - 1]} ${tahun}`)
    .join(', ');
  const unpaidCount = priorUnpaidMonths.length + (currentPaid ? 0 : 1);
  const totalTagihan = unpaidCount * monthlyFee;

  const lines = [
    `Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu Orang Tua/Wali dari *${student.nama}* (${student.kelompok}),`,
    '',
    `Semoga Bapak/Ibu sekeluarga selalu dalam keadaan sehat. Mohon izin menginformasikan dengan hormat rincian administrasi iuran *SGBA (Semen Gresik Basketball Academy)* yang belum tercatat pada sistem kami:`,
    `- Bulan sebelumnya: *${daftarBulanTunggakan}*`,
  ];

  if (!currentPaid) {
    lines.push(`- Bulan berjalan: *${bulanNama} ${tahun}*`);
  }

  lines.push(
    `- Total keseluruhan: *${formatRupiah(totalTagihan)}*`,
    '',
    `Apabila terdapat kekeliruan pencatatan atau Bapak/Ibu sudah melakukan pembayaran sebelumnya, mohon berkenan mengonfirmasi kepada kami beserta bukti pembayarannya.`,
    '',
    `Terima kasih banyak atas pengertian dan kerja sama Bapak/Ibu. Salam hangat, *Admin SGBA (Semen Gresik Basketball Academy)*.`
  );

  return lines.join('\n');
}

export const TuitionPage: React.FC<TuitionPageProps> = ({
  students,
  payments,
  role,
  actorName,
  onUpsertPayment,
  onBulkUpsertPayments,
  onDeletePayment,
  onNotify,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(() => getCurrentMonthWib());
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYearWib());
  const [search, setSearch] = useState('');
  const [kuFilter, setKuFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<TuitionStatusFilter>('ALL');

  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [detailNominal, setDetailNominal] = useState<number>(DEFAULT_MONTHLY_FEE);
  const [detailMetode, setDetailMetode] = useState<PaymentMethod>('Transfer');
  const [detailTanggal, setDetailTanggal] = useState<string>(() => getTodayWibIsoDate());
  const [detailCatatan, setDetailCatatan] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const isAdmin = role === 'Admin';

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const paymentByKey = useMemo(() => {
    const map = new Map<string, TuitionPayment>();
    payments.forEach((p) => map.set(p.unique_key, p));
    return map;
  }, [payments]);

  // Compute status & prior arrears for every active student in selectedMonth / selectedYear
  const studentRows = useMemo(() => {
    return activeStudents.map((student) => {
      const currentKey = makePaymentKey(student.nomor_id, selectedYear, selectedMonth);
      const currentPayment = paymentByKey.get(currentKey);

      const priorUnpaidMonths: number[] = [];
      for (let m = 1; m < selectedMonth; m++) {
        const k = makePaymentKey(student.nomor_id, selectedYear, m);
        if (!paymentByKey.has(k)) {
          priorUnpaidMonths.push(m);
        }
      }

      const arrearsAmount = priorUnpaidMonths.length * DEFAULT_MONTHLY_FEE;

      return {
        student,
        currentKey,
        currentPayment,
        isPaid: Boolean(currentPayment),
        priorUnpaidMonths,
        arrearsAmount,
      };
    });
  }, [activeStudents, paymentByKey, selectedYear, selectedMonth]);

  // 4 Automatic KPIs
  const kpis = useMemo(() => {
    const totalActive = studentRows.length;
    let collected = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let totalArrears = 0;
    let studentsWithArrears = 0;

    studentRows.forEach((row) => {
      if (row.currentPayment) {
        collected += row.currentPayment.nominal;
        paidCount += 1;
      } else {
        unpaidCount += 1;
      }
      if (row.priorUnpaidMonths.length > 0) {
        totalArrears += row.arrearsAmount;
        studentsWithArrears += 1;
      }
    });

    const paidPct = totalActive > 0 ? Math.round((paidCount / totalActive) * 100) : 0;

    return {
      totalActive,
      collected,
      paidCount,
      paidPct,
      unpaidCount,
      totalArrears,
      studentsWithArrears,
    };
  }, [studentRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentRows.filter((row) => {
      if (
        q &&
        !(
          row.student.nama.toLowerCase().includes(q) ||
          row.student.nomor_punggung.toLowerCase().includes(q) ||
          row.student.nomor_id.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      if (kuFilter !== 'ALL' && row.student.kelompok !== kuFilter) return false;
      if (statusFilter === 'PAID' && !row.isPaid) return false;
      if (statusFilter === 'UNPAID' && row.isPaid) return false;
      if (statusFilter === 'ARREARS' && row.priorUnpaidMonths.length === 0) return false;
      return true;
    });
  }, [studentRows, search, kuFilter, statusFilter]);

  const handleQuickToggle = (
    student: Student,
    month: number,
    existing?: TuitionPayment
  ) => {
    const key = makePaymentKey(student.nomor_id, selectedYear, month);
    const monthLabel = MONTH_NAMES[month - 1];
    if (existing) {
      onDeletePayment(key);
      onNotify(
        `Status lunas ${student.nama} (${monthLabel} ${selectedYear}) dibatalkan.`,
        'success'
      );
      return;
    }

    const now = new Date();
    const waktuWib = getCurrentWibTime(now);
    const record: TuitionPayment = {
      id: `pay-${key}`,
      unique_key: key,
      nomor_id: student.nomor_id,
      bulan: month,
      tahun: selectedYear,
      nominal: DEFAULT_MONTHLY_FEE,
      status: 'Lunas',
      metode: 'Transfer',
      tanggal_bayar: getTodayWibIsoDate(now),
      waktu_bayar_wib: waktuWib,
      updated_at: now.toISOString(),
      catatan: 'Ditandai lunas cepat',
      updated_by: actorName,
    };
    onUpsertPayment(record);
    onNotify(
      `Iuran ${student.nama} (${monthLabel} ${selectedYear}) ditandai Lunas (${waktuWib}).`,
      'success'
    );
  };

  const openDetailModal = (student: Student, existing?: TuitionPayment) => {
    setDetailStudent(student);
    setDetailNominal(existing?.nominal ?? DEFAULT_MONTHLY_FEE);
    setDetailMetode(existing?.metode ?? 'Transfer');
    setDetailTanggal(existing?.tanggal_bayar ?? getTodayWibIsoDate());
    setDetailCatatan(existing?.catatan ?? '');
  };

  const handleSaveDetail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailStudent) return;
    const now = new Date();
    const waktuWib = getCurrentWibTime(now);
    const key = makePaymentKey(detailStudent.nomor_id, selectedYear, selectedMonth);
    const record: TuitionPayment = {
      id: `pay-${key}`,
      unique_key: key,
      nomor_id: detailStudent.nomor_id,
      bulan: selectedMonth,
      tahun: selectedYear,
      nominal: Math.max(0, Number(detailNominal) || DEFAULT_MONTHLY_FEE),
      status: 'Lunas',
      metode: detailMetode,
      tanggal_bayar: detailTanggal || getTodayWibIsoDate(now),
      waktu_bayar_wib: waktuWib,
      updated_at: now.toISOString(),
      catatan: detailCatatan.trim(),
      updated_by: actorName,
    };
    onUpsertPayment(record);
    onNotify(
      `Pembayaran ${detailStudent.nama} (${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}) disimpan pada ${waktuWib}.`,
      'success'
    );
    setDetailStudent(null);
  };

  const handleCopyWa = async (studentId: string, text: string, studentName: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(studentId);
      onNotify(`Teks tagihan WA untuk ${studentName} disalin ke clipboard.`, 'success');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === studentId ? null : cur));
      }, 1800);
    } catch {
      onNotify('Gagal menyalin pesan WA.', 'error');
    }
  };

  const handleConfirmImport = async (records: TuitionPayment[]) => {
    const result = await onBulkUpsertPayments(records);
    const waktuWib = getCurrentWibTime();
    const syncSuffix = result?.syncedToSupabase ? ' (tersinkron ke Supabase)' : '';
    onNotify(
      `Berhasil mengimpor ${records.length} data pembayaran iuran pada ${waktuWib}${syncSuffix}.`,
      'success'
    );
  };

  const detailRow = useMemo(() => {
    if (!detailStudent) return null;
    return studentRows.find((r) => r.student.nomor_id === detailStudent.nomor_id) || null;
  }, [detailStudent, studentRows]);

  const monthLabel = MONTH_NAMES[selectedMonth - 1];

  return (
    <div className="space-y-5">
      {/* Period Selector */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Administrasi Iuran Bulanan — {monthLabel} {selectedYear}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Nominal standar {formatRupiah(DEFAULT_MONTHLY_FEE)} / bulan · Pelacakan tunggakan otomatis Januari–{monthLabel} {selectedYear}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#142157] hover:bg-slate-800 text-white text-xs font-semibold transition-colors shadow-sm whitespace-nowrap h-[38px]"
            >
              <Upload className="w-3.5 h-3.5 text-[#FCA5A5]" />
              Import Data Iuran
            </button>
          )}
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
              Bulan
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
              Tahun
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 font-mono focus:outline-none focus:border-[#C8232C]"
            >
              {PAYMENT_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Terkumpul</span>
            <Wallet className="w-5 h-5 text-[#C8232C]" />
          </div>
          <div>
            <p className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {formatRupiah(kpis.collected)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Periode {monthLabel} {selectedYear}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Sudah Membayar (Lunas)
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {kpis.paidCount}
                <span className="text-sm font-normal text-slate-400">
                  /{kpis.totalActive}
                </span>
              </p>
              <span className="text-xs font-bold text-emerald-700 tabular-nums">
                {kpis.paidPct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${kpis.paidPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Belum Membayar</span>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {kpis.unpaidCount} Siswa
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              Estimasi {formatRupiah(kpis.unpaidCount * DEFAULT_MONTHLY_FEE)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Tunggakan</span>
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <p className="text-2xl font-extrabold text-red-700 font-mono tabular-nums">
              {formatRupiah(kpis.totalArrears)}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {kpis.studentsWithArrears} siswa ada tunggakan sebelum {monthLabel}
            </p>
          </div>
        </div>
      </section>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative lg:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa atau nomor punggung..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={kuFilter}
              onChange={(e) => setKuFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
            >
              <option value="ALL">Semua Kelompok Umur (KU)</option>
              {AGE_GROUPS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100">
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'PAID', label: 'Lunas' },
                  { id: 'UNPAID', label: 'Belum' },
                  { id: 'ARREARS', label: 'Tunggakan' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 tabular-nums">
          Menampilkan <strong className="text-slate-900">{filteredRows.length}</strong> dari{' '}
          {activeStudents.length} siswa aktif
        </p>
      </div>

      {/* Payments Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                <th className="py-3 px-4">SISWA</th>
                <th className="py-3 px-4">KU</th>
                <th className="py-3 px-4">STATUS {monthLabel.toUpperCase()}</th>
                <th className="py-3 px-4">TUNGGAKAN LALU</th>
                <th className="py-3 px-4 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    Tidak ada data siswa yang cocok dengan filter ini.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const { student, currentPayment, isPaid, priorUnpaidMonths, arrearsAmount } =
                    row;
                  const hasPriorArrears = priorUnpaidMonths.length > 0;
                  const needsWaBilling = !isPaid || hasPriorArrears;
                  const waText = needsWaBilling
                    ? buildPoliteWhatsAppMessage({
                        student,
                        bulan: selectedMonth,
                        tahun: selectedYear,
                        currentPaid: isPaid,
                        priorUnpaidMonths,
                        monthlyFee: DEFAULT_MONTHLY_FEE,
                      })
                    : '';
                  const waUrl = `https://wa.me/?text=${encodeURIComponent(waText)}`;
                  const priorMonthNames = priorUnpaidMonths
                    .map((m) => MONTH_NAMES[m - 1])
                    .join(', ');

                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{student.nama}</p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          #{student.nomor_punggung} · ID {student.nomor_id}
                        </p>
                      </td>

                      <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {student.kelompok}
                      </td>

                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {isPaid && currentPayment ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Lunas · {formatRupiah(currentPayment.nominal)}
                            </span>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {currentPayment.metode} ·{' '}
                              {formatIndonesianDate(currentPayment.tanggal_bayar)}
                              {currentPayment.waktu_bayar_wib
                                ? ` · ${currentPayment.waktu_bayar_wib}`
                                : ''}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <Clock className="w-3.5 h-3.5" />
                              Belum Bayar
                            </span>
                            <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                              {formatRupiah(DEFAULT_MONTHLY_FEE)}
                            </p>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-xs">
                        {hasPriorArrears ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md whitespace-nowrap tabular-nums">
                              <AlertTriangle className="w-3 h-3" />
                              Tunggakan {priorUnpaidMonths.length} bln (
                              {formatRupiah(arrearsAmount)})
                            </span>
                            <p className="text-[11px] text-slate-500">
                              {priorMonthNames}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Tidak ada</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickToggle(student, selectedMonth, currentPayment)
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              isPaid
                                ? 'border border-slate-200 bg-white text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                                : 'bg-[#C8232C] hover:bg-[#A31B22] text-white'
                            }`}
                          >
                            {isPaid ? (
                              <>
                                <Undo2 className="w-3.5 h-3.5" />
                                Batalkan
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Tandai Lunas
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openDetailModal(student, currentPayment)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                          >
                            <FileEdit className="w-3.5 h-3.5" />
                            Detail
                          </button>

                          {needsWaBilling && (
                            <>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                                title="Kirim pengingat iuran sopan via WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                Tagih WA
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyWa(student.nomor_id, waText, student.nama)
                                }
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500"
                                title="Salin teks pesan WA"
                                aria-label="Salin teks pesan WA"
                              >
                                {copiedId === student.nomor_id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Detail Modal */}
      {detailStudent && detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setDetailStudent(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div className="min-w-0 pr-3">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  Catat Pembayaran — {detailStudent.nama}
                </h3>
                <p className="text-xs text-slate-500">
                  {detailStudent.kelompok} · Periode {monthLabel} {selectedYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDetail} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nominal (Rp) <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={detailNominal}
                    onChange={(e) => setDetailNominal(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-semibold focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Bayar <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={detailTanggal}
                    onChange={(e) => setDetailTanggal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDetailMetode(m)}
                      className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                        detailMetode === m
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Catatan / Referensi Bukti Transfer
                </label>
                <textarea
                  rows={2}
                  value={detailCatatan}
                  onChange={(e) => setDetailCatatan(e.target.value)}
                  placeholder="Contoh: Transfer BCA a.n. Orang Tua, bukti diterima via WA..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              {/* Prior unpaid months quick-settle helper */}
              {detailRow.priorUnpaidMonths.length > 0 && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2">
                  <p className="text-xs font-bold text-red-800">
                    Tunggakan Bulan Sebelumnya ({detailRow.priorUnpaidMonths.length} bln ·{' '}
                    {formatRupiah(detailRow.arrearsAmount)})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detailRow.priorUnpaidMonths.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleQuickToggle(detailStudent, m)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-red-200 hover:border-emerald-500 hover:text-emerald-700 text-xs font-semibold text-red-700 transition-colors"
                      >
                        <Check className="w-3 h-3" />
                        Lunasi {MONTH_NAMES[m - 1]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailStudent(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22]"
                >
                  Simpan Pembayaran Lunas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Admin Import Modal */}
      {isAdmin && (
        <TuitionImportModal
          open={importModalOpen}
          students={students}
          actorName={actorName}
          onClose={() => setImportModalOpen(false)}
          onConfirmImport={handleConfirmImport}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
