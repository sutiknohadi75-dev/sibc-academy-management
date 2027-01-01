import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Award,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CoachAttendanceLog,
  CoachPaymentCategory,
  CoachPayrollRecord,
  CoachProfile,
} from '../types';
import {
  MONTH_NAMES,
  normalizeCoachPaymentCategory,
  PAYMENT_YEARS,
} from '../types';
import {
  formatDynamicAge,
  formatIndonesianDate,
  getStudentInitials,
  normalizeBirthDateIso,
} from '../utils/calculations';
import {
  downloadCoachAttendanceClarificationPdf,
  downloadCoachPayrollAllPdf,
  downloadCoachPayrollSlipPdf,
} from '../utils/pdfExport';
import { getCurrentYearWib, getTodayWibIsoDate } from '../utils/wibTime';
import { AcademyLogo } from './AcademyLogo';

interface CoachPayrollPageProps {
  coaches: CoachProfile[];
  attendanceLogs: CoachAttendanceLog[];
  payrollRecords: CoachPayrollRecord[];
  onUpdateCoachProfile: (coach: CoachProfile) => void;
  onUpsertPayroll: (record: CoachPayrollRecord) => void;
  onDeletePayroll?: (id: string) => void;
  onBulkImportPayroll: (
    updatedCoaches: CoachProfile[],
    updatedRecords: CoachPayrollRecord[]
  ) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

type PayrollReportMode = 'all' | 'attendance' | 'individual';
type PayrollPaymentSection = 'rutin' | 'non-rutin';
type NonRutinFilter = 'all' | 'private' | 'event';

interface NonRutinFormState {
  editingId: string | null;
  editingUniqueKey: string | null;
  kategori: 'private' | 'event';
  coach_id: string;
  judul_kegiatan: string;
  tanggal_kegiatan: string;
  jumlah_hadir: string;
  fee_per_coming: string;
  manual_total: string;
  use_manual_total: boolean;
  status: 'Lunas' | 'Belum Dibayar';
  catatan: string;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

export const CoachPayrollPage: React.FC<CoachPayrollPageProps> = ({
  coaches,
  attendanceLogs,
  payrollRecords,
  onUpdateCoachProfile,
  onUpsertPayroll,
  onDeletePayroll,
  onBulkImportPayroll,
  onNotify,
}) => {
  // Default to December of current year so user immediately sees 100% dummy data
  const [selectedMonth, setSelectedMonth] = useState<number>(12);
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYearWib());
  const [paymentSection, setPaymentSection] = useState<PayrollPaymentSection>('rutin');
  const [nonRutinFilter, setNonRutinFilter] = useState<NonRutinFilter>('all');
  const [reportMode, setReportMode] = useState<PayrollReportMode>('all');
  const [selectedCoachId, setSelectedCoachId] = useState<string>(coaches[0]?.id || '');
  const [exportingPdf, setExportingPdf] = useState(false);

  // Modal state for adding/editing Non-Rutin (Private / Event) coach payments
  const [nonRutinModalOpen, setNonRutinModalOpen] = useState(false);
  const [nonRutinForm, setNonRutinForm] = useState<NonRutinFormState>({
    editingId: null,
    editingUniqueKey: null,
    kategori: 'private',
    coach_id: coaches[0]?.id || '',
    judul_kegiatan: '',
    tanggal_kegiatan: getTodayWibIsoDate(),
    jumlah_hadir: '1',
    fee_per_coming: '100000',
    manual_total: '100000',
    use_manual_total: false,
    status: 'Lunas',
    catatan: '',
  });

  // Draft input strings while admin is typing manual fee or manual nominal on Rutin table/slip
  const [manualNominalDrafts, setManualNominalDrafts] = useState<Record<string, string>>({});
  const [manualFeeDrafts, setManualFeeDrafts] = useState<Record<string, string>>({});

  const importRef = useRef<HTMLInputElement | null>(null);
  const photoUploadCoachIdRef = useRef<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const monthLabel = MONTH_NAMES[selectedMonth - 1];

  const payrollByKey = useMemo(() => {
    const map = new Map<string, CoachPayrollRecord>();
    payrollRecords.forEach((r) => {
      const cat = normalizeCoachPaymentCategory(r.kategori, r.unique_key);
      if (cat === 'rutin') {
        map.set(r.unique_key, r);
      }
    });
    return map;
  }, [payrollRecords]);

  // Non-Rutin (Private & Event) payroll entries for selected month & year
  const nonRutinRecordsForPeriod = useMemo(() => {
    return payrollRecords
      .filter((r) => {
        const cat = normalizeCoachPaymentCategory(r.kategori, r.unique_key);
        return (
          (cat === 'private' || cat === 'event') &&
          r.tahun === selectedYear &&
          r.bulan === selectedMonth
        );
      })
      .sort((a, b) =>
        (b.tanggal_kegiatan || b.tanggal_bayar || '').localeCompare(
          a.tanggal_kegiatan || a.tanggal_bayar || ''
        )
      );
  }, [payrollRecords, selectedYear, selectedMonth]);

  const filteredNonRutinRecords = useMemo(() => {
    if (nonRutinFilter === 'all') return nonRutinRecordsForPeriod;
    return nonRutinRecordsForPeriod.filter(
      (r) => normalizeCoachPaymentCategory(r.kategori, r.unique_key) === nonRutinFilter
    );
  }, [nonRutinRecordsForPeriod, nonRutinFilter]);

  const nonRutinTotals = useMemo(() => {
    let privateTotal = 0;
    let privatePaid = 0;
    let privateCount = 0;
    let eventTotal = 0;
    let eventPaid = 0;
    let eventCount = 0;
    let paidCount = 0;

    nonRutinRecordsForPeriod.forEach((r) => {
      const cat = normalizeCoachPaymentCategory(r.kategori, r.unique_key);
      const amount = Number(r.total_gaji) || 0;
      if (r.status === 'Lunas') paidCount += 1;
      if (cat === 'private') {
        privateCount += 1;
        privateTotal += amount;
        if (r.status === 'Lunas') privatePaid += amount;
      } else if (cat === 'event') {
        eventCount += 1;
        eventTotal += amount;
        if (r.status === 'Lunas') eventPaid += amount;
      }
    });

    const totalAmount = privateTotal + eventTotal;
    const totalPaid = privatePaid + eventPaid;
    return {
      count: nonRutinRecordsForPeriod.length,
      paidCount,
      privateCount,
      privateTotal,
      privatePaid,
      eventCount,
      eventTotal,
      eventPaid,
      totalAmount,
      totalPaid,
      totalPending: Math.max(0, totalAmount - totalPaid),
    };
  }, [nonRutinRecordsForPeriod]);

  // Combine 16 coaches + monthly attendance logs + payroll status
  const coachSummaryRows = useMemo(() => {
    return coaches.map((coach) => {
      const logsForCoach = attendanceLogs
        .filter((l) => l.coach_id === coach.id && l.tanggal.startsWith(monthPrefix))
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

      const hadirLogs = logsForCoach.filter((l) => l.status === 'Hadir');
      const izinLogs = logsForCoach.filter((l) => l.status === 'Izin');
      const tidakHadirLogs = logsForCoach.filter((l) => l.status === 'Tidak Hadir');
      const uniqueKey = `${coach.id}_${selectedYear}_${selectedMonth}`;
      const savedPayroll = payrollByKey.get(uniqueKey);

      const totalSesi = Math.max(logsForCoach.length, savedPayroll?.jumlah_hadir ?? 12, 12);
      const jumlahHadir =
        logsForCoach.length > 0
          ? hadirLogs.length
          : (savedPayroll?.jumlah_hadir ?? 0);
      const jumlahIzin = izinLogs.length;
      const jumlahTidakHadir = tidakHadirLogs.length;
      const extractDay = (isoDate: string) => isoDate.split('-')[2] || isoDate;
      const hadirDates = hadirLogs.map((l) => extractDay(l.tanggal));
      const izinDates = izinLogs.map((l) => extractDay(l.tanggal));
      const tidakHadirDates = tidakHadirLogs.map((l) => extractDay(l.tanggal));

      const feePerComing = savedPayroll?.fee_per_coming ?? coach.fee_per_coming;
      const autoTotalBayar = jumlahHadir * feePerComing;
      const savedAutoTotal = savedPayroll
        ? savedPayroll.jumlah_hadir * savedPayroll.fee_per_coming
        : null;
      const isManualTotal =
        savedPayroll !== undefined &&
        Number.isFinite(Number(savedPayroll.total_gaji)) &&
        savedPayroll.total_gaji !== savedAutoTotal;
      const totalBayar = isManualTotal ? Number(savedPayroll.total_gaji) : autoTotalBayar;
      const attendancePct =
        totalSesi > 0 ? Math.min(100, Math.round((jumlahHadir / totalSesi) * 100)) : 0;

      return {
        coach,
        uniqueKey,
        logsForCoach,
        jumlahHadir,
        jumlahIzin,
        jumlahTidakHadir,
        hadirDates,
        izinDates,
        tidakHadirDates,
        totalSesi,
        attendancePct,
        feePerComing,
        autoTotalBayar,
        isManualTotal,
        totalBayar,
        status: savedPayroll?.status ?? 'Belum Dibayar',
        tanggalBayar: savedPayroll?.tanggal_bayar || '',
        catatan: savedPayroll?.catatan || '',
        savedPayroll,
      };
    });
  }, [coaches, attendanceLogs, monthPrefix, selectedYear, selectedMonth, payrollByKey]);

