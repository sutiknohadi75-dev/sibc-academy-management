import type {
  CurriculumStoreState,
  MonthlyCurriculumPlan,
  SessionCurriculumPlan,
  TrainingSchedule,
  WeeklyCurriculumPlan,
} from '../types';

export function computeScheduleDurationMinutes(
  waktuMasuk?: string,
  waktuPulang?: string
): number {
  if (!waktuMasuk || !waktuPulang) return 90;
  const [h1, m1] = waktuMasuk.split(':').map(Number);
  const [h2, m2] = waktuPulang.split(':').map(Number);
  if (
    !Number.isFinite(h1) ||
    !Number.isFinite(m1) ||
    !Number.isFinite(h2) ||
    !Number.isFinite(m2)
  ) {
    return 90;
  }
  const diff = h2 * 60 + m2 - (h1 * 60 + m1);
  return diff >= 30 && diff <= 360 ? diff : 90;
}

export function getWeekOfMonthFromDay(dayOfMonth: number): number {
  if (!Number.isFinite(dayOfMonth) || dayOfMonth < 1) return 1;
  return Math.min(5, Math.max(1, Math.ceil(dayOfMonth / 7)));
}

export interface MatchedScheduleCurriculum {
  monthly: MonthlyCurriculumPlan | null;
  weekly: WeeklyCurriculumPlan | null;
  sessions: SessionCurriculumPlan[];
  primarySession: SessionCurriculumPlan | null;
}

/**
 * Finds the active Monthly, Weekly, and Session curriculum plans linked to a TrainingSchedule
 * for the given (year, month) and optional weekOfMonth.
 */
export function findCurriculumForSchedule(
  schedule: TrainingSchedule,
  curriculum: CurriculumStoreState,
  year: number,
  month: number,
  preferredWeek?: number
): MatchedScheduleCurriculum {
  const normKu = schedule.kelompok.trim().toLowerCase();

  const monthly =
    curriculum.monthly.find(
      (m) =>
        m.kelompok.trim().toLowerCase() === normKu &&
        m.tahun === year &&
        m.bulan === month
    ) ||
    curriculum.monthly.find((m) => m.kelompok.trim().toLowerCase() === normKu) ||
    null;

  // Match sessions by direct schedule_id first, then fallback to same KU + same Day in that month/year
  const directSessions = curriculum.sessions.filter(
    (s) => s.schedule_id === schedule.id && s.tahun === year && s.bulan === month
  );
  const fallbackSessions =
    directSessions.length > 0
      ? directSessions
      : curriculum.sessions.filter(
          (s) =>
            !s.schedule_id &&
            s.kelompok.trim().toLowerCase() === normKu &&
            s.hari === schedule.hari &&
            s.tahun === year &&
            s.bulan === month
        );

  const sortedSessions = [...fallbackSessions].sort(
    (a, b) => a.minggu_ke - b.minggu_ke || a.sesi_ke - b.sesi_ke
  );

  const primarySession =
    (preferredWeek
      ? sortedSessions.find((s) => s.minggu_ke === preferredWeek)
      : null) ||
    sortedSessions.find((s) => s.status === 'Terjadwal') ||
    sortedSessions[0] ||
    null;

  const targetWeek = primarySession?.minggu_ke || preferredWeek || 1;
  const weekly =
    curriculum.weekly.find(
      (w) =>
        w.kelompok.trim().toLowerCase() === normKu &&
        w.tahun === year &&
        w.bulan === month &&
        w.minggu_ke === targetWeek
    ) ||
    curriculum.weekly.find(
      (w) =>
        w.kelompok.trim().toLowerCase() === normKu &&
        w.tahun === year &&
        w.bulan === month
    ) ||
    null;

  return {
    monthly,
    weekly,
    sessions: sortedSessions,
    primarySession,
  };
}
