import type {
  AgeGroup,
  Evaluation,
  EvaluationScores,
  Gender,
  Quarter,
  Semester,
  SkillLevel,
  SkillParamKey,
  Student,
} from '../types';

import {
  CURRENT_YEAR,
  getActiveAcademicYearWib,
  getActiveQuarterWib,
  getCurrentYearWib,
  getPreviousAcademicYear,
  NEXT_YEAR,
  WIB_TIMEZONE,
} from './wibTime';

export { CURRENT_YEAR, NEXT_YEAR };
export const BASE_AGE_YEAR = CURRENT_YEAR;
export const DEFAULT_ACADEMIC_YEAR = getActiveAcademicYearWib();
export const PREV_ACADEMIC_YEAR = getPreviousAcademicYear(DEFAULT_ACADEMIC_YEAR);
export const DEFAULT_QUARTER: Quarter = getActiveQuarterWib();

export interface SkillParamMeta {
  key: SkillParamKey;
  label: string;
  shortLabel: string;
}

export interface SkillCategoryGroup {
  id: 'PASS' | 'DRIBBLE' | 'SHOOT' | 'ABILITY' | 'MENTALITY';
  label: string;
  params: SkillParamMeta[];
}

export const SKILL_CATEGORIES: SkillCategoryGroup[] = [
  {
    id: 'PASS',
    label: 'PASS',
    params: [
      { key: 'pass_technik', label: 'Passing Technique', shortLabel: 'Technik' },
      { key: 'pass_power', label: 'Passing Power', shortLabel: 'Power' },
      { key: 'pass_accuracy', label: 'Passing Accuracy', shortLabel: 'Accuracy' },
    ],
  },
  {
    id: 'DRIBBLE',
    label: 'DRIBBLE',
    params: [
      { key: 'dribble_speed', label: 'Dribble Speed', shortLabel: 'Speed' },
      { key: 'dribble_skills', label: 'Dribble Skills', shortLabel: 'Skills' },
    ],
  },
  {
    id: 'SHOOT',
    label: 'SHOOT',
    params: [
      { key: 'shoot_basic', label: 'Basic Shooting', shortLabel: 'Basic' },
      { key: 'shoot_layup', label: 'Lay-Up', shortLabel: 'Lay Up' },
      { key: 'shoot_under_basket', label: 'Under Basket', shortLabel: 'Under Basket' },
    ],
  },
  {
    id: 'ABILITY',
    label: 'ABILITY',
    params: [
      { key: 'ability_agility', label: 'Agility (Kelincahan)', shortLabel: 'Agility' },
      { key: 'ability_speed', label: 'Speed', shortLabel: 'Speed' },
      { key: 'ability_jump', label: 'Jump', shortLabel: 'Jump' },
      { key: 'ability_acceleration', label: 'Acceleration', shortLabel: 'Acceleration' },
      { key: 'ability_power', label: 'Power', shortLabel: 'Power' },
    ],
  },
  {
    id: 'MENTALITY',
    label: 'MENTALITY',
    params: [
      { key: 'mentality_attitude', label: 'Attitude', shortLabel: 'Attitude' },
      { key: 'mentality_discipline', label: 'Discipline', shortLabel: 'Discipline' },
    ],
  },
];

export const ALL_SKILL_KEYS: SkillParamKey[] = SKILL_CATEGORIES.flatMap((c) =>
  c.params.map((p) => p.key)
);

export const EMPTY_SCORES: EvaluationScores = {
  pass_technik: 5,
  pass_power: 5,
  pass_accuracy: 5,
  dribble_speed: 5,
  dribble_skills: 5,
  shoot_basic: 5,
  shoot_layup: 5,
  shoot_under_basket: 5,
  ability_agility: 5,
  ability_speed: 5,
  ability_jump: 5,
  ability_acceleration: 5,
  ability_power: 5,
  mentality_attitude: 6,
  mentality_discipline: 6,
};