  const totals = useMemo(() => {
    let totalSessions = 0;
    let totalIzin = 0;
    let totalTidakHadir = 0;
    let totalPctSum = 0;
    let totalAmount = 0;
    let paidCoaches = 0;
    let totalPaidAmount = 0;
    coachSummaryRows.forEach((r) => {
      totalSessions += r.jumlahHadir;
      totalIzin += r.jumlahIzin;
      totalTidakHadir += r.jumlahTidakHadir;
      totalPctSum += r.attendancePct;
      totalAmount += r.totalBayar;
      if (r.status === 'Lunas') {
        paidCoaches += 1;
        totalPaidAmount += r.totalBayar;
      }
    });
    const avgAttendancePct =
      coachSummaryRows.length > 0 ? Math.round(totalPctSum / coachSummaryRows.length) : 0;
    return {
      totalSessions,
      totalIzin,
      totalTidakHadir,
      avgAttendancePct,
      totalAmount,
      paidCoaches,
      totalPaidAmount,
    };
  }, [coachSummaryRows]);

  const selectedIndividualRow = useMemo(() => {
    return (
      coachSummaryRows.find((r) => r.coach.id === selectedCoachId) ||
      coachSummaryRows[0] ||
      null
    );
  }, [coachSummaryRows, selectedCoachId]);

  const selectedIndividualNonRutin = useMemo(() => {
    if (!selectedIndividualRow) return [];
    return nonRutinRecordsForPeriod.filter(
      (r) => r.coach_id === selectedIndividualRow.coach.id
    );
  }, [nonRutinRecordsForPeriod, selectedIndividualRow]);

  const selectedIndividualNonRutinTotal = useMemo(
    () => selectedIndividualNonRutin.reduce((sum, r) => sum + (Number(r.total_gaji) || 0), 0),
    [selectedIndividualNonRutin]
  );

  const openNonRutinModal = (
    defaultCategory: 'private' | 'event' = 'private',
    defaultCoachId?: string,
    editingRecord?: CoachPayrollRecord
  ) => {
    if (editingRecord) {
      const cat = normalizeCoachPaymentCategory(
        editingRecord.kategori,
        editingRecord.unique_key
      );
      const editSessions = editingRecord.jumlah_hadir || 1;
      const editFee = editingRecord.fee_per_coming || editingRecord.total_gaji || 0;
      const editTotal = editingRecord.total_gaji || editSessions * editFee;
      const wasManual = editTotal !== editSessions * editFee;
      setNonRutinForm({
        editingId: editingRecord.id,
        editingUniqueKey: editingRecord.unique_key,
        kategori: cat === 'event' ? 'event' : 'private',
        coach_id: editingRecord.coach_id,
        judul_kegiatan: editingRecord.judul_kegiatan || '',
        tanggal_kegiatan:
          editingRecord.tanggal_kegiatan ||
          editingRecord.tanggal_bayar ||
          `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`,
        jumlah_hadir: String(editSessions),
        fee_per_coming: String(editFee),
        manual_total: String(editTotal),
        use_manual_total: wasManual,
        status: editingRecord.status,
        catatan: editingRecord.catatan || '',
      });
    } else {
      const chosenCoachId = defaultCoachId || selectedCoachId || coaches[0]?.id || '';
      const coachObj = coaches.find((c) => c.id === chosenCoachId);
      const todayIso = getTodayWibIsoDate();
      const defaultDate = todayIso.startsWith(monthPrefix)
        ? todayIso
        : `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
      const defaultFee =
        defaultCategory === 'event'
          ? Math.max(coachObj?.fee_per_coming || 60000, 150000)
          : Math.max(coachObj?.fee_per_coming || 60000, 100000);
      setNonRutinForm({
        editingId: null,
        editingUniqueKey: null,
        kategori: defaultCategory,
        coach_id: chosenCoachId,
        judul_kegiatan: '',
        tanggal_kegiatan: defaultDate,
        jumlah_hadir: '1',
        fee_per_coming: String(defaultFee),
        manual_total: String(defaultFee),
        use_manual_total: false,
        status: 'Lunas',
        catatan: '',
      });
    }
    setNonRutinModalOpen(true);
  };

  const handleSubmitNonRutin = (e: React.FormEvent) => {
    e.preventDefault();
    const coachObj = coaches.find((c) => c.id === nonRutinForm.coach_id);
    if (!coachObj) {
      onNotify('Pilih pelatih terlebih dahulu.', 'error');
      return;
    }
    const title = nonRutinForm.judul_kegiatan.trim();
    if (!title) {
      onNotify('Masukkan nama kegiatan / keterangan Private atau Event.', 'error');
      return;
    }
    const sessions = Math.max(1, Number(nonRutinForm.jumlah_hadir) || 1);
    const fee = parseNumericInput(nonRutinForm.fee_per_coming);
    const manualTotal = parseNumericInput(nonRutinForm.manual_total);
    const finalTotal = nonRutinForm.use_manual_total ? manualTotal : sessions * fee;

    if (finalTotal <= 0) {
      onNotify('Masukkan nominal honorarium yang valid (> Rp 0).', 'error');
      return;
    }

    const effectiveFee =
      nonRutinForm.use_manual_total && sessions === 1
        ? finalTotal
        : fee > 0
          ? fee
          : Math.round(finalTotal / sessions);

    const dateIso = nonRutinForm.tanggal_kegiatan || getTodayWibIsoDate();
    const dateParts = dateIso.split('-').map(Number);
    const targetYear =
      dateParts.length === 3 && dateParts[0] >= 2020 ? dateParts[0] : selectedYear;
    const targetMonth =
      dateParts.length === 3 && dateParts[1] >= 1 && dateParts[1] <= 12
        ? dateParts[1]
        : selectedMonth;

    const ts = Date.now();
    const cat: CoachPaymentCategory = nonRutinForm.kategori;
    const uniqueKey =
      nonRutinForm.editingUniqueKey ||
      `nr_${cat}_${coachObj.id}_${targetYear}_${targetMonth}_${ts}`;
    const id = nonRutinForm.editingId || `cpay-nr-${coachObj.id}-${ts}`;

    const record: CoachPayrollRecord = {
      id,
      unique_key: uniqueKey,
      coach_id: coachObj.id,
      coach_name: coachObj.nama,
      bulan: targetMonth,
      tahun: targetYear,
      jumlah_hadir: sessions,
      fee_per_coming: effectiveFee,
      total_gaji: finalTotal,
      status: nonRutinForm.status,
      tanggal_bayar:
        nonRutinForm.status === 'Lunas' ? getTodayWibIsoDate() : undefined,
      catatan: nonRutinForm.catatan.trim() || undefined,
      kategori: cat,
      judul_kegiatan: title,
      tanggal_kegiatan: dateIso,
    };

    onUpsertPayroll(record);
    setSelectedYear(targetYear);
    setSelectedMonth(targetMonth);
    setNonRutinModalOpen(false);
    onNotify(
      `Pembayaran Non-Rutin (${cat === 'private' ? 'Private' : 'Event'}) Coach ${coachObj.nama} sebesar ${formatRupiah(
        record.total_gaji
      )} berhasil disimpan & terintegrasi ke Laporan Keuangan.`,
      'success'
    );
  };

  const handleToggleNonRutinPayStatus = (record: CoachPayrollRecord) => {
    const nextStatus = record.status === 'Lunas' ? 'Belum Dibayar' : 'Lunas';
    const updated: CoachPayrollRecord = {
      ...record,
      status: nextStatus,
      tanggal_bayar: nextStatus === 'Lunas' ? getTodayWibIsoDate() : undefined,
    };
    onUpsertPayroll(updated);
    onNotify(
      `Pembayaran ${
        normalizeCoachPaymentCategory(record.kategori, record.unique_key) === 'private'
          ? 'Private'
          : 'Event'
      } Coach ${record.coach_name} ditandai ${nextStatus}.`,
      'success'
    );
  };

  const handleTogglePayStatus = (row: (typeof coachSummaryRows)[number]) => {
    const nextStatus = row.status === 'Lunas' ? 'Belum Dibayar' : 'Lunas';
    const record: CoachPayrollRecord = {
      id: row.savedPayroll?.id || `cpay-${row.uniqueKey}`,
      unique_key: row.uniqueKey,
      coach_id: row.coach.id,
      coach_name: row.coach.nama,
      bulan: selectedMonth,
      tahun: selectedYear,
      jumlah_hadir: row.jumlahHadir,
      fee_per_coming: row.feePerComing,
      total_gaji: row.totalBayar,
      status: nextStatus,
      tanggal_bayar: nextStatus === 'Lunas' ? getTodayWibIsoDate() : undefined,
      catatan:
        nextStatus === 'Lunas'
          ? row.catatan || `Transfer Fee Rutin Coach ${monthLabel} ${selectedYear}`
          : '',
      kategori: 'rutin',
    };
    onUpsertPayroll(record);
    onNotify(
      `Pembayaran Latihan Rutin Coach ${row.coach.nama} (${monthLabel} ${selectedYear}) ditandai ${nextStatus}.`,
      'success'
    );
  };

  const handleUpdateNote = (row: (typeof coachSummaryRows)[number], nextNote: string) => {
    const record: CoachPayrollRecord = {
      id: row.savedPayroll?.id || `cpay-${row.uniqueKey}`,
      unique_key: row.uniqueKey,
      coach_id: row.coach.id,
      coach_name: row.coach.nama,
      bulan: selectedMonth,
      tahun: selectedYear,
      jumlah_hadir: row.jumlahHadir,
      fee_per_coming: row.feePerComing,
      total_gaji: row.totalBayar,
      status: row.status,
      tanggal_bayar: row.tanggalBayar || undefined,
      catatan: nextNote,
      kategori: 'rutin',
    };
    onUpsertPayroll(record);
  };

  const handleSaveManualNominal = (
    row: (typeof coachSummaryRows)[number],
    manualAmount: number,
    showToast = false
  ) => {
    const safeAmount = Math.max(0, Math.round(manualAmount));
    const record: CoachPayrollRecord = {
      id: row.savedPayroll?.id || `cpay-${row.uniqueKey}`,
      unique_key: row.uniqueKey,
      coach_id: row.coach.id,
      coach_name: row.coach.nama,
      bulan: selectedMonth,
      tahun: selectedYear,
      jumlah_hadir: row.jumlahHadir,
      fee_per_coming: row.feePerComing,
      total_gaji: safeAmount,
      status: row.status,
      tanggal_bayar: row.tanggalBayar || undefined,
      catatan: row.catatan || undefined,
      kategori: 'rutin',
    };
    onUpsertPayroll(record);
    setManualNominalDrafts((prev) => {
      const next = { ...prev };
      delete next[row.uniqueKey];
      return next;
    });
    if (showToast) {
      onNotify(
        `Nominal pembayaran Coach ${row.coach.nama} (${monthLabel} ${selectedYear}) diperbarui menjadi ${formatRupiah(safeAmount)}.`,
        'success'
      );
    }
  };

  const handleSaveManualFee = (
    row: (typeof coachSummaryRows)[number],
    nextFee: number,
    showToast = false
  ) => {
    const safeFee = Math.max(0, Math.round(nextFee));
    const nextTotal = row.isManualTotal ? row.totalBayar : row.jumlahHadir * safeFee;
    const record: CoachPayrollRecord = {
      id: row.savedPayroll?.id || `cpay-${row.uniqueKey}`,
      unique_key: row.uniqueKey,
      coach_id: row.coach.id,
      coach_name: row.coach.nama,
      bulan: selectedMonth,
      tahun: selectedYear,
      jumlah_hadir: row.jumlahHadir,
      fee_per_coming: safeFee,
      total_gaji: nextTotal,
      status: row.status,
      tanggal_bayar: row.tanggalBayar || undefined,
      catatan: row.catatan || undefined,
      kategori: 'rutin',
    };
    onUpsertPayroll(record);
    setManualFeeDrafts((prev) => {
      const next = { ...prev };
      delete next[row.uniqueKey];
      return next;
    });
    if (showToast) {
      onNotify(
        `Fee/Coming Coach ${row.coach.nama} (${monthLabel} ${selectedYear}) diperbarui menjadi ${formatRupiah(safeFee)}.`,
        'success'
      );
    }
  };

  const handleResetAutoNominal = (row: (typeof coachSummaryRows)[number]) => {
    const autoTotal = row.jumlahHadir * row.feePerComing;
    const record: CoachPayrollRecord = {
      id: row.savedPayroll?.id || `cpay-${row.uniqueKey}`,
      unique_key: row.uniqueKey,
      coach_id: row.coach.id,
      coach_name: row.coach.nama,
      bulan: selectedMonth,
      tahun: selectedYear,
      jumlah_hadir: row.jumlahHadir,
      fee_per_coming: row.feePerComing,
      total_gaji: autoTotal,
      status: row.status,
      tanggal_bayar: row.tanggalBayar || undefined,
      catatan: row.catatan || undefined,
      kategori: 'rutin',
    };
    onUpsertPayroll(record);
    setManualNominalDrafts((prev) => {
      const next = { ...prev };
      delete next[row.uniqueKey];
      return next;
    });
    onNotify(
      `Nominal Coach ${row.coach.nama} dikembalikan ke perhitungan otomatis (${formatRupiah(autoTotal)}).`,
      'success'
    );
  };

  const handleCoachPhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const coachId = photoUploadCoachIdRef.current;
    if (!file || !coachId) return;
    const targetCoach = coaches.find((c) => c.id === coachId);
    if (!targetCoach) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateCoachProfile({ ...targetCoach, photo_url: reader.result });
        onNotify(
          `Foto Coach ${targetCoach.nama} diperbarui (otomatis tampil di jadwal Overview).`,
          'success'
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExport = (format: 'xlsx' | 'csv') => {
    if (reportMode === 'attendance') {
      const attendanceRows = coachSummaryRows.map((r, i) => ({
        no: i + 1,
        nama_pelatih: `Coach ${r.coach.nama}`,
        kode_barcode: r.coach.barcode_code,
        no_telepon: r.coach.no_telepon || '',
        bulan: monthLabel,
        tahun: selectedYear,
        hadir: r.jumlahHadir,
        izin: r.jumlahIzin,
        tidak_hadir: r.jumlahTidakHadir,
        total_sesi: r.totalSesi,
        persentase_hadir: `${r.attendancePct}%`,
        tanggal_hadir: r.hadirDates.join(', '),
        tanggal_izin: r.izinDates.join(', '),
      }));
      const ws = XLSX.utils.json_to_sheet(attendanceRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Absensi_${monthLabel}_${selectedYear}`);
      XLSX.writeFile(
        wb,
        `SGBA_Klarifikasi_Absensi_Coach_${monthLabel}_${selectedYear}.${format}`
      );
      onNotify(
        `Berhasil mengekspor rekap klarifikasi absensi ${attendanceRows.length} pelatih ke .${format}.`,
        'success'
      );
      return;
    }

