import type {
  AttendanceLog,
  AuthSession,
  CoachAttendanceLog,
  CoachPayrollRecord,
  CoachProfile,
  Evaluation,
  MediaItem,
  Personnel,
  SkillParamKey,
  Student,
  StudentDocument,
  StudentPhotoMap,
  TrainingSchedule,
  TuitionPayment,
  WaAutoConfig,
} from '../types';
import {
  ALL_SKILL_PARAM_KEYS,
  normalizeEventCategory,
  PLAYER_POSITIONS,
} from '../types';
import {
  createActiveYearEvaluations,
  createPreviousYearEvaluations,
  createSeedAttendanceLogs,
  createSeedCoachAttendanceLogs,
  createSeedCoachPayroll,
  createSeedDocuments,
  createSeedEvaluations,
  createSeedPayments,
  SEED_COACH_PROFILES,
  SEED_MEDIA,
  SEED_PERSONNEL,
  SEED_SCHEDULES,
} from '../data/seedData';
import { SEED_STUDENTS } from '../data/seedStudents';
import {
  computeAge,
  CURRENT_YEAR,
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  PREV_ACADEMIC_YEAR,
} from '../utils/calculations';
import { formatFileSizeMb, LOCAL_VIDEO_MAX_BYTES } from '../utils/media';
import { getTodayWibIsoDate } from '../utils/wibTime';

const STORAGE_KEYS = {
  students: 'sibc_students_v1',
  studentPhotos: 'sibc_student_photos_v1',
  evaluations: 'sibc_evaluations_v1',
  documents: 'sibc_documents_v1',
  media: 'sibc_media_v1',
  schedules: 'sibc_schedules_v1',
  personnel: 'sibc_personnel_v1',
  payments: 'sibc_payments',
  attendanceLogs: 'sibc_attendance_logs',
  coachName: 'sibc_coach_name_v1',
  coachProfiles: 'sgba_coach_profiles_v1',
  coachAttendanceLogs: 'sgba_coach_attendance_logs_v1',
  coachPayroll: 'sgba_coach_payroll_v1',
  visibleReportParams: 'sgba_visible_report_params_v1',
  waAutoConfig: 'sgba_wa_auto_config_v1',
} as const;

const SESSION_KEYS = {
  role: 'sibc_role',
  authSession: 'sibc_auth_session_v2',
} as const;

const LEGACY_LOCAL_AUTH_KEYS = ['sibc_role', 'sibc_auth_session_v2'] as const;

export const SUPABASE_MEDIA_BUCKET = 'sibc-media';
export const SUPABASE_MEDIA_TABLE = 'media_gallery';
export const SUPABASE_TUITION_TABLE = 'tuition_payments';

export const SUPABASE_TABLES = {
  students: 'students',
  studentPhotos: 'student_photos',
  evaluations: 'evaluations',
  documents: 'student_documents',
  media: SUPABASE_MEDIA_TABLE,
  schedules: 'training_schedules',
  personnel: 'personnel',
  payments: SUPABASE_TUITION_TABLE,
  attendanceLogs: 'attendance_logs',
  coachProfiles: 'coach_profiles',
  coachAttendanceLogs: 'coach_attendance_logs',
  coachPayroll: 'coach_payroll',
  appSettings: 'app_settings',
} as const;

export type SupabaseTableName =
  (typeof SUPABASE_TABLES)[keyof typeof SUPABASE_TABLES];

const ALL_SUPABASE_TABLES: SupabaseTableName[] = Object.values(SUPABASE_TABLES);

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_DATA_PROVIDER === 'supabase' &&
    SUPABASE_URL &&
    SUPABASE_ANON_KEY
);

function getSupabaseHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    ...extra,
  };
}

