import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Landmark,
  Loader2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CoachAttendanceLog,
  CoachPayrollRecord,
  CoachProfile,
  NavigationIntent,
  Student,
  TuitionPayment,
} from '../types';
import { DEFAULT_MONTHLY_FEE, MONTH_NAMES, PAYMENT_YEARS } from '../types';
import { formatIndonesianDate } from '../utils/calculations';
import {
  downloadFinancialReportAnnualPdf,
  downloadFinancialReportMonthlyPdf,
  type FinancialAnnualMonthRow,
  type FinancialMonthlyPayrollRow,
  type FinancialMonthlyTuitionRow,
} from '../utils/pdfExport';
import { getCurrentMonthWib, getCurrentYearWib } from '../utils/wibTime';
import { AcademyLogo } from './AcademyLogo';

interface FinancialReportPageProps {
  students: Student[];
  payments: TuitionPayment[];
  coaches: CoachProfile[];
  coachAttendanceLogs: CoachAttendanceLog[];
  coachPayroll: CoachPayrollRecord[];
  onNavigate: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

type FinanceViewMode = 'monthly' | 'annual';

function formatRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = `Rp ${abs.toLocaleString('id-ID')}`;
  return amount < 0 ? `-${formatted}` : formatted;
}

function formatCompactRp(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000) {
    return `${amount < 0 ? '-' : ''}${(abs / 1_000_000).toFixed(1)}jt`;
  }
  if (abs >= 1_000) {
    return `${amount < 0 ? '-' : ''}${Math.round(abs / 1_000)}rb`;
  }
  return String(amount);
}

