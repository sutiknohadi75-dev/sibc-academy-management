import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  ScanBarcode,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  CoachAttendanceLog,
  CoachAttendanceStatus,
  CoachProfile,
  UserRole,
} from '../types';
import { AGE_GROUPS, MONTH_NAMES, PAYMENT_YEARS } from '../types';
import { getStudentInitials } from '../utils/calculations';
import { playScanBeep, unlockScannerAudio } from '../utils/sound';
import {
  getCurrentMonthWib,
  getCurrentWibTime,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';

interface CoachAttendancePageProps {
  coaches: CoachProfile[];
  logs: CoachAttendanceLog[];
  role: UserRole;
  recorderName: string;
  onAddLog: (log: CoachAttendanceLog) => void;
  onDeleteLog: (id: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const COACH_STATUSES: CoachAttendanceStatus[] = ['Hadir', 'Izin', 'Tidak Hadir'];

export const CoachAttendancePage: React.FC<CoachAttendancePageProps> = ({
  coaches,
  logs,
  role,
  recorderName,
  onAddLog,
  onDeleteLog,
  onNotify,
}) => {
  const [selectedCoachId, setSelectedCoachId] = useState<string>(coaches[0]?.id || '');
  const [tanggal, setTanggal] = useState<string>(() => getTodayWibIsoDate());
  const [kelompok, setKelompok] = useState<string>('Semua KU');
  const [status, setStatus] = useState<CoachAttendanceStatus>('Hadir');
  const [catatan, setCatatan] = useState<string>('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanCode, setScanCode] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [filterMonth, setFilterMonth] = useState<number>(() => getCurrentMonthWib());
  const [filterYear, setFilterYear] = useState<number>(() => getCurrentYearWib());
  const [filterCoachId, setFilterCoachId] = useState<string>('ALL');

  const isAdmin = role === 'Admin';

  const recordCoachAttendance = useCallback(
    (coach: CoachProfile, fromCamera = false) => {
      const existing = logs.find(
        (l) => l.coach_id === coach.id && l.tanggal === tanggal
      );
      if (existing) {
        if (fromCamera) playScanBeep('error');
        const msg = `Coach ${coach.nama} sudah tercatat absen (${existing.status}) pada ${tanggal}.`;
        setFeedback({ type: 'error', text: msg });
        onNotify(msg, 'error');
        return;
      }

      const now = new Date();
      const waktuWib = getCurrentWibTime(now);
      const newLog: CoachAttendanceLog = {
        id: `catt-${coach.id}-${now.getTime()}`,
        coach_id: coach.id,
        coach_name: coach.nama,
        tanggal,
        waktu_wib: waktuWib,
        kelompok,
        status,
        catatan: catatan.trim() || undefined,
        pencatat: recorderName,
        created_at: now.toISOString(),
      };

      onAddLog(newLog);
      playScanBeep('success');
      const okMsg = `Absensi Coach ${coach.nama} (${status} · ${kelompok}) dicatat pada ${waktuWib}.`;
      setFeedback({ type: 'success', text: okMsg });
      onNotify(okMsg, 'success');
      setCatatan('');
      setScanCode('');
    },
    [logs, tanggal, kelompok, status, catatan, recorderName, onAddLog, onNotify]
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    const coach = coaches.find((c) => c.id === selectedCoachId);
    if (!coach) {
      setFeedback({ type: 'error', text: 'Pilih nama pelatih terlebih dahulu.' });
      return;
    }
    recordCoachAttendance(coach, false);
  };

  const handleBarcodeLookup = useCallback(
    (raw: string, fromCamera = false) => {
      const clean = raw.trim().toUpperCase();
      if (!clean) return;
      const matched = coaches.find(
        (c) =>
          c.barcode_code.toUpperCase() === clean ||
          c.nama.toUpperCase() === clean ||
          c.id.toUpperCase() === clean
      );
      if (!matched) {
        if (fromCamera) playScanBeep('error');
        const msg = `Kode pelatih "${raw.trim()}" tidak ditemukan pada daftar 16 pelatih SGBA.`;
        setFeedback({ type: 'error', text: msg });
        onNotify(msg, 'error');
        return;
      }
      setSelectedCoachId(matched.id);
      recordCoachAttendance(matched, fromCamera);
    },
    [coaches, recordCoachAttendance, onNotify]
  );

  const filteredLogs = useMemo(() => {
    const monthPrefix = `${filterYear}-${String(filterMonth).padStart(2, '0')}`;
    return logs
      .filter((l) => {
        if (!l.tanggal.startsWith(monthPrefix)) return false;
        if (filterCoachId !== 'ALL' && l.coach_id !== filterCoachId) return false;
        return true;
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [logs, filterMonth, filterYear, filterCoachId]);

  const summary = useMemo(() => {
    const hadir = filteredLogs.filter((l) => l.status === 'Hadir').length;
    const izin = filteredLogs.filter((l) => l.status === 'Izin').length;
    const absen = filteredLogs.filter((l) => l.status === 'Tidak Hadir').length;
    return { total: filteredLogs.length, hadir, izin, absen };
  }, [filteredLogs]);

  return (
    <div className="space-y-5">
      {/* Coach Attendance Input & Scanner Card */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#142157]">
              Absensi Kehadiran Pelatih SGBA
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Akses Admin & Pelatih · Pencatatan kehadiran otomatis terintegrasi dengan
              rekap Pembayaran Pelatih (16 Coach SGBA).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              unlockScannerAudio();
              setCameraOpen((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
              cameraOpen
                ? 'bg-slate-900 text-white'
                : 'bg-[#142157] hover:bg-[#1E327D] text-white'
            }`}
          >
            {cameraOpen ? (
              <>
                <CameraOff className="w-4 h-4 text-red-400" />
                Tutup Kamera
              </>
            ) : (
              <>
                <Camera className="w-4 h-4 text-[#FCA5A5]" />
                Scan Barcode Pelatih
              </>
            )}
          </button>
        </div>

        {cameraOpen && (
          <div className="max-w-xl mx-auto">
            <CameraBarcodeScanner
              active={cameraOpen}
              cooldownMs={2000}
              onDetected={(text) => handleBarcodeLookup(text, true)}
              onClose={() => setCameraOpen(false)}
              helperText="Arahkan kamera ke Barcode ID Pelatih (contoh: CCH-SGBA-001)"
            />
          </div>
        )}

        {/* Quick Barcode / Code Scan Line */}
        <div className="flex flex-col sm:flex-row gap-2.5 p-3.5 rounded-xl bg-[#F5F7FC] border border-slate-200/80">
          <div className="relative flex-1">
            <ScanBarcode className="w-4 h-4 text-[#C8232C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  unlockScannerAudio();
                  handleBarcodeLookup(scanCode, false);
                }
              }}
              placeholder="Scan / ketik kode pelatih (mis. CCH-SGBA-001) lalu tekan Enter..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white font-mono text-xs focus:outline-none focus:border-[#C8232C]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              unlockScannerAudio();
              handleBarcodeLookup(scanCode, false);
            }}
            className="px-4 py-2 rounded-lg bg-[#142157] hover:bg-[#1E327D] text-white text-xs font-bold whitespace-nowrap"
          >
            Catat via Kode
          </button>
        </div>

        {/* Standard Form */}
        <form onSubmit={handleManualSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Nama Pelatih (16 Coach SGBA)
            </label>
            <select
              value={selectedCoachId}
              onChange={(e) => setSelectedCoachId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>
                  Coach {c.nama} ({c.barcode_code})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Tanggal Latihan
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#C8232C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                required
                className="w-full pl-8 pr-2 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Kelompok Umur / Sesi
            </label>
            <select
              value={kelompok}
              onChange={(e) => setKelompok(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              <option value="Semua KU">Semua KU</option>
              {AGE_GROUPS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Status Kehadiran
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CoachAttendanceStatus)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-[#142157] focus:outline-none focus:border-[#C8232C]"
            >
              {COACH_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-bold shadow-sm transition-colors"
            >
              <UserCheck className="w-4 h-4" />
              Catat Absensi Pelatih
            </button>
          </div>

          <div className="sm:col-span-2 lg:col-span-12">
            <input
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan sesi latihan (opsional, mis. Materi defense / sparring)..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#C8232C]"
            />
          </div>
        </form>

        {feedback && (
          <div
            className={`flex items-center gap-2 p-3 rounded-xl border text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <ClipboardCheck className="w-3.5 h-3.5 text-[#142157]" />
            Total Sesi Tercatat
          </p>
          <p className="text-2xl font-extrabold text-[#142157] mt-1 tabular-nums">
            {summary.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Hadir Melatih
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {summary.hadir}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-sky-700 flex items-center gap-1">
            <Info className="w-3.5 h-3.5" />
            Izin
          </p>
          <p className="text-2xl font-extrabold text-sky-700 mt-1 tabular-nums">
            {summary.izin}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-red-700 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Tidak Hadir
          </p>
          <p className="text-2xl font-extrabold text-red-700 mt-1 tabular-nums">
            {summary.absen}
          </p>
        </div>
      </div>

      {/* Attendance Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#142157]">
              Riwayat Absensi Pelatih — {MONTH_NAMES[filterMonth - 1]} {filterYear}
            </h3>
            <p className="text-xs text-slate-500">
              Termasuk data kehadiran 100% bulan November & Desember
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterCoachId}
              onChange={(e) => setFilterCoachId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="ALL">Semua Pelatih (16)</option>
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>
                  Coach {c.nama}
                </option>
              ))}
            </select>
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-800"
            >
              {PAYMENT_YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                <th className="py-3 px-4">TANGGAL / WIB</th>
                <th className="py-3 px-4">PELATIH</th>
                <th className="py-3 px-4">KU / SESI</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4">CATATAN / PENCATAT</th>
                {isAdmin && <th className="py-3 px-4 text-right">AKSI</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-slate-500 text-xs">
                    Belum ada log absensi pelatih untuk {MONTH_NAMES[filterMonth - 1]}{' '}
                    {filterYear}. Coba pilih bulan November atau Desember untuk melihat data
                    kehadiran 100%.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const coach = coaches.find((c) => c.id === log.coach_id);
                  const badgeStyle =
                    log.status === 'Hadir'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : log.status === 'Izin'
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-red-50 text-red-700 border-red-200';
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">{log.tanggal}</span>
                        <span className="text-slate-500">{log.waktu_wib}</span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          {coach?.photo_url ? (
                            <img
                              src={coach.photo_url}
                              alt={log.coach_name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200"
                            />
                          ) : (
                            <span className="w-8 h-8 rounded-full bg-[#142157] text-white text-[11px] font-bold inline-flex items-center justify-center">
                              {getStudentInitials(log.coach_name)}
                            </span>
                          )}
                          <span className="font-bold text-slate-900">
                            Coach {log.coach_name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {log.kelompok}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${badgeStyle}`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">
                        <span className="block">{log.catatan || 'Sesi latihan rutin'}</span>
                        <span className="text-[10px] text-slate-400">Oleh: {log.pencatat}</span>
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteLog(log.id);
                              onNotify(
                                `Log absensi Coach ${log.coach_name} (${log.tanggal}) dihapus.`,
                                'success'
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
