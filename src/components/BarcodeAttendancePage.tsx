import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Info,
  ScanBarcode,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  AttendanceLog,
  AttendanceStatus,
  Student,
  TrainingSchedule,
} from '../types';
import { ATTENDANCE_STATUSES } from '../types';
import { playScanBeep, unlockScannerAudio } from '../utils/sound';
import { getCurrentWibTime, getTodayWibIsoDate } from '../utils/wibTime';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';

interface BarcodeAttendancePageProps {
  students: Student[];
  logs: AttendanceLog[];
  schedules?: TrainingSchedule[];
  recorderName: string; // 'Administrator' or active Coach name
  onAddLog: (log: AttendanceLog) => void;
  onDeleteLog: (id: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function getIndonesianDayName(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 'Senin';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return DAY_NAMES_ID[dt.getDay()] || 'Senin';
}

function parseTimeToMinutes(hhmm: string): number | null {
  const match = hhmm.trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function findMatchingScheduleForStudent(
  kelompok: string,
  isoDate: string,
  schedules: TrainingSchedule[]
): TrainingSchedule | null {
  const dayName = getIndonesianDayName(isoDate);

  // 1. Prioritize one-time special schedule on the exact date
  const onceMatch = schedules.find(
    (s) =>
      s.schedule_mode === 'once' &&
      s.tanggal_khusus === isoDate &&
      (s.kelompok === kelompok || s.kelompok === 'Semua KU')
  );
  if (onceMatch) return onceMatch;

  // 2. Match weekly schedule for the student's exact KU on that day
  const exactWeekly = schedules.find(
    (s) =>
      s.schedule_mode !== 'once' &&
      s.hari === dayName &&
      s.kelompok === kelompok
  );
  if (exactWeekly) return exactWeekly;

  // 3. Fallback to "Semua KU" weekly schedule on that day
  const allKuWeekly = schedules.find(
    (s) =>
      s.schedule_mode !== 'once' &&
      s.hari === dayName &&
      s.kelompok === 'Semua KU'
  );
  if (allKuWeekly) return allKuWeekly;

  // 4. Fallback to any schedule scheduled on that day
  const anyToday = schedules.find(
    (s) =>
      (s.schedule_mode === 'once' && s.tanggal_khusus === isoDate) ||
      (s.schedule_mode !== 'once' && s.hari === dayName)
  );
  return anyToday || null;
}

function getStatusBadge(status: AttendanceStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'Hadir Tepat Waktu':
      return {
        label: 'Hadir Tepat Waktu',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'Terlambat':
      return {
        label: 'Terlambat',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'Izin':
      return {
        label: 'Izin',
        classes: 'bg-sky-50 text-sky-700 border-sky-200',
      };
  }
}

export const BarcodeAttendancePage: React.FC<BarcodeAttendancePageProps> = ({
  students,
  logs,
  schedules = [],
  recorderName,
  onAddLog,
  onDeleteLog,
  onNotify,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayWibIsoDate());
  const [scanInput, setScanInput] = useState<string>('');
  const [attendanceMode, setAttendanceMode] = useState<'auto' | 'manual'>('auto');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('Hadir Tepat Waktu');
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraSuccessBadge, setCameraSuccessBadge] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const badgeTimerRef = useRef<number | null>(null);

  const dailyLogs = useMemo(
    () => logs.filter((l) => l.tanggal === selectedDate),
    [logs, selectedDate]
  );

  const dayName = useMemo(() => getIndonesianDayName(selectedDate), [selectedDate]);

  const activeDaySchedules = useMemo(() => {
    const onceList = schedules.filter(
      (s) => s.schedule_mode === 'once' && s.tanggal_khusus === selectedDate
    );
    const weeklyList = schedules.filter(
      (s) => s.schedule_mode !== 'once' && s.hari === dayName
    );
    return [...onceList, ...weeklyList];
  }, [schedules, selectedDate, dayName]);

  // Refs for stable camera callback access without restarting the camera stream
  const stateRef = useRef({
    students,
    dailyLogs,
    schedules,
    selectedDate,
    attendanceMode,
    manualStatus,
    recorderName,
    onAddLog,
    onNotify,
  });
  stateRef.current = {
    students,
    dailyLogs,
    schedules,
    selectedDate,
    attendanceMode,
    manualStatus,
    recorderName,
    onAddLog,
    onNotify,
  };

  useEffect(() => {
    inputRef.current?.focus();
  }, [selectedDate]);

  useEffect(() => {
    return () => {
      if (badgeTimerRef.current !== null) {
        window.clearTimeout(badgeTimerRef.current);
      }
    };
  }, []);

  const processScanCode = useCallback((rawInput: string, fromCamera = false) => {
    // Extract student ID if QR payload uses SGBA:<id>|... or SIBC:<id>|... format
    const qrMatch = rawInput.match(/(?:SGBA|SIBC):([^|\s]+)/i);
    const code = (qrMatch ? qrMatch[1] : rawInput).trim();

    if (!code) {
      setFeedback({
        type: 'error',
        text: 'Masukkan atau pindai Nomor ID (8 digit) atau Nomor Punggung (4 digit) siswa.',
      });
      return;
    }

    const {
      students: curStudents,
      dailyLogs: curDailyLogs,
      schedules: curSchedules,
      selectedDate: curDate,
      attendanceMode: curMode,
      manualStatus: curManualStatus,
      recorderName: curRecorder,
      onAddLog: addLog,
      onNotify: notify,
    } = stateRef.current;

    const upperCode = code.toUpperCase();
    const paddedJersey = /^\d+$/.test(code) ? code.padStart(4, '0') : code;
    const matched = curStudents.find(
      (s) =>
        s.nomor_id.toUpperCase() === upperCode ||
        s.nomor_punggung === code ||
        s.nomor_punggung === paddedJersey
    );

    if (!matched) {
      if (fromCamera) playScanBeep('error');
      const msg = `Barcode / ID "${code}" tidak ditemukan pada database siswa.`;
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'error');
      return;
    }

    const alreadyLogged = curDailyLogs.find((l) => l.nomor_id === matched.nomor_id);
    if (alreadyLogged) {
      if (fromCamera) playScanBeep('error');
      const msg = `${matched.nama} (${matched.nomor_id}) sudah tercatat absen pada ${curDate} (${alreadyLogged.status}).`;
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'error');
      return;
    }

    const now = new Date();
    const waktuWib = getCurrentWibTime(now);

    let resolvedStatus: AttendanceStatus = curManualStatus;
    let scheduleNote = '';

    if (curMode === 'auto') {
      const matchedSchedule = findMatchingScheduleForStudent(
        matched.kelompok,
        curDate,
        curSchedules
      );
      if (matchedSchedule) {
        const schedMinutes = parseTimeToMinutes(matchedSchedule.waktu_masuk);
        const nowMinutes = parseTimeToMinutes(waktuWib);
        if (schedMinutes !== null && nowMinutes !== null) {
          if (nowMinutes > schedMinutes) {
            resolvedStatus = 'Terlambat';
            const lateBy = nowMinutes - schedMinutes;
            scheduleNote = ` (Jadwal ${matchedSchedule.waktu_masuk} WIB, telat ${lateBy} mnt)`;
          } else {
            resolvedStatus = 'Hadir Tepat Waktu';
            scheduleNote = ` (Jadwal ${matchedSchedule.waktu_masuk} WIB)`;
          }
        } else {
          resolvedStatus = 'Hadir Tepat Waktu';
        }
      } else {
        resolvedStatus = 'Hadir Tepat Waktu';
        scheduleNote = ' (Tidak ada jadwal khusus hari ini)';
      }
    }

    const newLog: AttendanceLog = {
      id: `att-${matched.nomor_id}-${now.getTime()}`,
      tanggal: curDate,
      waktu_wib: waktuWib,
      nomor_id: matched.nomor_id,
      nama_siswa: matched.nama,
      kelompok: matched.kelompok,
      status: resolvedStatus,
      pencatat: curMode === 'auto' ? `${curRecorder} (Auto Jadwal)` : curRecorder,
      created_at: now.toISOString(),
    };

    addLog(newLog);
    playScanBeep('success');

    const okMsg = `${matched.nama} (${matched.kelompok}) tercatat ${resolvedStatus} pada ${waktuWib}${scheduleNote}.`;
    setFeedback({ type: 'success', text: okMsg });
    notify(okMsg, 'success');
    setScanInput('');

    if (fromCamera) {
      setCameraSuccessBadge(`${matched.nama} • ${resolvedStatus}`);
      if (badgeTimerRef.current !== null) {
        window.clearTimeout(badgeTimerRef.current);
      }
      badgeTimerRef.current = window.setTimeout(() => {
        setCameraSuccessBadge(null);
      }, 2200);
    } else {
      inputRef.current?.focus();
    }
  }, []);

  const handleCameraDetected = useCallback(
    (decodedText: string) => {
      processScanCode(decodedText, true);
    },
    [processScanCode]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    processScanCode(scanInput, false);
  };

  const quickSamples = useMemo(() => {
    const active = students.filter((s) => s.status_aktif === 'Aktif');
    return [active[0], active[5], active[18], active[42], active[70]].filter(
      (s): s is Student => Boolean(s)
    );
  }, [students]);

  const dailySummary = useMemo(() => {
    const hadir = dailyLogs.filter((l) => l.status === 'Hadir Tepat Waktu').length;
    const terlambat = dailyLogs.filter((l) => l.status === 'Terlambat').length;
    const izin = dailyLogs.filter((l) => l.status === 'Izin').length;
    return { total: dailyLogs.length, hadir, terlambat, izin };
  }, [dailyLogs]);

  return (
    <div className="space-y-5">
      {/* Scanner & Controls Card */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Scanner Absensi Harian Siswa
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pencatat aktif: <strong className="text-slate-800">{recorderName}</strong> ·
              Penentuan <strong>Tepat Waktu / Terlambat</strong> otomatis mengikuti jadwal latihan
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Auto vs Manual Mode Toggle */}
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setAttendanceMode('auto')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  attendanceMode === 'auto'
                    ? 'bg-[#142157] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Otomatis (Jadwal)
              </button>
              <button
                type="button"
                onClick={() => setAttendanceMode('manual')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  attendanceMode === 'manual'
                    ? 'bg-[#C8232C] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Manual
              </button>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
              <Calendar className="w-4 h-4 text-[#C8232C]" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setFeedback(null);
                }}
                aria-label="Tanggal latihan"
                className="bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                unlockScannerAudio();
                setCameraOpen((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                cameraOpen
                  ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                  : 'bg-[#142157] text-white border-[#142157] hover:bg-slate-800'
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
                  Buka Kamera Scan
                </>
              )}
            </button>
          </div>
        </div>

        {/* Active Schedule Reference Banner for Auto Mode */}
        <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#142157] font-semibold">
            <Clock className="w-4 h-4 text-[#C8232C] shrink-0" />
            <span>
              Jadwal Latihan Hari <strong>{dayName}</strong> ({selectedDate}):
            </span>
          </div>
          {activeDaySchedules.length === 0 ? (
            <span className="text-slate-500">
              Tidak ada jadwal rutin terdaftar untuk hari {dayName} — scan otomatis tercatat Tepat Waktu.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeDaySchedules.map((sch) => (
                <span
                  key={sch.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                    sch.schedule_mode === 'once'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-bold text-[#142157]">{sch.kelompok}</span>
                  <span className="font-mono text-[#C8232C]">
                    {sch.waktu_masuk}–{sch.waktu_pulang}
                  </span>
                  {sch.schedule_mode === 'once' && (
                    <span className="text-[10px] font-bold text-amber-700">(Khusus)</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Live Camera Barcode / QR Scanner */}
        {cameraOpen && (
          <div className="max-w-xl mx-auto">
            <CameraBarcodeScanner
              active={cameraOpen}
              cooldownMs={2000}
              lastSuccessBadge={cameraSuccessBadge}
              onDetected={handleCameraDetected}
              onClose={() => setCameraOpen(false)}
              helperText="Arahkan kamera ke Barcode kartu siswa — otomatis mencatat Tepat Waktu / Terlambat sesuai jadwal"
            />
          </div>
        )}

        {/* Fast Scanner Form */}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 relative">
            <ScanBarcode className="w-5 h-5 text-[#C8232C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              autoFocus
              value={scanInput}
              onChange={(e) => {
                setScanInput(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Scan barcode / ketik Nomor ID (8 digit) atau No. Punggung (4 digit)..."
              className="w-full pl-11 pr-3 py-3 rounded-xl border-2 border-slate-200 focus:border-[#C8232C] font-mono text-sm text-slate-900 focus:outline-none transition-colors"
              autoComplete="off"
            />
          </div>

          <div className="lg:col-span-3">
            {attendanceMode === 'auto' ? (
              <div className="h-full px-3.5 py-2.5 rounded-xl border border-[#142157]/20 bg-[#142157]/5 flex flex-col justify-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#142157]">
                  Mode Otomatis Aktif
                </span>
                <span className="text-xs font-semibold text-slate-700 truncate">
                  Bandingkan jam WIB vs jadwal KU
                </span>
              </div>
            ) : (
              <select
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value as AttendanceStatus)}
                aria-label="Status kehadiran manual"
                className="w-full h-full px-3.5 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
              >
                {ATTENDANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="lg:col-span-3">
            <button
              type="submit"
              className="w-full h-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-semibold transition-colors shadow-sm whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4" />
              Catat Hadir
            </button>
          </div>
        </form>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs font-medium ${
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

        {/* Quick Scan Simulation Buttons */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <p className="text-[11px] font-semibold text-slate-500">
            Simulasi Scan Cepat (Klik 1x untuk uji pencatatan absen):
          </p>
          <div className="flex flex-wrap gap-2">
            {quickSamples.map((stu) => {
              const firstName = stu.nama.split(' ')[0];
              const already = dailyLogs.some((l) => l.nomor_id === stu.nomor_id);
              return (
                <button
                  key={stu.id}
                  type="button"
                  onClick={() => processScanCode(stu.nomor_id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    already
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                      : 'bg-slate-50 hover:bg-red-50 border-slate-200 hover:border-[#C8232C] text-slate-700'
                  }`}
                >
                  <span className="font-mono font-bold">{stu.nomor_id}</span>
                  <span aria-hidden="true">•</span>
                  <span>{firstName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Daily Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Total Tercatat</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.total}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Hadir Tepat Waktu
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.hadir}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-amber-700 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Terlambat
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.terlambat}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-sky-700 flex items-center gap-1">
            <Info className="w-3.5 h-3.5" />
            Izin
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.izin}
          </p>
        </div>
      </div>

      {/* Daily Attendance Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Log Kehadiran Harian ({selectedDate})
            </h3>
            <p className="text-xs text-slate-500">
              Riwayat pindaian barcode & pengajuan izin siswa tersimpan otomatis pada sistem
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {dailyLogs.length} Catatan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                <th className="py-3 px-4">WAKTU SCAN (WIB)</th>
                <th className="py-3 px-4">SISWA & NOMOR ID</th>
                <th className="py-3 px-4">KU</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4">PENCATAT / KETERANGAN</th>
                <th className="py-3 px-4 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {dailyLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Belum ada log absensi untuk tanggal {selectedDate}. Mulai scan barcode
                    siswa di atas.
                  </td>
                </tr>
              ) : (
                dailyLogs.map((log) => {
                  const badge = getStatusBadge(log.status);
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {log.waktu_wib}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{log.nama_siswa}</p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {log.nomor_id}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {log.kelompok}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <span className="font-medium block">{log.pencatat}</span>
                        {(log.alasan_izin || log.catatan_izin) && (
                          <span className="text-[11px] text-sky-700">
                            {log.alasan_izin}
                            {log.catatan_izin ? ` — ${log.catatan_izin}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteLog(log.id);
                            onNotify(
                              `Log absensi ${log.nama_siswa} berhasil dihapus.`,
                              'success'
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                          title="Hapus Log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus
                        </button>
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
  );
};
