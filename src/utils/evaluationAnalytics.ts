import type { Evaluation, Quarter, SkillLevel, Student } from '../types';
import { AGE_GROUPS, QUARTERS } from '../types';
import {
  getAttendancePercent,
  getAverageLevel,
  getAverageScore,
  getCategoryAverage,
  getTotalPoints,
  makeEvaluationKey,
  SKILL_CATEGORIES,
  type SkillCategoryGroup,
} from './calculations';

export type SkillCategoryId = SkillCategoryGroup['id'];
export type QuarterProgressMetric = 'TOTAL' | SkillCategoryId;

export const CATEGORY_DISPLAY_LABELS: Record<SkillCategoryId, string> = {
  PASS: 'Passing',
  DRIBBLE: 'Dribbling',
  SHOOT: 'Shooting',
  ABILITY: 'Physical/Ability',
  MENTALITY: 'Mentality',
};

export const CATEGORY_DRILL_RECOMMENDATIONS: Record<SkillCategoryId, string> = {
  PASS: 'perbanyak drill chest pass, bounce pass, dan akurasi operan bergerak berpasangan',
  DRIBBLE: 'fokus latihan ball-handling dua tangan, crossover terkontrol, dan speed dribble melewati cone',
  SHOOT: 'perbaiki mekanik form shooting dasar, finishing lay-up kanan-kiri, dan shot under basket',
  ABILITY: 'tingkatkan kelincahan agility ladder, akselerasi sprint pendek, dan daya ledak lompatan',
  MENTALITY: 'kuatkan konsistensi sikap latihan, fokus menyimak instruksi coach, dan disiplin waktu',
};

export const KU_LINE_COLORS: Record<string, string> = {
  'SIBA U8 PA': '#0284C7',
  'SIBA U8 PI': '#EC4899',
  'SIBA U10 PA': '#2563EB',
  'SIBA U10 PI': '#D946EF',
  'SIBA U12 PA': '#142157',
  'SIBA U12 PI': '#F97316',
  'SIBA U14 PA': '#C8232C',
  'SIBA U14 PI': '#E11D48',
  'SIBA U16 PA': '#059669',
  'SIBA U16 PI': '#7C3AED',
};

export function getShortKuLabel(ku: string): string {
  return ku.replace(/^SIBA\s+/i, '');
}

export interface EvaluatedStudentDetail {
  student: Student;
  evaluation: Evaluation;
  totalPoints: number;
  avgScore: number;
  level: SkillLevel;
  rank: number; // 1-based descending
  totalEvaluatedInKu: number;
  gapFromKuAvg: number;
  prevQuarterPoints: number | null;
  quarterDelta: number | null;
  prevQuarterLabel: Quarter | null;
  attendPct: number;
  categoryScores: Record<SkillCategoryId, number>;
  strongestCategory: { id: SkillCategoryId; label: string; score: number };
  weakestCategories: { id: SkillCategoryId; label: string; score: number }[];
  autoResume: string;
}

export interface KuQuarterMetricSnapshot {
  quarter: Quarter;
  evaluatedCount: number;
  avgPoints: number | null;
  categoryAvgs: Record<SkillCategoryId, number | null>;
}

export interface KuSummaryResume {
  ku: string;
  shortLabel: string;
  color: string;
  gender: 'Putra' | 'Putri';
  rosterCount: number;
  evaluatedCount: number;
  avgPoints: number | null;
  avgScore: number | null;
  level: SkillLevel | null;
  avgAttendancePct: number | null;
  categoryAvgs: Record<SkillCategoryId, number>;
  strongestCategory: { id: SkillCategoryId; label: string; score: number } | null;
  weakestCategory: { id: SkillCategoryId; label: string; score: number } | null;
  bottomThree: {
    nomor_id: string;
    nama: string;
    nomor_punggung: string;
    totalPoints: number;
    rank: number;
    weakestLabel: string;
  }[];
  quarterSnapshots: Record<Quarter, KuQuarterMetricSnapshot>;
  trendDelta: number | null;
  trendRangeLabel: string | null;
  autoResume: string;
}