/** 0–2 BEGINNER | 3–4 BASIC | 5–6 INTERMEDIATE | 7–8 ADVANCE | 9–10 EXPERT */
export function getScoreLevel(score: number): SkillLevel {
  if (score <= 2) return 'BEGINNER';
  if (score <= 4) return 'BASIC';
  if (score <= 6) return 'INTERMEDIATE';
  if (score <= 8) return 'ADVANCE';
  return 'EXPERT';
}

/** Average <=2.0 BEGINNER, <=4.0 BASIC, <=6.0 INTERMEDIATE, <=8.0 ADVANCE, >8.0 EXPERT */
export function getAverageLevel(avg: number): SkillLevel {
  if (avg <= 2.0) return 'BEGINNER';
  if (avg <= 4.0) return 'BASIC';
  if (avg <= 6.0) return 'INTERMEDIATE';
  if (avg <= 8.0) return 'ADVANCE';
  return 'EXPERT';
}

export function getTotalPoints(scores: EvaluationScores): number {
  return ALL_SKILL_KEYS.reduce((sum, key) => sum + (Number(scores[key]) || 0), 0);
}

export function getAverageScore(scores: EvaluationScores): number {
  return getTotalPoints(scores) / ALL_SKILL_KEYS.length;
}

export function getCategoryAverage(
  scores: EvaluationScores,
  categoryId: SkillCategoryGroup['id']
): number {
  const cat = SKILL_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat || cat.params.length === 0) return 0;
  const total = cat.params.reduce((sum, p) => sum + (Number(scores[p.key]) || 0), 0);
  return total / cat.params.length;
}

export function getLevelStyle(level: SkillLevel): {
  bar: string;
  text: string;
  bg: string;
  border: string;
  hex: string;
} {
  switch (level) {
    case 'BEGINNER':
      return {
        bar: 'bg-slate-400',
        text: 'text-slate-700',
        bg: 'bg-slate-100',
        border: 'border-slate-300',
        hex: '#94A3B8',
      };
    case 'BASIC':
      return {
        bar: 'bg-amber-500',
        text: 'text-amber-800',
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        hex: '#F59E0B',
      };
    case 'INTERMEDIATE':
      return {
        bar: 'bg-sky-500',
        text: 'text-sky-800',
        bg: 'bg-sky-50',
        border: 'border-sky-200',
        hex: '#0EA5E9',
      };
    case 'ADVANCE':
      return {
        bar: 'bg-[#C8232C]',
        text: 'text-red-800',
        bg: 'bg-red-50',
        border: 'border-red-200',
        hex: '#C8232C',
      };
    case 'EXPERT':
      return {
        bar: 'bg-emerald-600',
        text: 'text-emerald-800',
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
        hex: '#16A34A',
      };
  }
}

export function getAttendancePercent(hadir: number, jadwal: number): number {
  if (!jadwal || jadwal <= 0) return 0;
  return Math.min(100, Math.round((hadir / jadwal) * 100));
}

export function needsDisciplineAttention(
  evaluation?: Pick<Evaluation, 'jumlah_hadir' | 'jumlah_jadwal' | 'keterlambatan'>
): boolean {
  if (!evaluation) return false;
  const pct = getAttendancePercent(evaluation.jumlah_hadir, evaluation.jumlah_jadwal);
  return pct < 75 || evaluation.keterlambatan > 3;
}

export function getSemesterFromQuarter(quarter: Quarter): Semester {
  return quarter === 'Q1' || quarter === 'Q2' ? 'GANJIL' : 'GENAP';
}

export function makeEvaluationKey(
  nomorId: string,
  tahunAjaran: string,
  quarter: Quarter
): string {
  return `${nomorId}_${tahunAjaran}_${quarter}`;
}

export function computeAge(
  tahunKelahiran: number,
  referenceYear: number = getCurrentYearWib()
): number {
  return Math.max(4, referenceYear - Number(tahunKelahiran));
}

/**
 * Automatically computes Kelompok Usia (KU) from birth year and gender
 * based on the live current year (Asia/Jakarta WIB).
 */