async function supabaseSelect<T>(table: string, query = 'select=*'): Promise<T[] | null> {
  if (!isSupabaseConfigured) return null;
  const endpoint = `${SUPABASE_URL}/rest/v1/${table}?${query}`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: getSupabaseHeaders({ Accept: 'application/json' }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Gagal memuat tabel ${table}: ${res.status}${detail ? ` — ${detail}` : ''}`);
  }
  const rows = (await res.json()) as T[];
  return Array.isArray(rows) ? rows : [];
}

async function supabaseUpsert(
  table: string,
  rows: Record<string, unknown>[],
  onConflict?: string
): Promise<boolean> {
  if (!isSupabaseConfigured || rows.length === 0) return false;
  const conflictQuery = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
  const endpoint = `${SUPABASE_URL}/rest/v1/${table}${conflictQuery}`;
  const CHUNK_SIZE = 200;

  try {
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getSupabaseHeaders({
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        }),
        body: JSON.stringify(chunk),
      });
      if (!res.ok) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function supabaseDelete(
  table: string,
  column: string,
  value: string
): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  const endpoint = `${SUPABASE_URL}/rest/v1/${table}?${encodeURIComponent(
    column
  )}=eq.${encodeURIComponent(value)}`;
  try {
    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: getSupabaseHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

interface SupabaseMediaRow {
  id: string | number;
  judul?: string | null;
  tipe?: string | null;
  kelompok?: string | null;
  kategori_event?: string | null;
  url?: string | null;
  thumbnail_url?: string | null;
  uploader?: string | null;
  durasi?: string | null;
  tanggal_upload?: string | null;
  created_at?: string | null;
}

function mapSupabaseMediaRow(row: SupabaseMediaRow): MediaItem {
  const tipe: MediaItem['tipe'] = row.tipe === 'Video' ? 'Video' : 'Foto';
  const kategori_event = normalizeEventCategory(row.kategori_event);
  const url = row.url || '';
  const tanggalFallback = row.created_at
    ? getTodayWibIsoDate(new Date(row.created_at))
    : getTodayWibIsoDate();

  return {
    id: String(row.id),
    judul: row.judul || 'Dokumentasi SGBA',
    tipe,
    kelompok: row.kelompok || 'SIBA U14 PA',
    kategori_event,
    tanggal_upload: row.tanggal_upload || tanggalFallback,
    uploader: row.uploader || 'Admin SGBA',
    url,
    thumbnail_url: row.thumbnail_url || (tipe === 'Foto' ? url : undefined),
    durasi: row.durasi || undefined,
  };
}

function mapSupabaseStudentRow(row: Record<string, unknown>): Student {
  const tahunKelahiran = Number(row.tahun_kelahiran ?? 2012);
  const umur =
    typeof row.umur === 'number' && Number.isFinite(row.umur)
      ? row.umur
      : computeAge(tahunKelahiran, CURRENT_YEAR);

  return {
    id: String(row.id),
    nomor_id: String(row.nomor_id ?? ''),
    nomor_punggung: String(row.nomor_punggung ?? ''),
    nama: String(row.nama ?? ''),
    tahun_kelahiran: tahunKelahiran,
    umur,
    gender: row.gender === 'Putri' ? 'Putri' : 'Putra',
    kelompok: String(row.kelompok ?? ''),
    kelompok_awal: String(row.kelompok_awal ?? row.kelompok ?? ''),
    status_aktif:
      row.status_aktif === 'Draft/Placeholder' ? 'Draft/Placeholder' : 'Aktif',
    posisi: (row.posisi as Student['posisi']) || undefined,
    tinggi_cm:
      row.tinggi_cm !== null && row.tinggi_cm !== undefined
        ? Number(row.tinggi_cm)
        : undefined,
    berat_kg:
      row.berat_kg !== null && row.berat_kg !== undefined
        ? Number(row.berat_kg)
        : undefined,
    no_whatsapp: row.no_whatsapp ? String(row.no_whatsapp) : undefined,
    catatan_data: row.catatan_data ? String(row.catatan_data) : undefined,
  };
}

function mapSupabaseEvaluationRow(row: Record<string, unknown>): Evaluation {
  return {
    id: String(row.id),
    unique_key: String(row.unique_key ?? ''),
    nomor_id: String(row.nomor_id ?? ''),
    tahun_ajaran: String(row.tahun_ajaran ?? DEFAULT_ACADEMIC_YEAR),
    quarter: (row.quarter as Evaluation['quarter']) || 'Q1',
    semester: row.semester === 'GENAP' ? 'GENAP' : 'GANJIL',
    pass_technik: Number(row.pass_technik ?? 5),
    pass_power: Number(row.pass_power ?? 5),
    pass_accuracy: Number(row.pass_accuracy ?? 5),
    dribble_speed: Number(row.dribble_speed ?? 5),
    dribble_skills: Number(row.dribble_skills ?? 5),
    shoot_basic: Number(row.shoot_basic ?? 5),
    shoot_layup: Number(row.shoot_layup ?? 5),
    shoot_under_basket: Number(row.shoot_under_basket ?? 5),
    ability_agility: Number(row.ability_agility ?? 5),
    ability_speed: Number(row.ability_speed ?? 5),
    ability_jump: Number(row.ability_jump ?? 5),
    ability_acceleration: Number(row.ability_acceleration ?? 5),
    ability_power: Number(row.ability_power ?? 5),
    mentality_attitude: Number(row.mentality_attitude ?? 5),
    mentality_discipline: Number(row.mentality_discipline ?? 5),
    jumlah_hadir: Number(row.jumlah_hadir ?? 0),
    jumlah_jadwal: Number(row.jumlah_jadwal ?? 12),
    keterlambatan: Number(row.keterlambatan ?? 0),
    coach_name: String(row.coach_name ?? ''),
    catatan_coach: String(row.catatan_coach ?? ''),
    tinggi_cm: Number(row.tinggi_cm ?? 0),
    berat_kg: Number(row.berat_kg ?? 0),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapSupabaseTuitionRow(row: Record<string, unknown>): TuitionPayment {
  const metode =
    row.metode === 'QRIS' || row.metode === 'Tunai' ? row.metode : 'Transfer';
  return {
    id: String(row.id ?? row.unique_key),
    unique_key: String(row.unique_key ?? ''),
    nomor_id: String(row.nomor_id ?? ''),
    bulan: Number(row.bulan ?? 1),
    tahun: Number(row.tahun ?? CURRENT_YEAR),
    nominal: Number(row.nominal ?? 150000),
    status: 'Lunas',
    metode,
    tanggal_bayar: String(row.tanggal_bayar ?? getTodayWibIsoDate()),
    waktu_bayar_wib: row.waktu_bayar_wib ? String(row.waktu_bayar_wib) : undefined,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
    catatan: String(row.catatan ?? ''),
    updated_by: row.updated_by ? String(row.updated_by) : undefined,
  };
}

function mapSupabaseScheduleRow(row: Record<string, unknown>): TrainingSchedule {
  const rawCoaches = Array.isArray(row.coach_names)
    ? row.coach_names.map((c) => String(c))
    : [];
  return {
    id: String(row.id),
    hari: (row.hari as TrainingSchedule['hari']) || 'Senin',
    waktu_masuk: String(row.waktu_masuk ?? '16:00'),
    waktu_pulang: String(row.waktu_pulang ?? '18:00'),
    kelompok: String(row.kelompok ?? ''),
    jumlah_coach: Number(row.jumlah_coach ?? Math.max(1, rawCoaches.length)),
    lokasi: row.lokasi ? String(row.lokasi) : undefined,
    coach_names: rawCoaches,
    schedule_mode: row.schedule_mode === 'once' ? 'once' : 'weekly',
    tanggal_khusus: row.tanggal_khusus ? String(row.tanggal_khusus) : undefined,
    catatan_perubahan: row.catatan_perubahan
      ? String(row.catatan_perubahan)
      : undefined,
  };
}

function mapSupabaseCoachProfileRow(row: Record<string, unknown>): CoachProfile {
  return {
    id: String(row.id),
    nama: String(row.nama ?? ''),
    no_telepon: String(row.no_telepon ?? ''),
    fee_per_coming: Number(row.fee_per_coming ?? 60000),
    barcode_code: String(row.barcode_code ?? ''),
    photo_url: row.photo_url ? String(row.photo_url) : undefined,
  };
}

function mapSupabaseCoachPayrollRow(
  row: Record<string, unknown>
): CoachPayrollRecord {
  return {
    id: String(row.id),
    unique_key: String(row.unique_key ?? ''),
    coach_id: String(row.coach_id ?? ''),
    coach_name: String(row.coach_name ?? ''),
    bulan: Number(row.bulan ?? 1),
    tahun: Number(row.tahun ?? CURRENT_YEAR),
    jumlah_hadir: Number(row.jumlah_hadir ?? 0),
    fee_per_coming: Number(row.fee_per_coming ?? 60000),
    total_gaji: Number(row.total_gaji ?? 0),
    status: row.status === 'Lunas' ? 'Lunas' : 'Belum Dibayar',
    tanggal_bayar: row.tanggal_bayar ? String(row.tanggal_bayar) : undefined,
    referensi_transfer: row.referensi_transfer
      ? String(row.referensi_transfer)
      : undefined,
    catatan: row.catatan ? String(row.catatan) : undefined,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file media.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file media.'));
    reader.readAsDataURL(file);
  });
}

function readStorage<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      window.localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

function hydrateSchedules(stored: TrainingSchedule[]): TrainingSchedule[] {
  const seedById = new Map(SEED_SCHEDULES.map((s) => [s.id, s]));
  const legacyCoachPattern = /Coach (Hendra|Nadia|Raka|Bagus|Dimas Santoso)/i;
  return stored.map((s) => {
    const match = seedById.get(s.id);
    const hasLegacyNames =
      !s.coach_names ||
      s.coach_names.length === 0 ||
      s.coach_names.some((n) => legacyCoachPattern.test(n));
    return {
      ...s,
      schedule_mode: s.schedule_mode || 'weekly',
      coach_names: hasLegacyNames
        ? match?.coach_names || ['Sumiati']
        : s.coach_names,
    };
  });
}

function hydrateStudentsData(
  stored: Student[],
  evaluations: Evaluation[]
): Student[] {
  const latestEvalByStudent = new Map<string, Evaluation>();
  evaluations.forEach((ev) => {
    const prev = latestEvalByStudent.get(ev.nomor_id);
    if (!prev || ev.updated_at > prev.updated_at) {
      latestEvalByStudent.set(ev.nomor_id, ev);
    }
  });

  return stored.map((s, idx) => {
    const latestEv = latestEvalByStudent.get(s.nomor_id);
    const umur =
      typeof s.tahun_kelahiran === 'number' && s.tahun_kelahiran > 1990
        ? computeAge(s.tahun_kelahiran, CURRENT_YEAR)
        : s.umur;
    const tinggi_cm =
      s.tinggi_cm !== undefined
        ? s.tinggi_cm
        : latestEv?.tinggi_cm && latestEv.tinggi_cm > 0
          ? latestEv.tinggi_cm
          : undefined;
    const berat_kg =
      s.berat_kg !== undefined
        ? s.berat_kg
        : latestEv?.berat_kg && latestEv.berat_kg > 0
          ? latestEv.berat_kg
          : undefined;
    const posisi = s.posisi || PLAYER_POSITIONS[idx % PLAYER_POSITIONS.length];
    return {
      ...s,
      umur,
      posisi,
      tinggi_cm,
      berat_kg,
    };
  });
}

function hydratePersonnel(stored: Personnel[]): Personnel[] {
  const existingCodes = new Set(stored.map((p) => p.barcode_code.toUpperCase()));
  const missing = SEED_PERSONNEL.filter(
    (p) => !existingCodes.has(p.barcode_code.toUpperCase())
  );
  if (missing.length === 0) return stored;
  const merged = [...stored, ...missing];
  writeStorage(STORAGE_KEYS.personnel, merged);
  return merged;
}

function hydrateEvaluations(stored: Evaluation[]): Evaluation[] {
  const existingKeys = new Set(stored.map((e) => e.unique_key));
  const additions: Evaluation[] = [];

  const hasPrevYear = stored.some(
    (e) => e.tahun_ajaran === PREV_ACADEMIC_YEAR && e.quarter === DEFAULT_QUARTER
  );
  if (!hasPrevYear) {
    createPreviousYearEvaluations().forEach((ev) => {
      if (!existingKeys.has(ev.unique_key)) {
        existingKeys.add(ev.unique_key);
        additions.push(ev);
      }
    });
  }

  const hasCurrentActiveQuarter = stored.some(
    (e) => e.tahun_ajaran === DEFAULT_ACADEMIC_YEAR && e.quarter === DEFAULT_QUARTER
  );
  if (!hasCurrentActiveQuarter) {
    createActiveYearEvaluations().forEach((ev) => {
      if (!existingKeys.has(ev.unique_key)) {
        existingKeys.add(ev.unique_key);
        additions.push(ev);
      }
    });
  }

  if (additions.length === 0) return stored;
  const merged = [...additions, ...stored];
  writeStorage(STORAGE_KEYS.evaluations, merged);
  return merged;
}

function hydratePayments(stored: TuitionPayment[]): TuitionPayment[] {
  const hasCurrentYear = stored.some((p) => p.tahun === CURRENT_YEAR);
  if (hasCurrentYear) return stored;
  const existingKeys = new Set(stored.map((p) => p.unique_key));
  const currentYearPayments = createSeedPayments(CURRENT_YEAR).filter(
    (p) => !existingKeys.has(p.unique_key)
  );
  if (currentYearPayments.length === 0) return stored;
  const merged = [...currentYearPayments, ...stored];
  writeStorage(STORAGE_KEYS.payments, merged);
  return merged;
}

function hydrateEventMedia(stored: MediaItem[]): MediaItem[] {
  const normalized = stored.map((m) => ({
    ...m,
    kategori_event: normalizeEventCategory(m.kategori_event),
  }));
  const hasChampion = normalized.some((m) => m.kategori_event === 'Champion');
  if (hasChampion) return normalized;
  const existingIds = new Set(normalized.map((m) => m.id));
  const missingChampion = SEED_MEDIA.filter(
    (m) => m.kategori_event === 'Champion' && !existingIds.has(m.id)
  );
  if (missingChampion.length === 0) return normalized;
  const merged = [...missingChampion, ...normalized];
  writeStorage(STORAGE_KEYS.media, merged);
  return merged;
}

export const DEFAULT_WA_AUTO_CONFIG: WaAutoConfig = {
  enabled: true,
  dueDay: 10,
  delayDays: 5,
  lastSentMap: {},
};

export interface RemoteSyncHandlers {
  onStudents?: (items: Student[]) => void;
  onStudentPhotos?: (map: StudentPhotoMap) => void;
  onEvaluations?: (items: Evaluation[]) => void;
  onDocuments?: (items: StudentDocument[]) => void;
  onMedia?: (items: MediaItem[]) => void;
  onSchedules?: (items: TrainingSchedule[]) => void;
  onPersonnel?: (items: Personnel[]) => void;
  onPayments?: (items: TuitionPayment[]) => void;
  onAttendanceLogs?: (items: AttendanceLog[]) => void;
  onCoachProfiles?: (items: CoachProfile[]) => void;
  onCoachAttendanceLogs?: (items: CoachAttendanceLog[]) => void;
  onCoachPayroll?: (items: CoachPayrollRecord[]) => void;
  onAppSettings?: (settings: {
    visibleReportParams?: SkillParamKey[];
    waAutoConfig?: WaAutoConfig;
  }) => void;
}

export interface RemoteSnapshot {
  students?: Student[];
  studentPhotos?: StudentPhotoMap;
  evaluations?: Evaluation[];
  documents?: StudentDocument[];
  media?: MediaItem[];
  schedules?: TrainingSchedule[];
  personnel?: Personnel[];
  payments?: TuitionPayment[];
  attendanceLogs?: AttendanceLog[];
  coachProfiles?: CoachProfile[];
  coachAttendanceLogs?: CoachAttendanceLog[];
  coachPayroll?: CoachPayrollRecord[];
  visibleReportParams?: SkillParamKey[];
  waAutoConfig?: WaAutoConfig;
  initialSyncCompleted?: boolean;
}

export interface LocalAcademyDataset {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  evaluations: Evaluation[];
  documents: StudentDocument[];
  media: MediaItem[];
  schedules: TrainingSchedule[];
  personnel: Personnel[];
  payments: TuitionPayment[];
  attendanceLogs: AttendanceLog[];
  coachProfiles: CoachProfile[];
  coachAttendanceLogs: CoachAttendanceLog[];
  coachPayroll: CoachPayrollRecord[];
  visibleReportParams: SkillParamKey[];
  waAutoConfig: WaAutoConfig;
}

export const academyService = {
  loadAll() {
    const rawStudents = readStorage<Student[]>(
      STORAGE_KEYS.students,
      () => SEED_STUDENTS
    );
    const rawSchedules = readStorage<TrainingSchedule[]>(
      STORAGE_KEYS.schedules,
      () => SEED_SCHEDULES
    );
    const rawEvaluations = readStorage<Evaluation[]>(
      STORAGE_KEYS.evaluations,
      createSeedEvaluations
    );
    const hydratedEvaluations = hydrateEvaluations(rawEvaluations);
    const rawPayments = readStorage<TuitionPayment[]>(
      STORAGE_KEYS.payments,
      createSeedPayments
    );
    const rawMedia = readStorage<MediaItem[]>(STORAGE_KEYS.media, () => SEED_MEDIA);
    const rawPersonnel = readStorage<Personnel[]>(
      STORAGE_KEYS.personnel,
      () => SEED_PERSONNEL
    );

    return {
      students: hydrateStudentsData(rawStudents, hydratedEvaluations),
      studentPhotos: readStorage<StudentPhotoMap>(
        STORAGE_KEYS.studentPhotos,
        () => ({})
      ),
      evaluations: hydratedEvaluations,
      documents: readStorage<StudentDocument[]>(
        STORAGE_KEYS.documents,
        createSeedDocuments
      ),
      media: hydrateEventMedia(rawMedia),
      schedules: hydrateSchedules(rawSchedules),
      personnel: hydratePersonnel(rawPersonnel),
      payments: hydratePayments(rawPayments),
      attendanceLogs: readStorage<AttendanceLog[]>(
        STORAGE_KEYS.attendanceLogs,
        createSeedAttendanceLogs
      ),
      coachProfiles: readStorage<CoachProfile[]>(
        STORAGE_KEYS.coachProfiles,
        () => SEED_COACH_PROFILES
      ),
      coachAttendanceLogs: readStorage<CoachAttendanceLog[]>(
        STORAGE_KEYS.coachAttendanceLogs,
        () => createSeedCoachAttendanceLogs(CURRENT_YEAR)
      ),
      coachPayroll: readStorage<CoachPayrollRecord[]>(
        STORAGE_KEYS.coachPayroll,
        () => createSeedCoachPayroll(CURRENT_YEAR)
      ),
      visibleReportParams: readStorage<SkillParamKey[]>(
        STORAGE_KEYS.visibleReportParams,
        () => [...ALL_SKILL_PARAM_KEYS]
      ),
      waAutoConfig: readStorage<WaAutoConfig>(
        STORAGE_KEYS.waAutoConfig,
        () => DEFAULT_WA_AUTO_CONFIG
      ),
    };
  },

  saveStudents(students: Student[]) {
    writeStorage(STORAGE_KEYS.students, students);
  },

  saveStudentPhotos(photos: StudentPhotoMap) {
    writeStorage(STORAGE_KEYS.studentPhotos, photos);
  },

  saveEvaluations(evaluations: Evaluation[]) {
    writeStorage(STORAGE_KEYS.evaluations, evaluations);
  },

  saveDocuments(documents: StudentDocument[]) {
    writeStorage(STORAGE_KEYS.documents, documents);
  },

  saveMedia(media: MediaItem[]) {
    writeStorage(STORAGE_KEYS.media, media);
  },

  saveSchedules(schedules: TrainingSchedule[]) {
    writeStorage(STORAGE_KEYS.schedules, schedules);
  },

  savePersonnel(personnel: Personnel[]) {
    writeStorage(STORAGE_KEYS.personnel, personnel);
  },

  savePayments(payments: TuitionPayment[]) {
    writeStorage(STORAGE_KEYS.payments, payments);
  },

  saveAttendanceLogs(logs: AttendanceLog[]) {
    writeStorage(STORAGE_KEYS.attendanceLogs, logs);
  },

  saveCoachProfiles(coaches: CoachProfile[]) {
    writeStorage(STORAGE_KEYS.coachProfiles, coaches);
  },

  saveCoachAttendanceLogs(logs: CoachAttendanceLog[]) {
    writeStorage(STORAGE_KEYS.coachAttendanceLogs, logs);
  },

  saveCoachPayroll(records: CoachPayrollRecord[]) {
    writeStorage(STORAGE_KEYS.coachPayroll, records);
  },

  saveVisibleReportParams(params: SkillParamKey[]) {
    writeStorage(STORAGE_KEYS.visibleReportParams, params);
  },

  saveWaAutoConfig(config: WaAutoConfig) {
    writeStorage(STORAGE_KEYS.waAutoConfig, config);
  },

  getCoachName(): string {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.coachName) || 'Sumiati';
    } catch {
      return 'Sumiati';
    }
  },

  setCoachName(name: string) {
    try {
      window.localStorage.setItem(STORAGE_KEYS.coachName, name);
    } catch {
      // ignore
    }
  },

  getAuthSession(): AuthSession {
    try {
      LEGACY_LOCAL_AUTH_KEYS.forEach((k) => {
        try {
          window.localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });

      const storedRole = window.sessionStorage.getItem(SESSION_KEYS.role);
      if (storedRole !== 'Admin' && storedRole !== 'Coach') {
        return { role: 'Umum', personnel: null };
      }

      const rawSession = window.sessionStorage.getItem(SESSION_KEYS.authSession);
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as AuthSession;
        if (parsed.role === storedRole && parsed.personnel) {
          return parsed;
        }
      }

      return { role: storedRole, personnel: null };
    } catch {
      return { role: 'Umum', personnel: null };
    }
  },

  setAuthSession(session: AuthSession) {
    try {
      LEGACY_LOCAL_AUTH_KEYS.forEach((k) => {
        try {
          window.localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });

      if (session.role === 'Admin' || session.role === 'Coach') {
        window.sessionStorage.setItem(SESSION_KEYS.role, session.role);
        window.sessionStorage.setItem(
          SESSION_KEYS.authSession,
          JSON.stringify(session)
        );
      } else {
        window.sessionStorage.removeItem(SESSION_KEYS.role);
        window.sessionStorage.removeItem(SESSION_KEYS.authSession);
      }
    } catch {
      // ignore
    }
  },

  clearAuthSession() {
    try {
      LEGACY_LOCAL_AUTH_KEYS.forEach((k) => window.localStorage.removeItem(k));
      window.sessionStorage.removeItem(SESSION_KEYS.role);
      window.sessionStorage.removeItem(SESSION_KEYS.authSession);
    } catch {
      // ignore
    }
  },

  // =========================================================================
  // SUPABASE FETCHERS (ALL 13 TABLES)
  // =========================================================================

  async fetchStudents(): Promise<Student[] | null> {
    const rows = await supabaseSelect<Record<string, unknown>>(
      SUPABASE_TABLES.students,
      'select=*&order=nomor_id.asc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseStudentRow);
    if (mapped.length > 0) writeStorage(STORAGE_KEYS.students, mapped);
    return mapped;
  },

  async fetchStudentPhotos(): Promise<StudentPhotoMap | null> {
    const rows = await supabaseSelect<{ nomor_id: string; photo_url: string }>(
      SUPABASE_TABLES.studentPhotos,
      'select=nomor_id,photo_url'
    );
    if (!rows) return null;
    const map: StudentPhotoMap = {};
    rows.forEach((r) => {
      if (r.nomor_id && r.photo_url) {
        map[String(r.nomor_id)] = String(r.photo_url);
      }
    });
    writeStorage(STORAGE_KEYS.studentPhotos, map);
    return map;
  },

  async fetchEvaluations(): Promise<Evaluation[] | null> {
    const rows = await supabaseSelect<Record<string, unknown>>(
      SUPABASE_TABLES.evaluations,
      'select=*&order=updated_at.desc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseEvaluationRow);
    if (mapped.length > 0) writeStorage(STORAGE_KEYS.evaluations, mapped);
    return mapped;
  },

  async fetchDocuments(): Promise<StudentDocument[] | null> {
    const rows = await supabaseSelect<StudentDocument>(
      SUPABASE_TABLES.documents,
      'select=*&order=created_at.desc'
    );
    if (!rows) return null;
    writeStorage(STORAGE_KEYS.documents, rows);
    return rows;
  },

  async fetchMediaGallery(): Promise<MediaItem[] | null> {
    const rows = await supabaseSelect<SupabaseMediaRow>(
      SUPABASE_MEDIA_TABLE,
      'select=*&order=created_at.desc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseMediaRow);
    writeStorage(STORAGE_KEYS.media, mapped);
    return mapped;
  },

  async fetchSchedules(): Promise<TrainingSchedule[] | null> {
    const rows = await supabaseSelect<Record<string, unknown>>(
      SUPABASE_TABLES.schedules,
      'select=*&order=created_at.asc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseScheduleRow);
    if (mapped.length > 0) writeStorage(STORAGE_KEYS.schedules, mapped);
    return mapped;
  },

  async fetchPersonnel(): Promise<Personnel[] | null> {
    const rows = await supabaseSelect<Personnel>(
      SUPABASE_TABLES.personnel,
      'select=*&order=created_at.desc'
    );
    if (!rows) return null;
    if (rows.length > 0) writeStorage(STORAGE_KEYS.personnel, rows);
    return rows;
  },

  async fetchTuitionPayments(): Promise<TuitionPayment[] | null> {
    const rows = await supabaseSelect<Record<string, unknown>>(
      SUPABASE_TUITION_TABLE,
      'select=*&order=updated_at.desc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseTuitionRow);
    if (mapped.length > 0) writeStorage(STORAGE_KEYS.payments, mapped);
    return mapped;
  },

  async fetchAttendanceLogs(): Promise<AttendanceLog[] | null> {
    const rows = await supabaseSelect<AttendanceLog>(
      SUPABASE_TABLES.attendanceLogs,
      'select=*&order=created_at.desc'
    );
    if (!rows) return null;
    writeStorage(STORAGE_KEYS.attendanceLogs, rows);
    return rows;
  },

  async fetchCoachProfiles(): Promise<CoachProfile[] | null> {
    const rows = await supabaseSelect<Record<string, unknown>>(
      SUPABASE_TABLES.coachProfiles,
      'select=*&order=nama.asc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseCoachProfileRow);
    if (mapped.length > 0) writeStorage(STORAGE_KEYS.coachProfiles, mapped);
    return mapped;
  },

  async fetchCoachAttendanceLogs(): Promise<CoachAttendanceLog[] | null> {
    const rows = await supabaseSelect<CoachAttendanceLog>(
      SUPABASE_TABLES.coachAttendanceLogs,
      'select=*&order=created_at.desc'
    );
    if (!rows) return null;
    writeStorage(STORAGE_KEYS.coachAttendanceLogs, rows);
    return rows;
  },

  async fetchCoachPayroll(): Promise<CoachPayrollRecord[] | null> {
    const rows = await supabaseSelect<Record<string, unknown>>(
      SUPABASE_TABLES.coachPayroll,
      'select=*&order=updated_at.desc'
    );
    if (!rows) return null;
    const mapped = rows.map(mapSupabaseCoachPayrollRow);
    writeStorage(STORAGE_KEYS.coachPayroll, mapped);
    return mapped;
  },

  async fetchAppSettings(): Promise<{
    visibleReportParams?: SkillParamKey[];
    waAutoConfig?: WaAutoConfig;
    initialSyncCompleted?: boolean;
  } | null> {
    const rows = await supabaseSelect<{ key: string; value: unknown }>(
      SUPABASE_TABLES.appSettings,
      'select=key,value'
    );
    if (!rows) return null;
    const result: {
      visibleReportParams?: SkillParamKey[];
      waAutoConfig?: WaAutoConfig;
      initialSyncCompleted?: boolean;
    } = {};
    rows.forEach((row) => {
      if (row.key === 'visible_report_params' && Array.isArray(row.value)) {
        result.visibleReportParams = row.value as SkillParamKey[];
        writeStorage(STORAGE_KEYS.visibleReportParams, result.visibleReportParams);
      } else if (
        row.key === 'wa_auto_config' &&
        row.value &&
        typeof row.value === 'object'
      ) {
        result.waAutoConfig = {
          ...DEFAULT_WA_AUTO_CONFIG,
          ...(row.value as Partial<WaAutoConfig>),
        };
        writeStorage(STORAGE_KEYS.waAutoConfig, result.waAutoConfig);
      } else if (row.key === 'initial_sync_completed') {
        result.initialSyncCompleted = true;
      }
    });
    return result;
  },

  async fetchAllRemote(): Promise<RemoteSnapshot | null> {
    if (!isSupabaseConfigured) return null;

    const [
      studentsRes,
      photosRes,
      evalsRes,
      docsRes,
      mediaRes,
      schedulesRes,
      personnelRes,
      paymentsRes,
      attendanceRes,
      coachesRes,
      coachAttendanceRes,
      coachPayrollRes,
      settingsRes,
    ] = await Promise.allSettled([
      this.fetchStudents(),
      this.fetchStudentPhotos(),
      this.fetchEvaluations(),
      this.fetchDocuments(),
      this.fetchMediaGallery(),
      this.fetchSchedules(),
      this.fetchPersonnel(),
      this.fetchTuitionPayments(),
      this.fetchAttendanceLogs(),
      this.fetchCoachProfiles(),
      this.fetchCoachAttendanceLogs(),
      this.fetchCoachPayroll(),
      this.fetchAppSettings(),
    ]);

    const snapshot: RemoteSnapshot = {};
    if (studentsRes.status === 'fulfilled' && studentsRes.value) {
      snapshot.students = studentsRes.value;
    }
    if (photosRes.status === 'fulfilled' && photosRes.value) {
      snapshot.studentPhotos = photosRes.value;
    }
    if (evalsRes.status === 'fulfilled' && evalsRes.value) {
      snapshot.evaluations = evalsRes.value;
    }
    if (docsRes.status === 'fulfilled' && docsRes.value) {
      snapshot.documents = docsRes.value;
    }
    if (mediaRes.status === 'fulfilled' && mediaRes.value) {
      snapshot.media = mediaRes.value;
    }
    if (schedulesRes.status === 'fulfilled' && schedulesRes.value) {
      snapshot.schedules = schedulesRes.value;
    }
    if (personnelRes.status === 'fulfilled' && personnelRes.value) {
      snapshot.personnel = personnelRes.value;
    }
    if (paymentsRes.status === 'fulfilled' && paymentsRes.value) {
      snapshot.payments = paymentsRes.value;
    }
    if (attendanceRes.status === 'fulfilled' && attendanceRes.value) {
      snapshot.attendanceLogs = attendanceRes.value;
    }
    if (coachesRes.status === 'fulfilled' && coachesRes.value) {
      snapshot.coachProfiles = coachesRes.value;
    }
    if (coachAttendanceRes.status === 'fulfilled' && coachAttendanceRes.value) {
      snapshot.coachAttendanceLogs = coachAttendanceRes.value;
    }
    if (coachPayrollRes.status === 'fulfilled' && coachPayrollRes.value) {
      snapshot.coachPayroll = coachPayrollRes.value;
    }
    if (settingsRes.status === 'fulfilled' && settingsRes.value) {
      if (settingsRes.value.visibleReportParams) {
        snapshot.visibleReportParams = settingsRes.value.visibleReportParams;
      }
      if (settingsRes.value.waAutoConfig) {
        snapshot.waAutoConfig = settingsRes.value.waAutoConfig;
      }
      if (settingsRes.value.initialSyncCompleted) {
        snapshot.initialSyncCompleted = true;
      }
    }

    return snapshot;
  },

  /**
   * Automatically uploads all existing website data into Supabase for any empty tables
   * on first connection (idempotent upserts), then records `initial_sync_completed` in
   * `app_settings` so subsequent edits and deletions remain authoritative in Supabase.
   */
  async syncExistingDataToSupabase(
    localData: LocalAcademyDataset,
    remoteSnapshot: RemoteSnapshot
  ): Promise<{ uploadedTables: string[] }> {
    if (!isSupabaseConfigured || remoteSnapshot.initialSyncCompleted) {
      return { uploadedTables: [] };
    }

    const uploadedTables: string[] = [];
    const tasks: Array<Promise<void>> = [];

    if (
      remoteSnapshot.students !== undefined &&
      remoteSnapshot.students.length === 0 &&
      localData.students.length > 0
    ) {
      tasks.push(
        this.upsertStudents(localData.students).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.students);
        })
      );
    }

    const photoEntries = Object.entries(localData.studentPhotos);
    if (
      remoteSnapshot.studentPhotos !== undefined &&
      Object.keys(remoteSnapshot.studentPhotos).length === 0 &&
      photoEntries.length > 0
    ) {
      tasks.push(
        this.upsertStudentPhotosBulk(localData.studentPhotos).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.studentPhotos);
        })
      );
    }

    if (
      remoteSnapshot.evaluations !== undefined &&
      remoteSnapshot.evaluations.length === 0 &&
      localData.evaluations.length > 0
    ) {
      tasks.push(
        this.upsertEvaluations(localData.evaluations).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.evaluations);
        })
      );
    }

    if (
      remoteSnapshot.documents !== undefined &&
      remoteSnapshot.documents.length === 0 &&
      localData.documents.length > 0
    ) {
      tasks.push(
        this.upsertDocuments(localData.documents).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.documents);
        })
      );
    }

    if (
      remoteSnapshot.media !== undefined &&
      remoteSnapshot.media.length === 0 &&
      localData.media.length > 0
    ) {
      tasks.push(
        this.upsertMediaItems(localData.media).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.media);
        })
      );
    }

    if (
      remoteSnapshot.schedules !== undefined &&
      remoteSnapshot.schedules.length === 0 &&
      localData.schedules.length > 0
    ) {
      tasks.push(
        this.upsertSchedules(localData.schedules).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.schedules);
        })
      );
    }

    if (
      remoteSnapshot.personnel !== undefined &&
      remoteSnapshot.personnel.length === 0 &&
      localData.personnel.length > 0
    ) {
      tasks.push(
        this.upsertPersonnelBulk(localData.personnel).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.personnel);
        })
      );
    }

    if (
      remoteSnapshot.payments !== undefined &&
      remoteSnapshot.payments.length === 0 &&
      localData.payments.length > 0
    ) {
      tasks.push(
        this.upsertTuitionPayments(localData.payments).then((res) => {
          if (res.syncedToSupabase) uploadedTables.push(SUPABASE_TABLES.payments);
        })
      );
    }

    if (
      remoteSnapshot.attendanceLogs !== undefined &&
      remoteSnapshot.attendanceLogs.length === 0 &&
      localData.attendanceLogs.length > 0
    ) {
      tasks.push(
        this.upsertAttendanceLogs(localData.attendanceLogs).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.attendanceLogs);
        })
      );
    }

    if (
      remoteSnapshot.coachProfiles !== undefined &&
      remoteSnapshot.coachProfiles.length === 0 &&
      localData.coachProfiles.length > 0
    ) {
      tasks.push(
        this.upsertCoachProfiles(localData.coachProfiles).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.coachProfiles);
        })
      );
    }

    if (
      remoteSnapshot.coachAttendanceLogs !== undefined &&
      remoteSnapshot.coachAttendanceLogs.length === 0 &&
      localData.coachAttendanceLogs.length > 0
    ) {
      tasks.push(
        this.upsertCoachAttendanceLogs(localData.coachAttendanceLogs).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.coachAttendanceLogs);
        })
      );
    }

    if (
      remoteSnapshot.coachPayroll !== undefined &&
      remoteSnapshot.coachPayroll.length === 0 &&
      localData.coachPayroll.length > 0
    ) {
      tasks.push(
        this.upsertCoachPayrollRecords(localData.coachPayroll).then((ok) => {
          if (ok) uploadedTables.push(SUPABASE_TABLES.coachPayroll);
        })
      );
    }

    if (!remoteSnapshot.visibleReportParams) {
      tasks.push(
        this.upsertAppSetting(
          'visible_report_params',
          localData.visibleReportParams
        ).then((ok) => {
          if (ok && !uploadedTables.includes(SUPABASE_TABLES.appSettings)) {
            uploadedTables.push(SUPABASE_TABLES.appSettings);
          }
        })
      );
    }

    if (!remoteSnapshot.waAutoConfig) {
      tasks.push(
        this.upsertAppSetting('wa_auto_config', localData.waAutoConfig).then(
          (ok) => {
            if (ok && !uploadedTables.includes(SUPABASE_TABLES.appSettings)) {
              uploadedTables.push(SUPABASE_TABLES.appSettings);
            }
          }
        )
      );
    }

    await Promise.allSettled(tasks);

    // Mark initial seed completed only if at least one table was reachable
    const hasReachableTable =
      remoteSnapshot.students !== undefined ||
      remoteSnapshot.media !== undefined ||
      remoteSnapshot.payments !== undefined;
    if (hasReachableTable) {
      await this.upsertAppSetting('initial_sync_completed', {
        synced_at: new Date().toISOString(),
        tables_seeded: uploadedTables,
      });
    }

    return { uploadedTables };
  },

  // =========================================================================
  // SUPABASE MUTATIONS (UPSERT / DELETE FOR ALL 13 TABLES)
  // =========================================================================

  async upsertStudents(students: Student[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.students,
      students.map((s) => ({
        id: s.id,
        nomor_id: s.nomor_id,
        nomor_punggung: s.nomor_punggung,
        nama: s.nama,
        tahun_kelahiran: s.tahun_kelahiran,
        umur: s.umur,
        gender: s.gender,
        kelompok: s.kelompok,
        kelompok_awal: s.kelompok_awal,
        status_aktif: s.status_aktif,
        posisi: s.posisi ?? null,
        tinggi_cm: s.tinggi_cm ?? null,
        berat_kg: s.berat_kg ?? null,
        no_whatsapp: s.no_whatsapp ?? null,
        catatan_data: s.catatan_data ?? null,
      })),
      'id'
    );
  },

  async deleteStudentRecord(id: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.students, 'id', id);
  },

  async upsertStudentPhoto(nomorId: string, photoUrl: string): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.studentPhotos,
      [{ nomor_id: nomorId, photo_url: photoUrl }],
      'nomor_id'
    );
  },

  async upsertStudentPhotosBulk(photos: StudentPhotoMap): Promise<boolean> {
    const rows = Object.entries(photos)
      .filter(([, url]) => Boolean(url))
      .map(([nomor_id, photo_url]) => ({ nomor_id, photo_url }));
    return supabaseUpsert(SUPABASE_TABLES.studentPhotos, rows, 'nomor_id');
  },

  async deleteStudentPhoto(nomorId: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.studentPhotos, 'nomor_id', nomorId);
  },

  async upsertEvaluations(evaluations: Evaluation[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.evaluations,
      evaluations.map((e) => ({
        id: e.id,
        unique_key: e.unique_key,
        nomor_id: e.nomor_id,
        tahun_ajaran: e.tahun_ajaran,
        quarter: e.quarter,
        semester: e.semester,
        pass_technik: e.pass_technik,
        pass_power: e.pass_power,
        pass_accuracy: e.pass_accuracy,
        dribble_speed: e.dribble_speed,
        dribble_skills: e.dribble_skills,
        shoot_basic: e.shoot_basic,
        shoot_layup: e.shoot_layup,
        shoot_under_basket: e.shoot_under_basket,
        ability_agility: e.ability_agility,
        ability_speed: e.ability_speed,
        ability_jump: e.ability_jump,
        ability_acceleration: e.ability_acceleration,
        ability_power: e.ability_power,
        mentality_attitude: e.mentality_attitude,
        mentality_discipline: e.mentality_discipline,
        jumlah_hadir: e.jumlah_hadir,
        jumlah_jadwal: e.jumlah_jadwal,
        keterlambatan: e.keterlambatan,
        coach_name: e.coach_name,
        catatan_coach: e.catatan_coach,
        tinggi_cm: e.tinggi_cm,
        berat_kg: e.berat_kg,
        updated_at: e.updated_at || new Date().toISOString(),
      })),
      'unique_key'
    );
  },

  async upsertDocuments(docs: StudentDocument[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.documents,
      docs.map((doc) => ({
        id: doc.id,
        nomor_id: doc.nomor_id,
        jenis_dokumen: doc.jenis_dokumen,
        judul_dokumen: doc.judul_dokumen,
        tahun_ajaran: doc.tahun_ajaran,
        tanggal_upload: doc.tanggal_upload,
        file_url: doc.file_url,
        keterangan: doc.keterangan,
      })),
      'id'
    );
  },

  async upsertDocument(doc: StudentDocument): Promise<boolean> {
    return this.upsertDocuments([doc]);
  },

  async deleteDocumentRecord(id: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.documents, 'id', id);
  },

  async upsertMediaItems(items: MediaItem[]): Promise<boolean> {
    const withId = await supabaseUpsert(
      SUPABASE_MEDIA_TABLE,
      items.map((item) => ({
        id: item.id,
        judul: item.judul,
        tipe: item.tipe,
        kelompok: item.kelompok,
        kategori_event: item.kategori_event,
        tanggal_upload: item.tanggal_upload,
        uploader: item.uploader,
        url: item.url,
        thumbnail_url: item.thumbnail_url ?? null,
        durasi: item.durasi ?? null,
      })),
      'id'
    );
    if (withId) return true;
    // Fallback if existing media_gallery table uses UUID/BIGSERIAL id column
    return supabaseUpsert(
      SUPABASE_MEDIA_TABLE,
      items.map((item) => ({
        judul: item.judul,
        tipe: item.tipe,
        kelompok: item.kelompok,
        kategori_event: item.kategori_event,
        tanggal_upload: item.tanggal_upload,
        uploader: item.uploader,
        url: item.url,
        thumbnail_url: item.thumbnail_url ?? null,
        durasi: item.durasi ?? null,
      }))
    );
  },

  async upsertSchedules(schedules: TrainingSchedule[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.schedules,
      schedules.map((schedule) => ({
        id: schedule.id,
        hari: schedule.hari,
        waktu_masuk: schedule.waktu_masuk,
        waktu_pulang: schedule.waktu_pulang,
        kelompok: schedule.kelompok,
        jumlah_coach: schedule.jumlah_coach,
        lokasi: schedule.lokasi ?? null,
        coach_names: schedule.coach_names ?? [],
        schedule_mode: schedule.schedule_mode ?? 'weekly',
        tanggal_khusus: schedule.tanggal_khusus ?? null,
        catatan_perubahan: schedule.catatan_perubahan ?? null,
      })),
      'id'
    );
  },

  async upsertSchedule(schedule: TrainingSchedule): Promise<boolean> {
    return this.upsertSchedules([schedule]);
  },

  async deleteScheduleRecord(id: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.schedules, 'id', id);
  },

  async upsertPersonnelBulk(list: Personnel[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.personnel,
      list.map((person) => ({
        id: person.id,
        nama: person.nama,
        role: person.role,
        barcode_code: person.barcode_code,
        created_at: person.created_at || new Date().toISOString(),
      })),
      'id'
    );
  },

  async upsertPersonnel(person: Personnel): Promise<boolean> {
    return this.upsertPersonnelBulk([person]);
  },

  async deletePersonnelRecord(id: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.personnel, 'id', id);
  },

  async upsertTuitionPayments(
    records: TuitionPayment[]
  ): Promise<{ syncedToSupabase: boolean }> {
    if (!isSupabaseConfigured || records.length === 0) {
      return { syncedToSupabase: false };
    }

    const syncedToSupabase = await supabaseUpsert(
      SUPABASE_TUITION_TABLE,
      records.map((r) => ({
        id: r.id,
        unique_key: r.unique_key,
        nomor_id: r.nomor_id,
        bulan: r.bulan,
        tahun: r.tahun,
        nominal: r.nominal,
        status: r.status,
        metode: r.metode,
        tanggal_bayar: r.tanggal_bayar,
        waktu_bayar_wib: r.waktu_bayar_wib ?? null,
        catatan: r.catatan,
        updated_by: r.updated_by ?? null,
      })),
      'unique_key'
    );

    return { syncedToSupabase };
  },

  async deleteTuitionPayment(uniqueKey: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TUITION_TABLE, 'unique_key', uniqueKey);
  },

  async upsertAttendanceLogs(logs: AttendanceLog[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.attendanceLogs,
      logs.map((log) => ({
        id: log.id,
        tanggal: log.tanggal,
        waktu_wib: log.waktu_wib,
        nomor_id: log.nomor_id,
        nama_siswa: log.nama_siswa,
        kelompok: log.kelompok,
        status: log.status,
        pencatat: log.pencatat,
        alasan_izin: log.alasan_izin ?? null,
        catatan_izin: log.catatan_izin ?? null,
        created_at: log.created_at || new Date().toISOString(),
      })),
      'id'
    );
  },

  async upsertAttendanceLog(log: AttendanceLog): Promise<boolean> {
    return this.upsertAttendanceLogs([log]);
  },

  async deleteAttendanceLogRecord(id: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.attendanceLogs, 'id', id);
  },

  async upsertCoachProfiles(coaches: CoachProfile[]): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.coachProfiles,
      coaches.map((c) => ({
        id: c.id,
        nama: c.nama,
        no_telepon: c.no_telepon,
        fee_per_coming: c.fee_per_coming,
        barcode_code: c.barcode_code,
        photo_url: c.photo_url ?? null,
      })),
      'id'
    );
  },

  async upsertCoachAttendanceLogs(
    logs: CoachAttendanceLog[]
  ): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.coachAttendanceLogs,
      logs.map((log) => ({
        id: log.id,
        coach_id: log.coach_id,
        coach_name: log.coach_name,
        tanggal: log.tanggal,
        waktu_wib: log.waktu_wib,
        kelompok: log.kelompok,
        status: log.status,
        catatan: log.catatan ?? null,
        pencatat: log.pencatat,
        created_at: log.created_at || new Date().toISOString(),
      })),
      'id'
    );
  },

  async upsertCoachAttendanceLog(log: CoachAttendanceLog): Promise<boolean> {
    return this.upsertCoachAttendanceLogs([log]);
  },

  async deleteCoachAttendanceLogRecord(id: string): Promise<boolean> {
    return supabaseDelete(SUPABASE_TABLES.coachAttendanceLogs, 'id', id);
  },

  async upsertCoachPayrollRecords(
    records: CoachPayrollRecord[]
  ): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.coachPayroll,
      records.map((r) => ({
        id: r.id,
        unique_key: r.unique_key,
        coach_id: r.coach_id,
        coach_name: r.coach_name,
        bulan: r.bulan,
        tahun: r.tahun,
        jumlah_hadir: r.jumlah_hadir,
        fee_per_coming: r.fee_per_coming,
        total_gaji: r.total_gaji,
        status: r.status,
        tanggal_bayar: r.tanggal_bayar ?? null,
        referensi_transfer: r.referensi_transfer ?? null,
        catatan: r.catatan ?? null,
      })),
      'unique_key'
    );
  },

  async upsertAppSetting(key: string, value: unknown): Promise<boolean> {
    return supabaseUpsert(
      SUPABASE_TABLES.appSettings,
      [{ key, value }],
      'key'
    );
  },

  async createMediaRecord(item: MediaItem): Promise<MediaItem> {
    if (!isSupabaseConfigured) return item;

    const endpoint = `${SUPABASE_URL}/rest/v1/${SUPABASE_MEDIA_TABLE}`;
    const payload = {
      judul: item.judul,
      tipe: item.tipe,
      kelompok: item.kelompok,
      kategori_event: item.kategori_event,
      url: item.url,
      thumbnail_url: item.thumbnail_url ?? null,
      uploader: item.uploader,
      durasi: item.durasi ?? null,
      tanggal_upload: item.tanggal_upload,
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: getSupabaseHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(
        `Gagal menyimpan metadata ke tabel ${SUPABASE_MEDIA_TABLE}: ${res.status}${
          detail ? ` — ${detail}` : ''
        }`
      );
    }

    const inserted = (await res.json()) as SupabaseMediaRow[];
    if (Array.isArray(inserted) && inserted.length > 0) {
      return mapSupabaseMediaRow(inserted[0]);
    }
    return item;
  },

  async deleteMediaRecord(id: string): Promise<void> {
    if (!isSupabaseConfigured) return;

    const endpoint = `${SUPABASE_URL}/rest/v1/${SUPABASE_MEDIA_TABLE}?id=eq.${encodeURIComponent(
      id
    )}`;
    const res = await fetch(endpoint, {
      method: 'DELETE',
      headers: getSupabaseHeaders(),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(
        `Gagal menghapus data dari tabel ${SUPABASE_MEDIA_TABLE}: ${res.status}${
          detail ? ` — ${detail}` : ''
        }`
      );
    }
  },

  async uploadMediaFile(
    file: File,
    mediaType: 'Foto' | 'Video'
  ): Promise<{ url: string; storage: 'supabase' | 'local' }> {
    if (isSupabaseConfigured) {
      const folder = mediaType === 'Video' ? 'videos' : 'photos';
      const safeName = file.name
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const objectPath = `${folder}/${Date.now()}-${safeName || 'media'}`;
      const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${SUPABASE_MEDIA_BUCKET}/${objectPath}`;

      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: getSupabaseHeaders({
          'Content-Type': file.type || 'application/octet-stream',
          'x-upsert': 'true',
        }),
        body: file,
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(
          `Gagal mengunggah ke Supabase Storage (${SUPABASE_MEDIA_BUCKET}): ${
            res.status
          }${detail ? ` — ${detail}` : ''}`
        );
      }

      const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_MEDIA_BUCKET}/${objectPath}`;
      return { url: publicUrl, storage: 'supabase' };
    }

    if (mediaType === 'Video' && file.size > LOCAL_VIDEO_MAX_BYTES) {
      throw new Error(
        `Ukuran file video (${formatFileSizeMb(
          file.size
        )}) melebihi batas 3 MB untuk mode lokal (localStorage). Gunakan kolom Link Video (YouTube / Google Drive / URL .mp4) atau aktifkan Supabase Storage.`
      );
    }

    const dataUrl = await readFileAsDataUrl(file);
    return { url: dataUrl, storage: 'local' };
  },

  // =========================================================================
  // UNIFIED SUPABASE REALTIME SUBSCRIPTION (ALL 13 TABLES ON 1 WEBSOCKET)
  // =========================================================================

  subscribeAllRealtime(handlers: RemoteSyncHandlers): () => void {
    if (!isSupabaseConfigured || typeof window === 'undefined') {
      return () => undefined;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let heartbeatTimer: number | null = null;
    let reconnectTimer: number | null = null;
    const tableTimers = new Map<string, number>();
    let refCounter = 1;

    const syncTable = (table: SupabaseTableName) => {
      if (disposed) return;
      const existing = tableTimers.get(table);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }
      const timerId = window.setTimeout(() => {
        tableTimers.delete(table);
        if (disposed) return;

        switch (table) {
          case SUPABASE_TABLES.students:
            this.fetchStudents()
              .then((rows) => {
                if (!disposed && rows) handlers.onStudents?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.studentPhotos:
            this.fetchStudentPhotos()
              .then((map) => {
                if (!disposed && map) handlers.onStudentPhotos?.(map);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.evaluations:
            this.fetchEvaluations()
              .then((rows) => {
                if (!disposed && rows) handlers.onEvaluations?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.documents:
            this.fetchDocuments()
              .then((rows) => {
                if (!disposed && rows) handlers.onDocuments?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.media:
            this.fetchMediaGallery()
              .then((rows) => {
                if (!disposed && rows) handlers.onMedia?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.schedules:
            this.fetchSchedules()
              .then((rows) => {
                if (!disposed && rows) handlers.onSchedules?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.personnel:
            this.fetchPersonnel()
              .then((rows) => {
                if (!disposed && rows) handlers.onPersonnel?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.payments:
            this.fetchTuitionPayments()
              .then((rows) => {
                if (!disposed && rows) handlers.onPayments?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.attendanceLogs:
            this.fetchAttendanceLogs()
              .then((rows) => {
                if (!disposed && rows) handlers.onAttendanceLogs?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.coachProfiles:
            this.fetchCoachProfiles()
              .then((rows) => {
                if (!disposed && rows) handlers.onCoachProfiles?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.coachAttendanceLogs:
            this.fetchCoachAttendanceLogs()
              .then((rows) => {
                if (!disposed && rows) handlers.onCoachAttendanceLogs?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.coachPayroll:
            this.fetchCoachPayroll()
              .then((rows) => {
                if (!disposed && rows) handlers.onCoachPayroll?.(rows);
              })
              .catch(() => {});
            break;
          case SUPABASE_TABLES.appSettings:
            this.fetchAppSettings()
              .then((settings) => {
                if (!disposed && settings) handlers.onAppSettings?.(settings);
              })
              .catch(() => {});
            break;
        }
      }, 250);
      tableTimers.set(table, timerId);
    };

    const syncAll = () => {
      if (disposed) return;
      this.fetchAllRemote()
        .then((snap) => {
          if (disposed || !snap) return;
          if (snap.students && snap.students.length > 0) {
            handlers.onStudents?.(snap.students);
          }
          if (snap.studentPhotos) handlers.onStudentPhotos?.(snap.studentPhotos);
          if (snap.evaluations && snap.evaluations.length > 0) {
            handlers.onEvaluations?.(snap.evaluations);
          }
          if (snap.documents && snap.documents.length > 0) {
            handlers.onDocuments?.(snap.documents);
          }
          if (snap.media) handlers.onMedia?.(snap.media);
          if (snap.schedules && snap.schedules.length > 0) {
            handlers.onSchedules?.(snap.schedules);
          }
          if (snap.personnel && snap.personnel.length > 0) {
            handlers.onPersonnel?.(snap.personnel);
          }
          if (snap.payments && snap.payments.length > 0) {
            handlers.onPayments?.(snap.payments);
          }
          if (snap.attendanceLogs && snap.attendanceLogs.length > 0) {
            handlers.onAttendanceLogs?.(snap.attendanceLogs);
          }
          if (snap.coachProfiles && snap.coachProfiles.length > 0) {
            handlers.onCoachProfiles?.(snap.coachProfiles);
          }
          if (snap.coachAttendanceLogs && snap.coachAttendanceLogs.length > 0) {
            handlers.onCoachAttendanceLogs?.(snap.coachAttendanceLogs);
          }
          if (snap.coachPayroll && snap.coachPayroll.length > 0) {
            handlers.onCoachPayroll?.(snap.coachPayroll);
          }
          if (snap.visibleReportParams || snap.waAutoConfig) {
            handlers.onAppSettings?.({
              visibleReportParams: snap.visibleReportParams,
              waAutoConfig: snap.waAutoConfig,
            });
          }
        })
        .catch(() => {});
    };

    const connectRealtime = () => {
      if (disposed) return;
      try {
        const wsOrigin = SUPABASE_URL.replace(/^http/i, 'ws');
        const wsUrl = `${wsOrigin}/realtime/v1/websocket?apikey=${encodeURIComponent(
          SUPABASE_ANON_KEY
        )}&vsn=1.0.0`;

        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          if (disposed || !ws || ws.readyState !== WebSocket.OPEN) return;
          ws.send(
            JSON.stringify({
              topic: 'realtime:sgba-all-tables',
              event: 'phx_join',
              payload: {
                config: {
                  broadcast: { self: false },
                  presence: { key: '' },
                  postgres_changes: ALL_SUPABASE_TABLES.map((table) => ({
                    event: '*',
                    schema: 'public',
                    table,
                  })),
                },
              },
              ref: String(refCounter++),
            })
          );

          if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
          heartbeatTimer = window.setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  topic: 'phoenix',
                  event: 'heartbeat',
                  payload: {},
                  ref: String(refCounter++),
                })
              );
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          if (disposed) return;
          try {
            const msg = JSON.parse(String(event.data)) as {
              event?: string;
              payload?: {
                table?: string;
                data?: { table?: string };
              };
            };
            if (msg.event === 'postgres_changes') {
              const changedTable =
                msg.payload?.data?.table || msg.payload?.table;
              if (
                changedTable &&
                ALL_SUPABASE_TABLES.includes(changedTable as SupabaseTableName)
              ) {
                syncTable(changedTable as SupabaseTableName);
              } else {
                syncAll();
              }
            }
          } catch {
            // Ignore non-JSON frames
          }
        };

        ws.onclose = () => {
          if (heartbeatTimer !== null) {
            window.clearInterval(heartbeatTimer);
            heartbeatTimer = null;
          }
          if (!disposed) {
            reconnectTimer = window.setTimeout(connectRealtime, 10000);
          }
        };

        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        // Periodic polling fallback remains active
      }
    };

    connectRealtime();

    const pollInterval = window.setInterval(() => {
      if (!disposed && document.visibilityState === 'visible') {
        syncAll();
      }
    }, 30000);

    const handleVisibility = () => {
      if (!disposed && document.visibilityState === 'visible') {
        syncAll();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      window.clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      tableTimers.forEach((id) => window.clearTimeout(id));
      tableTimers.clear();
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
    };
  },

  /**
   * Backward-compatible media-only realtime helper.
   */
  subscribeMediaGalleryRealtime(onSync: (items: MediaItem[]) => void): () => void {
    return this.subscribeAllRealtime({ onMedia: onSync });
  },

  resetToSeed() {
    Object.values(STORAGE_KEYS).forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
    return this.loadAll();
  },
};