function getPreviousQuarter(q: Quarter): Quarter | null {
  const idx = QUARTERS.indexOf(q);
  return idx > 0 ? QUARTERS[idx - 1] : null;
}

function sortCategories(
  scores: Record<SkillCategoryId, number>
): { id: SkillCategoryId; label: string; score: number }[] {
  return SKILL_CATEGORIES.map((cat) => ({
    id: cat.id,
    label: CATEGORY_DISPLAY_LABELS[cat.id],
    score: Number((scores[cat.id] ?? 0).toFixed(2)),
  })).sort((a, b) => a.score - b.score);
}

export function buildEvaluatedStudentDetails(
  roster: Student[],
  tahunAjaran: string,
  quarter: Quarter,
  evalMap: Map<string, Evaluation>
): {
  ranked: EvaluatedStudentDetail[];
  kuAvgPoints: number;
  kuAvgAttendance: number;
} {
  const prevQ = getPreviousQuarter(quarter);

  const rawEvaluated = roster
    .map((student) => {
      const ev = evalMap.get(makeEvaluationKey(student.nomor_id, tahunAjaran, quarter));
      if (!ev) return null;
      const totalPoints = getTotalPoints(ev);
      const avgScore = getAverageScore(ev);
      const level = getAverageLevel(avgScore);
      const attendPct = getAttendancePercent(ev.jumlah_hadir, ev.jumlah_jadwal);
      const prevEv = prevQ
        ? evalMap.get(makeEvaluationKey(student.nomor_id, tahunAjaran, prevQ))
        : undefined;
      const prevQuarterPoints = prevEv ? getTotalPoints(prevEv) : null;
      const quarterDelta =
        prevQuarterPoints !== null ? totalPoints - prevQuarterPoints : null;

      const categoryScores = {} as Record<SkillCategoryId, number>;
      SKILL_CATEGORIES.forEach((cat) => {
        categoryScores[cat.id] = Number(getCategoryAverage(ev, cat.id).toFixed(2));
      });

      return {
        student,
        evaluation: ev,
        totalPoints,
        avgScore,
        level,
        attendPct,
        prevQuarterPoints,
        quarterDelta,
        categoryScores,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      return a.student.nama.localeCompare(b.student.nama);
    });

  const count = rawEvaluated.length;
  const kuAvgPoints =
    count > 0
      ? Number(
          (rawEvaluated.reduce((acc, item) => acc + item.totalPoints, 0) / count).toFixed(1)
        )
      : 0;
  const kuAvgAttendance =
    count > 0
      ? Math.round(rawEvaluated.reduce((acc, item) => acc + item.attendPct, 0) / count)
      : 0;

  const ranked: EvaluatedStudentDetail[] = rawEvaluated.map((item, idx) => {
    const rank = idx + 1;
    const gapFromKuAvg = Number((item.totalPoints - kuAvgPoints).toFixed(1));
    const orderedCats = sortCategories(item.categoryScores);
    const weakestCategories = orderedCats.slice(0, 2);
    const strongestCategory = orderedCats[orderedCats.length - 1];

    const primaryWeak = weakestCategories[0];
    const secondaryWeak = weakestCategories[1];
    const parts: string[] = [];

    if (gapFromKuAvg < -5) {
      parts.push(
        `Berada ${Math.abs(gapFromKuAvg).toFixed(1)} poin di bawah rata-rata KU (${kuAvgPoints}/150) dengan level ${item.level}.`
      );
    } else if (gapFromKuAvg < 0) {
      parts.push(
        `Selisih tipis ${Math.abs(gapFromKuAvg).toFixed(1)} poin dari rata-rata KU (${kuAvgPoints}/150) pada level ${item.level}.`
      );
    } else {
      parts.push(
        `Berada di peringkat #${rank} (${item.totalPoints}/150 · level ${item.level}) dengan potensi naik kelas.`
      );
    }

    if (item.quarterDelta !== null && prevQ) {
      if (item.quarterDelta > 0) {
        parts.push(`Meningkat +${item.quarterDelta} poin dibanding ${prevQ}.`);
      } else if (item.quarterDelta < 0) {
        parts.push(`Turun ${Math.abs(item.quarterDelta)} poin dibanding ${prevQ}.`);
      } else {
        parts.push(`Skor stabil dibanding ${prevQ}.`);
      }
    }

    parts.push(
      `Prioritas latihan: ${primaryWeak.label} (${primaryWeak.score.toFixed(1)}/10) dan ${secondaryWeak.label} (${secondaryWeak.score.toFixed(1)}/10) — ${CATEGORY_DRILL_RECOMMENDATIONS[primaryWeak.id]}.`
    );

    if (item.attendPct < 75 || item.evaluation.keterlambatan > 3) {
      const discNotes: string[] = [];
      if (item.attendPct < 75) {
        discNotes.push(`kehadiran masih ${item.attendPct}%`);
      }
      if (item.evaluation.keterlambatan > 3) {
        discNotes.push(`terlambat ${item.evaluation.keterlambatan}x`);
      }
      parts.push(`Perhatian disiplin: ${discNotes.join(' dan ')}.`);
    }

    return {
      student: item.student,
      evaluation: item.evaluation,
      totalPoints: item.totalPoints,
      avgScore: Number(item.avgScore.toFixed(2)),
      level: item.level,
      rank,
      totalEvaluatedInKu: count,
      gapFromKuAvg,
      prevQuarterPoints: item.prevQuarterPoints,
      quarterDelta: item.quarterDelta,
      prevQuarterLabel: prevQ,
      attendPct: item.attendPct,
      categoryScores: item.categoryScores,
      strongestCategory,
      weakestCategories,
      autoResume: parts.join(' '),
    };
  });

  return { ranked, kuAvgPoints, kuAvgAttendance };
}

export function buildAllKuResumes(
  activeStudents: Student[],
  tahunAjaran: string,
  activeQuarter: Quarter,
  evalMap: Map<string, Evaluation>
): KuSummaryResume[] {
  return AGE_GROUPS.map((ku) => {
    const roster = activeStudents.filter((s) => s.kelompok === ku);
    const gender: 'Putra' | 'Putri' = ku.includes('PI') ? 'Putri' : 'Putra';
    const shortLabel = getShortKuLabel(ku);
    const color = KU_LINE_COLORS[ku] || '#142157';

    // Quarter snapshots Q1..Q4
    const quarterSnapshots = {} as Record<Quarter, KuQuarterMetricSnapshot>;
    QUARTERS.forEach((q) => {
      const evals = roster
        .map((s) => evalMap.get(makeEvaluationKey(s.nomor_id, tahunAjaran, q)))
        .filter((e): e is Evaluation => Boolean(e));

      const catAvgs = {} as Record<SkillCategoryId, number | null>;
      SKILL_CATEGORIES.forEach((cat) => {
        if (evals.length === 0) {
          catAvgs[cat.id] = null;
        } else {
          const sum = evals.reduce((acc, ev) => acc + getCategoryAverage(ev, cat.id), 0);
          catAvgs[cat.id] = Number((sum / evals.length).toFixed(2));
        }
      });

      const avgPoints =
        evals.length > 0
          ? Number(
              (evals.reduce((acc, ev) => acc + getTotalPoints(ev), 0) / evals.length).toFixed(1)
            )
          : null;

      quarterSnapshots[q] = {
        quarter: q,
        evaluatedCount: evals.length,
        avgPoints,
        categoryAvgs: catAvgs,
      };
    });

    // Compute earliest -> latest evaluated quarter trend in tahunAjaran
    const evaluatedQuarters = QUARTERS.filter((q) => quarterSnapshots[q].avgPoints !== null);
    let trendDelta: number | null = null;
    let trendRangeLabel: string | null = null;
    if (evaluatedQuarters.length >= 2) {
      const firstQ = evaluatedQuarters[0];
      const lastQ = evaluatedQuarters[evaluatedQuarters.length - 1];
      const firstVal = quarterSnapshots[firstQ].avgPoints!;
      const lastVal = quarterSnapshots[lastQ].avgPoints!;
      trendDelta = Number((lastVal - firstVal).toFixed(1));
      trendRangeLabel = `${firstQ}→${lastQ}`;
    }

    // Active quarter detailed metrics
    const { ranked, kuAvgPoints, kuAvgAttendance } = buildEvaluatedStudentDetails(
      roster,
      tahunAjaran,
      activeQuarter,
      evalMap
    );

    const categoryAvgs = {} as Record<SkillCategoryId, number>;
    SKILL_CATEGORIES.forEach((cat) => {
      categoryAvgs[cat.id] = quarterSnapshots[activeQuarter].categoryAvgs[cat.id] ?? 0;
    });

    const evaluatedCount = ranked.length;
    const avgPoints = evaluatedCount > 0 ? kuAvgPoints : null;
    const avgScore =
      evaluatedCount > 0
        ? Number((ranked.reduce((acc, r) => acc + r.avgScore, 0) / evaluatedCount).toFixed(2))
        : null;
    const level = avgScore !== null ? getAverageLevel(avgScore) : null;

    let strongestCategory: { id: SkillCategoryId; label: string; score: number } | null = null;
    let weakestCategory: { id: SkillCategoryId; label: string; score: number } | null = null;
    if (evaluatedCount > 0) {
      const ordered = sortCategories(categoryAvgs);
      weakestCategory = ordered[0];
      strongestCategory = ordered[ordered.length - 1];
    }

    const bottomThree = [...ranked]
      .reverse()
      .slice(0, 3)
      .map((item) => ({
        nomor_id: item.student.nomor_id,
        nama: item.student.nama,
        nomor_punggung: item.student.nomor_punggung,
        totalPoints: item.totalPoints,
        rank: item.rank,
        weakestLabel: item.weakestCategories[0]?.label ?? '-',
      }));

    let autoResume = `Belum ada raport yang diisi pada periode TA ${tahunAjaran} (${activeQuarter}).`;
    if (evaluatedCount > 0 && level && strongestCategory && weakestCategory) {
      const trendSentence =
        trendDelta !== null && trendRangeLabel
          ? trendDelta > 0
            ? ` Progres ${trendRangeLabel} naik +${trendDelta.toFixed(1)} poin.`
            : trendDelta < 0
            ? ` Progres ${trendRangeLabel} turun ${Math.abs(trendDelta).toFixed(1)} poin dan perlu evaluasi pola latihan.`
            : ` Progres ${trendRangeLabel} stabil.`
          : '';

      const bottomNames = bottomThree
        .map((b) => b.nama.split(' ').slice(0, 2).join(' '))
        .join(', ');

      autoResume = `Rata-rata kelompok berada di ${kuAvgPoints}/150 (${level}) dengan kekuatan di ${strongestCategory.label} (${strongestCategory.score.toFixed(1)}/10) dan fokus peningkatan pada ${weakestCategory.label} (${weakestCategory.score.toFixed(1)}/10).${trendSentence}${
        bottomThree.length > 0
          ? ` Pendampingan prioritas: ${bottomNames}.`
          : ''
      }`;
    }

    return {
      ku,
      shortLabel,
      color,
      gender,
      rosterCount: roster.length,
      evaluatedCount,
      avgPoints,
      avgScore,
      level,
      avgAttendancePct: evaluatedCount > 0 ? kuAvgAttendance : null,
      categoryAvgs,
      strongestCategory,
      weakestCategory,
      bottomThree,
      quarterSnapshots,
      trendDelta,
      trendRangeLabel,
      autoResume,
    };
  });
}

export function getQuarterMetricValue(
  snapshot: KuQuarterMetricSnapshot,
  metric: QuarterProgressMetric
): number | null {
  if (metric === 'TOTAL') return snapshot.avgPoints;
  return snapshot.categoryAvgs[metric];
}
