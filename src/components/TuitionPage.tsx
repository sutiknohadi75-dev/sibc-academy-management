import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileEdit,
  FileText,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  Save,
  Search,
  Send,
  Undo2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  PaymentMethod,
  Student,
  StudentPhotoMap,
  TuitionPayment,
  UserRole,
  WaAutoConfig,
} from '../types';
import {
  AGE_GROUPS,
  DEFAULT_MONTHLY_FEE,
  MONTH_NAMES,
  PAYMENT_METHODS,
  PAYMENT_YEARS,
} from '../types';
import { formatIndonesianDate, getStudentInitials } from '../utils/calculations';
import {
  getCurrentMonthWib,
  getCurrentWibTime,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';
import { downloadAnnualTuitionPdf } from '../utils/pdfExport';
import { AcademyLogo } from './AcademyLogo';
import { StudentPortalGate } from './StudentPortalGate';
import { TuitionImportModal } from './TuitionImportModal';
import { ParentGroupReminderModal } from './ParentGroupReminderModal';

interface TuitionPageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  payments: TuitionPayment[];
  role: UserRole;
  actorName: string;
  waAutoConfig: WaAutoConfig;
  onUpdateWaAutoConfig: (config: WaAutoConfig) => void;
  onUpdateStudent: (student: Student) => void;
  onUpsertPayment: (payment: TuitionPayment) => void;
  onBulkUpsertPayments: (
    records: TuitionPayment[]
  ) => Promise<{ syncedToSupabase: boolean }> | { syncedToSupabase: boolean };
  onDeletePayment: (uniqueKey: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

type TuitionStatusFilter = 'ALL' | 'PAID' | 'UNPAID' | 'ARREARS';
type TuitionViewTab = 'monthly' | 'whatsapp' | 'annual';

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function makePaymentKey(nomorId: string, tahun: number, bulan: number): string {
  return `${nomorId}_${tahun}_${bulan}`;
}

function normalizeWaPhone(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function buildWaLink(phone: string | undefined, message: string): string {
  const normalized = normalizeWaPhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

function buildPoliteWhatsAppMessage(params: {
  student: Student;
  bulan: number;
  tahun: number;
  currentPaid: boolean;
  priorUnpaidMonths: number[];
  monthlyFee: number;
  autoHPlusNote?: string;
}): string {
  const {
    student,
    bulan,
    tahun,
    currentPaid,
    priorUnpaidMonths,
    monthlyFee,
    autoHPlusNote,
  } = params;
  const bulanNama = MONTH_NAMES[bulan - 1];
  const hPlusLine = autoHPlusNote ? `\n(${autoHPlusNote})\n` : '';

  if (priorUnpaidMonths.length === 0) {
    return [
      `Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu Orang Tua/Wali dari *${student.nama}* (${student.kelompok}),`,
      '',
      `Semoga Bapak/Ibu sekeluarga selalu dalam keadaan sehat. Mohon izin mengingatkan dengan hormat terkait administrasi iuran bulanan *SGBA (Semen Gresik Basketball Academy)* periode *${bulanNama} ${tahun}* sebesar *${formatRupiah(monthlyFee)}*.${hPlusLine}`,
      '',
      `Apabila Bapak/Ibu sudah melakukan pembayaran, mohon abaikan pesan ini dan berkenan mengirimkan bukti transfer agar dapat kami catat.`,
      '',
      `Terima kasih banyak atas perhatian, dukungan, dan kerja sama Bapak/Ibu selama ini. Salam hangat, *Admin SGBA (Semen Gresik Basketball Academy)*.`,
    ].join('\n');
  }

  const daftarBulanTunggakan = priorUnpaidMonths
    .map((m) => `${MONTH_NAMES[m - 1]} ${tahun}`)
    .join(', ');
  const unpaidCount = priorUnpaidMonths.length + (currentPaid ? 0 : 1);
  const totalTagihan = unpaidCount * monthlyFee;

  const lines = [
    `Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu Orang Tua/Wali dari *${student.nama}* (${student.kelompok}),`,
    '',
    `Semoga Bapak/Ibu sekeluarga selalu dalam keadaan sehat. Mohon izin menginformasikan dengan hormat rincian administrasi iuran *SGBA (Semen Gresik Basketball Academy)* yang belum tercatat pada sistem kami:${hPlusLine}`,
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
  studentPhotos,
  payments,
  role,
  actorName,
  waAutoConfig,
  onUpdateWaAutoConfig,
  onUpdateStudent,
  onUpsertPayment,
  onBulkUpsertPayments,
  onDeletePayment,
  onNotify,
}) => {
  const isPublic = role === 'Umum';
  const isAdmin = role === 'Admin';

  const [publicStudent, setPublicStudent] = useState<Student | null>(null);
  const [activeTab, setActiveTab] = useState<TuitionViewTab>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<number>(() => getCurrentMonthWib());
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYearWib());
  const [search, setSearch] = useState('');
  const [kuFilter, setKuFilter] = useState('ALL');
  const [kelasFilter, setKelasFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<TuitionStatusFilter>('ALL');

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    activeStudents.forEach((s) => {
      if (s.kelas?.trim()) set.add(s.kelas.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeStudents]);

  const [annualStudentId, setAnnualStudentId] = useState<string>(
    activeStudents[0]?.nomor_id || students[0]?.nomor_id || ''
  );

  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [detailNominal, setDetailNominal] = useState<number>(DEFAULT_MONTHLY_FEE);
  const [detailMetode, setDetailMetode] = useState<PaymentMethod>('Transfer');
  const [detailTanggal, setDetailTanggal] = useState<string>(() => getTodayWibIsoDate());
  const [detailCatatan, setDetailCatatan] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [groupReminderOpen, setGroupReminderOpen] = useState(false);
  const [exportingAnnualPdf, setExportingAnnualPdf] = useState(false);

  // Inline WA number quick editor in WA tab
  const [waDrafts, setWaDrafts] = useState<Record<string, string>>({});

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
          row.student.nomor_id.toLowerCase().includes(q) ||
          (row.student.kelas || '').toLowerCase().includes(q) ||
          (row.student.nama_jersey || '').toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      if (kuFilter !== 'ALL' && row.student.kelompok !== kuFilter) return false;
      if (kelasFilter !== 'ALL' && (row.student.kelas || '') !== kelasFilter) return false;
      if (statusFilter === 'PAID' && !row.isPaid) return false;
      if (statusFilter === 'UNPAID' && row.isPaid) return false;
      if (statusFilter === 'ARREARS' && row.priorUnpaidMonths.length === 0) return false;
      return true;
    });
  }, [studentRows, search, kuFilter, kelasFilter, statusFilter]);

  // Auto H+5 calculation based on WIB date
  const todayIso = getTodayWibIsoDate();
  const todayDay = Number(todayIso.split('-')[2] || 1);
  const todayMonth = getCurrentMonthWib();
  const todayYear = getCurrentYearWib();
  const triggerDay = Math.min(28, waAutoConfig.dueDay + waAutoConfig.delayDays);
  const isPeriodPastAutoTrigger =
    selectedYear < todayYear ||
    (selectedYear === todayYear && selectedMonth < todayMonth) ||
    (selectedYear === todayYear && selectedMonth === todayMonth && todayDay >= triggerDay);

  const waQueueRows = useMemo(() => {
    return studentRows.filter((r) => !r.isPaid || r.priorUnpaidMonths.length > 0);
  }, [studentRows]);

  const handleQuickToggle = (
    student: Student,
    month: number,
    existing?: TuitionPayment
  ) => {
    if (!isAdmin) return;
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
    if (!detailStudent || !isAdmin) return;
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

  const handleSaveStudentWa = (stu: Student) => {
    const draft = (waDrafts[stu.nomor_id] ?? stu.no_whatsapp ?? '').trim();
    onUpdateStudent({
      ...stu,
      no_whatsapp: draft || undefined,
    });
    onNotify(`Nomor WhatsApp ${stu.nama} berhasil disimpan ke Database Siswa.`, 'success');
  };

  const handleMarkWaSent = (nomorId: string, studentName: string) => {
    const sendKey = `${nomorId}_${selectedYear}_${selectedMonth}`;
    onUpdateWaAutoConfig({
      ...waAutoConfig,
      lastSentMap: {
        ...waAutoConfig.lastSentMap,
        [sendKey]: `${getTodayWibIsoDate()} ${getCurrentWibTime()}`,
      },
    });
    onNotify(`Pengiriman WA untuk ${studentName} dicatat sebagai terkirim.`, 'success');
  };

  const handleMarkAllEligibleSent = () => {
    const updatedMap = { ...waAutoConfig.lastSentMap };
    const stamp = `${getTodayWibIsoDate()} ${getCurrentWibTime()}`;
    let count = 0;
    waQueueRows.forEach((row) => {
      if (row.student.no_whatsapp) {
        const sendKey = `${row.student.nomor_id}_${selectedYear}_${selectedMonth}`;
        if (!updatedMap[sendKey]) {
          updatedMap[sendKey] = stamp;
          count += 1;
        }
      }
    });
    onUpdateWaAutoConfig({
      ...waAutoConfig,
      lastSentMap: updatedMap,
    });
    onNotify(
      count > 0
        ? `${count} antrean pengingat WA otomatis H+${waAutoConfig.delayDays} berhasil ditandai terkirim.`
        : 'Semua siswa bernomor WA dalam antrean sudah tercatat terkirim.',
      'success'
    );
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

  const annualStudent = useMemo(() => {
    if (isPublic) return publicStudent;
    return (
      students.find((s) => s.nomor_id === annualStudentId) || activeStudents[0] || null
    );
  }, [isPublic, publicStudent, students, activeStudents, annualStudentId]);

  const annualReportRows = useMemo(() => {
    if (!annualStudent) return [];
    return MONTH_NAMES.map((monthName, idx) => {
      const m = idx + 1;
      const key = makePaymentKey(annualStudent.nomor_id, selectedYear, m);
      const payment = paymentByKey.get(key);
      return {
        bulan: m,
        monthName,
        payment,
      };
    });
  }, [annualStudent, selectedYear, paymentByKey]);

  const annualTotals = useMemo(() => {
    let paidMonths = 0;
    let totalPaid = 0;
    let unpaidMonths = 0;
    annualReportRows.forEach((r) => {
      if (r.payment) {
        paidMonths += 1;
        totalPaid += r.payment.nominal;
      } else {
        unpaidMonths += 1;
      }
    });
    return {
      paidMonths,
      totalPaid,
      unpaidMonths,
      unpaidEstimate: unpaidMonths * DEFAULT_MONTHLY_FEE,
    };
  }, [annualReportRows]);

  // Public role gate: require student ID or camera barcode scan first
  if (isPublic && !publicStudent) {
    return (
      <StudentPortalGate
        title="Laporan Iuran Siswa SGBA"
        subtitle="Masukkan Nomor ID atau pindai barcode kartu anggota untuk melihat status & laporan iuran tahunan siswa."
        students={students}
        onVerified={(matched) => {
          setPublicStudent(matched);
          setActiveTab('annual');
        }}
      />
    );
  }

  const monthLabel = MONTH_NAMES[selectedMonth - 1];
  const effectiveTab: TuitionViewTab = isPublic ? 'annual' : activeTab;

  return (
    <div className="space-y-5">
      {/* Top Navigation & Period Bar (hidden on print) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#142157]">
              {isPublic && publicStudent
                ? `Laporan Iuran Siswa — ${publicStudent.nama}`
                : `Administrasi Iuran Siswa — ${monthLabel} ${selectedYear}`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isPublic
                ? `Laporan resmi 12 bulan tahun ${selectedYear} lengkap dengan catatan & referensi bukti transfer`
                : `Nominal standar ${formatRupiah(DEFAULT_MONTHLY_FEE)} / bulan · Kirim WA Manual & Otomatis H+${waAutoConfig.delayDays} · Laporan Tahunan PDF`}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2.5 shrink-0">
            {isPublic && (
              <button
                type="button"
                onClick={() => setPublicStudent(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 h-[38px]"
              >
                <LogOut className="w-3.5 h-3.5 text-[#C8232C]" />
                Ganti ID Siswa
              </button>
            )}
            {isAdmin && effectiveTab !== 'annual' && (
              <button
                type="button"
                onClick={() => setGroupReminderOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-sm whitespace-nowrap h-[38px]"
                title={`Buat pesan pengingat iuran belum lunas ${monthLabel} ${selectedYear} untuk Grup Orang Tua`}
              >
                <Users className="w-3.5 h-3.5" />
                Ingatkan Grup Orang Tua
                {kpis.unpaidCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-mono tabular-nums">
                    {kpis.unpaidCount}
                  </span>
                )}
              </button>
            )}
            {isAdmin && effectiveTab === 'monthly' && (
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#142157] hover:bg-slate-800 text-white text-xs font-semibold transition-colors shadow-sm whitespace-nowrap h-[38px]"
              >
                <Upload className="w-3.5 h-3.5 text-[#FCA5A5]" />
                Import Data Iuran
              </button>
            )}
            {effectiveTab !== 'annual' && (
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
            )}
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

        {/* Sub-Navigation Tabs inside Iuran Siswa (Staff Only) */}
        {!isPublic && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === 'monthly'
                  ? 'bg-[#142157] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              Data Iuran Bulanan
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('whatsapp')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === 'whatsapp'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Kirim WA (Manual & Otomatis H+{waAutoConfig.delayDays})
              {waQueueRows.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-md bg-white/20 text-[10px] font-mono">
                  {waQueueRows.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('annual')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === 'annual'
                  ? 'bg-[#C8232C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Laporan Iuran Tahunan (Kop PDF)
            </button>
          </div>
        )}
      </div>

      {/* =====================================================================
          TAB 1: MONTHLY TUITION TABLE (EXISTING CORE + ANNUAL REPORT JUMP)
      ====================================================================== */}
      {effectiveTab === 'monthly' && (
        <>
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
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p className="text-xs text-slate-500 tabular-nums">
                    Estimasi {formatRupiah(kpis.unpaidCount * DEFAULT_MONTHLY_FEE)}
                  </p>
                  {isAdmin && kpis.unpaidCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setGroupReminderOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Ingatkan Grup
                    </button>
                  )}
                </div>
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
              <div className="relative lg:col-span-4">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, No Induk, kelas, atau No Jersey..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div className="lg:col-span-2">
                <select
                  value={kelasFilter}
                  onChange={(e) => setKelasFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                >
                  <option value="ALL">Semua Kelas</option>
                  {availableClasses.map((kls) => (
                    <option key={kls} value={kls}>
                      {kls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  value={kuFilter}
                  onChange={(e) => setKuFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                >
                  <option value="ALL">Semua KU</option>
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
                      const {
                        student,
                        currentPayment,
                        isPaid,
                        priorUnpaidMonths,
                        arrearsAmount,
                      } = row;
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
                      const waUrl = buildWaLink(student.no_whatsapp, waText);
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
                              {student.nomor_punggung ? `#${student.nomor_punggung} · ` : ''}No Induk{' '}
                              {student.nomor_id}
                              {student.no_whatsapp ? ` · WA ${student.no_whatsapp}` : ''}
                            </p>
                          </td>

                          <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                            <div>{student.kelompok}</div>
                            {student.kelas && (
                              <span className="inline-block mt-0.5 text-[10px] font-semibold text-[#142157] bg-[#F5F7FC] border border-slate-200 px-1.5 py-0.5 rounded">
                                {student.kelas}
                              </span>
                            )}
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
                              {isAdmin && (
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
                              )}

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => openDetailModal(student, currentPayment)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors"
                                >
                                  <FileEdit className="w-3.5 h-3.5" />
                                  Detail
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setAnnualStudentId(student.nomor_id);
                                  setActiveTab('annual');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-[#F5F7FC] hover:bg-[#142157] hover:text-white text-xs font-semibold text-[#142157] transition-colors"
                                title="Lihat Laporan Tahunan (Kop PDF)"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                Tahunan
                              </button>

                              {needsWaBilling && (
                                <>
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                                    title={
                                      student.no_whatsapp
                                        ? `Kirim WA ke ${student.no_whatsapp}`
                                        : 'Kirim WA (nomor belum diisi di database)'
                                    }
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    WA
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
        </>
      )}

      {/* =====================================================================
          TAB 2: WHATSAPP NAVIGATION (MANUAL & OTOMATIS H+5)
      ====================================================================== */}
      {effectiveTab === 'whatsapp' && (
        <div className="space-y-5">
          {/* Auto H+5 Configuration Card */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-[#142157]">
                    Pengaturan Pengiriman WA Otomatis (H+{waAutoConfig.delayDays})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Sistem otomatis menjadwalkan pengingat WA{' '}
                    <strong>{waAutoConfig.delayDays} hari setelah tanggal jatuh tempo</strong>{' '}
                    menggunakan nomor WhatsApp dari Database Siswa.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onUpdateWaAutoConfig({
                    ...waAutoConfig,
                    enabled: !waAutoConfig.enabled,
                  })
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                  waAutoConfig.enabled
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                }`}
              >
                {waAutoConfig.enabled ? 'Auto H+5: AKTIF' : 'Auto H+5: NONAKTIF'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F5F7FC] border border-slate-200">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Tanggal Jatuh Tempo Setiap Bulan
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={waAutoConfig.dueDay}
                  onChange={(e) =>
                    onUpdateWaAutoConfig({
                      ...waAutoConfig,
                      dueDay: Math.max(1, Math.min(25, Number(e.target.value) || 10)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold text-[#142157]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Batas bayar tgl <strong>{waAutoConfig.dueDay}</strong> tiap bulan
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Jeda Kirim Otomatis (Hari Setelah Jatuh Tempo)
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={waAutoConfig.delayDays}
                  onChange={(e) =>
                    onUpdateWaAutoConfig({
                      ...waAutoConfig,
                      delayDays: Math.max(1, Math.min(15, Number(e.target.value) || 5)),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold text-[#C8232C]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Otomatis aktif pada tgl <strong>{triggerDay}</strong> (H+
                  {waAutoConfig.delayDays})
                </p>
              </div>

              <div className="flex flex-col justify-between rounded-xl bg-white p-3 border border-slate-200">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Status Jadwal ({monthLabel} {selectedYear})
                  </p>
                  <p
                    className={`text-sm font-extrabold mt-0.5 ${
                      waAutoConfig.enabled && isPeriodPastAutoTrigger
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {!waAutoConfig.enabled
                      ? 'Mode Manual Saja'
                      : isPeriodPastAutoTrigger
                        ? `SIAP KIRIM (Melewati H+${waAutoConfig.delayDays})`
                        : `Menunggu Tgl ${triggerDay} ${monthLabel}`}
                  </p>
                </div>
                {waAutoConfig.enabled && isPeriodPastAutoTrigger && waQueueRows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllEligibleSent}
                    className="mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Proses Antrean Otomatis H+{waAutoConfig.delayDays}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* WhatsApp Queue & Manual Send Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-base font-bold text-[#142157]">
                  Antrean Tagihan WhatsApp — {monthLabel} {selectedYear}
                </h4>
                <p className="text-xs text-slate-500">
                  Isi/perbarui nomor WhatsApp langsung di sini (tersinkron ke Database Siswa)
                  lalu kirim secara manual atau melalui antrean otomatis H+
                  {waAutoConfig.delayDays}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setGroupReminderOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Rekap untuk Grup Orang Tua
                  </button>
                )}
                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg tabular-nums">
                  {waQueueRows.length} Siswa Perlu Pengingat
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                    <th className="py-3 px-4">SISWA & KU</th>
                    <th className="py-3 px-4">NO. WHATSAPP (DATABASE)</th>
                    <th className="py-3 px-4">TAGIHAN</th>
                    <th className="py-3 px-4">STATUS AUTO H+{waAutoConfig.delayDays}</th>
                    <th className="py-3 px-4 text-right">KIRIM WA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {waQueueRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-emerald-700 font-semibold text-xs">
                        Semua siswa sudah lunas untuk periode {monthLabel} {selectedYear}!
                      </td>
                    </tr>
                  ) : (
                    waQueueRows.map((row) => {
                      const { student, isPaid, priorUnpaidMonths } = row;
                      const sendKey = `${student.nomor_id}_${selectedYear}_${selectedMonth}`;
                      const lastSent = waAutoConfig.lastSentMap[sendKey];
                      const currentDraft =
                        waDrafts[student.nomor_id] !== undefined
                          ? waDrafts[student.nomor_id]
                          : student.no_whatsapp || '';
                      const isDirty = currentDraft.trim() !== (student.no_whatsapp || '');
                      const unpaidCount = priorUnpaidMonths.length + (isPaid ? 0 : 1);
                      const waText = buildPoliteWhatsAppMessage({
                        student,
                        bulan: selectedMonth,
                        tahun: selectedYear,
                        currentPaid: isPaid,
                        priorUnpaidMonths,
                        monthlyFee: DEFAULT_MONTHLY_FEE,
                        autoHPlusNote: waAutoConfig.enabled
                          ? `Pengingat Otomatis H+${waAutoConfig.delayDays} dari jatuh tempo tgl ${waAutoConfig.dueDay}`
                          : undefined,
                      });
                      const waUrl = buildWaLink(currentDraft || student.no_whatsapp, waText);

                      return (
                        <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{student.nama}</p>
                            <p className="text-[11px] text-slate-500">
                              {student.kelompok} · ID {student.nomor_id}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 max-w-[230px]">
                              <div className="relative flex-1">
                                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="tel"
                                  value={currentDraft}
                                  onChange={(e) =>
                                    setWaDrafts((prev) => ({
                                      ...prev,
                                      [student.nomor_id]: e.target.value,
                                    }))
                                  }
                                  placeholder="0812xxxxxxxx"
                                  className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                                />
                              </div>
                              {isDirty && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveStudentWa(student)}
                                  className="p-1.5 rounded-lg bg-[#142157] text-white hover:bg-[#1E327D]"
                                  title="Simpan nomor WA ke Database Siswa"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            <span className="font-mono font-bold text-red-700 block">
                              {formatRupiah(unpaidCount * DEFAULT_MONTHLY_FEE)}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {unpaidCount} bulan belum lunas
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            {lastSent ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
                                <CheckCircle2 className="w-3 h-3" />
                                Terkirim ({lastSent})
                              </span>
                            ) : waAutoConfig.enabled && isPeriodPastAutoTrigger ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-[#C8232C] font-bold text-[11px]">
                                <BellRing className="w-3 h-3" />
                                Siap Kirim H+{waAutoConfig.delayDays}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold text-[11px]">
                                <Clock className="w-3 h-3" />
                                Menunggu Tgl {triggerDay}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  handleMarkWaSent(student.nomor_id, student.nama)
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                Kirim Manual WA
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyWa(student.nomor_id, waText, student.nama)
                                }
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
                                title="Salin teks pesan WA"
                              >
                                {copiedId === student.nomor_id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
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
        </div>
      )}

      {/* =====================================================================
          TAB 3: ANNUAL PER-STUDENT TUITION REPORT WITH OFFICIAL KOP PDF STYLE
      ====================================================================== */}
      {effectiveTab === 'annual' && (
        <div className="space-y-4">
          {/* Student Selector & Print Toolbar */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-wrap items-end justify-between gap-3 no-print">
            {!isPublic && (
              <div className="flex-1 min-w-[240px]">
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Pilih Siswa untuk Laporan Tahunan ({selectedYear})
                </label>
                <select
                  value={annualStudent?.nomor_id || ''}
                  onChange={(e) => setAnnualStudentId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.nomor_id}>
                      {s.nama} — {s.nomor_id} ({s.kelompok})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={async () => {
                if (!annualStudent || exportingAnnualPdf) return;
                setExportingAnnualPdf(true);
                try {
                  const filename = await downloadAnnualTuitionPdf({
                    student: annualStudent,
                    studentPhoto: studentPhotos[annualStudent.nomor_id],
                    selectedYear,
                    rows: annualReportRows,
                    totals: annualTotals,
                  });
                  onNotify(`Berhasil mengunduh PDF Laporan Iuran: ${filename}`, 'success');
                } catch {
                  onNotify('Gagal membuat file PDF Laporan Iuran Tahunan.', 'error');
                } finally {
                  setExportingAnnualPdf(false);
                }
              }}
              disabled={!annualStudent || exportingAnnualPdf}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
            >
              {exportingAnnualPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {exportingAnnualPdf
                ? 'Menyiapkan PDF...'
                : 'Cetak / Unduh PDF Laporan Tahunan'}
            </button>
          </div>

          {/* Printable A4 Official Kop Annual Tuition Sheet */}
          {annualStudent && (
            <article className="print-only-sheet max-w-[210mm] mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden text-slate-900">
              {/* Official SGBA Kop Surat (matches Report Card A4) */}
              <div className="bg-[#142157] text-white px-6 py-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <AcademyLogo size="lg" variant="shield" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                      OFFICIAL ANNUAL TUITION STATEMENT
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-tight">
                      SGBA
                    </h2>
                    <p className="text-xs sm:text-sm font-semibold text-blue-100">
                      Semen Gresik Basketball Academy
                    </p>
                    <p className="text-[11px] text-blue-200/80 mt-0.5">
                      Laporan Pembayaran Iuran Tahunan · Periode Januari – Desember {selectedYear}
                    </p>
                  </div>
                </div>

                {/* Student Photo Frame */}
                <div className="w-[68px] h-[82px] rounded-xl bg-white p-1 shrink-0 shadow-md overflow-hidden border-2 border-[#FCA5A5]/60">
                  {studentPhotos[annualStudent.nomor_id] ? (
                    <img
                      src={studentPhotos[annualStudent.nomor_id]}
                      alt={annualStudent.nama}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-lg"
                    />
                  ) : (
                    <div className="w-full h-full rounded-lg bg-gradient-to-br from-[#142157] to-[#C8232C] flex flex-col items-center justify-center text-white">
                      <span className="text-base font-extrabold leading-none">
                        {getStudentInitials(annualStudent.nama)}
                      </span>
                      <span className="text-[8px] font-bold tracking-widest text-blue-100 mt-1">
                        SGBA
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <div className="h-1.5 bg-[#C8232C]" />

              <div className="p-5 sm:p-6 space-y-5">
                {/* Student Biodata Box */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 text-xs">
                  <div>
                    <p className="text-[10px] text-slate-500">Nomor ID</p>
                    <p className="font-mono font-bold text-[#142157]">
                      {annualStudent.nomor_id}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] text-slate-500">Nama Lengkap Siswa</p>
                    <p className="font-bold text-slate-900">{annualStudent.nama}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">No. Punggung</p>
                    <p className="font-mono font-bold text-slate-800">
                      #{annualStudent.nomor_punggung}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Kelompok Umur (KU)</p>
                    <p className="font-bold text-[#C8232C]">{annualStudent.kelompok}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Posisi</p>
                    <p className="font-semibold text-slate-800">
                      {annualStudent.posisi || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">No. WhatsApp</p>
                    <p className="font-mono font-semibold text-slate-800">
                      {annualStudent.no_whatsapp || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Tahun Laporan</p>
                    <p className="font-mono font-extrabold text-[#142157]">
                      {selectedYear}
                    </p>
                  </div>
                </div>

                {/* 12-Month Official Table with Catatan / Referensi Bukti Transfer */}
                <div className="overflow-x-auto border border-slate-300 rounded-xl">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#142157] text-white text-[10px] font-bold tracking-wider">
                        <th className="py-2.5 px-3 text-center w-10">NO</th>
                        <th className="py-2.5 px-3 text-left">BULAN</th>
                        <th className="py-2.5 px-3 text-center">STATUS</th>
                        <th className="py-2.5 px-3 text-right">NOMINAL</th>
                        <th className="py-2.5 px-3 text-left">TGL BAYAR / METODE</th>
                        <th className="py-2.5 px-3 text-left">
                          CATATAN / REFERENSI BUKTI TRANSFER
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {annualReportRows.map((row) => {
                        const pay = row.payment;
                        return (
                          <tr key={row.bulan} className="even:bg-slate-50/50">
                            <td className="py-2 px-3 text-center font-mono font-semibold text-slate-500">
                              {row.bulan}
                            </td>
                            <td className="py-2 px-3 font-bold text-[#142157] whitespace-nowrap">
                              {row.monthName} {selectedYear}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              {pay ? (
                                <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                                  LUNAS
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-semibold text-[10px]">
                                  BELUM BAYAR
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              {pay ? (
                                <span className="text-slate-900">
                                  {formatRupiah(pay.nominal)}
                                </span>
                              ) : (
                                <span className="text-slate-400">
                                  {formatRupiah(DEFAULT_MONTHLY_FEE)}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-[11px] whitespace-nowrap text-slate-700">
                              {pay ? (
                                <>
                                  <span className="font-semibold">
                                    {formatIndonesianDate(pay.tanggal_bayar)}
                                  </span>
                                  <span className="text-slate-500"> · {pay.metode}</span>
                                </>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-700">
                              {pay?.catatan ? (
                                <span className="font-medium text-slate-800">
                                  {pay.catatan}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">
                                  {pay ? 'Tidak ada catatan tambahan' : 'Belum ada pembayaran'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#142157] text-white font-bold text-xs">
                        <td colSpan={3} className="py-2.5 px-3">
                          RINGKASAN TAHUN {selectedYear} ({annualTotals.paidMonths}/12 Bulan Lunas)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-300">
                          {formatRupiah(annualTotals.totalPaid)}
                        </td>
                        <td colSpan={2} className="py-2.5 px-3 text-right font-mono text-[11px] text-[#FCA5A5]">
                          Sisa Belum Lunas ({annualTotals.unpaidMonths} bln):{' '}
                          {formatRupiah(annualTotals.unpaidEstimate)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Official Signature Block */}
                <div className="pt-4 grid grid-cols-2 gap-8 text-center text-xs print-break-avoid">
                  <div className="space-y-12">
                    <div>
                      <p className="text-[11px] text-slate-500">Diverifikasi oleh,</p>
                      <p className="font-bold text-slate-900">Admin Keuangan SGBA</p>
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                        Bendahara / Admin SGBA
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Semen Gresik Basketball Academy
                      </p>
                    </div>
                  </div>
                  <div className="space-y-12">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Gresik, {formatIndonesianDate(new Date().toISOString())}
                      </p>
                      <p className="font-bold text-slate-900">Mengetahui, Koordinator</p>
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                        Koordinator SGBA
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Semen Gresik Basketball Academy
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          )}
        </div>
      )}

      {/* Payment Detail Modal */}
      {detailStudent && detailRow && isAdmin && (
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
                  placeholder="Contoh: Transfer BCA a.n. Orang Tua, Ref TRF-BCA-2026..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                />
              </div>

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

      {/* Admin Parent Group Reminder Modal */}
      {isAdmin && (
        <ParentGroupReminderModal
          open={groupReminderOpen}
          onClose={() => setGroupReminderOpen(false)}
          students={activeStudents}
          payments={payments}
          initialMonth={selectedMonth}
          initialYear={selectedYear}
          initialKuFilter={kuFilter}
          initialKelasFilter={kelasFilter}
          availableClasses={availableClasses}
          dueDay={waAutoConfig.dueDay}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
