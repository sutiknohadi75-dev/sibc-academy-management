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

export interface BirthDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

const ID_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  mei: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  agu: 8,
  ags: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
  des: 12,
};

/**
 * Safely parses a full birth date (YYYY-MM-DD, ISO string, DD/MM/YYYY, DD-MM-YYYY, DD-Mon-YY, or Date)
 * into calendar parts without UTC timezone-shift issues. Returns null if empty/invalid.
 */
export function parseBirthDateParts(
  birthDate: string | Date | null | undefined
): BirthDateParts | null {
  if (!birthDate) return null;

  let year = 0;
  let month = 0;
  let day = 0;

  if (birthDate instanceof Date) {
    if (Number.isNaN(birthDate.getTime())) return null;
    year = birthDate.getFullYear();
    month = birthDate.getMonth() + 1;
    day = birthDate.getDate();
  } else {
    const raw = String(birthDate).trim();
    if (!raw) return null;

    // Match YYYY-MM-DD (or ISO prefix YYYY-MM-DDT...)
    const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    // Match DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = !isoMatch ? raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/) : null;
    // Match DD-Mon-YY or DD-Mon-YYYY (e.g. 13-Aug-13, 24-May-11, 18-Dec-2014)
    const dMonYMatch =
      !isoMatch && !dmyMatch
        ? raw.match(/^(\d{1,2})[-\s/]([A-Za-z]{3,4})[-\s/](\d{2}|\d{4})$/)
        : null;

    if (isoMatch) {
      year = Number(isoMatch[1]);
      month = Number(isoMatch[2]);
      day = Number(isoMatch[3]);
    } else if (dmyMatch) {
      day = Number(dmyMatch[1]);
      month = Number(dmyMatch[2]);
      year = Number(dmyMatch[3]);
    } else if (dMonYMatch) {
      const mKey = dMonYMatch[2].toLowerCase();
      const mappedMonth = MONTH_NAME_MAP[mKey];
      if (!mappedMonth) return null;
      day = Number(dMonYMatch[1]);
      month = mappedMonth;
      const rawYear = Number(dMonYMatch[3]);
      year = dMonYMatch[3].length === 2 ? (rawYear >= 50 ? 1900 + rawYear : 2000 + rawYear) : rawYear;
    } else {
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) return null;
      year = parsed.getFullYear();
      month = parsed.getMonth() + 1;
      day = parsed.getDate();
    }
  }

  if (year < 1920 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  // Validate real calendar date (reject e.g. 2012-02-31)
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Normalizes any valid birthDate input into ISO `YYYY-MM-DD`, or returns undefined if invalid.
 */
export function normalizeBirthDateIso(
  birthDate: string | Date | null | undefined
): string | undefined {
  const parts = parseBirthDateParts(birthDate);
  if (!parts) return undefined;
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(
    2,
    '0'
  )}`;
}

/**
 * Extracts a valid 4-digit birth year from a full birthDate (YYYY-MM-DD / DD-MM-YYYY / Date)
 * or falls back to an explicit numeric/string birth year (e.g. student.tahun_kelahiran).
 */
export function resolveBirthYear(
  birthDate?: string | Date | null,
  fallbackBirthYear?: number | string | null
): number | null {
  const parts = parseBirthDateParts(birthDate);
  if (parts) return parts.year;

  if (typeof birthDate === 'string') {
    const trimmed = birthDate.trim();
    if (/^\d{4}$/.test(trimmed)) {
      const y = Number(trimmed);
      if (y >= 1920 && y <= 2100) return y;
    }
  }

  if (fallbackBirthYear !== null && fallbackBirthYear !== undefined && fallbackBirthYear !== '') {
    const y = Number(fallbackBirthYear);
    if (Number.isFinite(y) && y >= 1920 && y <= 2100) {
      return Math.floor(y);
    }
  }

  return null;
}

/**
 * Calculates dynamic age strictly by year only: (referenceYear - birthYear).
 * Ignores birth month/day to match PERBASI / SGBA basketball age-group regulations.
 * Accepts full birthDate and optional fallbackBirthYear (e.g. student.tahun_kelahiran).
 * Returns null if no valid birth year is available or if birthYear is in the future.
 */
export function calculateAgeOnDate(
  birthDate: string | Date | null | undefined,
  referenceDate: Date = new Date(),
  fallbackBirthYear?: number | string | null
): number | null {
  const birthYear = resolveBirthYear(birthDate, fallbackBirthYear);
  if (birthYear === null || Number.isNaN(referenceDate.getTime())) return null;

  const refYear = getCurrentYearWib(referenceDate);
  const age = refYear - birthYear;
  return age >= 0 ? age : null;
}

/**
 * Formats dynamic year-based age as e.g. "14 th", or returns fallback ('-' or 'Belum diatur')
 * when both birthDate and fallbackBirthYear are missing/invalid.
 */
export function formatDynamicAge(
  birthDate: string | Date | null | undefined,
  referenceDate: Date = new Date(),
  fallback = '-',
  fallbackBirthYear?: number | string | null
): string {
  const age = calculateAgeOnDate(birthDate, referenceDate, fallbackBirthYear);
  return age !== null ? `${age} th` : fallback;
}

/**
 * Formats full birth date as Indonesian calendar string (e.g. "14 Mei 2012") or fallback when empty/invalid.
 */
export function formatBirthDateDisplay(
  birthDate: string | Date | null | undefined,
  fallback = 'Belum diatur'
): string {
  const parts = parseBirthDateParts(birthDate);
  if (!parts) return fallback;
  return `${parts.day} ${ID_MONTH_SHORT[parts.month - 1]} ${parts.year}`;
}

/**
 * Maps current year-based age (tahun berjalan - tahun lahir) to standard KU category:
 * <=10: KU-10 | 11-12: KU-12 | 13-14: KU-14 | 15-16: KU-16 | 17-18: KU-18 | >18: KU-18+
 * Returns '-' when age is null (birth year empty/invalid).
 */
export function getAutoKuCategoryFromAge(age: number | null): string {
  if (age === null || !Number.isFinite(age) || age < 0) return '-';
  if (age <= 10) return 'KU-10';
  if (age <= 12) return 'KU-12';
  if (age <= 14) return 'KU-14';
  if (age <= 16) return 'KU-16';
  if (age <= 18) return 'KU-18';
  return 'KU-18+';
}

export const AUTO_KU_OPTIONS = [
  'KU-10',
  'KU-12',
  'KU-14',
  'KU-16',
  'KU-18',
] as const;

/**
 * Returns live year-based age, automatic KU label, and effective KU label
 * (honoring Admin's optional `ku_manual` override safely).
 */
export function getEffectiveKuInfo(
  student: Pick<Student, 'tanggal_lahir' | 'ku_manual' | 'kelompok'> & {
    tahun_kelahiran?: number;
  },
  referenceDate: Date = new Date()
): {
  age: number | null;
  autoKu: string;
  effectiveKu: string;
  isManualOverride: boolean;
} {
  const age = calculateAgeOnDate(
    student.tanggal_lahir,
    referenceDate,
    student.tahun_kelahiran
  );
  const autoKu = getAutoKuCategoryFromAge(age);
  const manual = student.ku_manual?.trim();
  if (manual) {
    return {
      age,
      autoKu,
      effectiveKu: manual,
      isManualOverride: true,
    };
  }
  return {
    age,
    autoKu,
    effectiveKu: autoKu,
    isManualOverride: false,
  };
}

/**
 * Checks whether a person's birth date matches today's day and month (DD-MM).
 */
export function isBirthdayToday(
  birthDate: string | Date | null | undefined,
  referenceDate: Date = new Date()
): boolean {
  const parts = parseBirthDateParts(birthDate);
  if (!parts || Number.isNaN(referenceDate.getTime())) return false;
  return (
    parts.month === referenceDate.getMonth() + 1 &&
    parts.day === referenceDate.getDate()
  );
}

/**
 * Normalizes an Indonesian phone/WhatsApp number for wa.me links (e.g. 0812... -> 62812...).
 */
export function normalizeWhatsappNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length < 9) return null;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function computeAge(
  tahunKelahiran: number,
  referenceYear: number = getCurrentYearWib()
): number {
  const year = Number(tahunKelahiran);
  if (!Number.isFinite(year) || year < 1920) return 0;
  return Math.max(0, referenceYear - year);
}

/**
 * Automatically computes Kelompok Usia (SIBA U8..U16 PA/PI) from birth year and gender
 * strictly based on (referenceYear - tahunKelahiran) in Asia/Jakarta WIB.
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

/**
 * Computes SIBA AgeGroup (U8..U16 PA/PI) strictly by birth year (referenceYear - birthYear),
 * extracting the year from birthDate or fallbackBirthYear.
 */
export function getAutoKUFromBirthDate(
  birthDate: string | Date | null | undefined,
  gender: Gender | string,
  fallbackBirthYear?: number,
  referenceDate: Date = new Date()
): AgeGroup {
  const refYear = getCurrentYearWib(referenceDate);
  const birthYear = resolveBirthYear(birthDate, fallbackBirthYear);
  return getAutoKU(birthYear ?? refYear - 12, gender, refYear);
}

/** Extract numeric max age from KU string e.g. 'SIBA U14 PA' -> 14 */
export function getGroupMaxAge(kelompok: string): number | null {
  const match = kelompok.match(/U(\d+)/i);
  return match ? Number(match[1]) : null;
}

/** True if next year's year-based age (NEXT_YEAR - birthYear) exceeds current KU upper limit */
export function isReadyForPromotion(
  student: Pick<Student, 'umur' | 'kelompok'> & {
    tahun_kelahiran?: number;
    tanggal_lahir?: string;
  }
): boolean {
  const maxAge = getGroupMaxAge(student.kelompok);
  if (maxAge === null) return false;
  const birthYear = resolveBirthYear(student.tanggal_lahir, student.tahun_kelahiran);
  if (birthYear !== null) {
    return NEXT_YEAR - birthYear > maxAge;
  }
  return student.umur + 1 > maxAge;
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

/**
 * Matches a student from barcode/QR scan or manual input supporting:
 * - Optional SGBA:/SIBC: QR prefix
 * - Exact No Induk (7-digit, 8-digit, 9-digit, or alphanumeric)
 * - Exact No Jersey (e.g. "1", "01", "0001") and unpadded numeric comparison
 */
export function matchStudentByCode(
  students: Student[],
  rawInput: string
): Student | undefined {
  const trimmed = rawInput.trim();
  if (!trimmed) return undefined;

  const cleaned = trimmed.replace(/^(?:SGBA|SIBC)\s*[:-]\s*/i, '').trim();
  if (!cleaned) return undefined;

  const upper = cleaned.toUpperCase();
  const isDigits = /^\d+$/.test(cleaned);
  const unpaddedDigits = isDigits ? cleaned.replace(/^0+/, '') || '0' : '';

  // 1. Exact No Induk match (case-insensitive)
  const exactId = students.find((s) => s.nomor_id.trim().toUpperCase() === upper);
  if (exactId) return exactId;

  // 2. Exact No Jersey match
  const exactJersey = students.find(
    (s) => s.nomor_punggung && s.nomor_punggung.trim().toUpperCase() === upper
  );
  if (exactJersey) return exactJersey;

  // 3. Numeric fallback: zero-padded 9/8/7-digit No Induk or unpadded No Jersey
  if (isDigits) {
    if (cleaned.length >= 6 && cleaned.length < 9) {
      const padded9 = cleaned.padStart(9, '0');
      const padded8 = cleaned.padStart(8, '0');
      const paddedIdMatch = students.find(
        (s) => s.nomor_id === padded9 || s.nomor_id === padded8
      );
      if (paddedIdMatch) return paddedIdMatch;
    }

    const padded4 = cleaned.padStart(4, '0');
    const jerseyMatch = students.find((s) => {
      const jp = (s.nomor_punggung || '').trim();
      if (!jp) return false;
      if (jp === padded4) return true;
      if (/^\d+$/.test(jp)) {
        return (jp.replace(/^0+/, '') || '0') === unpaddedDigits;
      }
      return false;
    });
    if (jerseyMatch) return jerseyMatch;
  }

  return undefined;
}