    if (paymentSection === 'non-rutin') {
      const nrRows = filteredNonRutinRecords.map((r, i) => ({
        no: i + 1,
        tanggal_kegiatan: r.tanggal_kegiatan || r.tanggal_bayar || '',
        nama_pelatih: `Coach ${r.coach_name}`,
        kategori:
          normalizeCoachPaymentCategory(r.kategori, r.unique_key) === 'private'
            ? 'Private'
            : 'Event',
        judul_kegiatan: r.judul_kegiatan || '-',
        jumlah_sesi: r.jumlah_hadir,
        fee_per_sesi: r.fee_per_coming,
        total_honor: r.total_gaji,
        status: r.status,
        tanggal_bayar: r.tanggal_bayar || '',
        catatan: r.catatan || '',
      }));
      const ws = XLSX.utils.json_to_sheet(nrRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `NonRutin_${monthLabel}_${selectedYear}`);
      XLSX.writeFile(
        wb,
        `SGBA_Pembayaran_NonRutin_Pelatih_${monthLabel}_${selectedYear}.${format}`
      );
      onNotify(
        `Berhasil mengekspor ${nrRows.length} data pembayaran Non-Rutin (Private/Event) ke .${format}.`,
        'success'
      );
      return;
    }

    const exportRows = coachSummaryRows.map((r, i) => ({
      no: i + 1,
      nama: r.coach.nama,
      kategori: 'Latihan Rutin',
      no_telepon: r.coach.no_telepon || '',
      fee_per_coming: r.feePerComing,
      bulan: selectedMonth,
      tahun: selectedYear,
      jumlah_hadir: r.jumlahHadir,
      total_sesi: r.totalSesi,
      persentase_hadir: `${r.attendancePct}%`,
      total_bayar: r.totalBayar,
      status: r.status,
      tanggal_bayar: r.tanggalBayar || '',
      catatan: r.catatan || '',
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Rutin_${monthLabel}_${selectedYear}`);
    if (format === 'xlsx' && nonRutinRecordsForPeriod.length > 0) {
      const wsNr = XLSX.utils.json_to_sheet(
        nonRutinRecordsForPeriod.map((r, i) => ({
          no: i + 1,
          tanggal_kegiatan: r.tanggal_kegiatan || '',
          nama: r.coach_name,
          kategori:
            normalizeCoachPaymentCategory(r.kategori, r.unique_key) === 'private'
              ? 'Private'
              : 'Event',
          judul_kegiatan: r.judul_kegiatan || '-',
          jumlah_sesi: r.jumlah_hadir,
          fee_per_sesi: r.fee_per_coming,
          total_bayar: r.total_gaji,
          status: r.status,
          tanggal_bayar: r.tanggal_bayar || '',
          catatan: r.catatan || '',
        }))
      );
      XLSX.utils.book_append_sheet(wb, wsNr, `NonRutin_${monthLabel}_${selectedYear}`);
    }
    XLSX.writeFile(wb, `SGBA_Pembayaran_Pelatih_${monthLabel}_${selectedYear}.${format}`);
    onNotify(
      `Berhasil mengekspor data pembayaran ${exportRows.length} pelatih ke .${format}.`,
      'success'
    );
  };

  const handleImportDatabase = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });

      const coachMap = new Map<string, CoachProfile>();
      coaches.forEach((c) => coachMap.set(c.nama.toLowerCase(), { ...c }));

      const importedRecords: CoachPayrollRecord[] = [];
      rawRows.forEach((row, idx) => {
        const nama = String(row.nama ?? row.NAMA ?? '').trim();
        if (!nama || nama.toUpperCase() === 'TOTAL') return;

        const keyLower = nama.toLowerCase();
        const existingCoach = coachMap.get(keyLower);
        const feeRaw = String(
          row.fee_per_coming ?? row['FEE / COMING'] ?? row.fee ?? ''
        ).replace(/[^\d]/g, '');
        const parsedFee = Number(feeRaw) || existingCoach?.fee_per_coming || 60000;
        const phone = String(
          row.no_telepon ?? row['No. Telepon'] ?? row.telepon ?? existingCoach?.no_telepon ?? ''
        ).trim();

        const coachObj: CoachProfile = existingCoach
          ? { ...existingCoach, fee_per_coming: parsedFee, no_telepon: phone }
          : {
              id: `coach-imp-${idx + 1}-${Date.now()}`,
              nama,
              no_telepon: phone,
              fee_per_coming: parsedFee,
              barcode_code: `CCH-SGBA-${String(coachMap.size + 1).padStart(3, '0')}`,
            };
        coachMap.set(keyLower, coachObj);

        const bulan = Number(row.bulan ?? selectedMonth) || selectedMonth;
        const tahun = Number(row.tahun ?? selectedYear) || selectedYear;
        const hadir = Number(row.jumlah_hadir ?? 12);
        const statusRaw = String(row.status ?? 'Lunas').toLowerCase();
        const payStatus: 'Lunas' | 'Belum Dibayar' = statusRaw.includes('belum')
          ? 'Belum Dibayar'
          : 'Lunas';

        const uKey = `${coachObj.id}_${tahun}_${bulan}`;
        const safeHadir = Number.isNaN(hadir) ? 12 : hadir;
        importedRecords.push({
          id: `cpay-${uKey}`,
          unique_key: uKey,
          coach_id: coachObj.id,
          coach_name: coachObj.nama,
          bulan,
          tahun,
          jumlah_hadir: safeHadir,
          fee_per_coming: parsedFee,
          total_gaji: safeHadir * parsedFee,
          status: payStatus,
          tanggal_bayar: String(row.tanggal_bayar || getTodayWibIsoDate()),
          catatan: String(row.catatan || 'Diimpor dari Excel/CSV'),
        });
      });

      if (importedRecords.length === 0) {
        onNotify('File import tidak berisi baris pelatih yang valid.', 'error');
        return;
      }

      onBulkImportPayroll(Array.from(coachMap.values()), importedRecords);
      onNotify(
        `Berhasil mengimpor ${importedRecords.length} data pelatih & pembayaran.`,
        'success'
      );
    } catch {
      onNotify('Gagal membaca file Excel/CSV pembayaran pelatih.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Hidden Photo Input for Updating Coach Photos */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handleCoachPhotoSelected}
        className="hidden"
      />
      <input
        ref={importRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleImportDatabase}
        className="hidden"
      />

      {/* Top Toolbar (Hidden on Print) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#C8232C]">
              <Wallet className="w-3.5 h-3.5" />
              Khusus Akun Admin SGBA
            </div>
            <h3 className="text-base font-extrabold text-[#142157] mt-0.5">
              Pembayaran & Laporan Absensi Pelatih — {monthLabel} {selectedYear}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Data 16 pelatih resmi SGBA beserta Fee/Coming · Dummy laporan hadir 100% & Lunas
              tersedia untuk November & Desember {selectedYear}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-[#142157]" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Upload className="w-3.5 h-3.5 text-[#C8232C]" />
              Import Database
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={async () => {
                if (exportingPdf) return;
                setExportingPdf(true);
                try {
                  if (reportMode === 'all') {
                    const filename = await downloadCoachPayrollAllPdf({
                      monthLabel,
                      selectedYear,
                      rows: coachSummaryRows,
                      totals,
                    });
                    onNotify(`Berhasil mengunduh PDF Laporan Total: ${filename}`, 'success');
                  } else if (reportMode === 'attendance') {
                    const filename = await downloadCoachAttendanceClarificationPdf({
                      monthLabel,
                      selectedYear,
                      rows: coachSummaryRows,
                      summary: {
                        totalHadir: totals.totalSessions,
                        totalIzin: totals.totalIzin,
                        totalTidakHadir: totals.totalTidakHadir,
                        avgAttendancePct: totals.avgAttendancePct,
                      },
                    });
                    onNotify(
                      `Berhasil mengunduh PDF Klarifikasi Absensi Total Coach: ${filename}`,
                      'success'
                    );
                  } else if (selectedIndividualRow) {
                    const filename = await downloadCoachPayrollSlipPdf({
                      monthLabel,
                      selectedYear,
                      row: selectedIndividualRow,
                    });
                    onNotify(`Berhasil mengunduh PDF Slip Pelatih: ${filename}`, 'success');
                  }
                } catch {
                  onNotify('Gagal membuat file PDF Pembayaran Pelatih.', 'error');
                } finally {
                  setExportingPdf(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-white text-xs font-bold shadow-sm"
            >
              {exportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {exportingPdf
                ? 'Menyiapkan PDF...'
                : reportMode === 'all'
                  ? 'Unduh PDF Laporan Total'
                  : reportMode === 'attendance'
                    ? 'Unduh PDF Absensi Total'
                    : 'Unduh PDF Slip Pelatih'}
            </button>
          </div>
        </div>

        {/* Primary Payment Category Switcher: Latihan Rutin vs Non-Rutin (Private & Event) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setPaymentSection('rutin')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  paymentSection === 'rutin'
                    ? 'bg-[#142157] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Pembayaran Latihan Rutin
              </button>
              <button
                type="button"
                onClick={() => setPaymentSection('non-rutin')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  paymentSection === 'non-rutin'
                    ? 'bg-[#C8232C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Pembayaran Non-Rutin (Private / Event)
                {nonRutinTotals.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                      paymentSection === 'non-rutin'
                        ? 'bg-white/20 text-white'
                        : 'bg-red-100 text-[#C8232C]'
                    }`}
                  >
                    {nonRutinTotals.count}
                  </span>
                )}
              </button>
            </div>