export function getAutoKU(
  tahunKelahiran: number | string,
  gender: Gender | string,
  referenceYear: number = getCurrentYearWib()
): AgeGroup {
  const umur = referenceYear - Number(tahunKelahiran);
  const gNorm = String(gender).trim().toLowerCase();
  const isPutri = gNorm === 'putri' || gNorm === 'pi' || gNorm === 'p';
  const suffix = isPutri ? 'PI' : 'PA';

  if (umur <= 8) return `SIBA U8 ${suffix}` as AgeGroup;
  if (umur <= 10) return `SIBA U10 ${suffix}` as AgeGroup;
  if (umur <= 12) return `SIBA U12 ${suffix}` as AgeGroup;
  if (umur <= 14) return `SIBA U14 ${suffix}` as AgeGroup;
  return `SIBA U16 ${suffix}` as AgeGroup;
}

/** Extract numeric max age from KU string e.g. 'SIBA U14 PA' -> 14 */
export function getGroupMaxAge(kelompok: string): number | null {
  const match = kelompok.match(/U(\d+)/i);
  return match ? Number(match[1]) : null;
}

/** True if NEXT_YEAR's age exceeds current KU upper limit */
export function isReadyForPromotion(
  student: Pick<Student, 'umur' | 'kelompok'> & { tahun_kelahiran?: number }
): boolean {
  const maxAge = getGroupMaxAge(student.kelompok);
  if (maxAge === null) return false;
  const nextYearAge =
    typeof student.tahun_kelahiran === 'number' && student.tahun_kelahiran > 1990
      ? computeAge(student.tahun_kelahiran, NEXT_YEAR)
      : student.umur + 1;
  return nextYearAge > maxAge;
}

export function getNextAgeGroup(kelompok: string): string {
  const isPutri = kelompok.includes('PI');
  const suffix = isPutri ? 'PI' : 'PA';
  const maxAge = getGroupMaxAge(kelompok);
  if (maxAge === 8) return `SIBA U10 ${suffix}`;
  if (maxAge === 10) return `SIBA U12 ${suffix}`;
  if (maxAge === 12) return `SIBA U14 ${suffix}`;
  if (maxAge === 14) return `SIBA U16 ${suffix}`;
  if (maxAge === 16) return `U18 / Alumni ${suffix}`;
  return kelompok;
}

export function calculateBMI(tinggiCm: number, beratKg: number): {
  value: number;
  label: string;
  colorClass: string;
  guidance: string;
} {
  if (!tinggiCm || !beratKg || tinggiCm <= 0) {
    return {
      value: 0,
      label: 'Belum Diisi',
      colorClass: 'text-slate-600',
      guidance:
        'Lengkapi data tinggi dan berat badan untuk melihat rekomendasi nutrisi dan indeks massa tubuh atlet.',
    };
  }
  const h = tinggiCm / 100;
  const bmi = Number((beratKg / (h * h)).toFixed(1));
  if (bmi < 16.5) {
    return {
      value: bmi,
      label: 'Underweight',
      colorClass: 'text-amber-700',
      guidance:
        'Tingkatkan asupan kalori sehat dari karbohidrat kompleks (nasi, oat, ubi) dan protein hewani/nabati (telur, ayam, ikan, tempe). Tambahkan camilan bergizi seperti susu, pisang, dan kacang-kacangan setelah latihan serta tidur 8–9 jam per malam.',
    };
  }
  if (bmi <= 22.9) {
    return {
      value: bmi,
      label: 'Ideal / Proporsional',
      colorClass: 'text-emerald-700',
      guidance:
        'Pertahankan pola makan seimbang: karbohidrat 2–3 jam sebelum latihan sebagai sumber energi, protein untuk pemulihan otot, serta sayur dan buah kaya mikronutrien. Jaga hidrasi minimal 2–2,5 liter air putih per hari.',
    };
  }
  return {
    value: bmi,
    label: 'Perlu Pengaturan Berat',
    colorClass: 'text-red-700',
    guidance:
      'Fokus pada porsi makanan padat gizi, perbanyak serat dari sayuran dan protein tanpa lemak, serta kurangi minuman manis dan gorengan. Kombinasikan latihan kardio dan agility rutin bersama tim untuk menjaga kelincahan di lapangan.',
  };
}

export function formatIndonesianDate(isoOrDate: string): string {
  if (!isoOrDate) return '-';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getStudentInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
