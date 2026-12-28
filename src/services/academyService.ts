import type {
  AttendanceLog,
  AuthSession,
  Evaluation,
  MediaItem,
  Personnel,
  Student,
  StudentDocument,
  StudentPhotoMap,
  TrainingSchedule,
  TuitionPayment,
} from '../types';
import {
  createHistoricalEvaluations2024,
  createSeedAttendanceLogs,
  createSeedDocuments,
  createSeedEvaluations,
  createSeedPayments,
  SEED_MEDIA,
  SEED_PERSONNEL,
  SEED_SCHEDULES,
} from '../data/seedData';
import { SEED_STUDENTS } from '../data/seedStudents';

import { formatFileSizeMb, LOCAL_VIDEO_MAX_BYTES } from '../utils/media';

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
} as const;

const SESSION_KEYS = {
  role: 'sibc_role',
  authSession: 'sibc_auth_session_v2',
} as const;

const LEGACY_LOCAL_AUTH_KEYS = ['sibc_role', 'sibc_auth_session_v2'] as const;

export const SUPABASE_MEDIA_BUCKET = 'sibc-media';
export const SUPABASE_MEDIA_TABLE = 'media_gallery';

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
  const kategoriRaw = row.kategori_event || 'Latihan Rutin';
  const validCategories: MediaItem['kategori_event'][] = [
    'Latihan Rutin',
    'Sparring',
    'Turnamen',
    'Event',
  ];
  const kategori_event = validCategories.includes(
    kategoriRaw as MediaItem['kategori_event']
  )
    ? (kategoriRaw as MediaItem['kategori_event'])
    : 'Latihan Rutin';
  const url = row.url || '';
  const tanggalFallback = row.created_at
    ? String(row.created_at).slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  return {
    id: String(row.id),
    judul: row.judul || 'Dokumentasi SIBC',
    tipe,
    kelompok: row.kelompok || 'SIBA U14 PA',
    kategori_event,
    tanggal_upload: row.tanggal_upload || tanggalFallback,
    uploader: row.uploader || 'Admin SIBC',
    url,
    thumbnail_url:
      row.thumbnail_url || (tipe === 'Foto' ? url : undefined),
    durasi: row.durasi || undefined,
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
  return stored.map((s) => {
    if (s.coach_names && s.coach_names.length > 0) return s;
    const match = seedById.get(s.id);
    if (match?.coach_names) {
      return { ...s, coach_names: match.coach_names };
    }
    return { ...s, coach_names: ['Coach Hendra Wijaya'] };
  });
}

function hydrateHistoricalEvaluations(stored: Evaluation[]): Evaluation[] {
  const hasPrevYear = stored.some((e) => e.tahun_ajaran === '2024-2025');
  if (hasPrevYear) return stored;
  const historical = createHistoricalEvaluations2024();
  const merged = [...historical, ...stored];
  writeStorage(STORAGE_KEYS.evaluations, merged);
  return merged;
}

function hydrateEventMedia(stored: MediaItem[]): MediaItem[] {
  const hasTurnamen = stored.some((m) => m.kategori_event === 'Turnamen');
  if (hasTurnamen) return stored;
  const existingIds = new Set(stored.map((m) => m.id));
  const missingTournaments = SEED_MEDIA.filter(
    (m) => m.kategori_event === 'Turnamen' && !existingIds.has(m.id)
  );
  if (missingTournaments.length === 0) return stored;
  const merged = [...missingTournaments, ...stored];
  writeStorage(STORAGE_KEYS.media, merged);
  return merged;
}

/**
 * Supabase-ready service layer.
 * In prototype mode (default), all operations persist to localStorage:
 * - student photos in `sibc_student_photos_v1`
 * - payments in `sibc_payments`
 * - daily barcode attendance logs in `sibc_attendance_logs`
 * To connect to Supabase PostgreSQL + Storage, swap these methods with
 * `@supabase/supabase-js` calls targeting tables:
 * `students`, `student_photos`, `evaluations`, `student_documents`,
 * `media_gallery`, `schedules`, `personnel`, `tuition_payments`, `attendance_logs`.
 */
export const academyService = {
  loadAll() {
    const rawSchedules = readStorage<TrainingSchedule[]>(
      STORAGE_KEYS.schedules,
      () => SEED_SCHEDULES
    );
    const rawEvaluations = readStorage<Evaluation[]>(
      STORAGE_KEYS.evaluations,
      createSeedEvaluations
    );
    const rawMedia = readStorage<MediaItem[]>(STORAGE_KEYS.media, () => SEED_MEDIA);
    return {
      students: readStorage<Student[]>(STORAGE_KEYS.students, () => SEED_STUDENTS),
      studentPhotos: readStorage<StudentPhotoMap>(
        STORAGE_KEYS.studentPhotos,
        () => ({})
      ),
      evaluations: hydrateHistoricalEvaluations(rawEvaluations),
      documents: readStorage<StudentDocument[]>(
        STORAGE_KEYS.documents,
        createSeedDocuments
      ),
      media: hydrateEventMedia(rawMedia),
      schedules: hydrateSchedules(rawSchedules),
      personnel: readStorage<Personnel[]>(
        STORAGE_KEYS.personnel,
        () => SEED_PERSONNEL
      ),
      payments: readStorage<TuitionPayment[]>(
        STORAGE_KEYS.payments,
        createSeedPayments
      ),
      attendanceLogs: readStorage<AttendanceLog[]>(
        STORAGE_KEYS.attendanceLogs,
        createSeedAttendanceLogs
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

  getCoachName(): string {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.coachName) || 'Coach Hendra Wijaya';
    } catch {
      return 'Coach Hendra Wijaya';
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
      // Remove any legacy persistent login keys from localStorage so closing the tab always logs out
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

  async fetchMediaGallery(): Promise<MediaItem[] | null> {
    if (!isSupabaseConfigured) return null;

    const endpoint = `${SUPABASE_URL}/rest/v1/${SUPABASE_MEDIA_TABLE}?select=*&order=created_at.desc`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: getSupabaseHeaders({ Accept: 'application/json' }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(
        `Gagal memuat tabel ${SUPABASE_MEDIA_TABLE}: ${res.status}${
          detail ? ` — ${detail}` : ''
        }`
      );
    }

    const rows = (await res.json()) as SupabaseMediaRow[];
    const mapped = Array.isArray(rows) ? rows.map(mapSupabaseMediaRow) : [];
    writeStorage(STORAGE_KEYS.media, mapped);
    return mapped;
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
