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
  authSession: 'sibc_auth_session_v2',
} as const;

export const SUPABASE_MEDIA_BUCKET = 'sibc-media';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_DATA_PROVIDER === 'supabase' &&
    SUPABASE_URL &&
    SUPABASE_ANON_KEY
);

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
      const raw = window.localStorage.getItem(STORAGE_KEYS.authSession);
      if (!raw) return { role: 'Umum', personnel: null };
      const parsed = JSON.parse(raw) as AuthSession;
      if (
        (parsed.role === 'Admin' || parsed.role === 'Coach') &&
        parsed.personnel
      ) {
        return parsed;
      }
      return { role: 'Umum', personnel: null };
    } catch {
      return { role: 'Umum', personnel: null };
    }
  },

  setAuthSession(session: AuthSession) {
    writeStorage(STORAGE_KEYS.authSession, session);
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
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': file.type || 'application/octet-stream',
          'x-upsert': 'true',
        },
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
