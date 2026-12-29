import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CoachAttendanceLog,
  CoachPayrollRecord,
  CoachProfile,
} from '../types';
import { MONTH_NAMES, PAYMENT_YEARS } from '../types';
import { formatIndonesianDate, getStudentInitials } from '../utils/calculations';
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
  onBulkImportPayroll: (
    updatedCoaches: CoachProfile[],
    updatedRecords: CoachPayrollRecord[]
  ) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

type PayrollReportMode = 'all' | 'attendance' | 'individual';

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export const CoachPayrollPage: React.FC<CoachPayrollPageProps> = ({
  coaches,
  attendanceLogs,
  payrollRecords,
  onUpdateCoachProfile,
  onUpsertPayroll,
  onBulkImportPayroll,
  onNotify,
}) => {
  // Default to December of current year so user immediately sees 100% dummy data
  const [selectedMonth, setSelectedMonth] = useState<number>(12);
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYearWib());
  const [reportMode, setReportMode] = useState<PayrollReportMode>('all');
  const [selectedCoachId, setSelectedCoachId] = useState<string>(coaches[0]?.id || '');
  const [exportingPdf, setExportingPdf] = useState(false);

  const importRef = useRef<HTMLInputElement | null>(null);
  const photoUploadCoachIdRef = useRef<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const monthLabel = MONTH_NAMES[selectedMonth - 1];

  const payrollByKey = useMemo(() => {
    const map = new Map<string, CoachPayrollRecord>();
    payrollRecords.forEach((r) => map.set(r.unique_key, r));
    return map;
  }, [payrollRecords]);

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
      const totalBayar = jumlahHadir * feePerComing;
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
          ? row.catatan || `Transfer Fee Coach ${monthLabel} ${selectedYear}`
          : '',
    };
    onUpsertPayroll(record);
    onNotify(
      `Pembayaran Coach ${row.coach.nama} (${monthLabel} ${selectedYear}) ditandai ${nextStatus}.`,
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
    };
    onUpsertPayroll(record);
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

    const exportRows = coachSummaryRows.map((r, i) => ({
      no: i + 1,
      nama: r.coach.nama,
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
    XLSX.utils.book_append_sheet(wb, ws, `Payroll_${monthLabel}_${selectedYear}`);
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

        {/* Navigation: Report Mode Switch + Period Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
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
      </div>

      {/* KPI Cards (Hidden on Print) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Pelatih Aktif</p>
          <p className="text-2xl font-extrabold text-[#142157] mt-1 tabular-nums">
            {coaches.length} Coach
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Kehadiran ({monthLabel})</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {totals.totalSessions} Sesi
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Fee Pelatih</p>
          <p className="text-2xl font-extrabold text-[#C8232C] font-mono mt-1 tabular-nums">
            {formatRupiah(totals.totalAmount)}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Sudah Dibayar (Lunas)</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {totals.paidCoaches}/{coaches.length}{' '}
            <span className="text-xs font-mono text-slate-500">
              ({formatRupiah(totals.totalPaidAmount)})
            </span>
          </p>
        </div>
      </div>

      {/* =====================================================================
          MODE A: LAPORAN TOTAL SELURUH PELATIH
      ====================================================================== */}
      {reportMode === 'all' && (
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
                    <td className="py-2.5 px-3">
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
                        className="w-28 px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[#C8232C] print:border-0 print:p-0"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap tabular-nums">
                      {formatRupiah(row.feePerComing)}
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
                    <td className="py-2.5 px-3 text-right font-mono font-extrabold text-[#C8232C] whitespace-nowrap tabular-nums">
                      {formatRupiah(row.totalBayar)}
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
      {reportMode === 'individual' && selectedIndividualRow && (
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
            <button
              type="button"
              onClick={() => handleTogglePayStatus(selectedIndividualRow)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                selectedIndividualRow.status === 'Lunas'
                  ? 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-700'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {selectedIndividualRow.status === 'Lunas'
                ? 'Status: LUNAS (Klik untuk Batalkan)'
                : 'Tandai LUNAS Sekarang'}
            </button>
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
                    Total Honorarium Diterima ({selectedIndividualRow.jumlahHadir} ×{' '}
                    {formatRupiah(selectedIndividualRow.feePerComing)})
                  </p>
                  <p className="text-2xl font-extrabold font-mono text-[#142157] mt-0.5">
                    {formatRupiah(selectedIndividualRow.totalBayar)}
                  </p>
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
                    ? `LUNAS · ${selectedIndividualRow.tanggalBayar || '-'}`
                    : 'BELUM DIBAYAR'}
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
      {reportMode === 'attendance' && (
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
    </div>
  );
};
