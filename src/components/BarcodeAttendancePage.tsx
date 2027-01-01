import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  CameraOff,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Filter,
  HeartPulse,
  Info,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AttendanceLog,
  AttendanceStatus,
  Student,
  StudentPhotoMap,
  TrainingSchedule,
} from '../types';
import { AGE_GROUPS, ATTENDANCE_STATUSES } from '../types';
import {
  AUTO_KU_OPTIONS,
  getEffectiveKuInfo,
  getStudentInitials,
  matchStudentByCode,
} from '../utils/calculations';
import { playScanBeep, unlockScannerAudio } from '../utils/sound';
import {
  getCurrentWibTime,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';
import { CameraBarcodeScanner } from './CameraBarcodeScanner';

interface BarcodeAttendancePageProps {
  students: Student[];
  studentPhotos?: StudentPhotoMap;
  logs: AttendanceLog[];
  schedules?: TrainingSchedule[];
  recorderName: string; // 'Administrator' or active Coach name
  onAddLog: (log: AttendanceLog) => void;
  onBulkAddLogs?: (logs: AttendanceLog[]) => void;
  onDeleteLog: (id: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

type AttendanceFilterTab = 'ALL' | 'BELUM' | 'HADIR' | 'SAKIT' | 'IZIN';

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
        label: 'Hadir',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'Terlambat':
      return {
        label: 'Hadir (Terlambat)',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'Sakit':
      return {
        label: 'Sakit',
        classes: 'bg-rose-50 text-rose-700 border-rose-200',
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
  studentPhotos = {},
  logs,
  schedules = [],
  recorderName,
  onAddLog,
  onBulkAddLogs,
  onDeleteLog,
  onNotify,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayWibIsoDate());
  const [kuFilter, setKuFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusTab, setStatusTab] = useState<AttendanceFilterTab>('ALL');

  // Scanner panel state (collapsible so 1-click roll call is immediately front and center)
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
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
  const todayDate = useMemo(() => new Date(), []);
  const currentYear = useMemo(() => getCurrentYearWib(), []);

  // Only active students appear in attendance roll call
  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s.status_aktif === 'Aktif')
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [students]
  );

  // Map nomor_id -> Student & KU metadata for fast lookups
  const studentMetaMap = useMemo(() => {
    const map = new Map<
      string,
      { student: Student; effectiveKu: string; autoKu: string }
    >();
    students.forEach((s) => {
      const info = getEffectiveKuInfo(s, todayDate);
      map.set(s.nomor_id, {
        student: s,
        effectiveKu: info.effectiveKu,
        autoKu: info.autoKu,
      });
    });
    return map;
  }, [students, todayDate]);

  // Count active students per KU (both KU Otomatis & Kelompok SIBA)
  const kuCounts = useMemo(() => {
    const autoCounts = new Map<string, number>();
    const groupCounts = new Map<string, number>();
    activeStudents.forEach((s) => {
      const meta = studentMetaMap.get(s.nomor_id);
      const kuKey = meta?.effectiveKu || '-';
      if (kuKey !== '-') {
        autoCounts.set(kuKey, (autoCounts.get(kuKey) || 0) + 1);
      }
      if (s.kelompok) {
        groupCounts.set(s.kelompok, (groupCounts.get(s.kelompok) || 0) + 1);
      }
    });
    return { autoCounts, groupCounts };
  }, [activeStudents, studentMetaMap]);

  const matchesKuFilter = useCallback(
    (kelompok: string, nomorId: string): boolean => {
      if (kuFilter === 'ALL') return true;
      if (kuFilter.startsWith('KU-')) {
        const meta = studentMetaMap.get(nomorId);
        return meta?.effectiveKu === kuFilter;
      }
      return kelompok === kuFilter;
    },
    [kuFilter, studentMetaMap]
  );

  // All logs for selected date
  const dailyLogs = useMemo(
    () => logs.filter((l) => l.tanggal === selectedDate),
    [logs, selectedDate]
  );

  // Map nomor_id -> AttendanceLog for selectedDate
  const dailyLogByStudent = useMemo(() => {
    const map = new Map<string, AttendanceLog>();
    dailyLogs.forEach((l) => {
      if (!map.has(l.nomor_id)) {
        map.set(l.nomor_id, l);
      }
    });
    return map;
  }, [dailyLogs]);

  // Active students scoped to the selected KU filter
  const kuScopedStudents = useMemo(
    () => activeStudents.filter((s) => matchesKuFilter(s.kelompok, s.nomor_id)),
    [activeStudents, matchesKuFilter]
  );

  // Logs scoped to the selected KU filter
  const filteredDailyLogs = useMemo(
    () => dailyLogs.filter((l) => matchesKuFilter(l.kelompok, l.nomor_id)),
    [dailyLogs, matchesKuFilter]
  );

  // Students shown in the quick roll-call list (KU + search + status tab)
  const visibleRollCallStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kuScopedStudents.filter((stu) => {
      const log = dailyLogByStudent.get(stu.nomor_id);
      if (statusTab === 'BELUM' && log) return false;
      if (
        statusTab === 'HADIR' &&
        !(log?.status === 'Hadir Tepat Waktu' || log?.status === 'Terlambat')
      ) {
        return false;
      }
      if (statusTab === 'SAKIT' && log?.status !== 'Sakit') return false;
      if (statusTab === 'IZIN' && log?.status !== 'Izin') return false;

      if (q) {
        const meta = studentMetaMap.get(stu.nomor_id);
        const hay = [
          stu.nama,
          stu.nomor_id,
          stu.nomor_punggung,
          stu.kelompok,
          stu.kelas || '',
          meta?.effectiveKu || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [kuScopedStudents, dailyLogByStudent, statusTab, searchQuery, studentMetaMap]);

  const unrecordedVisibleStudents = useMemo(
    () =>
      visibleRollCallStudents.filter((s) => !dailyLogByStudent.has(s.nomor_id)),
    [visibleRollCallStudents, dailyLogByStudent]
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

  // Daily summary counters (synced to active KU filter!)
  const dailySummary = useMemo(() => {
    let hadirTepat = 0;
    let terlambat = 0;
    let sakit = 0;
    let izin = 0;
    let tercatatAktif = 0;

    kuScopedStudents.forEach((stu) => {
      const log = dailyLogByStudent.get(stu.nomor_id);
      if (!log) return;
      tercatatAktif += 1;
      if (log.status === 'Hadir Tepat Waktu') hadirTepat += 1;
      else if (log.status === 'Terlambat') terlambat += 1;
      else if (log.status === 'Sakit') sakit += 1;
      else if (log.status === 'Izin') izin += 1;
    });

    const totalSiswa = kuScopedStudents.length;
    const hadir = hadirTepat + terlambat;
    const belum = Math.max(0, totalSiswa - tercatatAktif);

    return {
      totalSiswa,
      tercatat: tercatatAktif,
      hadir,
      hadirTepat,
      terlambat,
      sakit,
      izin,
      belum,
    };
  }, [kuScopedStudents, dailyLogByStudent]);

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
    if (scannerOpen) {
      inputRef.current?.focus();
    }
  }, [scannerOpen, selectedDate]);

  useEffect(() => {
    return () => {
      if (badgeTimerRef.current !== null) {
        window.clearTimeout(badgeTimerRef.current);
      }
    };
  }, []);

  // 1-Click Quick Attendance (Hadir / Sakit / Izin) for coaches
  const handleQuickMarkStatus = useCallback(
    (student: Student, targetStatus: 'Hadir Tepat Waktu' | 'Sakit' | 'Izin') => {
      const existing = dailyLogByStudent.get(student.nomor_id);

      // Clicking the already-selected status toggles it off (resets attendance for that day)
      const isAlreadySame =
        existing &&
        (targetStatus === 'Hadir Tepat Waktu'
          ? existing.status === 'Hadir Tepat Waktu' || existing.status === 'Terlambat'
          : existing.status === targetStatus);

      if (isAlreadySame && existing) {
        onDeleteLog(existing.id);
        onNotify(
          `Absensi ${student.nama} (${selectedDate}) dibatalkan.`,
          'success'
        );
        return;
      }

      const now = new Date();
      const waktuWib = getCurrentWibTime(now);
      const nextLog: AttendanceLog = {
        id: existing ? existing.id : `att-${student.nomor_id}-${now.getTime()}`,
        tanggal: selectedDate,
        waktu_wib: waktuWib,
        nomor_id: student.nomor_id,
        nama_siswa: student.nama,
        kelompok: student.kelompok,
        status: targetStatus,
        pencatat: `${recorderName} (Klik Cepat)`,
        alasan_izin: undefined,
        catatan_izin: undefined,
        created_at: existing ? existing.created_at : now.toISOString(),
      };

      onAddLog(nextLog);
      const shortLabel = targetStatus === 'Hadir Tepat Waktu' ? 'Hadir' : targetStatus;
      onNotify(
        `${student.nama} ditandai ${shortLabel} (${waktuWib}).`,
        'success'
      );
    },
    [dailyLogByStudent, onAddLog, onDeleteLog, onNotify, recorderName, selectedDate]
  );

  // Bulk mark all unrecorded students in current filtered view as Hadir
  const handleMarkVisibleHadir = useCallback(() => {
    if (unrecordedVisibleStudents.length === 0) return;
    const now = new Date();
    const waktuWib = getCurrentWibTime(now);
    const createdIso = now.toISOString();
    const baseTs = now.getTime();

    const newLogs: AttendanceLog[] = unrecordedVisibleStudents.map((stu, idx) => ({
      id: `att-${stu.nomor_id}-${baseTs + idx}`,
      tanggal: selectedDate,
      waktu_wib: waktuWib,
      nomor_id: stu.nomor_id,
      nama_siswa: stu.nama,
      kelompok: stu.kelompok,
      status: 'Hadir Tepat Waktu',
      pencatat: `${recorderName} (Klik Cepat)`,
      created_at: createdIso,
    }));

    if (onBulkAddLogs) {
      onBulkAddLogs(newLogs);
    } else {
      newLogs.forEach((l) => onAddLog(l));
    }

    const scopeLabel = kuFilter === 'ALL' ? 'daftar tampil' : kuFilter;
    onNotify(
      `${newLogs.length} siswa (${scopeLabel}) berhasil ditandai Hadir.`,
      'success'
    );
  }, [
    unrecordedVisibleStudents,
    selectedDate,
    recorderName,
    onBulkAddLogs,
    onAddLog,
    kuFilter,
    onNotify,
  ]);

  const processScanCode = useCallback((rawInput: string, fromCamera = false) => {
    // Extract student ID if QR payload uses SGBA:<id>|... or SIBC:<id>|... format
    const qrMatch = rawInput.match(/(?:SGBA|SIBC):([^|\s]+)/i);
    const code = (qrMatch ? qrMatch[1] : rawInput).trim();

    if (!code) {
      setFeedback({
        type: 'error',
        text: 'Masukkan atau pindai No Induk atau No Jersey siswa.',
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

    const matched = matchStudentByCode(curStudents, code);

    if (!matched) {
      if (fromCamera) playScanBeep('error');
      const msg = `Barcode / ID "${code}" tidak ditemukan pada database siswa.`;
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'error');
      return;
    }

    if (matched.status_aktif !== 'Aktif') {
      if (fromCamera) playScanBeep('error');
      const msg = `${matched.nama} (${matched.nomor_id}) berstatus Tidak Aktif dan tidak dapat dicatat absensinya.`;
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

  const handleSubmitScan = (e: React.FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    processScanCode(scanInput, false);
  };

  const quickAutoKuChips = useMemo(() => {
    const base = [...AUTO_KU_OPTIONS];
    if ((kuCounts.autoCounts.get('KU-18+') || 0) > 0) {
      base.push('KU-18+' as (typeof AUTO_KU_OPTIONS)[number]);
    }
    return base;
  }, [kuCounts.autoCounts]);

  return (
    <div className="space-y-5">
      {/* Header & Top Controls Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Absensi Harian Siswa
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pencatat aktif: <strong className="text-slate-800">{recorderName}</strong> ·
              Klik langsung tombol <strong>Hadir / Sakit / Izin</strong> atau gunakan Scanner Barcode
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tanggal Latihan */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
              <Calendar className="w-4 h-4 text-[#C8232C] shrink-0" />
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

            {/* Collapsible Barcode / Camera Scanner Toggle */}
            <button
              type="button"
              onClick={() => {
                unlockScannerAudio();
                setScannerOpen((prev) => {
                  if (prev) setCameraOpen(false);
                  return !prev;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                scannerOpen
                  ? 'bg-[#142157] text-white border-[#142157]'
                  : 'bg-white text-[#142157] border-slate-200 hover:border-[#142157] hover:bg-slate-50'
              }`}
            >
              <ScanBarcode className="w-4 h-4 text-[#C8232C]" />
              <span>Scan Barcode / Kamera</span>
              {scannerOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Today's Schedule Reference Banner (Click any schedule chip to filter that KU!) */}
        <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#142157] font-semibold">
            <Clock className="w-4 h-4 text-[#C8232C] shrink-0" />
            <span>
              Jadwal Hari <strong>{dayName}</strong> ({selectedDate}):
            </span>
          </div>
          {activeDaySchedules.length === 0 ? (
            <span className="text-slate-500">
              Tidak ada jadwal rutin terdaftar untuk hari {dayName}.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeDaySchedules.map((sch) => {
                const isSelectable = sch.kelompok !== 'Semua KU';
                const isSelected = isSelectable && kuFilter === sch.kelompok;
                return (
                  <button
                    key={sch.id}
                    type="button"
                    onClick={() => {
                      if (!isSelectable) {
                        setKuFilter('ALL');
                      } else {
                        setKuFilter((prev) =>
                          prev === sch.kelompok ? 'ALL' : sch.kelompok
                        );
                      }
                    }}
                    title={
                      isSelectable
                        ? `Klik untuk filter siswa ${sch.kelompok}`
                        : 'Tampilkan semua kelompok umur'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#142157] border-[#142157] text-white'
                        : sch.schedule_mode === 'once'
                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:border-[#142157]'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-[#142157]'
                    }`}
                  >
                    <span className={isSelected ? 'font-bold text-white' : 'font-bold text-[#142157]'}>
                      {sch.kelompok}
                    </span>
                    <span className={`font-mono ${isSelected ? 'text-[#FCA5A5]' : 'text-[#C8232C]'}`}>
                      {sch.waktu_masuk}–{sch.waktu_pulang}
                    </span>
                    {sch.schedule_mode === 'once' && (
                      <span className={`text-[10px] font-bold ${isSelected ? 'text-amber-200' : 'text-amber-700'}`}>
                        (Khusus)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Collapsible Barcode & Camera Scanner Panel */}
        {scannerOpen && (
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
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

            <form onSubmit={handleSubmitScan} className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-6 relative">
                <ScanBarcode className="w-5 h-5 text-[#C8232C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="text"
                  value={scanInput}
                  onChange={(e) => {
                    setScanInput(e.target.value);
                    if (feedback) setFeedback(null);
                  }}
                  placeholder="Scan barcode / ketik No Induk atau No Jersey siswa..."
                  className="w-full pl-11 pr-3 py-2.5 rounded-xl border-2 border-slate-200 focus:border-[#C8232C] font-mono text-sm text-slate-900 focus:outline-none transition-colors"
                  autoComplete="off"
                />
              </div>

              <div className="lg:col-span-3">
                {attendanceMode === 'auto' ? (
                  <div className="h-full px-3.5 py-2 rounded-xl border border-[#142157]/20 bg-[#142157]/5 flex flex-col justify-center">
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
                    className="w-full h-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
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
                  className="w-full h-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-semibold transition-colors shadow-sm whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4" />
                  Catat Scan
                </button>
              </div>
            </form>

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
          </div>
        )}
      </div>

      {/* Daily Counters (Synced with active KU Filter) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#142157]" />
            Tercatat
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.tercatat}
            <span className="text-sm font-semibold text-slate-400">
              /{dailySummary.totalSiswa}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setStatusTab((t) => (t === 'HADIR' ? 'ALL' : 'HADIR'))}
          className={`text-left rounded-2xl p-4 border shadow-sm transition-colors cursor-pointer ${
            statusTab === 'HADIR'
              ? 'bg-emerald-50 border-emerald-300'
              : 'bg-white border-slate-200/80 hover:border-emerald-300'
          }`}
        >
          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Hadir
          </p>
          <div className="flex items-baseline gap-1.5 mt-1">
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {dailySummary.hadir}
            </p>
            {dailySummary.terlambat > 0 && (
              <span className="text-[11px] font-semibold text-amber-700 tabular-nums">
                ({dailySummary.terlambat} telat)
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab((t) => (t === 'SAKIT' ? 'ALL' : 'SAKIT'))}
          className={`text-left rounded-2xl p-4 border shadow-sm transition-colors cursor-pointer ${
            statusTab === 'SAKIT'
              ? 'bg-rose-50 border-rose-300'
              : 'bg-white border-slate-200/80 hover:border-rose-300'
          }`}
        >
          <p className="text-xs font-semibold text-rose-700 flex items-center gap-1">
            <HeartPulse className="w-3.5 h-3.5" />
            Sakit
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.sakit}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab((t) => (t === 'IZIN' ? 'ALL' : 'IZIN'))}
          className={`text-left rounded-2xl p-4 border shadow-sm transition-colors cursor-pointer ${
            statusTab === 'IZIN'
              ? 'bg-sky-50 border-sky-300'
              : 'bg-white border-slate-200/80 hover:border-sky-300'
          }`}
        >
          <p className="text-xs font-semibold text-sky-700 flex items-center gap-1">
            <Info className="w-3.5 h-3.5" />
            Izin
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.izin}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab((t) => (t === 'BELUM' ? 'ALL' : 'BELUM'))}
          className={`col-span-2 sm:col-span-1 text-left rounded-2xl p-4 border shadow-sm transition-colors cursor-pointer ${
            statusTab === 'BELUM'
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200/80 hover:border-amber-300'
          }`}
        >
          <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            Belum Absen
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {dailySummary.belum}
          </p>
        </button>
      </div>

      {/* Primary Quick Roll-Call Card: 1-Click Hadir / Sakit / Izin + Filter Kelompok Umur */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Daftar Absensi Cepat ({selectedDate})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih <strong>Kelompok Umur (KU)</strong> lalu klik <strong>Hadir</strong>,{' '}
                <strong>Sakit</strong>, atau <strong>Izin</strong> pada nama siswa. Klik ulang tombol aktif untuk membatalkan.
              </p>
            </div>

            {unrecordedVisibleStudents.length > 0 && (
              <button
                type="button"
                onClick={handleMarkVisibleHadir}
                disabled={kuFilter === 'ALL' && !searchQuery.trim() && unrecordedVisibleStudents.length > 40}
                title={
                  kuFilter === 'ALL' && !searchQuery.trim() && unrecordedVisibleStudents.length > 40
                    ? 'Pilih Kelompok Umur (KU) terlebih dahulu agar tidak menandai seluruh akademi sekaligus'
                    : `Tandai ${unrecordedVisibleStudents.length} siswa yang belum absen sebagai Hadir`
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors whitespace-nowrap shadow-xs"
              >
                <CheckCheck className="w-4 h-4" />
                Hadir Semua ({unrecordedVisibleStudents.length})
              </button>
            )}
          </div>

          {/* Search + Filter Kelompok Umur Dropdown + Filter Status */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, No Induk, No Jersey, atau Kelas..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="md:col-span-4 relative">
              <Filter className="w-4 h-4 text-[#142157] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={kuFilter}
                onChange={(e) => setKuFilter(e.target.value)}
                aria-label="Filter Kelompok Umur"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">
                  Semua Kelompok Umur ({activeStudents.length})
                </option>
                <optgroup label={`KU Otomatis (Tahun ${currentYear})`}>
                  {quickAutoKuChips.map((ku) => (
                    <option key={ku} value={ku}>
                      {ku} ({kuCounts.autoCounts.get(ku) || 0} siswa)
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Kelompok Latihan (Roster SIBA)">
                  {AGE_GROUPS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp} ({kuCounts.groupCounts.get(grp) || 0} siswa)
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={statusTab}
                onChange={(e) => setStatusTab(e.target.value as AttendanceFilterTab)}
                aria-label="Filter Status Kehadiran"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua ({dailySummary.totalSiswa})</option>
                <option value="BELUM">Belum Absen ({dailySummary.belum})</option>
                <option value="HADIR">Hadir ({dailySummary.hadir})</option>
                <option value="SAKIT">Sakit ({dailySummary.sakit})</option>
                <option value="IZIN">Izin ({dailySummary.izin})</option>
              </select>
            </div>
          </div>

          {/* Quick-Tap KU Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">
              Filter Cepat KU:
            </span>
            <button
              type="button"
              onClick={() => setKuFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                kuFilter === 'ALL'
                  ? 'bg-[#142157] text-white border-[#142157]'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#142157]'
              }`}
            >
              Semua ({activeStudents.length})
            </button>
            {quickAutoKuChips.map((ku) => {
              const cnt = kuCounts.autoCounts.get(ku) || 0;
              const active = kuFilter === ku;
              return (
                <button
                  key={ku}
                  type="button"
                  onClick={() => setKuFilter((prev) => (prev === ku ? 'ALL' : ku))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[#C8232C] text-white border-[#C8232C]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#C8232C]'
                  }`}
                >
                  {ku} <span className={active ? 'text-red-100' : 'text-slate-400'}>({cnt})</span>
                </button>
              );
            })}
            {(kuFilter !== 'ALL' || searchQuery.trim() || statusTab !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setKuFilter('ALL');
                  setSearchQuery('');
                  setStatusTab('ALL');
                }}
                className="ml-auto text-xs font-semibold text-[#C8232C] hover:underline"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>

        {/* Roll-Call Rows */}
        <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
          {visibleRollCallStudents.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-slate-500">
              Tidak ada siswa aktif yang cocok dengan filter Kelompok Umur / pencarian saat ini.
            </div>
          ) : (
            visibleRollCallStudents.map((stu, idx) => {
              const existing = dailyLogByStudent.get(stu.nomor_id);
              const meta = studentMetaMap.get(stu.nomor_id);
              const photoUrl = studentPhotos[stu.nomor_id];
              const isHadir =
                existing?.status === 'Hadir Tepat Waktu' ||
                existing?.status === 'Terlambat';
              const isSakit = existing?.status === 'Sakit';
              const isIzin = existing?.status === 'Izin';

              return (
                <div
                  key={stu.id}
                  className={`px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isHadir
                      ? 'bg-emerald-50/35'
                      : isSakit
                        ? 'bg-rose-50/35'
                        : isIzin
                          ? 'bg-sky-50/35'
                          : 'hover:bg-slate-50/80'
                  }`}
                >
                  {/* Student Info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={stu.nama}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                        {getStudentInitials(stu.nama)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {stu.nama}
                        </p>
                        {stu.nomor_punggung && (
                          <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 tabular-nums">
                            #{stu.nomor_punggung}
                          </span>
                        )}
                        {meta?.effectiveKu && meta.effectiveKu !== '-' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#142157] border border-blue-200">
                            {meta.effectiveKu}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                        <span className="font-mono tabular-nums">{stu.nomor_id}</span>
                        <span>·</span>
                        <span className="font-medium text-slate-600">{stu.kelompok}</span>
                        {stu.kelas && (
                          <>
                            <span>·</span>
                            <span>{stu.kelas}</span>
                          </>
                        )}
                        {existing && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                              {existing.waktu_wib}
                              {existing.status === 'Terlambat' ? ' (Terlambat)' : ''}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* 1-Click Status Buttons: Hadir · Sakit · Izin */}
                  <div className="flex items-center gap-1.5 sm:shrink-0 pl-9 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => handleQuickMarkStatus(stu, 'Hadir Tepat Waktu')}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                        isHadir
                          ? existing?.status === 'Terlambat'
                            ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                            : 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:border-emerald-400'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {existing?.status === 'Terlambat' ? 'Hadir (Telat)' : 'Hadir'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickMarkStatus(stu, 'Sakit')}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                        isSakit
                          ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                          : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50 hover:border-rose-400'
                      }`}
                    >
                      <HeartPulse className="w-3.5 h-3.5" />
                      Sakit
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQuickMarkStatus(stu, 'Izin')}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                        isIzin
                          ? 'bg-sky-600 text-white border-sky-700 shadow-xs'
                          : 'bg-white text-sky-700 border-sky-200 hover:bg-sky-50 hover:border-sky-400'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Izin
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer count */}
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
          <span>
            Menampilkan <strong className="text-slate-800">{visibleRollCallStudents.length}</strong>{' '}
            dari {kuScopedStudents.length} siswa aktif
            {kuFilter !== 'ALL' ? ` (${kuFilter})` : ''}
          </span>
          <span>
            Progress absensi:{' '}
            <strong className="text-[#142157]">
              {dailySummary.totalSiswa > 0
                ? Math.round((dailySummary.tercatat / dailySummary.totalSiswa) * 100)
                : 0}
              %
            </strong>
          </span>
        </div>
      </div>

      {/* Daily Attendance Log Table (Synced with Date & KU Filter) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Log Kehadiran Harian ({selectedDate})
              {kuFilter !== 'ALL' ? ` · ${kuFilter}` : ''}
            </h3>
            <p className="text-xs text-slate-500">
              Riwayat absensi klik cepat, pindaian barcode & pengajuan izin siswa tersimpan otomatis
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {filteredDailyLogs.length} Catatan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                <th className="py-3 px-4">WAKTU (WIB)</th>
                <th className="py-3 px-4">SISWA & NOMOR ID</th>
                <th className="py-3 px-4">KU / KELOMPOK</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4">PENCATAT / KETERANGAN</th>
                <th className="py-3 px-4 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredDailyLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Belum ada catatan absensi untuk tanggal {selectedDate}
                    {kuFilter !== 'ALL' ? ` pada filter ${kuFilter}` : ''}. Klik Hadir, Sakit, atau Izin pada daftar siswa di atas.
                  </td>
                </tr>
              ) : (
                filteredDailyLogs.map((log) => {
                  const badge = getStatusBadge(log.status);
                  const meta = studentMetaMap.get(log.nomor_id);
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
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {meta?.effectiveKu && meta.effectiveKu !== '-' && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#142157] border border-blue-200 text-[10px] font-bold">
                              {meta.effectiveKu}
                            </span>
                          )}
                          <span className="font-semibold text-slate-700">{log.kelompok}</span>
                        </div>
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