export const FinancialReportPage: React.FC<FinancialReportPageProps> = ({
  students,
  payments,
  coaches,
  coachAttendanceLogs,
  coachPayroll,
  onNavigate,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<FinanceViewMode>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<number>(() => getCurrentMonthWib());
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYearWib());
  const [exportingPdf, setExportingPdf] = useState(false);

  const monthLabel = MONTH_NAMES[selectedMonth - 1];

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const studentByNomorId = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.nomor_id, s));
    return map;
  }, [students]);

  const payrollByKey = useMemo(() => {
    const map = new Map<string, CoachPayrollRecord>();
    coachPayroll.forEach((r) => map.set(r.unique_key, r));
    return map;
  }, [coachPayroll]);

  // Helper: compute coach payroll breakdown for any (year, month) identically to CoachPayrollPage
  const computeCoachPayrollForMonth = useMemo(() => {
    return (year: number, month: number): FinancialMonthlyPayrollRow[] => {
      const prefix = `${year}-${String(month).padStart(2, '0')}`;
      return coaches.map((coach) => {
        const logsForCoach = coachAttendanceLogs.filter(
          (l) => l.coach_id === coach.id && l.tanggal.startsWith(prefix)
        );
        const hadirLogs = logsForCoach.filter((l) => l.status === 'Hadir');
        const uniqueKey = `${coach.id}_${year}_${month}`;
        const saved = payrollByKey.get(uniqueKey);

        const jumlahHadir =
          logsForCoach.length > 0 ? hadirLogs.length : (saved?.jumlah_hadir ?? 0);
        const feePerComing = saved?.fee_per_coming ?? coach.fee_per_coming;
        const totalGaji = jumlahHadir * feePerComing;

        return {
          coachName: coach.nama,
          barcodeCode: coach.barcode_code,
          jumlahHadir,
          feePerComing,
          totalGaji,
          status: saved?.status ?? 'Belum Dibayar',
          tanggalBayar: saved?.tanggal_bayar || '',
          catatan: saved?.catatan || '',
        };
      });
    };
  }, [coaches, coachAttendanceLogs, payrollByKey]);

  // Annual 12-month cashflow dataset for selectedYear (drives Chart + Annual Table)
  const annualRows = useMemo<FinancialAnnualMonthRow[]>(() => {
    return MONTH_NAMES.map((mName, idx) => {
      const m = idx + 1;
      const monthPayments = payments.filter((p) => p.tahun === selectedYear && p.bulan === m);
      const totalIncome = monthPayments.reduce((sum, p) => sum + (Number(p.nominal) || 0), 0);

      const coachRows = computeCoachPayrollForMonth(selectedYear, m);
      let totalPayrollPaid = 0;
      let totalPayrollPending = 0;
      let coachPaidCount = 0;

      coachRows.forEach((cr) => {
        if (cr.totalGaji <= 0) return;
        if (cr.status === 'Lunas') {
          totalPayrollPaid += cr.totalGaji;
          coachPaidCount += 1;
        } else {
          totalPayrollPending += cr.totalGaji;
        }
      });

      const totalPayrollAll = totalPayrollPaid + totalPayrollPending;
      const netCashBalance = totalIncome - totalPayrollPaid;

      return {
        bulan: m,
        monthName: mName,
        tuitionCount: monthPayments.length,
        totalIncome,
        coachPaidCount,
        totalPayrollPaid,
        totalPayrollPending,
        totalPayrollAll,
        netCashBalance,
      };
    });
  }, [payments, selectedYear, computeCoachPayrollForMonth]);

  const annualTotals = useMemo(() => {
    return annualRows.reduce(
      (acc, r) => ({
        tuitionCount: acc.tuitionCount + r.tuitionCount,
        totalIncome: acc.totalIncome + r.totalIncome,
        totalPayrollPaid: acc.totalPayrollPaid + r.totalPayrollPaid,
        totalPayrollPending: acc.totalPayrollPending + r.totalPayrollPending,
        totalPayrollAll: acc.totalPayrollAll + r.totalPayrollAll,
        netCashBalance: acc.netCashBalance + r.netCashBalance,
      }),
      {
        tuitionCount: 0,
        totalIncome: 0,
        totalPayrollPaid: 0,
        totalPayrollPending: 0,
        totalPayrollAll: 0,
        netCashBalance: 0,
      }
    );
  }, [annualRows]);

  // Monthly detailed tuition income rows
  const monthlyTuitionRows = useMemo<FinancialMonthlyTuitionRow[]>(() => {
    return payments
      .filter((p) => p.tahun === selectedYear && p.bulan === selectedMonth)
      .map((p) => {
        const stu = studentByNomorId.get(p.nomor_id);
        return {
          studentName: stu?.nama || p.nomor_id,
          nomorId: p.nomor_id,
          kelompok: stu?.kelompok || '-',
          tanggalBayar: p.tanggal_bayar,
          metode: p.metode,
          nominal: Number(p.nominal) || 0,
          catatan: p.catatan || '',
        };
      })
      .sort((a, b) => b.tanggalBayar.localeCompare(a.tanggalBayar));
  }, [payments, selectedYear, selectedMonth, studentByNomorId]);

  // Payment method breakdown for selected month
  const methodSummary = useMemo(() => {
    const totals = { Transfer: 0, Cash: 0, QRIS: 0 };
    monthlyTuitionRows.forEach((r) => {
      if (r.metode === 'Transfer') totals.Transfer += r.nominal;
      else if (r.metode === 'Cash') totals.Cash += r.nominal;
      else if (r.metode === 'QRIS') totals.QRIS += r.nominal;
    });
    return totals;
  }, [monthlyTuitionRows]);

  // Monthly detailed payroll rows (show all coaches with activity or all coaches if any have payroll)
  const monthlyPayrollRows = useMemo<FinancialMonthlyPayrollRow[]>(() => {
    const all = computeCoachPayrollForMonth(selectedYear, selectedMonth);
    const activeOnly = all.filter((r) => r.jumlahHadir > 0 || r.totalGaji > 0);
    return activeOnly.length > 0 ? activeOnly : all;
  }, [computeCoachPayrollForMonth, selectedYear, selectedMonth]);

  const monthlySummary = useMemo(() => {
    const totalIncome = monthlyTuitionRows.reduce((sum, r) => sum + r.nominal, 0);
    let totalPayrollPaid = 0;
    let totalPayrollPending = 0;
    let paidCoachCount = 0;
    let totalCoachSessions = 0;

    monthlyPayrollRows.forEach((r) => {
      totalCoachSessions += r.jumlahHadir;
      if (r.totalGaji <= 0) return;
      if (r.status === 'Lunas') {
        totalPayrollPaid += r.totalGaji;
        paidCoachCount += 1;
      } else {
        totalPayrollPending += r.totalGaji;
      }
    });

    const totalPayrollAll = totalPayrollPaid + totalPayrollPending;
    const netCashBalance = totalIncome - totalPayrollPaid;
    const netAccruedBalance = totalIncome - totalPayrollAll;
    const unpaidStudents = Math.max(0, activeStudents.length - monthlyTuitionRows.length);
    const estimatedReceivable = unpaidStudents * DEFAULT_MONTHLY_FEE;

    return {
      totalIncome,
      tuitionCount: monthlyTuitionRows.length,
      totalPayrollPaid,
      totalPayrollPending,
      totalPayrollAll,
      paidCoachCount,
      totalCoachSessions,
      netCashBalance,
      netAccruedBalance,
      unpaidStudents,
      estimatedReceivable,
    };
  }, [monthlyTuitionRows, monthlyPayrollRows, activeStudents.length]);

  const chartData = useMemo(
    () =>
      annualRows.map((r) => ({
        bulan: r.monthName.slice(0, 3),
        Pemasukan: r.totalIncome,
        Payroll: r.totalPayrollPaid,
        Saldo: r.netCashBalance,
      })),
    [annualRows]
  );

  // Active KPI figures based on Monthly vs Annual mode
  const kpiIncome =
    viewMode === 'monthly' ? monthlySummary.totalIncome : annualTotals.totalIncome;
  const kpiPayrollPaid =
    viewMode === 'monthly' ? monthlySummary.totalPayrollPaid : annualTotals.totalPayrollPaid;
  const kpiPayrollPending =
    viewMode === 'monthly'
      ? monthlySummary.totalPayrollPending
      : annualTotals.totalPayrollPending;
  const kpiNetBalance =
    viewMode === 'monthly' ? monthlySummary.netCashBalance : annualTotals.netCashBalance;
  const kpiTuitionCount =
    viewMode === 'monthly' ? monthlySummary.tuitionCount : annualTotals.tuitionCount;

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      if (viewMode === 'monthly') {
        const filename = await downloadFinancialReportMonthlyPdf({
          monthLabel,
          selectedYear,
          totalIncome: monthlySummary.totalIncome,
          tuitionCount: monthlySummary.tuitionCount,
          totalPayrollPaid: monthlySummary.totalPayrollPaid,
          totalPayrollPending: monthlySummary.totalPayrollPending,
          totalPayrollAll: monthlySummary.totalPayrollAll,
          netCashBalance: monthlySummary.netCashBalance,
          netAccruedBalance: monthlySummary.netAccruedBalance,
          tuitionRows: monthlyTuitionRows,
          payrollRows: monthlyPayrollRows,
        });
        onNotify(`Berhasil mengunduh PDF Laporan Keuangan Bulanan: ${filename}`, 'success');
      } else {
        const filename = await downloadFinancialReportAnnualPdf({
          selectedYear,
          rows: annualRows,
          totals: annualTotals,
        });
        onNotify(`Berhasil mengunduh PDF Laporan Keuangan Tahunan: ${filename}`, 'success');
      }
    } catch {
      onNotify('Gagal membuat file PDF Laporan Keuangan. Silakan coba lagi.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = (format: 'xlsx' | 'csv') => {
    const wb = XLSX.utils.book_new();
    if (viewMode === 'monthly') {
      const summarySheet = XLSX.utils.json_to_sheet([
        {
          Kategori: 'Pemasukan Iuran Siswa',
          Keterangan: `${monthlySummary.tuitionCount} transaksi (${monthLabel} ${selectedYear})`,
          Nominal: monthlySummary.totalIncome,
        },
        {
          Kategori: 'Pengeluaran Payroll Pelatih (Lunas)',
          Keterangan: `${monthlySummary.paidCoachCount} pelatih lunas`,
          Nominal: -monthlySummary.totalPayrollPaid,
        },
        {
          Kategori: 'Kewajiban Payroll Belum Dibayar',
          Keterangan: 'Belum dicairkan',
          Nominal: monthlySummary.totalPayrollPending,
        },
        {
          Kategori: 'Saldo Kas Bersih (Surplus/Defisit)',
          Keterangan: monthlySummary.netCashBalance >= 0 ? 'Surplus' : 'Defisit',
          Nominal: monthlySummary.netCashBalance,
        },
      ]);
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan');

      if (format === 'xlsx') {
        const incomeSheet = XLSX.utils.json_to_sheet(
          monthlyTuitionRows.map((r, i) => ({
            No: i + 1,
            Nomor_ID: r.nomorId,
            Nama_Siswa: r.studentName,
            KU: r.kelompok,
            Tanggal_Bayar: r.tanggalBayar,
            Metode: r.metode,
            Nominal: r.nominal,
            Catatan: r.catatan,
          }))
        );
        XLSX.utils.book_append_sheet(wb, incomeSheet, 'Pemasukan_Iuran');

        const payrollSheet = XLSX.utils.json_to_sheet(
          monthlyPayrollRows.map((r, i) => ({
            No: i + 1,
            Nama_Pelatih: `Coach ${r.coachName}`,
            Kode: r.barcodeCode,
            Jumlah_Hadir: r.jumlahHadir,
            Fee_Per_Coming: r.feePerComing,
            Total_Gaji: r.totalGaji,
            Status: r.status,
            Tanggal_Bayar: r.tanggalBayar,
            Catatan: r.catatan,
          }))
        );
        XLSX.utils.book_append_sheet(wb, payrollSheet, 'Pengeluaran_Payroll');
      }

      XLSX.writeFile(wb, `SGBA_Laporan_Keuangan_${monthLabel}_${selectedYear}.${format}`);
      onNotify(
        `Berhasil mengekspor Laporan Keuangan ${monthLabel} ${selectedYear} ke .${format}.`,
        'success'
      );
    } else {
      const annualSheet = XLSX.utils.json_to_sheet(
        annualRows.map((r) => ({
          No: r.bulan,
          Bulan: `${r.monthName} ${selectedYear}`,
          Transaksi_Iuran: r.tuitionCount,
          Pemasukan_Iuran: r.totalIncome,
          Coach_Lunas: r.coachPaidCount,
          Payroll_Lunas: r.totalPayrollPaid,
          Payroll_Pending: r.totalPayrollPending,
          Saldo_Kas_Bersih: r.netCashBalance,
        }))
      );
      XLSX.utils.book_append_sheet(wb, annualSheet, `Keuangan_${selectedYear}`);
      XLSX.writeFile(wb, `SGBA_Laporan_Keuangan_Tahunan_${selectedYear}.${format}`);
      onNotify(
        `Berhasil mengekspor Laporan Keuangan Tahunan ${selectedYear} ke .${format}.`,
        'success'
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Admin-Only Control Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#C8232C]">
              <Landmark className="w-3.5 h-3.5" />
              Khusus Akses Admin · Integrasi Iuran & Payroll
            </div>
            <h3 className="text-base font-extrabold text-[#142157] mt-0.5">
              Laporan Keuangan SGBA —{' '}
              {viewMode === 'monthly'
                ? `${monthLabel} ${selectedYear}`
                : `Rekap Tahunan ${selectedYear}`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Konsolidasi otomatis pemasukan dari menu Iuran Siswa dan pengeluaran dari Pembayaran
              Pelatih (Payroll).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExportExcel('xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-[#142157]" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => handleExportExcel('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              CSV
            </button>
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-white text-xs font-bold shadow-sm"
            >
              {exportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {exportingPdf
                ? 'Menyiapkan PDF...'
                : viewMode === 'monthly'
                  ? 'Unduh PDF Laporan Bulanan'
                  : 'Unduh PDF Rekap Tahunan'}
            </button>
          </div>
        </div>

        {/* Mode Switch & Period Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                viewMode === 'monthly'
                  ? 'bg-[#142157] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Laporan Bulanan (Rinci)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('annual')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                viewMode === 'annual'
                  ? 'bg-[#C8232C] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Rekap Tahunan (12 Bulan)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'monthly' && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(11)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                    selectedMonth === 11
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  Nov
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
                  Des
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
              </>
            )}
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

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pemasukan Iuran Siswa</span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono text-emerald-700 tabular-nums">
              {formatRupiah(kpiIncome)}
            </p>
            <div className="flex items-center justify-between mt-1">
              <span className="text-[11px] text-slate-500">
                {kpiTuitionCount} transaksi lunas
              </span>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'tuition' })}
                className="text-[11px] font-bold text-[#142157] hover:text-[#C8232C]"
              >
                Kelola Iuran →
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Pengeluaran Payroll (Lunas)
            </span>
            <span className="w-8 h-8 rounded-xl bg-red-50 text-[#C8232C] flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono text-[#C8232C] tabular-nums">
              {formatRupiah(kpiPayrollPaid)}
            </p>
            <div className="flex items-center justify-between mt-1">
              <span className="text-[11px] text-slate-500">
                {viewMode === 'monthly'
                  ? `${monthlySummary.paidCoachCount} coach lunas`
                  : `Realisasi tahun ${selectedYear}`}
              </span>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'coach-payroll' })}
                className="text-[11px] font-bold text-[#142157] hover:text-[#C8232C]"
              >
                Kelola Payroll →
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Saldo Kas Bersih (Surplus/Defisit)
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                kpiNetBalance >= 0
                  ? 'bg-[#F5F7FC] text-[#142157]'
                  : 'bg-red-50 text-[#C8232C]'
              }`}
            >
              {kpiNetBalance >= 0 ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
            </span>
          </div>
          <div>
            <p
              className={`text-2xl font-extrabold font-mono tabular-nums ${
                kpiNetBalance >= 0 ? 'text-[#142157]' : 'text-[#C8232C]'
              }`}
            >
              {kpiNetBalance > 0 ? '+' : ''}
              {formatRupiah(kpiNetBalance)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {kpiNetBalance >= 0 ? 'Arus kas surplus' : 'Arus kas defisit'} (Iuran − Payroll
              Lunas)
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Payroll Pending & Piutang
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-xl font-extrabold font-mono text-amber-700 tabular-nums">
              {formatRupiah(kpiPayrollPending)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {viewMode === 'monthly'
                ? `Piutang iuran: ${monthlySummary.unpaidStudents} siswa (${formatRupiah(
                    monthlySummary.estimatedReceivable
                  )})`
                : `Total kewajiban payroll belum dibayar (${selectedYear})`}
            </p>
          </div>
        </div>
      </div>

      {/* Annual Cashflow Comparison Chart */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h4 className="text-sm font-extrabold text-[#142157]">
              Grafik Arus Kas Bulanan SGBA — Tahun {selectedYear}
            </h4>
            <p className="text-xs text-slate-500">
              Perbandingan Pemasukan Iuran Siswa vs Pengeluaran Payroll Pelatih (Lunas) Januari –
              Desember {selectedYear}
            </p>
          </div>
          {viewMode === 'monthly' && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono font-semibold">
                Transfer: {formatRupiah(methodSummary.Transfer)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono font-semibold">
                Cash: {formatRupiah(methodSummary.Cash)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-mono font-semibold">
                QRIS: {formatRupiah(methodSummary.QRIS)}
              </span>
            </div>
          )}
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="bulan"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactRp(Number(v))}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={54}
              />
              <Tooltip
                formatter={(value, name) => [formatRupiah(Number(value) || 0), String(name)]}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              <Bar dataKey="Pemasukan" name="Pemasukan Iuran" fill="#142157" radius={[5, 5, 0, 0]} />
              <Bar dataKey="Payroll" name="Payroll Pelatih (Lunas)" fill="#C8232C" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* =====================================================================
          VIEW 1: LAPORAN KEUANGAN BULANAN (RINCIAN IURAN + PAYROLL)
      ====================================================================== */}
      {viewMode === 'monthly' && (
        <article className="print-only-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {/* Official Kop Header */}
          <div className="bg-[#142157] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b-4 border-[#C8232C]">
            <div className="flex items-center gap-3.5">
              <AcademyLogo size="md" variant="shield" />
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                  LAPORAN KEUANGAN BULANAN · KHUSUS ADMIN
                </p>
                <h3 className="text-lg font-extrabold tracking-wide leading-tight">
                  SGBA — Semen Gresik Basketball Academy
                </h3>
                <p className="text-xs text-blue-200">
                  Periode {monthLabel} {selectedYear} · Konsolidasi Pemasukan Iuran Siswa &
                  Payroll Pelatih
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-blue-200 uppercase">Saldo Kas Bersih</p>
              <p
                className={`text-lg font-mono font-extrabold tabular-nums ${
                  monthlySummary.netCashBalance >= 0 ? 'text-emerald-300' : 'text-[#FCA5A5]'
                }`}
              >
                {monthlySummary.netCashBalance > 0 ? '+' : ''}
                {formatRupiah(monthlySummary.netCashBalance)}
              </p>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {/* Ringkasan Neraca Bulanan */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-[#142157] uppercase tracking-wider">
                  Ringkasan Arus Kas — {monthLabel} {selectedYear}
                </h4>
                <span className="text-[11px] font-mono text-slate-500">
                  Dicetak: {formatIndonesianDate(new Date().toISOString())}
                </span>
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-[#142157]">
                      A. Pemasukan Iuran Siswa ({monthlySummary.tuitionCount} transaksi)
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      Transfer {formatRupiah(methodSummary.Transfer)} · Cash{' '}
                      {formatRupiah(methodSummary.Cash)} · QRIS {formatRupiah(methodSummary.QRIS)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-extrabold text-emerald-700 whitespace-nowrap tabular-nums">
                      + {formatRupiah(monthlySummary.totalIncome)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-bold text-[#142157]">
                      B. Pengeluaran Payroll Pelatih Lunas ({monthlySummary.paidCoachCount} pelatih)
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      Realisasi kas keluar honorarium pelatih periode {monthLabel} {selectedYear}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-extrabold text-[#C8232C] whitespace-nowrap tabular-nums">
                      - {formatRupiah(monthlySummary.totalPayrollPaid)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-slate-700">
                      C. Kewajiban Payroll Belum Dibayar
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">
                      Belum berstatus Lunas pada menu Pembayaran Pelatih
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-700 whitespace-nowrap tabular-nums">
                      {formatRupiah(monthlySummary.totalPayrollPending)}
                    </td>
                  </tr>
                  <tr
                    className={
                      monthlySummary.netCashBalance >= 0
                        ? 'bg-emerald-50/70 font-extrabold'
                        : 'bg-red-50/70 font-extrabold'
                    }
                  >
                    <td className="py-3 px-4 text-[#142157]">SALDO KAS BERSIH (A − B)</td>
                    <td className="py-3 px-4 text-slate-600 font-medium">
                      Estimasi setelah seluruh payroll terbayar:{' '}
                      <strong className="font-mono">
                        {formatRupiah(monthlySummary.netAccruedBalance)}
                      </strong>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-sm whitespace-nowrap tabular-nums ${
                        monthlySummary.netCashBalance >= 0
                          ? 'text-emerald-800'
                          : 'text-[#C8232C]'
                      }`}
                    >
                      {monthlySummary.netCashBalance > 0 ? '+' : ''}
                      {formatRupiah(monthlySummary.netCashBalance)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Detail A: Pemasukan Iuran Siswa */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#142157]">
                  <Wallet className="w-4 h-4 text-emerald-700" />
                  A. Rincian Pemasukan Iuran Siswa ({monthlyTuitionRows.length} Transaksi)
                </h4>
                <span className="font-mono text-xs font-extrabold text-emerald-700">
                  Total: {formatRupiah(monthlySummary.totalIncome)}
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-center w-10">NO</th>
                      <th className="py-2.5 px-3">NAMA SISWA</th>
                      <th className="py-2.5 px-3">KELOMPOK UMUR</th>
                      <th className="py-2.5 px-3">TGL BAYAR</th>
                      <th className="py-2.5 px-3 text-center">METODE</th>
                      <th className="py-2.5 px-3 text-right">NOMINAL</th>
                      <th className="py-2.5 px-3">CATATAN / REFERENSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyTuitionRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-7 text-center text-slate-400">
                          Belum ada pembayaran iuran siswa yang tercatat untuk bulan {monthLabel}{' '}
                          {selectedYear}.
                        </td>
                      </tr>
                    ) : (
                      monthlyTuitionRows.map((row, i) => (
                        <tr key={`${row.nomorId}-${i}`} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 text-center font-mono text-slate-500">
                            {i + 1}
                          </td>
                          <td className="py-2 px-3">
                            <p className="font-bold text-[#142157]">{row.studentName}</p>
                            <p className="text-[10px] font-mono text-slate-400">{row.nomorId}</p>
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                            {row.kelompok}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {formatIndonesianDate(row.tanggalBayar)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                              {row.metode}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                            {formatRupiah(row.nominal)}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-600">
                            {row.catatan || '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Detail B: Pengeluaran Payroll Pelatih */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#142157]">
                  <Banknote className="w-4 h-4 text-[#C8232C]" />
                  B. Rincian Pengeluaran Payroll Pelatih ({monthlyPayrollRows.length} Pelatih)
                </h4>
                <span className="font-mono text-xs font-extrabold text-[#C8232C]">
                  Lunas: {formatRupiah(monthlySummary.totalPayrollPaid)} · Total:{' '}
                  {formatRupiah(monthlySummary.totalPayrollAll)}
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-center w-10">NO</th>
                      <th className="py-2.5 px-3">NAMA PELATIH</th>
                      <th className="py-2.5 px-3 text-center">KEHADIRAN</th>
                      <th className="py-2.5 px-3 text-right">FEE / COMING</th>
                      <th className="py-2.5 px-3 text-right">TOTAL GAJI</th>
                      <th className="py-2.5 px-3 text-center">STATUS</th>
                      <th className="py-2.5 px-3">CATATAN / TGL BAYAR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyPayrollRows.map((row, i) => (
                      <tr key={`${row.barcodeCode}-${i}`} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 text-center font-mono text-slate-500">
                          {i + 1}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <p className="font-bold text-[#142157]">Coach {row.coachName}</p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {row.barcodeCode}
                          </p>
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-700">
                          {row.jumlahHadir} Sesi
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums">
                          {formatRupiah(row.feePerComing)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-extrabold text-[#C8232C] whitespace-nowrap tabular-nums">
                          {formatRupiah(row.totalGaji)}
                        </td>
                        <td className="py-2 px-3 text-center whitespace-nowrap">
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
                        <td className="py-2 px-3 text-[11px] text-slate-600">
                          {row.catatan ||
                            (row.tanggalBayar ? formatIndonesianDate(row.tanggalBayar) : '-')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Official Signatures */}
            <div className="pt-4 grid grid-cols-2 gap-8 text-center text-xs border-t border-slate-100 print-break-avoid">
              <div className="space-y-12">
                <div>
                  <p className="text-[11px] text-slate-500">Disusun oleh,</p>
                  <p className="font-bold text-slate-900">Bendahara / Admin Keuangan SGBA</p>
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
                  <p className="font-bold text-slate-900">Mengetahui & Menyetujui,</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                    Koordinator / Pimpinan SGBA
                  </p>
                </div>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* =====================================================================
          VIEW 2: REKAPITULASI LAPORAN KEUANGAN TAHUNAN (JANUARI - DESEMBER)
      ====================================================================== */}
      {viewMode === 'annual' && (
        <article className="print-only-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="bg-[#142157] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b-4 border-[#C8232C]">
            <div className="flex items-center gap-3.5">
              <AcademyLogo size="md" variant="shield" />
              <div>
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                  REKAPITULASI LAPORAN KEUANGAN TAHUNAN · KHUSUS ADMIN
                </p>
                <h3 className="text-lg font-extrabold tracking-wide leading-tight">
                  SGBA — Semen Gresik Basketball Academy
                </h3>
                <p className="text-xs text-blue-200">
                  Periode Januari – Desember {selectedYear} · Pemasukan Iuran Siswa & Payroll
                  Pelatih
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-blue-200 uppercase">Saldo Kas {selectedYear}</p>
              <p
                className={`text-lg font-mono font-extrabold tabular-nums ${
                  annualTotals.netCashBalance >= 0 ? 'text-emerald-300' : 'text-[#FCA5A5]'
                }`}
              >
                {annualTotals.netCashBalance > 0 ? '+' : ''}
                {formatRupiah(annualTotals.netCashBalance)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-3 text-center w-10">NO</th>
                  <th className="py-3 px-3">BULAN</th>
                  <th className="py-3 px-3 text-center">TRANSAKSI IURAN</th>
                  <th className="py-3 px-3 text-right">PEMASUKAN IURAN</th>
                  <th className="py-3 px-3 text-center">COACH LUNAS</th>
                  <th className="py-3 px-3 text-right">PAYROLL LUNAS</th>
                  <th className="py-3 px-3 text-right">PAYROLL PENDING</th>
                  <th className="py-3 px-3 text-right">SALDO KAS BERSIH</th>
                  <th className="py-3 px-3 text-center">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {annualRows.map((row) => (
                  <tr
                    key={row.bulan}
                    onClick={() => {
                      setSelectedMonth(row.bulan);
                      setViewMode('monthly');
                    }}
                    title={`Klik untuk melihat rincian bulan ${row.monthName} ${selectedYear}`}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                      {row.bulan}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-[#142157] whitespace-nowrap">
                      {row.monthName} {selectedYear}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-700">
                      {row.tuitionCount} Siswa
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap tabular-nums">
                      {formatRupiah(row.totalIncome)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-700">
                      {row.coachPaidCount} Coach
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#C8232C] whitespace-nowrap tabular-nums">
                      {formatRupiah(row.totalPayrollPaid)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-amber-700 whitespace-nowrap tabular-nums">
                      {formatRupiah(row.totalPayrollPending)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-extrabold whitespace-nowrap tabular-nums ${
                        row.netCashBalance >= 0 ? 'text-[#142157]' : 'text-[#C8232C]'
                      }`}
                    >
                      {row.netCashBalance > 0 ? '+' : ''}
                      {formatRupiah(row.netCashBalance)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {row.netCashBalance > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[10px]">
                          SURPLUS
                        </span>
                      ) : row.netCashBalance < 0 ? (
                        <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[#C8232C] font-bold text-[10px]">
                          DEFISIT
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 font-semibold text-[10px]">
                          IMBANG
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#142157] text-white font-extrabold text-xs">
                  <td colSpan={2} className="py-3 px-3">
                    TOTAL TAHUN {selectedYear}
                  </td>
                  <td className="py-3 px-3 text-center font-mono">{annualTotals.tuitionCount} Trx</td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-300 tabular-nums">
                    {formatRupiah(annualTotals.totalIncome)}
                  </td>
                  <td className="py-3 px-3 text-center">-</td>
                  <td className="py-3 px-3 text-right font-mono text-[#FCA5A5] tabular-nums">
                    {formatRupiah(annualTotals.totalPayrollPaid)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-amber-200 tabular-nums">
                    {formatRupiah(annualTotals.totalPayrollPending)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono text-sm tabular-nums ${
                      annualTotals.netCashBalance >= 0 ? 'text-emerald-300' : 'text-[#FCA5A5]'
                    }`}
                  >
                    {annualTotals.netCashBalance > 0 ? '+' : ''}
                    {formatRupiah(annualTotals.netCashBalance)}
                  </td>
                  <td className="py-3 px-3 text-center">
                    {annualTotals.netCashBalance >= 0 ? 'SURPLUS' : 'DEFISIT'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="p-6 pt-5 grid grid-cols-2 gap-8 text-center text-xs border-t border-slate-100 print-break-avoid">
            <div className="space-y-12">
              <div>
                <p className="text-[11px] text-slate-500">Disusun oleh,</p>
                <p className="font-bold text-slate-900">Bendahara / Admin Keuangan SGBA</p>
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
                <p className="font-bold text-slate-900">Mengetahui & Menyetujui,</p>
              </div>
              <div>
                <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                  Koordinator / Pimpinan SGBA
                </p>
              </div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