            {/* Quick Add Buttons for Private & Event */}
            <button
              type="button"
              onClick={() => openNonRutinModal('private')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Bayar Private
            </button>
            <button
              type="button"
              onClick={() => openNonRutinModal('event')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              Bayar Event
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Nov / Dec Dummy Period Pills */}
            <button
              type="button"
              onClick={() => setSelectedMonth(11)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                selectedMonth === 11
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
              }`}
            >
              Nov (100%)
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(12)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                selectedMonth === 12
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
              }`}
            >
              Des (100%)
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-800"
            >
              {PAYMENT_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sub-Navigation for Latihan Rutin vs Non-Rutin */}
        {paymentSection === 'rutin' ? (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setReportMode('all')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                reportMode === 'all'
                  ? 'bg-[#142157] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Laporan Total Pembayaran
            </button>
            <button
              type="button"
              onClick={() => setReportMode('attendance')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                reportMode === 'attendance'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Laporan Absensi Total (Klarifikasi Coach)
            </button>
            <button
              type="button"
              onClick={() => setReportMode('individual')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                reportMode === 'individual'
                  ? 'bg-[#C8232C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Laporan Per Pelatih (Slip)
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setNonRutinFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  nonRutinFilter === 'all'
                    ? 'bg-[#142157] text-white border-[#142157]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#142157]'
                }`}
              >
                Semua Non-Rutin ({nonRutinTotals.count})
              </button>
              <button
                type="button"
                onClick={() => setNonRutinFilter('private')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  nonRutinFilter === 'private'
                    ? 'bg-violet-700 text-white border-violet-700'
                    : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50'
                }`}
              >
                Private ({nonRutinTotals.privateCount})
              </button>
              <button
                type="button"
                onClick={() => setNonRutinFilter('event')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  nonRutinFilter === 'event'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'
                }`}
              >
                Event ({nonRutinTotals.eventCount})
              </button>
            </div>
            <button
              type="button"
              onClick={() => openNonRutinModal(nonRutinFilter === 'event' ? 'event' : 'private')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Pembayaran Non-Rutin
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards (Hidden on Print) — Consolidated Rutin + Non-Rutin */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            Latihan Rutin ({totals.totalSessions} Sesi)
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-[#142157] font-mono mt-1 tabular-nums">
            {formatRupiah(totals.totalAmount)}
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5 tabular-nums">
            Lunas: {totals.paidCoaches}/{coaches.length} Coach ({formatRupiah(totals.totalPaidAmount)})
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            Non-Rutin (Private & Event)
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-violet-700 font-mono mt-1 tabular-nums">
            {formatRupiah(nonRutinTotals.totalAmount)}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-0.5 tabular-nums">
            Private {formatRupiah(nonRutinTotals.privateTotal)} · Event{' '}
            {formatRupiah(nonRutinTotals.eventTotal)}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            Total Payroll ({monthLabel})
          </p>
          <p className="text-xl sm:text-2xl font-extrabold text-[#C8232C] font-mono mt-1 tabular-nums">
            {formatRupiah(totals.totalAmount + nonRutinTotals.totalAmount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Otomatis terintegrasi ke Laporan Keuangan
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Sudah Dibayar (Lunas)</p>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 font-mono mt-1 tabular-nums">
            {formatRupiah(totals.totalPaidAmount + nonRutinTotals.totalPaid)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Rutin {formatRupiah(totals.totalPaidAmount)} + Non-Rutin{' '}
            {formatRupiah(nonRutinTotals.totalPaid)}
          </p>
        </div>
      </div>

      {/* =====================================================================
          SECTION NON-RUTIN: PEMBAYARAN PRIVATE & EVENT
      ====================================================================== */}
      {paymentSection === 'non-rutin' && (
        <article className="print-only-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="bg-[#142157] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b-4 border-[#C8232C]">
            <div className="flex items-center gap-3.5">
              <AcademyLogo size="md" variant="shield" />
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                  PEMBAYARAN PELATIH NON-RUTIN (PRIVATE & EVENT)
                </p>
                <h3 className="text-lg font-extrabold tracking-wide leading-tight">
                  SGBA — Semen Gresik Basketball Academy
                </h3>
                <p className="text-xs text-blue-200">
                  Periode {monthLabel} {selectedYear} · Terintegrasi Otomatis ke Laporan Keuangan
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-blue-200 uppercase">Total Non-Rutin</p>
              <p className="text-lg font-mono font-extrabold text-[#FCA5A5] tabular-nums">
                {formatRupiah(nonRutinTotals.totalAmount)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-3 text-center w-10">NO</th>
                  <th className="py-3 px-3">TANGGAL</th>
                  <th className="py-3 px-3">NAMA PELATIH</th>
                  <th className="py-3 px-3 text-center">KATEGORI</th>
                  <th className="py-3 px-3">NAMA KEGIATAN / KETERANGAN</th>
                  <th className="py-3 px-3 text-center">SESI × FEE</th>
                  <th className="py-3 px-3 text-right">TOTAL HONOR</th>
                  <th className="py-3 px-3 text-center">STATUS</th>
                  <th className="py-3 px-3 text-right no-print">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredNonRutinRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 px-4 text-center text-slate-500">
                      <p className="font-semibold text-slate-700">
                        Belum ada pembayaran Non-Rutin ({nonRutinFilter === 'all' ? 'Private / Event' : nonRutinFilter === 'private' ? 'Private' : 'Event'}) untuk {monthLabel} {selectedYear}.
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Klik tombol <strong>Bayar Private</strong> atau <strong>Bayar Event</strong> di atas untuk mencatat honorarium pelatih.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredNonRutinRecords.map((rec, idx) => {
                    const cat = normalizeCoachPaymentCategory(rec.kategori, rec.unique_key);
                    const isPrivate = cat === 'private';
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap tabular-nums">
                          {rec.tanggal_kegiatan || rec.tanggal_bayar || '-'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <p className="font-bold text-[#142157]">Coach {rec.coach_name}</p>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                              isPrivate
                                ? 'bg-violet-50 text-violet-800 border-violet-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {isPrivate ? 'Private' : 'Event'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-900">
                            {rec.judul_kegiatan || '-'}
                          </p>
                          {rec.catatan && (
                            <p className="text-[11px] text-slate-500">{rec.catatan}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-700 whitespace-nowrap tabular-nums">
                          {rec.total_gaji !== rec.jumlah_hadir * rec.fee_per_coming ? (
                            <span className="inline-flex items-center gap-1">
                              <span>{rec.jumlah_hadir} Sesi</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold">
                                Manual
                              </span>
                            </span>
                          ) : (
                            `${rec.jumlah_hadir} × ${formatRupiah(rec.fee_per_coming)}`
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-extrabold text-[#C8232C] whitespace-nowrap tabular-nums">
                          {formatRupiah(rec.total_gaji)}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {rec.status === 'Lunas' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                              <CheckCircle2 className="w-3 h-3" />
                              Lunas
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px]">
                              <Clock className="w-3 h-3" />
                              Belum
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleNonRutinPayStatus(rec)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                rec.status === 'Lunas'
                                  ? 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              {rec.status === 'Lunas' ? 'Batal' : 'Bayar'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openNonRutinModal(
                                  isPrivate ? 'private' : 'event',
                                  rec.coach_id,
                                  rec
                                )
                              }
                              title="Edit pembayaran"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            {onDeletePayroll && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePayroll(rec.id);
                                  onNotify(
                                    `Pembayaran Non-Rutin Coach ${rec.coach_name} berhasil dihapus.`,
                                    'success'
                                  );
                                }}
                                title="Hapus pembayaran"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#142157] text-white font-extrabold text-xs">
                  <td colSpan={6} className="py-3 px-3">
                    TOTAL NON-RUTIN ({nonRutinTotals.count} TRANSAKSI · PRIVATE:{' '}
                    {formatRupiah(nonRutinTotals.privateTotal)} · EVENT:{' '}
                    {formatRupiah(nonRutinTotals.eventTotal)})
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#FCA5A5] text-sm tabular-nums">
                    {formatRupiah(nonRutinTotals.totalAmount)}
                  </td>
                  <td colSpan={2} className="py-3 px-3 text-right text-[11px] text-emerald-300">
                    Lunas: {formatRupiah(nonRutinTotals.totalPaid)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </article>
      )}

      {/* =====================================================================
          MODE A: LAPORAN TOTAL SELURUH PELATIH (LATIHAN RUTIN)
      ====================================================================== */}
      {paymentSection === 'rutin' && reportMode === 'all' && (
        <article className="print-only-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Official Printable Kop Header */}
          <div className="bg-[#142157] text-white px-6 py-4 flex items-center justify-between gap-4 border-b-4 border-[#C8232C]">
            <div className="flex items-center gap-3.5">
              <AcademyLogo size="md" variant="shield" />
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                  LAPORAN TOTAL ABSENSI & PEMBAYARAN PELATIH
                </p>
                <h3 className="text-lg font-extrabold tracking-wide leading-tight">
                  SGBA — Semen Gresik Basketball Academy
                </h3>
                <p className="text-xs text-blue-200">
                  Periode {monthLabel} {selectedYear} · Total {coaches.length} Pelatih
                </p>
              </div>
            </div>
            <div className="text-right hidden sm:block">
              <p className="text-[10px] text-blue-200 uppercase">Total Payroll</p>
              <p className="text-lg font-mono font-extrabold text-[#FCA5A5]">
                {formatRupiah(totals.totalAmount)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-3 text-center w-10">NO</th>
                  <th className="py-3 px-3">NAMA PELATIH</th>
                  <th className="py-3 px-3">NO. TELEPON</th>
                  <th className="py-3 px-3 text-right">FEE / COMING</th>
                  <th className="py-3 px-3 text-center">KEHADIRAN</th>
                  <th className="py-3 px-3 text-right">TOTAL GAJI</th>
                  <th className="py-3 px-3 text-center">STATUS</th>
                  <th className="py-3 px-3">CATATAN TRANSFER</th>
                  <th className="py-3 px-3 text-right no-print">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coachSummaryRows.map((row, idx) => (
                  <tr key={row.coach.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="relative group shrink-0">
                          {row.coach.photo_url ? (
                            <img
                              src={row.coach.photo_url}
                              alt={row.coach.nama}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[11px] font-bold inline-flex items-center justify-center">
                              {getStudentInitials(row.coach.nama)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              photoUploadCoachIdRef.current = row.coach.id;
                              photoInputRef.current?.click();
                            }}
                            title="Unggah foto pelatih"
                            className="no-print absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#142157] text-white flex items-center justify-center shadow hover:bg-[#C8232C]"
                          >
                            <Camera className="w-2.5 h-2.5" />
                          </button>
                        </div>
                        <div>
                          <p className="font-bold text-[#142157]">{row.coach.nama}</p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {row.coach.barcode_code}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 space-y-1">
                      <input
                        type="tel"
                        value={row.coach.no_telepon || ''}
                        onChange={(e) =>
                          onUpdateCoachProfile({
                            ...row.coach,
                            no_telepon: e.target.value,
                          })
                        }
                        placeholder="08xxxxxxxxxx"
                        className="w-32 px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#C8232C] print:border-0 print:p-0 block"
                      />
                      <div className="flex items-center gap-1 no-print">
                        <input
                          type="date"
                          value={normalizeBirthDateIso(row.coach.tanggal_lahir) || ''}
                          onChange={(e) =>
                            onUpdateCoachProfile({
                              ...row.coach,
                              tanggal_lahir: normalizeBirthDateIso(e.target.value),
                            })
                          }
                          title="Tanggal lahir pelatih (untuk ucapan ulang tahun otomatis)"
                          className="w-32 px-2 py-0.5 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-600 focus:outline-none focus:border-[#C8232C]"
                        />
                        {row.coach.tanggal_lahir && (
                          <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                            {formatDynamicAge(row.coach.tanggal_lahir)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1 no-print">
                        <span className="text-[10px] font-mono text-slate-400">Rp</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={
                            manualFeeDrafts[row.uniqueKey] !== undefined
                              ? manualFeeDrafts[row.uniqueKey]
                              : row.feePerComing.toLocaleString('id-ID')
                          }
                          onFocus={() =>
                            setManualFeeDrafts((prev) => ({
                              ...prev,
                              [row.uniqueKey]: String(row.feePerComing),
                            }))
                          }
                          onChange={(e) =>
                            setManualFeeDrafts((prev) => ({
                              ...prev,
                              [row.uniqueKey]: e.target.value.replace(/[^\d]/g, ''),
                            }))
                          }
                          onBlur={() => {
                            const draft = manualFeeDrafts[row.uniqueKey];
                            if (draft === undefined) return;
                            const parsed = parseNumericInput(draft);
                            if (parsed !== row.feePerComing) {
                              handleSaveManualFee(row, parsed, true);
                            } else {
                              setManualFeeDrafts((prev) => {
                                const next = { ...prev };
                                delete next[row.uniqueKey];
                                return next;
                              });
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          title="Ketik Fee / Coming manual untuk bulan ini"
                          className="w-24 px-2 py-1 rounded-lg border border-slate-200 bg-white text-right font-mono font-bold text-slate-800 text-xs tabular-nums focus:outline-none focus:border-[#142157]"
                        />
                      </div>
                      <span className="hidden print:inline font-mono font-bold text-slate-800 tabular-nums">
                        {formatRupiah(row.feePerComing)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span className="font-mono font-bold text-[#142157] block">
                        {row.jumlahHadir}/{row.totalSesi} Sesi
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          row.attendancePct === 100
                            ? 'text-emerald-700'
                            : row.attendancePct > 0
                              ? 'text-amber-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {row.attendancePct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex flex-col items-end gap-0.5 no-print">
                        <div className="inline-flex items-center gap-1">
                          <span className="text-[10px] font-mono text-slate-400">Rp</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={
                              manualNominalDrafts[row.uniqueKey] !== undefined
                                ? manualNominalDrafts[row.uniqueKey]
                                : row.totalBayar.toLocaleString('id-ID')
                            }
                            onFocus={() =>
                              setManualNominalDrafts((prev) => ({
                                ...prev,
                                [row.uniqueKey]: String(row.totalBayar),
                              }))
                            }
                            onChange={(e) =>
                              setManualNominalDrafts((prev) => ({
                                ...prev,
                                [row.uniqueKey]: e.target.value.replace(/[^\d]/g, ''),
                              }))
                            }
                            onBlur={() => {
                              const draft = manualNominalDrafts[row.uniqueKey];
                              if (draft === undefined) return;
                              const parsed = parseNumericInput(draft);
                              if (parsed !== row.totalBayar) {
                                handleSaveManualNominal(row, parsed, true);
                              } else {
                                setManualNominalDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[row.uniqueKey];
                                  return next;
                                });
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                            title="Input nominal pembayaran manual (tekan Enter untuk simpan)"
                            className={`w-28 px-2 py-1 rounded-lg border text-right font-mono font-extrabold text-xs tabular-nums focus:outline-none focus:border-[#C8232C] ${
                              row.isManualTotal
                                ? 'border-amber-300 bg-amber-50/70 text-[#C8232C]'
                                : 'border-slate-200 bg-white text-[#C8232C]'
                            }`}
                          />
                        </div>
                        {row.isManualTotal && (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700">
                              Manual
                            </span>
                            <button
                              type="button"
                              onClick={() => handleResetAutoNominal(row)}
                              title={`Reset ke otomatis (${formatRupiah(row.autoTotalBayar)})`}
                              className="inline-flex items-center gap-0.5 text-[9px] font-bold text-slate-500 hover:text-[#142157] cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              Auto
                            </button>
                          </div>
                        )}
                      </div>
                      <span className="hidden print:inline font-mono font-extrabold text-[#C8232C] tabular-nums">
                        {formatRupiah(row.totalBayar)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {row.status === 'Lunas' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                          <CheckCircle2 className="w-3 h-3" />
                          Lunas
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px]">
                          <Clock className="w-3 h-3" />
                          Belum
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={row.catatan}
                        onChange={(e) => handleUpdateNote(row, e.target.value)}
                        placeholder="Ref transfer..."
                        className="w-36 px-2 py-1 rounded-lg border border-slate-200 text-[11px] focus:outline-none focus:border-[#C8232C] print:border-0 print:p-0"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePayStatus(row)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                            row.status === 'Lunas'
                              ? 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-700'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {row.status === 'Lunas' ? 'Batal' : 'Bayar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCoachId(row.coach.id);
                            setReportMode('individual');
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-[#142157] hover:text-white text-[11px] font-bold text-[#142157]"
                        >
                          Slip
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#142157] text-white font-extrabold text-xs">
                  <td colSpan={4} className="py-3 px-3">
                    TOTAL KESELURUHAN ({coaches.length} PELATIH · {monthLabel.toUpperCase()}{' '}
                    {selectedYear})
                  </td>
                  <td className="py-3 px-3 text-center font-mono">
                    {totals.totalSessions} Sesi
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#FCA5A5] text-sm">
                    {formatRupiah(totals.totalAmount)}
                  </td>
                  <td colSpan={3} className="py-3 px-3 text-right text-[11px] text-emerald-300">
                    Terbayar: {totals.paidCoaches}/{coaches.length} Pelatih (
                    {formatRupiah(totals.totalPaidAmount)})
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </article>
      )}

      {/* =====================================================================
          MODE B: LAPORAN PER PELATIH (SLIP GAJI & REKAP KEHADIRAN RESMI)
      ====================================================================== */}
      {paymentSection === 'rutin' && reportMode === 'individual' && selectedIndividualRow && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Pilih Pelatih untuk Slip Gaji & Rekap Absensi
              </label>
              <select
                value={selectedIndividualRow.coach.id}
                onChange={(e) => setSelectedCoachId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-[#142157] focus:outline-none focus:border-[#C8232C]"
              >
                {coaches.map((c) => (
                  <option key={c.id} value={c.id}>
                    Coach {c.nama} — {formatRupiah(c.fee_per_coming)} / coming
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleTogglePayStatus(selectedIndividualRow)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  selectedIndividualRow.status === 'Lunas'
                    ? 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-700'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {selectedIndividualRow.status === 'Lunas'
                  ? 'Rutin: LUNAS (Batal)'
                  : 'Bayar Rutin (Lunas)'}
              </button>
              <button
                type="button"
                onClick={() =>
                  openNonRutinModal('private', selectedIndividualRow.coach.id)
                }
                className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Bayar Private
              </button>
              <button
                type="button"
                onClick={() =>
                  openNonRutinModal('event', selectedIndividualRow.coach.id)
                }
                className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                Bayar Event
              </button>
            </div>
            <div className="w-full pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Fee / Coming Manual (Rp)
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={
                        manualFeeDrafts[selectedIndividualRow.uniqueKey] !== undefined
                          ? manualFeeDrafts[selectedIndividualRow.uniqueKey]
                          : selectedIndividualRow.feePerComing.toLocaleString('id-ID')
                      }
                      onFocus={() =>
                        setManualFeeDrafts((prev) => ({
                          ...prev,
                          [selectedIndividualRow.uniqueKey]: String(
                            selectedIndividualRow.feePerComing
                          ),
                        }))
                      }
                      onChange={(e) =>
                        setManualFeeDrafts((prev) => ({
                          ...prev,
                          [selectedIndividualRow.uniqueKey]: e.target.value.replace(/[^\d]/g, ''),
                        }))
                      }
                      onBlur={() => {
                        const draft = manualFeeDrafts[selectedIndividualRow.uniqueKey];
                        if (draft === undefined) return;
                        const parsed = parseNumericInput(draft);
                        if (parsed !== selectedIndividualRow.feePerComing) {
                          handleSaveManualFee(selectedIndividualRow, parsed, true);
                        } else {
                          setManualFeeDrafts((prev) => {
                            const next = { ...prev };
                            delete next[selectedIndividualRow.uniqueKey];
                            return next;
                          });
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono font-bold text-slate-800 focus:outline-none focus:border-[#142157]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  <span>Nominal Pembayaran Rutin Manual (Rp)</span>
                  {selectedIndividualRow.isManualTotal && (
                    <button
                      type="button"
                      onClick={() => handleResetAutoNominal(selectedIndividualRow)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#C8232C] hover:underline cursor-pointer normal-case"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      Reset Auto ({formatRupiah(selectedIndividualRow.autoTotalBayar)})
                    </button>
                  )}
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={
                        manualNominalDrafts[selectedIndividualRow.uniqueKey] !== undefined
                          ? manualNominalDrafts[selectedIndividualRow.uniqueKey]
                          : selectedIndividualRow.totalBayar.toLocaleString('id-ID')
                      }
                      onFocus={() =>
                        setManualNominalDrafts((prev) => ({
                          ...prev,
                          [selectedIndividualRow.uniqueKey]: String(
                            selectedIndividualRow.totalBayar
                          ),
                        }))
                      }
                      onChange={(e) =>
                        setManualNominalDrafts((prev) => ({
                          ...prev,
                          [selectedIndividualRow.uniqueKey]: e.target.value.replace(/[^\d]/g, ''),
                        }))
                      }
                      onBlur={() => {
                        const draft = manualNominalDrafts[selectedIndividualRow.uniqueKey];
                        if (draft === undefined) return;
                        const parsed = parseNumericInput(draft);
                        if (parsed !== selectedIndividualRow.totalBayar) {
                          handleSaveManualNominal(selectedIndividualRow, parsed, true);
                        } else {
                          setManualNominalDrafts((prev) => {
                            const next = { ...prev };
                            delete next[selectedIndividualRow.uniqueKey];
                            return next;
                          });
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      }}
                      placeholder="Ketik nominal manual..."
                      className={`w-full pl-9 pr-3 py-2 rounded-xl border text-sm font-mono font-extrabold focus:outline-none focus:border-[#C8232C] ${
                        selectedIndividualRow.isManualTotal
                          ? 'border-amber-300 bg-amber-50/60 text-[#C8232C]'
                          : 'border-slate-200 bg-white text-[#142157]'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const draft = manualNominalDrafts[selectedIndividualRow.uniqueKey];
                      const parsed =
                        draft !== undefined
                          ? parseNumericInput(draft)
                          : selectedIndividualRow.totalBayar;
                      handleSaveManualNominal(selectedIndividualRow, parsed, true);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#142157] hover:bg-[#0E1840] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Catatan / Ref Transfer
                </label>
                <input
                  type="text"
                  value={selectedIndividualRow.catatan}
                  onChange={(e) => handleUpdateNote(selectedIndividualRow, e.target.value)}
                  placeholder="Contoh: Penyesuaian bonus / Transfer BCA..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#C8232C]"
                />
              </div>
            </div>
          </div>

          <article className="print-only-sheet max-w-[210mm] mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden text-slate-900">
            {/* Official Kop */}
            <div className="bg-[#142157] text-white px-6 py-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <AcademyLogo size="lg" variant="shield" />
                <div>
                  <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                    SLIP PEMBAYARAN & REKAP KEHADIRAN PELATIH
                  </p>
                  <h2 className="text-xl font-extrabold tracking-wider">SGBA</h2>
                  <p className="text-xs text-blue-100 font-semibold">
                    Semen Gresik Basketball Academy
                  </p>
                  <p className="text-[11px] text-blue-200/80 mt-0.5">
                    Periode {monthLabel} {selectedYear}
                  </p>
                </div>
              </div>
              <div className="w-16 h-16 rounded-2xl bg-white p-1 shrink-0 overflow-hidden">
                {selectedIndividualRow.coach.photo_url ? (
                  <img
                    src={selectedIndividualRow.coach.photo_url}
                    alt={selectedIndividualRow.coach.nama}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : (
                  <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#142157] to-[#C8232C] text-white font-extrabold text-lg flex items-center justify-center">
                    {getStudentInitials(selectedIndividualRow.coach.nama)}
                  </div>
                )}
              </div>
            </div>
            <div className="h-1.5 bg-[#C8232C]" />

            <div className="p-6 space-y-5">
              {/* Coach Info Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <p className="text-[10px] text-slate-500">Nama Pelatih</p>
                  <p className="font-extrabold text-[#142157] text-sm">
                    Coach {selectedIndividualRow.coach.nama}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Kode / No. Telepon</p>
                  <p className="font-mono font-semibold text-slate-800">
                    {selectedIndividualRow.coach.barcode_code}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {selectedIndividualRow.coach.no_telepon || 'Belum diisi'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Fee / Coming</p>
                  <p className="font-mono font-bold text-slate-900">
                    {formatRupiah(selectedIndividualRow.feePerComing)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Kehadiran ({monthLabel})</p>
                  <p className="font-mono font-extrabold text-emerald-700">
                    {selectedIndividualRow.jumlahHadir}/{selectedIndividualRow.totalSesi} Sesi (
                    {selectedIndividualRow.attendancePct}%)
                  </p>
                </div>
              </div>

              {/* Payment Highlight Box */}
              <div className="rounded-xl border-2 border-[#142157]/20 bg-[#F5F7FC] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Total Honorarium Diterima —{' '}
                    {selectedIndividualRow.isManualTotal
                      ? `Latihan Rutin (Nominal Manual · ${selectedIndividualRow.jumlahHadir} Sesi)`
                      : `Latihan Rutin (${selectedIndividualRow.jumlahHadir} × ${formatRupiah(
                          selectedIndividualRow.feePerComing
                        )})`}
                    {selectedIndividualNonRutinTotal > 0
                      ? ` + Non-Rutin (${formatRupiah(selectedIndividualNonRutinTotal)})`
                      : ''}
                  </p>
                  <p className="text-2xl font-extrabold font-mono text-[#142157] mt-0.5">
                    {formatRupiah(
                      selectedIndividualRow.totalBayar + selectedIndividualNonRutinTotal
                    )}
                  </p>
                  {selectedIndividualNonRutinTotal > 0 && (
                    <p className="text-[11px] text-slate-600 mt-0.5 font-mono">
                      Rutin: {formatRupiah(selectedIndividualRow.totalBayar)} · Non-Rutin:{' '}
                      {formatRupiah(selectedIndividualNonRutinTotal)}
                    </p>
                  )}
                  {selectedIndividualRow.catatan && (
                    <p className="text-xs text-slate-600 mt-1">
                      Ref / Catatan: <strong>{selectedIndividualRow.catatan}</strong>
                    </p>
                  )}
                </div>
                <span
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border ${
                    selectedIndividualRow.status === 'Lunas'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                  }`}
                >
                  {selectedIndividualRow.status === 'Lunas'
                    ? `RUTIN LUNAS · ${selectedIndividualRow.tanggalBayar || '-'}`
                    : 'RUTIN BELUM DIBAYAR'}
                </span>
              </div>

              {/* Detailed Attendance Dates */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-100 px-4 py-2 text-[11px] font-bold text-[#142157] uppercase tracking-wider">
                  Rincian Tanggal Kehadiran — {monthLabel} {selectedYear}
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                      <th className="py-2 px-3 w-10 text-center">NO</th>
                      <th className="py-2 px-3">TANGGAL</th>
                      <th className="py-2 px-3">WAKTU (WIB)</th>
                      <th className="py-2 px-3">KELOMPOK UMUR</th>
                      <th className="py-2 px-3 text-center">STATUS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedIndividualRow.logsForCoach.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          Belum ada rincian tanggal absensi untuk bulan {monthLabel}{' '}
                          {selectedYear}.
                        </td>
                      </tr>
                    ) : (
                      selectedIndividualRow.logsForCoach.map((l, i) => (
                        <tr key={l.id}>
                          <td className="py-2 px-3 text-center font-mono text-slate-500">
                            {i + 1}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                            {l.tanggal}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {l.waktu_wib}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-700">
                            {l.kelompok}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                              {l.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Non-Rutin (Private & Event) Breakdown on Individual Slip */}
              {selectedIndividualNonRutin.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-violet-50 px-4 py-2 text-[11px] font-bold text-violet-900 uppercase tracking-wider flex items-center justify-between">
                    <span>
                      Rincian Honorarium Non-Rutin (Private & Event) — {monthLabel}{' '}
                      {selectedYear}
                    </span>
                    <span className="font-mono">
                      {formatRupiah(selectedIndividualNonRutinTotal)}
                    </span>
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] text-slate-500">
                        <th className="py-2 px-3">TANGGAL</th>
                        <th className="py-2 px-3">KATEGORI</th>
                        <th className="py-2 px-3">KEGIATAN</th>
                        <th className="py-2 px-3 text-right">NOMINAL</th>
                        <th className="py-2 px-3 text-center">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedIndividualNonRutin.map((nr) => {
                        const isPrivate =
                          normalizeCoachPaymentCategory(nr.kategori, nr.unique_key) ===
                          'private';
                        return (
                          <tr key={nr.id}>
                            <td className="py-2 px-3 font-mono text-slate-700">
                              {nr.tanggal_kegiatan || nr.tanggal_bayar || '-'}
                            </td>
                            <td className="py-2 px-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  isPrivate
                                    ? 'bg-violet-50 text-violet-800'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {isPrivate ? 'Private' : 'Event'}
                              </span>
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              {nr.judul_kegiatan || '-'} ({nr.jumlah_hadir} ×{' '}
                              {formatRupiah(nr.fee_per_coming)})
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-[#142157]">
                              {formatRupiah(nr.total_gaji)}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleToggleNonRutinPayStatus(nr)}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                  nr.status === 'Lunas'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {nr.status}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Signatures */}
              <div className="pt-4 grid grid-cols-2 gap-8 text-center text-xs print-break-avoid">
                <div className="space-y-12">
                  <div>
                    <p className="text-[11px] text-slate-500">Diterima oleh,</p>
                    <p className="font-bold text-slate-900">Pelatih SGBA</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[170px]">
                      Coach {selectedIndividualRow.coach.nama}
                    </p>
                  </div>
                </div>
                <div className="space-y-12">
                  <div>
                    <p className="text-[11px] text-slate-500">
                      Gresik, {formatIndonesianDate(new Date().toISOString())}
                    </p>
                    <p className="font-bold text-slate-900">Admin Keuangan SGBA</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[170px]">
                      Administrator SGBA
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
      )}

      {/* =====================================================================
          MODE C: LAPORAN ABSENSI KEHADIRAN TOTAL COACH (KLARIFIKASI KE COACH)
      ====================================================================== */}
      {paymentSection === 'rutin' && reportMode === 'attendance' && (
        <article className="print-only-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Official Printable Kop Header */}
          <div className="bg-[#142157] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b-4 border-[#C8232C]">
            <div className="flex items-center gap-3.5">
              <AcademyLogo size="md" variant="shield" />
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                  LAPORAN ABSENSI KEHADIRAN TOTAL PELATIH · KLARIFIKASI COACH
                </p>
                <h3 className="text-lg font-extrabold tracking-wide leading-tight">
                  SGBA — Semen Gresik Basketball Academy
                </h3>
                <p className="text-xs text-blue-200">
                  Periode {monthLabel} {selectedYear} · Total {coaches.length} Pelatih · Tanpa
                  Nominal Gaji (Khusus Klarifikasi Kehadiran)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-[10px] text-blue-200 uppercase">Total Kehadiran</p>
                <p className="text-lg font-mono font-extrabold text-emerald-300 tabular-nums">
                  {totals.totalSessions} Sesi ({totals.avgAttendancePct}%)
                </p>
              </div>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={async () => {
                  if (exportingPdf) return;
                  setExportingPdf(true);
                  try {
                    const filename = await downloadCoachAttendanceClarificationPdf({
                      monthLabel,
                      selectedYear,
                      rows: coachSummaryRows,
                      summary: {
                        totalHadir: totals.totalSessions,
                        totalIzin: totals.totalIzin,
                        totalTidakHadir: totals.totalTidakHadir,
                        avgAttendancePct: totals.avgAttendancePct,
                      },
                    });
                    onNotify(
                      `Berhasil mengunduh PDF Klarifikasi Absensi Total Coach: ${filename}`,
                      'success'
                    );
                  } catch {
                    onNotify('Gagal membuat file PDF Klarifikasi Absensi Coach.', 'error');
                  } finally {
                    setExportingPdf(false);
                  }
                }}
                className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-white text-xs font-bold shadow-sm whitespace-nowrap"
              >
                {exportingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {exportingPdf ? 'Menyiapkan PDF...' : 'Cetak / Unduh PDF'}
              </button>
            </div>
          </div>

          {/* Clarification Notice Strip */}
          <div className="px-6 py-3 bg-[#F5F7FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
            <p>
              <strong className="text-[#142157]">Petunjuk Klarifikasi:</strong> Mohon setiap
              pelatih memeriksa jumlah sesi dan rincian tanggal latihan di bulan{' '}
              <strong>
                {monthLabel} {selectedYear}
              </strong>
              , lalu bubuhkan paraf pada lembar cetak PDF jika sudah sesuai.
            </p>
            <span className="text-[11px] font-mono font-semibold text-slate-500">
              Dicetak: {formatIndonesianDate(new Date().toISOString())}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-3 text-center w-10">NO</th>
                  <th className="py-3 px-3">NAMA PELATIH</th>
                  <th className="py-3 px-3">NO. TELEPON</th>
                  <th className="py-3 px-3 text-center">HADIR</th>
                  <th className="py-3 px-3 text-center">IZIN</th>
                  <th className="py-3 px-3 text-center">TIDAK HADIR</th>
                  <th className="py-3 px-3 text-center">TOTAL & %</th>
                  <th className="py-3 px-3">RINCIAN TANGGAL HADIR ({monthLabel.toUpperCase()})</th>
                  <th className="py-3 px-3 text-center w-28">PARAF COACH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coachSummaryRows.map((row, idx) => (
                  <tr key={`clarify-${row.coach.id}`} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        {row.coach.photo_url ? (
                          <img
                            src={row.coach.photo_url}
                            alt={row.coach.nama}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                            {getStudentInitials(row.coach.nama)}
                          </span>
                        )}
                        <div>
                          <p className="font-bold text-[#142157]">Coach {row.coach.nama}</p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {row.coach.barcode_code}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {row.coach.no_telepon || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-extrabold text-emerald-700 tabular-nums">
                      {row.jumlahHadir}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-sky-700 tabular-nums">
                      {row.jumlahIzin}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-[#C8232C] tabular-nums">
                      {row.jumlahTidakHadir}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <span className="font-mono font-bold text-[#142157] block tabular-nums">
                        {row.jumlahHadir}/{row.totalSesi}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          row.attendancePct === 100
                            ? 'text-emerald-700'
                            : row.attendancePct > 0
                              ? 'text-amber-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {row.attendancePct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-700">
                      {row.hadirDates.length > 0 ? (
                        <div className="space-y-0.5">
                          <p className="font-mono text-slate-800">
                            <span className="font-sans font-semibold text-emerald-700">
                              Hadir:
                            </span>{' '}
                            Tgl {row.hadirDates.join(', ')}
                          </p>
                          {row.izinDates.length > 0 && (
                            <p className="font-mono text-sky-700">
                              <span className="font-sans font-semibold">Izin:</span> Tgl{' '}
                              {row.izinDates.join(', ')}
                            </p>
                          )}
                          {row.tidakHadirDates.length > 0 && (
                            <p className="font-mono text-[#C8232C]">
                              <span className="font-sans font-semibold">Tidak Hadir:</span> Tgl{' '}
                              {row.tidakHadirDates.join(', ')}
                            </p>
                          )}
                        </div>
                      ) : row.jumlahHadir > 0 ? (
                        <span className="text-slate-500">
                          {row.jumlahHadir} sesi tercatat pada rekap bulanan
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Belum ada absensi</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="h-7 rounded-md border border-dashed border-slate-300 bg-slate-50/50" />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#142157] text-white font-extrabold text-xs">
                  <td colSpan={3} className="py-3 px-3">
                    TOTAL KEHADIRAN ({coaches.length} PELATIH · {monthLabel.toUpperCase()}{' '}
                    {selectedYear})
                  </td>
                  <td className="py-3 px-3 text-center font-mono text-emerald-300 tabular-nums">
                    {totals.totalSessions}
                  </td>
                  <td className="py-3 px-3 text-center font-mono text-sky-300 tabular-nums">
                    {totals.totalIzin}
                  </td>
                  <td className="py-3 px-3 text-center font-mono text-[#FCA5A5] tabular-nums">
                    {totals.totalTidakHadir}
                  </td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums">
                    Avg {totals.avgAttendancePct}%
                  </td>
                  <td colSpan={2} className="py-3 px-3 text-right text-[11px] text-blue-200 font-normal">
                    Lembar Klarifikasi Kehadiran Resmi · Siap Cetak PDF (A4 Landscape)
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Official Signature Block */}
          <div className="p-6 pt-5 grid grid-cols-2 gap-8 text-center text-xs border-t border-slate-100 print-break-avoid">
            <div className="space-y-12">
              <div>
                <p className="text-[11px] text-slate-500">Direkap oleh,</p>
                <p className="font-bold text-slate-900">Admin Absensi SGBA</p>
              </div>
              <div>
                <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                  Administrator SGBA
                </p>
              </div>
            </div>
            <div className="space-y-12">
              <div>
                <p className="text-[11px] text-slate-500">
                  Gresik, {formatIndonesianDate(new Date().toISOString())}
                </p>
                <p className="font-bold text-slate-900">Mengetahui, Koordinator Pelatih</p>
              </div>
              <div>
                <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                  Head Coach / Koordinator SGBA
                </p>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* Modal Tambah / Edit Pembayaran Non-Rutin (Private / Event) */}
      {nonRutinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 no-print"
          onClick={() => setNonRutinModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#142157] text-white">
              <div>
                <h3 className="text-base font-bold">
                  {nonRutinForm.editingId
                    ? 'Edit Pembayaran Non-Rutin Pelatih'
                    : 'Catat Pembayaran Non-Rutin Pelatih'}
                </h3>
                <p className="text-[11px] text-blue-200">
                  Private & Event otomatis terintegrasi ke Laporan Keuangan SGBA
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNonRutinModalOpen(false)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitNonRutin} className="p-5 space-y-4">
              {/* Jenis Non-Rutin: Private vs Event */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  Jenis Pembayaran Non-Rutin
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setNonRutinForm((prev) => ({ ...prev, kategori: 'private' }))
                    }
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                      nonRutinForm.kategori === 'private'
                        ? 'bg-violet-600 text-white border-violet-700 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    Private (1-on-1 / Khusus)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNonRutinForm((prev) => ({ ...prev, kategori: 'event' }))
                    }
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                      nonRutinForm.kategori === 'event'
                        ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    Event / Turnamen
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nama Pelatih *
                  </label>
                  <select
                    value={nonRutinForm.coach_id}
                    onChange={(e) =>
                      setNonRutinForm((prev) => ({ ...prev, coach_id: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  >
                    {coaches.map((c) => (
                      <option key={c.id} value={c.id}>
                        Coach {c.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Kegiatan *
                  </label>
                  <input
                    type="date"
                    value={nonRutinForm.tanggal_kegiatan}
                    onChange={(e) =>
                      setNonRutinForm((prev) => ({
                        ...prev,
                        tanggal_kegiatan: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nama Kegiatan / Keterangan *
                </label>
                <input
                  type="text"
                  value={nonRutinForm.judul_kegiatan}
                  onChange={(e) =>
                    setNonRutinForm((prev) => ({
                      ...prev,
                      judul_kegiatan: e.target.value,
                    }))
                  }
                  placeholder={
                    nonRutinForm.kategori === 'private'
                      ? 'Contoh: Private Shooting & Ball Handling (Zahra)'
                      : 'Contoh: Pendampingan Event Lionheart Cup Tulungagung'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Jumlah Sesi / Hari *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={nonRutinForm.jumlah_hadir}
                    onChange={(e) => {
                      const nextSessions = e.target.value;
                      const calcTotal =
                        Math.max(1, Number(nextSessions) || 1) *
                        parseNumericInput(nonRutinForm.fee_per_coming);
                      setNonRutinForm((prev) => ({
                        ...prev,
                        jumlah_hadir: nextSessions,
                        manual_total: prev.use_manual_total
                          ? prev.manual_total
                          : String(calcTotal),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Honor / Sesi (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={nonRutinForm.fee_per_coming}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^\d]/g, '');
                      const calcTotal =
                        Math.max(1, Number(nonRutinForm.jumlah_hadir) || 1) *
                        parseNumericInput(cleaned);
                      setNonRutinForm((prev) => ({
                        ...prev,
                        fee_per_coming: cleaned,
                        use_manual_total: false,
                        manual_total: String(calcTotal),
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              {/* Editable Total Nominal Manual */}
              <div className="rounded-xl bg-[#F5F7FC] border border-[#142157]/20 px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#142157]">
                    Total Nominal Pembayaran (Bisa Input Manual) *
                  </label>
                  {nonRutinForm.use_manual_total && (
                    <button
                      type="button"
                      onClick={() => {
                        const calcTotal =
                          Math.max(1, Number(nonRutinForm.jumlah_hadir) || 1) *
                          parseNumericInput(nonRutinForm.fee_per_coming);
                        setNonRutinForm((prev) => ({
                          ...prev,
                          use_manual_total: false,
                          manual_total: String(calcTotal),
                        }));
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C8232C] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Hitung Otomatis
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={nonRutinForm.manual_total}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^\d]/g, '');
                      setNonRutinForm((prev) => ({
                        ...prev,
                        manual_total: cleaned,
                        use_manual_total: true,
                      }));
                    }}
                    placeholder="Masukkan total nominal langsung..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#142157]/25 bg-white text-base font-extrabold font-mono text-[#142157] tabular-nums focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500 font-mono">
                  {nonRutinForm.use_manual_total
                    ? `Mode Nominal Manual · ${formatRupiah(parseNumericInput(nonRutinForm.manual_total))}`
                    : `Otomatis: ${Math.max(1, Number(nonRutinForm.jumlah_hadir) || 1)} sesi × ${formatRupiah(
                        parseNumericInput(nonRutinForm.fee_per_coming)
                      )} = ${formatRupiah(
                        Math.max(1, Number(nonRutinForm.jumlah_hadir) || 1) *
                          parseNumericInput(nonRutinForm.fee_per_coming)
                      )}`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Status Pembayaran
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setNonRutinForm((prev) => ({ ...prev, status: 'Lunas' }))
                      }
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        nonRutinForm.status === 'Lunas'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      Lunas
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNonRutinForm((prev) => ({
                          ...prev,
                          status: 'Belum Dibayar',
                        }))
                      }
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        nonRutinForm.status === 'Belum Dibayar'
                          ? 'bg-amber-500 text-white border-amber-600'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      Belum
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Catatan / Ref Transfer
                  </label>
                  <input
                    type="text"
                    value={nonRutinForm.catatan}
                    onChange={(e) =>
                      setNonRutinForm((prev) => ({ ...prev, catatan: e.target.value }))
                    }
                    placeholder="Transfer BCA / Tunai..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setNonRutinModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  Simpan Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
