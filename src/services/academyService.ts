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
  // Latest evaluation per student for default tinggi_cm / berat_kg sync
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
  // Normalize legacy 'Turnamen' / 'Event' categories into unified 'Champion'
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

  async upsertTuitionPayments(
    records: TuitionPayment[]
  ): Promise<{ syncedToSupabase: boolean }> {
    if (!isSupabaseConfigured || records.length === 0) {
      return { syncedToSupabase: false };
    }

    const endpoint = `${SUPABASE_URL}/rest/v1/${SUPABASE_TUITION_TABLE}?on_conflict=unique_key`;
    const payload = records.map((r) => ({
      unique_key: r.unique_key,
      nomor_id: r.nomor_id,
      bulan: r.bulan,
      tahun: r.tahun,
      nominal: r.nominal,
      status: r.status,
      metode: r.metode,
      tanggal_bayar: r.tanggal_bayar,
      catatan: r.catatan,
      updated_by: r.updated_by ?? null,
    }));

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getSupabaseHeaders({
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        }),
        body: JSON.stringify(payload),
      });
      return { syncedToSupabase: res.ok };
    } catch {
      return { syncedToSupabase: false };
    }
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

  /**
   * Subscribes to Supabase Realtime postgres_changes on `media_gallery` via WebSocket,
   * paired with a resilient 15-second visible-tab periodic sync & visibilitychange refresh.
   */
  subscribeMediaGalleryRealtime(onSync: (items: MediaItem[]) => void): () => void {
    if (!isSupabaseConfigured || typeof window === 'undefined') {
      return () => undefined;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let heartbeatTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let debounceTimer: number | null = null;
    let refCounter = 1;

    const triggerSync = () => {
      if (disposed) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        this.fetchMediaGallery()
          .then((items) => {
            if (!disposed && items) {
              onSync(items);
            }
          })
          .catch(() => {
            // Silently ignore transient background sync errors
          });
      }, 250);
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
          const joinRef = String(refCounter++);
          ws.send(
            JSON.stringify({
              topic: `realtime:public:${SUPABASE_MEDIA_TABLE}`,
              event: 'phx_join',
              payload: {
                config: {
                  broadcast: { self: false },
                  presence: { key: '' },
                  postgres_changes: [
                    {
                      event: '*',
                      schema: 'public',
                      table: SUPABASE_MEDIA_TABLE,
                    },
                  ],
                },
              },
              ref: joinRef,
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
            const msg = JSON.parse(String(event.data)) as { event?: string };
            if (msg.event === 'postgres_changes') {
              triggerSync();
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
        // Fallback polling remains active if WebSocket fails to initialize
      }
    };

    connectRealtime();

    const pollInterval = window.setInterval(() => {
      if (!disposed && document.visibilityState === 'visible') {
        triggerSync();
      }
    }, 15000);

    const handleVisibility = () => {
      if (!disposed && document.visibilityState === 'visible') {
        triggerSync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      window.clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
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
