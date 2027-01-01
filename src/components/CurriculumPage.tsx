import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Dumbbell,
  Flame,
  Layers,
  Link2,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CurriculumIntensity,
  CurriculumSkillFocus,
  CurriculumStoreState,
  CurriculumTab,
  DayOfWeek,
  MonthlyCurriculumPlan,
  NavigationIntent,
  SessionCurriculumPlan,
  SessionPlanStatus,
  TrainingSchedule,
  UserRole,
  WeeklyCurriculumPlan,
} from '../types';
import {
  AGE_GROUPS,
  CURRICULUM_INTENSITIES,
  CURRICULUM_SKILL_FOCUSES,
  DAYS_OF_WEEK,
  MONTH_NAMES,
  PAYMENT_YEARS,
} from '../types';
import {
  computeScheduleDurationMinutes,
  findCurriculumForSchedule,
} from '../utils/curriculumHelpers';
import {
  getCurrentMonthWib,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';

interface CurriculumPageProps {
  curriculum: CurriculumStoreState;
  schedules: TrainingSchedule[];
  role: UserRole;
  actorName: string;
  initialGroup?: string;
  initialTab?: CurriculumTab;
  initialScheduleId?: string;
  onSaveMonthly: (plan: MonthlyCurriculumPlan) => void;
  onDeleteMonthly: (id: string) => void;
  onSaveWeekly: (plan: WeeklyCurriculumPlan) => void;
  onDeleteWeekly: (id: string) => void;
  onSaveSession: (plan: SessionCurriculumPlan) => void;
  onDeleteSession: (id: string) => void;
  onNavigate: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const DAY_ORDER = new Map(DAYS_OF_WEEK.map((d, idx) => [d, idx]));

function getIntensityStyle(intensity: CurriculumIntensity): string {
  switch (intensity) {
    case 'Ringan':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Sedang':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Tinggi':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Pertandingan':
      return 'bg-red-50 text-[#C8232C] border-red-200';
  }
}

export const CurriculumPage: React.FC<CurriculumPageProps> = ({
  curriculum,
  schedules,
  role,
  actorName,
  initialGroup,
  initialTab,
  initialScheduleId,
  onSaveMonthly,
  onDeleteMonthly,
  onSaveWeekly,
  onDeleteWeekly,
  onSaveSession,
  onDeleteSession,
  onNavigate,
  onNotify,
}) => {
  const isAdmin = role === 'Admin';
  const isStaff = role === 'Admin' || role === 'Coach';

  const [activeTab, setActiveTab] = useState<CurriculumTab>(initialTab || 'monthly');
  const [selectedGroup, setSelectedGroup] = useState<string>(initialGroup || 'ALL');
  const [selectedMonth, setSelectedMonth] = useState<number>(() => getCurrentMonthWib());
  const [selectedYear, setSelectedYear] = useState<number>(() => getCurrentYearWib());
  const [selectedWeek, setSelectedWeek] = useState<number>(0); // 0 = Semua Minggu
  const [highlightScheduleId, setHighlightScheduleId] = useState<string | undefined>(
    initialScheduleId
  );

  // Sync deep-link props when navigating from Jadwal Latihan / Overview
  useEffect(() => {
    if (initialGroup) setSelectedGroup(initialGroup);
  }, [initialGroup]);
  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    if (initialScheduleId) setHighlightScheduleId(initialScheduleId);
  }, [initialScheduleId]);

  // All age groups from AGE_GROUPS + schedules + existing plans
  const allGroups = useMemo(() => {
    const set = new Set<string>(AGE_GROUPS);
    schedules.forEach((s) => {
      if (s.kelompok?.trim()) set.add(s.kelompok.trim());
    });
    curriculum.monthly.forEach((m) => set.add(m.kelompok));
    curriculum.weekly.forEach((w) => set.add(w.kelompok));
    curriculum.sessions.forEach((s) => set.add(s.kelompok));
    return Array.from(set);
  }, [schedules, curriculum]);

  const scheduleById = useMemo(() => {
    const map = new Map<string, TrainingSchedule>();
    schedules.forEach((s) => map.set(s.id, s));
    return map;
  }, [schedules]);

  const monthLabel = MONTH_NAMES[selectedMonth - 1];

  // Filtered datasets for selected period & KU
  const filteredMonthly = useMemo(() => {
    return curriculum.monthly
      .filter((m) => {
        if (m.tahun !== selectedYear || m.bulan !== selectedMonth) return false;
        if (selectedGroup !== 'ALL' && m.kelompok !== selectedGroup) return false;
        return true;
      })
      .sort((a, b) => a.kelompok.localeCompare(b.kelompok));
  }, [curriculum.monthly, selectedYear, selectedMonth, selectedGroup]);

  const filteredWeekly = useMemo(() => {
    return curriculum.weekly
      .filter((w) => {
        if (w.tahun !== selectedYear || w.bulan !== selectedMonth) return false;
        if (selectedGroup !== 'ALL' && w.kelompok !== selectedGroup) return false;
        if (selectedWeek > 0 && w.minggu_ke !== selectedWeek) return false;
        return true;
      })
      .sort(
        (a, b) => a.kelompok.localeCompare(b.kelompok) || a.minggu_ke - b.minggu_ke
      );
  }, [curriculum.weekly, selectedYear, selectedMonth, selectedGroup, selectedWeek]);

  const filteredSessions = useMemo(() => {
    return curriculum.sessions
      .filter((s) => {
        if (s.tahun !== selectedYear || s.bulan !== selectedMonth) return false;
        if (selectedGroup !== 'ALL' && s.kelompok !== selectedGroup) return false;
        if (selectedWeek > 0 && s.minggu_ke !== selectedWeek) return false;
        return true;
      })
      .sort(
        (a, b) =>
          a.kelompok.localeCompare(b.kelompok) ||
          a.minggu_ke - b.minggu_ke ||
          a.sesi_ke - b.sesi_ke ||
          (DAY_ORDER.get(a.hari) ?? 0) - (DAY_ORDER.get(b.hari) ?? 0)
      );
  }, [curriculum.sessions, selectedYear, selectedMonth, selectedGroup, selectedWeek]);

  const filteredSchedules = useMemo(() => {
    return schedules
      .filter((s) => selectedGroup === 'ALL' || s.kelompok === selectedGroup)
      .sort((a, b) => {
        const dDiff = (DAY_ORDER.get(a.hari) ?? 0) - (DAY_ORDER.get(b.hari) ?? 0);
        if (dDiff !== 0) return dDiff;
        return a.waktu_masuk.localeCompare(b.waktu_masuk);
      });
  }, [schedules, selectedGroup]);

  const schedulesByDay = useMemo(() => {
    const map = new Map<DayOfWeek, TrainingSchedule[]>();
    DAYS_OF_WEEK.forEach((d) => map.set(d, []));
    filteredSchedules.forEach((s) => {
      const list = map.get(s.hari) || [];
      list.push(s);
      map.set(s.hari, list);
    });
    return map;
  }, [filteredSchedules]);

  // KPI metrics
  const kpi = useMemo(() => {
    const completedSessions = filteredSessions.filter((s) => s.status === 'Selesai').length;
    const linkedScheduleCount = filteredSchedules.filter((sch) => {
      const match = findCurriculumForSchedule(
        sch,
        curriculum,
        selectedYear,
        selectedMonth,
        selectedWeek > 0 ? selectedWeek : undefined
      );
      return match.sessions.length > 0;
    }).length;
    return {
      monthlyCount: filteredMonthly.length,
      weeklyCount: filteredWeekly.length,
      sessionCount: filteredSessions.length,
      completedSessions,
      linkedScheduleCount,
      totalSchedules: filteredSchedules.length,
    };
  }, [
    filteredMonthly,
    filteredWeekly,
    filteredSessions,
    filteredSchedules,
    curriculum,
    selectedYear,
    selectedMonth,
    selectedWeek,
  ]);

  // ============================================================================
  // MODAL 1: PROGRAM BULANAN
  // ============================================================================
  const [monthlyModalOpen, setMonthlyModalOpen] = useState(false);
  const [monthlyForm, setMonthlyForm] = useState<{
    id: string | null;
    kelompok: string;
    bulan: number;
    tahun: number;
    tema_utama: string;
    tujuan_bulanan: string;
    fokus_skill: CurriculumSkillFocus[];
    target_evaluasi: string;
    catatan: string;
  }>({
    id: null,
    kelompok: AGE_GROUPS[4],
    bulan: selectedMonth,
    tahun: selectedYear,
    tema_utama: '',
    tujuan_bulanan: '',
    fokus_skill: ['Ball Handling & Dribbling', 'Passing & Catching'],
    target_evaluasi: '',
    catatan: '',
  });

  const openMonthlyModal = (existing?: MonthlyCurriculumPlan, presetGroup?: string) => {
    if (existing) {
      setMonthlyForm({
        id: existing.id,
        kelompok: existing.kelompok,
        bulan: existing.bulan,
        tahun: existing.tahun,
        tema_utama: existing.tema_utama,
        tujuan_bulanan: existing.tujuan_bulanan,
        fokus_skill: existing.fokus_skill || [],
        target_evaluasi: existing.target_evaluasi,
        catatan: existing.catatan || '',
      });
    } else {
      const targetKu =
        presetGroup || (selectedGroup !== 'ALL' ? selectedGroup : AGE_GROUPS[4]);
      setMonthlyForm({
        id: null,
        kelompok: targetKu,
        bulan: selectedMonth,
        tahun: selectedYear,
        tema_utama: '',
        tujuan_bulanan: '',
        fokus_skill: ['Ball Handling & Dribbling', 'Passing & Catching'],
        target_evaluasi: '',
        catatan: '',
      });
    }
    setMonthlyModalOpen(true);
  };

  const handleSubmitMonthly = (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthlyForm.tema_utama.trim()) {
      onNotify('Masukkan Tema Utama program latihan bulanan.', 'error');
      return;
    }
    const plan: MonthlyCurriculumPlan = {
      id: monthlyForm.id || `cur-m-${Date.now()}`,
      kelompok: monthlyForm.kelompok,
      tahun: monthlyForm.tahun,
      bulan: monthlyForm.bulan,
      tema_utama: monthlyForm.tema_utama.trim(),
      tujuan_bulanan: monthlyForm.tujuan_bulanan.trim(),
      fokus_skill:
        monthlyForm.fokus_skill.length > 0
          ? monthlyForm.fokus_skill
          : ['Ball Handling & Dribbling'],
      target_evaluasi: monthlyForm.target_evaluasi.trim(),
      catatan: monthlyForm.catatan.trim() || undefined,
      updated_at: getTodayWibIsoDate(),
      updated_by: actorName,
    };
    onSaveMonthly(plan);
    setSelectedYear(plan.tahun);
    setSelectedMonth(plan.bulan);
    setMonthlyModalOpen(false);
    onNotify(
      `Program Bulanan ${plan.kelompok} (${MONTH_NAMES[plan.bulan - 1]} ${plan.tahun}) berhasil disimpan.`,
      'success'
    );
  };

  // ============================================================================
  // MODAL 2: PROGRAM MINGGUAN
  // ============================================================================
  const [weeklyModalOpen, setWeeklyModalOpen] = useState(false);
  const [weeklyForm, setWeeklyForm] = useState<{
    id: string | null;
    kelompok: string;
    bulan: number;
    tahun: number;
    minggu_ke: number;
    judul_mingguan: string;
    fokus_mingguan: string;
    intensitas: CurriculumIntensity;
    target_mingguan: string;
    catatan: string;
  }>({
    id: null,
    kelompok: AGE_GROUPS[4],
    bulan: selectedMonth,
    tahun: selectedYear,
    minggu_ke: 1,
    judul_mingguan: '',
    fokus_mingguan: '',
    intensitas: 'Sedang',
    target_mingguan: '',
    catatan: '',
  });

  const openWeeklyModal = (
    existing?: WeeklyCurriculumPlan,
    preset?: { kelompok?: string; minggu_ke?: number }
  ) => {
    if (existing) {
      setWeeklyForm({
        id: existing.id,
        kelompok: existing.kelompok,
        bulan: existing.bulan,
        tahun: existing.tahun,
        minggu_ke: existing.minggu_ke,
        judul_mingguan: existing.judul_mingguan,
        fokus_mingguan: existing.fokus_mingguan,
        intensitas: existing.intensitas,
        target_mingguan: existing.target_mingguan,
        catatan: existing.catatan || '',
      });
    } else {
      const targetKu =
        preset?.kelompok || (selectedGroup !== 'ALL' ? selectedGroup : AGE_GROUPS[4]);
      const existingWeeks = curriculum.weekly.filter(
        (w) =>
          w.kelompok === targetKu &&
          w.tahun === selectedYear &&
          w.bulan === selectedMonth
      );
      const nextWeek =
        preset?.minggu_ke ||
        Math.min(5, Math.max(1, existingWeeks.length + 1));
      setWeeklyForm({
        id: null,
        kelompok: targetKu,
        bulan: selectedMonth,
        tahun: selectedYear,
        minggu_ke: nextWeek,
        judul_mingguan: `Minggu ${nextWeek} — `,
        fokus_mingguan: '',
        intensitas: 'Sedang',
        target_mingguan: '',
        catatan: '',
      });
    }
    setWeeklyModalOpen(true);
  };

  const handleSubmitWeekly = (e: React.FormEvent) => {
    e.preventDefault();
    if (!weeklyForm.judul_mingguan.trim()) {
      onNotify('Masukkan judul program mingguan.', 'error');
      return;
    }
    const plan: WeeklyCurriculumPlan = {
      id: weeklyForm.id || `cur-w-${Date.now()}`,
      kelompok: weeklyForm.kelompok,
      tahun: weeklyForm.tahun,
      bulan: weeklyForm.bulan,
      minggu_ke: Math.min(5, Math.max(1, Number(weeklyForm.minggu_ke) || 1)),
      judul_mingguan: weeklyForm.judul_mingguan.trim(),
      fokus_mingguan: weeklyForm.fokus_mingguan.trim(),
      intensitas: weeklyForm.intensitas,
      target_mingguan: weeklyForm.target_mingguan.trim(),
      catatan: weeklyForm.catatan.trim() || undefined,
      updated_at: getTodayWibIsoDate(),
      updated_by: actorName,
    };
    onSaveWeekly(plan);
    setSelectedYear(plan.tahun);
    setSelectedMonth(plan.bulan);
    setWeeklyModalOpen(false);
    onNotify(
      `Program Minggu ke-${plan.minggu_ke} (${plan.kelompok}) berhasil disimpan.`,
      'success'
    );
  };

  // ============================================================================
  // MODAL 3: PROGRAM PER SESI (TERINTEGRASI JADWAL LATIHAN)
  // ============================================================================
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionForm, setSessionForm] = useState<{
    id: string | null;
    kelompok: string;
    bulan: number;
    tahun: number;
    minggu_ke: number;
    sesi_ke: number;
    schedule_id: string;
    hari: DayOfWeek;
    tanggal: string;
    judul_sesi: string;
    durasi_menit: string;
    pemanasan: string;
    materi_inti: string;
    game_situasi: string;
    pendinginan: string;
    peralatan: string;
    catatan_coach: string;
    status: SessionPlanStatus;
  }>({
    id: null,
    kelompok: AGE_GROUPS[4],
    bulan: selectedMonth,
    tahun: selectedYear,
    minggu_ke: 1,
    sesi_ke: 1,
    schedule_id: '',
    hari: 'Senin',
    tanggal: '',
    judul_sesi: '',
    durasi_menit: '120',
    pemanasan: '',
    materi_inti: '',
    game_situasi: '',
    pendinginan: '',
    peralatan: '',
    catatan_coach: '',
    status: 'Terjadwal',
  });

  const matchingSchedulesForSessionForm = useMemo(() => {
    return schedules
      .filter((s) => s.kelompok === sessionForm.kelompok)
      .sort(
        (a, b) =>
          (DAY_ORDER.get(a.hari) ?? 0) - (DAY_ORDER.get(b.hari) ?? 0) ||
          a.waktu_masuk.localeCompare(b.waktu_masuk)
      );
  }, [schedules, sessionForm.kelompok]);

  const openSessionModal = (
    existing?: SessionCurriculumPlan,
    preset?: {
      kelompok?: string;
      minggu_ke?: number;
      schedule?: TrainingSchedule;
      duplicate?: boolean;
    }
  ) => {
    if (existing) {
      setSessionForm({
        id: preset?.duplicate ? null : existing.id,
        kelompok: existing.kelompok,
        bulan: existing.bulan,
        tahun: existing.tahun,
        minggu_ke: existing.minggu_ke,
        sesi_ke: preset?.duplicate ? existing.sesi_ke + 1 : existing.sesi_ke,
        schedule_id: existing.schedule_id || '',
        hari: existing.hari,
        tanggal: existing.tanggal || '',
        judul_sesi: preset?.duplicate
          ? `${existing.judul_sesi} (Salinan)`
          : existing.judul_sesi,
        durasi_menit: String(existing.durasi_menit || 90),
        pemanasan: existing.pemanasan,
        materi_inti: existing.materi_inti,
        game_situasi: existing.game_situasi,
        pendinginan: existing.pendinginan,
        peralatan: existing.peralatan || '',
        catatan_coach: existing.catatan_coach || '',
        status: preset?.duplicate ? 'Terjadwal' : existing.status,
      });
    } else {
      const targetSchedule = preset?.schedule;
      const targetKu =
        targetSchedule?.kelompok ||
        preset?.kelompok ||
        (selectedGroup !== 'ALL' ? selectedGroup : AGE_GROUPS[4]);
      const defaultSchedule =
        targetSchedule || schedules.find((s) => s.kelompok === targetKu);
      const targetWeek = preset?.minggu_ke || (selectedWeek > 0 ? selectedWeek : 1);
      const existingInWeek = curriculum.sessions.filter(
        (s) =>
          s.kelompok === targetKu &&
          s.tahun === selectedYear &&
          s.bulan === selectedMonth &&
          s.minggu_ke === targetWeek
      );
      const nextSesiKe = existingInWeek.length + 1;
      const autoDuration = defaultSchedule
        ? computeScheduleDurationMinutes(
            defaultSchedule.waktu_masuk,
            defaultSchedule.waktu_pulang
          )
        : 90;

      setSessionForm({
        id: null,
        kelompok: targetKu,
        bulan: selectedMonth,
        tahun: selectedYear,
        minggu_ke: targetWeek,
        sesi_ke: nextSesiKe,
        schedule_id: defaultSchedule?.id || '',
        hari: defaultSchedule?.hari || 'Senin',
        tanggal: defaultSchedule?.tanggal_khusus || '',
        judul_sesi: `Sesi ${nextSesiKe} — `,
        durasi_menit: String(autoDuration),
        pemanasan: '15 mnt: Dynamic stretching, footwork & ball handling warm-up.',
        materi_inti: '1) Drill Utama 1 — 25 mnt\n2) Drill Utama 2 — 25 mnt',
        game_situasi: '20 mnt: Small-sided game / 3v3 / 5v5 scrimmage terkontrol.',
        pendinginan: '10 mnt: Free throw challenge, static stretching & evaluasi coach.',
        peralatan: 'Bola basket, cone, rompi 2 warna, stopwatch',
        catatan_coach: '',
        status: 'Terjadwal',
      });
    }
    setSessionModalOpen(true);
  };

  const handleSessionSchedulePick = (scheduleId: string) => {
    const sch = scheduleById.get(scheduleId);
    if (!sch) {
      setSessionForm((prev) => ({ ...prev, schedule_id: '' }));
      return;
    }
    const dur = computeScheduleDurationMinutes(sch.waktu_masuk, sch.waktu_pulang);
    setSessionForm((prev) => ({
      ...prev,
      schedule_id: sch.id,
      hari: sch.hari,
      durasi_menit: String(dur),
      tanggal: sch.tanggal_khusus || prev.tanggal,
    }));
  };

  const handleSubmitSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionForm.judul_sesi.trim()) {
      onNotify('Masukkan judul materi sesi latihan.', 'error');
      return;
    }
    if (!sessionForm.materi_inti.trim()) {
      onNotify('Masukkan rincian materi inti sesi latihan.', 'error');
      return;
    }
    const plan: SessionCurriculumPlan = {
      id: sessionForm.id || `cur-s-${Date.now()}`,
      kelompok: sessionForm.kelompok,
      tahun: sessionForm.tahun,
      bulan: sessionForm.bulan,
      minggu_ke: Math.min(5, Math.max(1, Number(sessionForm.minggu_ke) || 1)),
      sesi_ke: Math.max(1, Number(sessionForm.sesi_ke) || 1),
      schedule_id: sessionForm.schedule_id || undefined,
      hari: sessionForm.hari,
      tanggal: sessionForm.tanggal.trim() || undefined,
      judul_sesi: sessionForm.judul_sesi.trim(),
      durasi_menit: Math.max(30, Number(sessionForm.durasi_menit) || 90),
      pemanasan: sessionForm.pemanasan.trim(),
      materi_inti: sessionForm.materi_inti.trim(),
      game_situasi: sessionForm.game_situasi.trim(),
      pendinginan: sessionForm.pendinginan.trim(),
      peralatan: sessionForm.peralatan.trim() || undefined,
      catatan_coach: sessionForm.catatan_coach.trim() || undefined,
      status: sessionForm.status,
      updated_at: getTodayWibIsoDate(),
      updated_by: actorName,
    };
    onSaveSession(plan);
    setSelectedYear(plan.tahun);
    setSelectedMonth(plan.bulan);
    setSessionModalOpen(false);
    onNotify(
      `Materi ${plan.judul_sesi} (${plan.kelompok}) berhasil disimpan & terintegrasi ke Jadwal Latihan.`,
      'success'
    );
  };

  const handleToggleSessionStatus = (session: SessionCurriculumPlan) => {
    if (!isStaff) return;
    const nextStatus: SessionPlanStatus =
      session.status === 'Selesai' ? 'Terjadwal' : 'Selesai';
    onSaveSession({
      ...session,
      status: nextStatus,
      updated_at: getTodayWibIsoDate(),
      updated_by: actorName,
    });
    onNotify(`Status "${session.judul_sesi}" diubah menjadi ${nextStatus}.`, 'success');
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const monthlySheet = XLSX.utils.json_to_sheet(
      filteredMonthly.map((m, idx) => ({
        No: idx + 1,
        Kelompok_Umur: m.kelompok,
        Periode: `${MONTH_NAMES[m.bulan - 1]} ${m.tahun}`,
        Tema_Utama: m.tema_utama,
        Tujuan_Bulanan: m.tujuan_bulanan,
        Fokus_Skill: m.fokus_skill.join(', '),
        Target_Evaluasi: m.target_evaluasi,
        Catatan: m.catatan || '-',
      }))
    );
    const weeklySheet = XLSX.utils.json_to_sheet(
      filteredWeekly.map((w, idx) => ({
        No: idx + 1,
        Kelompok_Umur: w.kelompok,
        Periode: `${MONTH_NAMES[w.bulan - 1]} ${w.tahun}`,
        Minggu_Ke: `Minggu ${w.minggu_ke}`,
        Judul_Mingguan: w.judul_mingguan,
        Intensitas: w.intensitas,
        Fokus_Mingguan: w.fokus_mingguan,
        Target_Mingguan: w.target_mingguan,
      }))
    );
    const sessionSheet = XLSX.utils.json_to_sheet(
      filteredSessions.map((s, idx) => {
        const linked = s.schedule_id ? scheduleById.get(s.schedule_id) : undefined;
        return {
          No: idx + 1,
          Kelompok_Umur: s.kelompok,
          Periode: `${MONTH_NAMES[s.bulan - 1]} ${s.tahun}`,
          Minggu_Ke: `Minggu ${s.minggu_ke}`,
          Sesi_Ke: s.sesi_ke,
          Hari: s.hari,
          Jadwal_WIB: linked ? `${linked.waktu_masuk}-${linked.waktu_pulang} WIB` : '-',
          Lokasi: linked?.lokasi || '-',
          Judul_Sesi: s.judul_sesi,
          Durasi_Menit: s.durasi_menit,
          Pemanasan: s.pemanasan,
          Materi_Inti: s.materi_inti,
          Game_Situasi: s.game_situasi,
          Pendinginan: s.pendinginan,
          Peralatan: s.peralatan || '-',
          Status: s.status,
        };
      })
    );

    XLSX.utils.book_append_sheet(wb, monthlySheet, 'Program_Bulanan');
    XLSX.utils.book_append_sheet(wb, weeklySheet, 'Program_Mingguan');
    XLSX.utils.book_append_sheet(wb, sessionSheet, 'Program_Per_Sesi');
    XLSX.writeFile(
      wb,
      `SGBA_Kurikulum_Latihan_${selectedGroup === 'ALL' ? 'Semua_KU' : selectedGroup.replace(/\s+/g, '_')}_${monthLabel}_${selectedYear}.xlsx`
    );
    onNotify(
      `Berhasil mengekspor Kurikulum Latihan ${monthLabel} ${selectedYear} ke Excel.`,
      'success'
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Control Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#C8232C]">
              <BookOpen className="w-3.5 h-3.5" />
              {isAdmin
                ? 'Admin Mode · Kelola Kurikulum & Integrasi Jadwal'
                : role === 'Coach'
                  ? 'Panduan Pelatih · Terintegrasi Jadwal Latihan'
                  : 'Kurikulum Pembinaan Resmi SGBA'}
            </div>
            <h3 className="text-base font-extrabold text-[#142157] mt-0.5">
              Kurikulum Latihan Basket SGBA — {monthLabel} {selectedYear}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Susun dan pantau program latihan Bulanan, Mingguan, dan Per Sesi sesuai Kelompok
              Umur, terhubung langsung dengan Jadwal Latihan rutin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'gallery', galleryTab: 'schedule' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#142157] cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[#C8232C]" />
              Jadwal Latihan
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#142157]" />
              Cetak
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'monthly') openMonthlyModal();
                  else if (activeTab === 'weekly') openWeeklyModal();
                  else openSessionModal();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {activeTab === 'monthly'
                  ? 'Input Program Bulanan'
                  : activeTab === 'weekly'
                    ? 'Input Program Mingguan'
                    : 'Input Program Sesi'}
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs + Period Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                {
                  id: 'monthly',
                  label: 'Program Bulanan',
                  count: kpi.monthlyCount,
                  icon: Target,
                },
                {
                  id: 'weekly',
                  label: 'Program Mingguan',
                  count: kpi.weeklyCount,
                  icon: Layers,
                },
                {
                  id: 'session',
                  label: 'Program Per Sesi',
                  count: kpi.sessionCount,
                  icon: ListChecks,
                },
                {
                  id: 'schedule',
                  label: 'Integrasi Jadwal Latihan',
                  count: kpi.totalSchedules,
                  icon: CalendarClock,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? tab.id === 'schedule'
                        ? 'bg-[#C8232C] text-white shadow-xs'
                        : 'bg-[#142157] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
            {(activeTab === 'weekly' || activeTab === 'session' || activeTab === 'schedule') && (
              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                <option value={0}>Semua Minggu</option>
                {[1, 2, 3, 4, 5].map((w) => (
                  <option key={w} value={w}>
                    Minggu ke-{w}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Kelompok Umur Quick Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Kelompok Umur:
          </span>
          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
              selectedGroup === 'ALL'
                ? 'bg-[#142157] text-white border-[#142157]'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#142157]'
            }`}
          >
            Semua KU
          </button>
          {allGroups.map((ku) => {
            const active = selectedGroup === ku;
            return (
              <button
                key={ku}
                type="button"
                onClick={() => setSelectedGroup(ku)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C8232C] text-white border-[#C8232C]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#C8232C]'
                }`}
              >
                {ku.replace(/^SIBA\s+/i, '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 no-print">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Program Bulanan</p>
          <p className="text-2xl font-extrabold font-mono text-[#142157] mt-1 tabular-nums">
            {kpi.monthlyCount}{' '}
            <span className="text-xs font-sans font-semibold text-slate-400">KU</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Periode {monthLabel} {selectedYear}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Program Mingguan</p>
          <p className="text-2xl font-extrabold font-mono text-[#142157] mt-1 tabular-nums">
            {kpi.weeklyCount}{' '}
            <span className="text-xs font-sans font-semibold text-slate-400">Minggu</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Progres latihan per pekan</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Materi Per Sesi</p>
          <p className="text-2xl font-extrabold font-mono text-[#C8232C] mt-1 tabular-nums">
            {kpi.sessionCount}{' '}
            <span className="text-xs font-sans font-semibold text-slate-400">Sesi</span>
          </p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5 tabular-nums">
            {kpi.completedSessions} selesai · {kpi.sessionCount - kpi.completedSessions}{' '}
            terjadwal
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Jadwal Terintegrasi</p>
          <p className="text-2xl font-extrabold font-mono text-emerald-700 mt-1 tabular-nums">
            {kpi.linkedScheduleCount}/{kpi.totalSchedules}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Slot jadwal latihan sudah punya materi
          </p>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: PROGRAM BULANAN (MACRO CYCLE PER KELOMPOK UMUR)
      ====================================================================== */}
      {activeTab === 'monthly' && (
        <div className="space-y-4">
          {filteredMonthly.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#F5F7FC] text-[#142157] flex items-center justify-center mx-auto">
                <Target className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                Belum ada Program Latihan Bulanan untuk{' '}
                {selectedGroup === 'ALL' ? 'periode' : selectedGroup} {monthLabel}{' '}
                {selectedYear}.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Program bulanan menentukan tema besar, fokus skill utama, dan target evaluasi
                tiap kelompok umur sebelum diturunkan ke program mingguan dan per sesi.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openMonthlyModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Program Bulanan
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredMonthly.map((plan) => {
                const weekCount = curriculum.weekly.filter(
                  (w) =>
                    w.kelompok === plan.kelompok &&
                    w.tahun === plan.tahun &&
                    w.bulan === plan.bulan
                ).length;
                const sessionCount = curriculum.sessions.filter(
                  (s) =>
                    s.kelompok === plan.kelompok &&
                    s.tahun === plan.tahun &&
                    s.bulan === plan.bulan
                ).length;
                const kuSchedules = schedules.filter((s) => s.kelompok === plan.kelompok);

                return (
                  <article
                    key={plan.id}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col"
                  >
                    <div className="px-5 py-3.5 bg-[#142157] text-white flex items-center justify-between gap-2 border-b-2 border-[#C8232C]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#C8232C] text-white text-[11px] font-extrabold tracking-wide shrink-0">
                          {plan.kelompok}
                        </span>
                        <span className="text-xs text-blue-200 font-semibold truncate">
                          {MONTH_NAMES[plan.bulan - 1]} {plan.tahun}
                        </span>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1 no-print shrink-0">
                          <button
                            type="button"
                            onClick={() => openMonthlyModal(plan)}
                            title="Edit Program Bulanan"
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMonthly(plan.id);
                              onNotify(
                                `Program Bulanan ${plan.kelompok} dihapus.`,
                                'success'
                              );
                            }}
                            title="Hapus Program Bulanan"
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500 text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="p-5 space-y-3.5 flex-1">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tema Utama Bulanan
                        </p>
                        <h4 className="text-sm font-extrabold text-[#142157] mt-0.5">
                          {plan.tema_utama}
                        </h4>
                      </div>

                      {plan.tujuan_bulanan && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {plan.tujuan_bulanan}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {plan.fokus_skill.map((skill) => (
                          <span
                            key={skill}
                            className="px-2 py-0.5 rounded-md bg-[#F5F7FC] border border-[#142157]/15 text-[#142157] text-[10px] font-bold"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>

                      {plan.target_evaluasi && (
                        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                            Target Evaluasi Akhir Bulan
                          </p>
                          <p className="text-xs text-emerald-950 mt-0.5">
                            {plan.target_evaluasi}
                          </p>
                        </div>
                      )}

                      {plan.catatan && (
                        <p className="text-[11px] text-slate-500 italic">
                          Catatan: {plan.catatan}
                        </p>
                      )}

                      {/* Linked Schedule Preview */}
                      {kuSchedules.length > 0 && (
                        <div className="pt-2 border-t border-slate-100">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                            Jadwal Latihan Aktif ({kuSchedules.length} slot/minggu)
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {kuSchedules.map((sch) => (
                              <span
                                key={sch.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold font-mono"
                              >
                                <Clock className="w-2.5 h-2.5 text-[#C8232C]" />
                                {sch.hari} {sch.waktu_masuk}–{sch.waktu_pulang}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {weekCount} Program Mingguan · {sessionCount} Materi Sesi
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroup(plan.kelompok);
                            setActiveTab('weekly');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#142157] text-[11px] font-bold text-[#142157] cursor-pointer"
                        >
                          Lihat Mingguan →
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroup(plan.kelompok);
                            setActiveTab('session');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#142157] hover:bg-[#0E1840] text-[11px] font-bold text-white cursor-pointer"
                        >
                          Lihat Sesi →
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: PROGRAM MINGGUAN (MESO CYCLE MINGGU 1 - 5)
      ====================================================================== */}
      {activeTab === 'weekly' && (
        <div className="space-y-4">
          {filteredWeekly.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#F5F7FC] text-[#142157] flex items-center justify-center mx-auto">
                <Layers className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                Belum ada Program Latihan Mingguan untuk filter ini ({monthLabel}{' '}
                {selectedYear}).
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openWeeklyModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Program Mingguan
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredWeekly.map((plan) => {
                const weekSessions = curriculum.sessions.filter(
                  (s) =>
                    s.kelompok === plan.kelompok &&
                    s.tahun === plan.tahun &&
                    s.bulan === plan.bulan &&
                    s.minggu_ke === plan.minggu_ke
                );
                return (
                  <article
                    key={plan.id}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-[#142157] text-white text-[10px] font-extrabold">
                            {plan.kelompok}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-[#C8232C] text-[10px] font-extrabold">
                            Minggu ke-{plan.minggu_ke}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${getIntensityStyle(
                              plan.intensitas
                            )}`}
                          >
                            <Flame className="w-2.5 h-2.5" />
                            {plan.intensitas}
                          </span>
                        </div>
                        {isAdmin && (
                          <div className="flex items-center gap-1 no-print shrink-0">
                            <button
                              type="button"
                              onClick={() => openWeeklyModal(plan)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#142157] hover:bg-slate-50 cursor-pointer"
                              title="Edit Program Mingguan"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteWeekly(plan.id);
                                onNotify(
                                  `Program Minggu ke-${plan.minggu_ke} (${plan.kelompok}) dihapus.`,
                                  'success'
                                );
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Hapus Program Mingguan"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          {plan.judul_mingguan}
                        </h4>
                        {plan.fokus_mingguan && (
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {plan.fokus_mingguan}
                          </p>
                        )}
                      </div>

                      {plan.target_mingguan && (
                        <div className="rounded-xl bg-[#F5F7FC] border border-slate-200/80 px-3 py-2 text-xs">
                          <span className="font-bold text-[#142157]">Target Pekan: </span>
                          <span className="text-slate-700">{plan.target_mingguan}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 no-print">
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {weekSessions.length} Sesi Terjadwal di Minggu ke-{plan.minggu_ke}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroup(plan.kelompok);
                            setSelectedWeek(plan.minggu_ke);
                            setActiveTab('session');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-[#142157] cursor-pointer"
                        >
                          Buka Sesi ({weekSessions.length})
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              openSessionModal(undefined, {
                                kelompok: plan.kelompok,
                                minggu_ke: plan.minggu_ke,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C8232C] hover:bg-[#A31B22] text-[11px] font-bold text-white cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Tambah Sesi
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 3: PROGRAM PER SESI (MICRO CYCLE + DRILL DETAIL)
      ====================================================================== */}
      {activeTab === 'session' && (
        <div className="space-y-4">
          {filteredSessions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#F5F7FC] text-[#142157] flex items-center justify-center mx-auto">
                <Dumbbell className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                Belum ada Program Latihan Per Sesi untuk filter ini ({monthLabel}{' '}
                {selectedYear}).
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openSessionModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Program Per Sesi
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSessions.map((session) => {
                const linkedSch = session.schedule_id
                  ? scheduleById.get(session.schedule_id)
                  : undefined;
                const isDone = session.status === 'Selesai';
                const isHighlighted =
                  Boolean(highlightScheduleId) &&
                  session.schedule_id === highlightScheduleId;

                return (
                  <article
                    key={session.id}
                    className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
                      isHighlighted
                        ? 'border-[#C8232C] ring-2 ring-[#C8232C]/20'
                        : 'border-slate-200/80'
                    }`}
                  >
                    {/* Top Session Header */}
                    <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-md bg-[#142157] text-white text-[10px] font-extrabold">
                            {session.kelompok}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-[#C8232C] text-[10px] font-bold">
                            Minggu {session.minggu_ke} · Sesi {session.sesi_ke}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[10px] font-bold">
                            {session.hari}
                            {session.tanggal ? ` · ${session.tanggal}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 text-[10px] font-mono font-bold">
                            <Clock className="w-3 h-3 text-[#C8232C]" />
                            {session.durasi_menit} mnt
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-extrabold text-[#142157]">
                          {session.judul_sesi}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 no-print">
                        <button
                          type="button"
                          disabled={!isStaff}
                          onClick={() => handleToggleSessionStatus(session)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                            isDone
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-amber-50 border-amber-300 text-amber-800'
                          } ${isStaff ? 'cursor-pointer hover:opacity-90' : ''}`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isDone ? 'Selesai' : 'Terjadwal'}
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openSessionModal(session, { duplicate: true })
                              }
                              title="Duplikat sesi ini"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#142157] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openSessionModal(session)}
                              title="Edit sesi"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#142157] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSession(session.id);
                                onNotify(
                                  `Materi "${session.judul_sesi}" dihapus.`,
                                  'success'
                                );
                              }}
                              title="Hapus sesi"
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Linked Training Schedule Strip */}
                    {linkedSch && (
                      <div className="px-5 py-2.5 bg-[#F5F7FC] border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#142157]">
                            <Link2 className="w-3.5 h-3.5 text-[#C8232C]" />
                            Terintegrasi Jadwal: {linkedSch.hari}, {linkedSch.waktu_masuk}–
                            {linkedSch.waktu_pulang} WIB
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {linkedSch.lokasi || 'Sport Center Semen Gresik'}
                          </span>
                          {linkedSch.coach_names && linkedSch.coach_names.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <Users className="w-3.5 h-3.5 text-slate-400" />
                              Coach {linkedSch.coach_names.join(', ')}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ page: 'gallery', galleryTab: 'schedule' })
                          }
                          className="text-[11px] font-bold text-[#C8232C] hover:underline no-print cursor-pointer"
                        >
                          Buka Jadwal →
                        </button>
                      </div>
                    )}

                    {/* 4 Structured Session Drill Blocks */}
                    <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                      <div className="rounded-xl bg-sky-50/60 border border-sky-200/70 p-3.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-800 mb-1">
                          1. Pemanasan (Warm-Up)
                        </p>
                        <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                          {session.pemanasan || '-'}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#F5F7FC] border border-[#142157]/15 p-3.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#142157] mb-1">
                          2. Materi Inti (Core Drills)
                        </p>
                        <p className="text-slate-800 whitespace-pre-line leading-relaxed font-medium">
                          {session.materi_inti || '-'}
                        </p>
                      </div>

                      <div className="rounded-xl bg-amber-50/60 border border-amber-200/70 p-3.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 mb-1">
                          3. Game &amp; Situasi Pertandingan
                        </p>
                        <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                          {session.game_situasi || '-'}
                        </p>
                      </div>

                      <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 p-3.5">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 mb-1">
                          4. Pendinginan &amp; Evaluasi
                        </p>
                        <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                          {session.pendinginan || '-'}
                        </p>
                      </div>
                    </div>

                    {(session.peralatan || session.catatan_coach) && (
                      <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-slate-600">
                        {session.peralatan && (
                          <span>
                            <strong className="text-slate-800">Peralatan:</strong>{' '}
                            {session.peralatan}
                          </span>
                        )}
                        {session.catatan_coach && (
                          <span>
                            <strong className="text-slate-800">Coaching Point:</strong>{' '}
                            {session.catatan_coach}
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 4: INTEGRASI JADWAL LATIHAN (SENIN - MINGGU)
      ====================================================================== */}
      {activeTab === 'schedule' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DAYS_OF_WEEK.map((day) => {
            const daySchedules = schedulesByDay.get(day) || [];
            return (
              <div
                key={day}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="px-4 py-3 bg-[#142157] text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#FCA5A5]" />
                    <h4 className="text-sm font-bold">{day}</h4>
                  </div>
                  <span className="text-[11px] text-blue-200 font-mono">
                    {daySchedules.length} Jadwal
                  </span>
                </div>

                <div className="divide-y divide-slate-100 flex-1">
                  {daySchedules.length === 0 ? (
                    <p className="p-5 text-xs text-slate-400 text-center">
                      Tidak ada jadwal latihan pada hari {day}.
                    </p>
                  ) : (
                    daySchedules.map((sch) => {
                      const matched = findCurriculumForSchedule(
                        sch,
                        curriculum,
                        selectedYear,
                        selectedMonth,
                        selectedWeek > 0 ? selectedWeek : undefined
                      );
                      const isHighlighted = highlightScheduleId === sch.id;

                      return (
                        <div
                          key={sch.id}
                          className={`p-4 space-y-2.5 ${
                            isHighlighted ? 'bg-red-50/40' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded bg-[#142157] text-white text-[10px] font-extrabold">
                                {sch.kelompok}
                              </span>
                              <p className="text-xs font-mono font-bold text-[#C8232C] mt-1">
                                {sch.waktu_masuk} – {sch.waktu_pulang} WIB
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {sch.lokasi || 'Sport Center Semen Gresik'}
                              </p>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  openSessionModal(undefined, {
                                    schedule: sch,
                                    minggu_ke: selectedWeek > 0 ? selectedWeek : 1,
                                  })
                                }
                                className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C8232C] hover:bg-[#A31B22] text-white text-[10px] font-bold shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                Materi Sesi
                              </button>
                            )}
                          </div>

                          {sch.coach_names && sch.coach_names.length > 0 && (
                            <p className="text-[11px] text-slate-600">
                              <strong className="text-slate-700">Coach:</strong>{' '}
                              {sch.coach_names.join(', ')}
                            </p>
                          )}

                          {/* Active Monthly Theme */}
                          {matched.monthly ? (
                            <div className="rounded-lg bg-[#F5F7FC] border border-slate-200 px-2.5 py-1.5 text-[11px]">
                              <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">
                                Tema Bulanan ({monthLabel})
                              </span>
                              <p className="font-bold text-[#142157]">
                                {matched.monthly.tema_utama}
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-lg bg-slate-50 border border-dashed border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                              <span>Belum ada tema bulanan</span>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => openMonthlyModal(undefined, sch.kelompok)}
                                  className="text-[10px] font-bold text-[#142157] hover:underline cursor-pointer"
                                >
                                  + Buat
                                </button>
                              )}
                            </div>
                          )}

                          {/* Linked Session Plans */}
                          {matched.sessions.length > 0 ? (
                            <div className="space-y-1.5">
                              {matched.sessions.map((sess) => (
                                <div
                                  key={sess.id}
                                  className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 px-2.5 py-2 text-[11px] space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="font-extrabold text-emerald-900">
                                      M{sess.minggu_ke}·S{sess.sesi_ke}: {sess.judul_sesi}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                                        sess.status === 'Selesai'
                                          ? 'bg-emerald-600 text-white'
                                          : 'bg-white text-emerald-800 border border-emerald-200'
                                      }`}
                                    >
                                      {sess.status}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-emerald-900/80 line-clamp-2 whitespace-pre-line">
                                    {sess.materi_inti}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedGroup(sch.kelompok);
                                      setSelectedWeek(sess.minggu_ke);
                                      setHighlightScheduleId(sch.id);
                                      setActiveTab('session');
                                    }}
                                    className="text-[10px] font-bold text-[#142157] hover:text-[#C8232C] cursor-pointer"
                                  >
                                    Buka Detail Drill →
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                              Belum ada materi sesi terhubung untuk jadwal ini.
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          MODAL: INPUT / EDIT PROGRAM BULANAN
      ====================================================================== */}
      {monthlyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 no-print"
          onClick={() => setMonthlyModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[#142157] text-white sticky top-0 z-10">
              <div>
                <h3 className="text-base font-bold">
                  {monthlyForm.id ? 'Edit Program Bulanan' : 'Input Program Latihan Bulanan'}
                </h3>
                <p className="text-[11px] text-blue-200">
                  Kurikulum makro per Kelompok Umur &amp; Bulan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMonthlyModalOpen(false)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitMonthly} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kelompok Umur *
                  </label>
                  <select
                    value={monthlyForm.kelompok}
                    onChange={(e) =>
                      setMonthlyForm((p) => ({ ...p, kelompok: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900"
                  >
                    {allGroups.map((ku) => (
                      <option key={ku} value={ku}>
                        {ku}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Bulan *
                  </label>
                  <select
                    value={monthlyForm.bulan}
                    onChange={(e) =>
                      setMonthlyForm((p) => ({ ...p, bulan: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tahun *
                  </label>
                  <select
                    value={monthlyForm.tahun}
                    onChange={(e) =>
                      setMonthlyForm((p) => ({ ...p, tahun: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono font-semibold text-slate-900"
                  >
                    {PAYMENT_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tema Utama Bulanan *
                </label>
                <input
                  type="text"
                  value={monthlyForm.tema_utama}
                  onChange={(e) =>
                    setMonthlyForm((p) => ({ ...p, tema_utama: e.target.value }))
                  }
                  placeholder="Contoh: Fundamental Ball Handling, Closeout & Help Defense"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tujuan &amp; Deskripsi Program Bulanan
                </label>
                <textarea
                  rows={3}
                  value={monthlyForm.tujuan_bulanan}
                  onChange={(e) =>
                    setMonthlyForm((p) => ({ ...p, tujuan_bulanan: e.target.value }))
                  }
                  placeholder="Jelaskan kompetensi yang ingin dicapai siswa pada bulan ini..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Fokus Skill Utama (pilih satu atau lebih)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CURRICULUM_SKILL_FOCUSES.map((skill) => {
                    const checked = monthlyForm.fokus_skill.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() =>
                          setMonthlyForm((p) => ({
                            ...p,
                            fokus_skill: checked
                              ? p.fokus_skill.filter((s) => s !== skill)
                              : [...p.fokus_skill, skill],
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#142157] text-white border-[#142157]'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-[#142157]'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Target Evaluasi Akhir Bulan
                </label>
                <textarea
                  rows={2}
                  value={monthlyForm.target_evaluasi}
                  onChange={(e) =>
                    setMonthlyForm((p) => ({ ...p, target_evaluasi: e.target.value }))
                  }
                  placeholder="Contoh: Minimal 75% akurasi lay-up kanan-kiri dan komunikasi defense konsisten"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={monthlyForm.catatan}
                  onChange={(e) =>
                    setMonthlyForm((p) => ({ ...p, catatan: e.target.value }))
                  }
                  placeholder="Contoh: Ukuran bola, tinggi ring, fokus persiapan turnamen..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMonthlyModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold cursor-pointer"
                >
                  Simpan Program Bulanan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: INPUT / EDIT PROGRAM MINGGUAN
      ====================================================================== */}
      {weeklyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 no-print"
          onClick={() => setWeeklyModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[#142157] text-white sticky top-0 z-10">
              <div>
                <h3 className="text-base font-bold">
                  {weeklyForm.id ? 'Edit Program Mingguan' : 'Input Program Latihan Mingguan'}
                </h3>
                <p className="text-[11px] text-blue-200">
                  Rencana progres mingguan (Minggu ke-1 s/d ke-5)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWeeklyModalOpen(false)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWeekly} className="p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kelompok Umur *
                  </label>
                  <select
                    value={weeklyForm.kelompok}
                    onChange={(e) =>
                      setWeeklyForm((p) => ({ ...p, kelompok: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900"
                  >
                    {allGroups.map((ku) => (
                      <option key={ku} value={ku}>
                        {ku}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Minggu ke- *
                  </label>
                  <select
                    value={weeklyForm.minggu_ke}
                    onChange={(e) =>
                      setWeeklyForm((p) => ({ ...p, minggu_ke: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono font-bold text-slate-900"
                  >
                    {[1, 2, 3, 4, 5].map((w) => (
                      <option key={w} value={w}>
                        Minggu {w}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Intensitas
                  </label>
                  <select
                    value={weeklyForm.intensitas}
                    onChange={(e) =>
                      setWeeklyForm((p) => ({
                        ...p,
                        intensitas: e.target.value as CurriculumIntensity,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900"
                  >
                    {CURRICULUM_INTENSITIES.map((i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Bulan
                  </label>
                  <select
                    value={weeklyForm.bulan}
                    onChange={(e) =>
                      setWeeklyForm((p) => ({ ...p, bulan: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900"
                  >
                    {MONTH_NAMES.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tahun
                  </label>
                  <select
                    value={weeklyForm.tahun}
                    onChange={(e) =>
                      setWeeklyForm((p) => ({ ...p, tahun: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono font-semibold text-slate-900"
                  >
                    {PAYMENT_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Judul Program Mingguan *
                </label>
                <input
                  type="text"
                  value={weeklyForm.judul_mingguan}
                  onChange={(e) =>
                    setWeeklyForm((p) => ({ ...p, judul_mingguan: e.target.value }))
                  }
                  placeholder="Contoh: Minggu 2 — Passing Under Pressure & Pick-and-Roll 2v2"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Fokus Materi Mingguan
                </label>
                <textarea
                  rows={3}
                  value={weeklyForm.fokus_mingguan}
                  onChange={(e) =>
                    setWeeklyForm((p) => ({ ...p, fokus_mingguan: e.target.value }))
                  }
                  placeholder="Rincian penekanan latihan selama minggu ini..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Target Pencapaian Minggu Ini
                </label>
                <input
                  type="text"
                  value={weeklyForm.target_mingguan}
                  onChange={(e) =>
                    setWeeklyForm((p) => ({ ...p, target_mingguan: e.target.value }))
                  }
                  placeholder="Contoh: Zero travelling pada drill 1v1 closeout"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setWeeklyModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold cursor-pointer"
                >
                  Simpan Program Mingguan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: INPUT / EDIT PROGRAM PER SESI (TERINTEGRASI JADWAL LATIHAN)
      ====================================================================== */}
      {sessionModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 no-print"
          onClick={() => setSessionModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[#142157] text-white sticky top-0 z-10">
              <div>
                <h3 className="text-base font-bold">
                  {sessionForm.id ? 'Edit Program Per Sesi' : 'Input Program Latihan Per Sesi'}
                </h3>
                <p className="text-[11px] text-blue-200">
                  Tautkan langsung dengan Jadwal Latihan rutin agar pelatih &amp; siswa melihat
                  materi sesi secara otomatis
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSessionModalOpen(false)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSession} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kelompok Umur *
                  </label>
                  <select
                    value={sessionForm.kelompok}
                    onChange={(e) => {
                      const nextKu = e.target.value;
                      const firstSch = schedules.find((s) => s.kelompok === nextKu);
                      setSessionForm((p) => ({
                        ...p,
                        kelompok: nextKu,
                        schedule_id: firstSch?.id || '',
                        hari: firstSch?.hari || p.hari,
                        durasi_menit: firstSch
                          ? String(
                              computeScheduleDurationMinutes(
                                firstSch.waktu_masuk,
                                firstSch.waktu_pulang
                              )
                            )
                          : p.durasi_menit,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900"
                  >
                    {allGroups.map((ku) => (
                      <option key={ku} value={ku}>
                        {ku}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Bulan &amp; Tahun
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={sessionForm.bulan}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, bulan: Number(e.target.value) }))
                      }
                      className="px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                    >
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m.slice(0, 3)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={sessionForm.tahun}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, tahun: Number(e.target.value) }))
                      }
                      className="px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900"
                    >
                      {PAYMENT_YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Minggu ke-
                    </label>
                    <select
                      value={sessionForm.minggu_ke}
                      onChange={(e) =>
                        setSessionForm((p) => ({
                          ...p,
                          minggu_ke: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono font-bold text-slate-900"
                    >
                      {[1, 2, 3, 4, 5].map((w) => (
                        <option key={w} value={w}>
                          M-{w}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Sesi ke-
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={sessionForm.sesi_ke}
                      onChange={(e) =>
                        setSessionForm((p) => ({
                          ...p,
                          sesi_ke: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Integration Picker: Link to Training Schedule */}
              <div className="rounded-xl bg-[#F5F7FC] border border-[#142157]/15 p-3.5 space-y-2.5">
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#142157]">
                  <Link2 className="w-3.5 h-3.5 text-[#C8232C]" />
                  Integrasi Jadwal Latihan ({sessionForm.kelompok})
                </label>
                <select
                  value={sessionForm.schedule_id}
                  onChange={(e) => handleSessionSchedulePick(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
                >
                  <option value="">
                    — Tidak ditautkan ke slot jadwal tertentu (Pilih Hari manual) —
                  </option>
                  {matchingSchedulesForSessionForm.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {sch.hari} · {sch.waktu_masuk}–{sch.waktu_pulang} WIB ·{' '}
                      {sch.lokasi || 'GOR'}
                      {sch.coach_names && sch.coach_names.length > 0
                        ? ` (Coach ${sch.coach_names.join(', ')})`
                        : ''}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Hari Latihan
                    </label>
                    <select
                      value={sessionForm.hari}
                      onChange={(e) =>
                        setSessionForm((p) => ({
                          ...p,
                          hari: e.target.value as DayOfWeek,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800"
                    >
                      {DAYS_OF_WEEK.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Durasi (Menit)
                    </label>
                    <input
                      type="number"
                      min={30}
                      max={300}
                      step={5}
                      value={sessionForm.durasi_menit}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, durasi_menit: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tanggal (Opsional)
                    </label>
                    <input
                      type="date"
                      value={sessionForm.tanggal}
                      onChange={(e) =>
                        setSessionForm((p) => ({ ...p, tanggal: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Judul Materi Sesi *
                </label>
                <input
                  type="text"
                  value={sessionForm.judul_sesi}
                  onChange={(e) =>
                    setSessionForm((p) => ({ ...p, judul_sesi: e.target.value }))
                  }
                  placeholder="Contoh: Sesi 1 — Two-Ball Dribble, Closeout Attack & 1v1 Wing"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    1. Pemanasan (Warm-Up)
                  </label>
                  <textarea
                    rows={3}
                    value={sessionForm.pemanasan}
                    onChange={(e) =>
                      setSessionForm((p) => ({ ...p, pemanasan: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    2. Materi Inti (Core Drills) *
                  </label>
                  <textarea
                    rows={3}
                    value={sessionForm.materi_inti}
                    onChange={(e) =>
                      setSessionForm((p) => ({ ...p, materi_inti: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    3. Game / Situasi Pertandingan
                  </label>
                  <textarea
                    rows={2}
                    value={sessionForm.game_situasi}
                    onChange={(e) =>
                      setSessionForm((p) => ({ ...p, game_situasi: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    4. Pendinginan &amp; Evaluasi
                  </label>
                  <textarea
                    rows={2}
                    value={sessionForm.pendinginan}
                    onChange={(e) =>
                      setSessionForm((p) => ({ ...p, pendinginan: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Peralatan Dibutuhkan
                  </label>
                  <input
                    type="text"
                    value={sessionForm.peralatan}
                    onChange={(e) =>
                      setSessionForm((p) => ({ ...p, peralatan: e.target.value }))
                    }
                    placeholder="Bola size 6/7, cone, rompi, stopwatch..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Coaching Point / Catatan Pelatih
                  </label>
                  <input
                    type="text"
                    value={sessionForm.catatan_coach}
                    onChange={(e) =>
                      setSessionForm((p) => ({ ...p, catatan_coach: e.target.value }))
                    }
                    placeholder="Penekanan teknik atau disiplin..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">Status:</span>
                  {(['Terjadwal', 'Selesai'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSessionForm((p) => ({ ...p, status: st }))}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                        sessionForm.status === st
                          ? st === 'Selesai'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-[#142157] text-white border-[#142157]'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSessionModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Materi Sesi
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
