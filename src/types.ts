import {
  getDynamicAcademicYears,
  getDynamicPaymentYears,
} from './utils/wibTime';

export type StaffRole = 'Admin' | 'Coach';
export type UserRole = 'Umum' | StaffRole;

export type NavPage =
  | 'overview'
  | 'coach-input'
  | 'ku-evaluation'
  | 'roster'
  | 'barcode-attendance'
  | 'absensi-izin'
  | 'coach-attendance'
  | 'coach-payroll'
  | 'financial-report'
  | 'database'
  | 'tuition'
  | 'archive'
  | 'report-card'
  | 'gallery'
  | 'coach-schedule'
  | 'personnel';

export interface Personnel {
  id: string;
  nama: string;
  role: StaffRole;
  barcode_code: string;
  created_at: string;
}

export interface AuthSession {
  role: UserRole;
  personnel: Personnel | null;
}

export type Gender = 'Putra' | 'Putri';

export type AgeGroup =
  | 'SIBA U8 PA'
  | 'SIBA U8 PI'
  | 'SIBA U10 PA'
  | 'SIBA U10 PI'
  | 'SIBA U12 PA'
  | 'SIBA U12 PI'
  | 'SIBA U14 PA'
  | 'SIBA U14 PI'
  | 'SIBA U16 PA'
  | 'SIBA U16 PI';

export const AGE_GROUPS: AgeGroup[] = [
  'SIBA U8 PA',
  'SIBA U8 PI',
  'SIBA U10 PA',
  'SIBA U10 PI',
  'SIBA U12 PA',
  'SIBA U12 PI',
  'SIBA U14 PA',
  'SIBA U14 PI',
  'SIBA U16 PA',
  'SIBA U16 PI',
];

export type PlayerPosition =
  | 'Point Guard (1)'
  | 'Shooting Guard (2)'
  | 'Small Forward (3)'
  | 'Power Forward (4)'
  | 'Center (5)';

export const PLAYER_POSITIONS: PlayerPosition[] = [
  'Point Guard (1)',
  'Shooting Guard (2)',
  'Small Forward (3)',
  'Power Forward (4)',
  'Center (5)',
];

export type StudentStatus = 'Aktif' | 'Draft/Placeholder';

export interface Student {
  id: string;
  nomor_id: string; // 8-digit unique text e.g. '09000101'
  nomor_punggung: string; // 4-digit text e.g. '0001'
  nama: string;
  tahun_kelahiran: number;
  umur: number;
  gender: Gender;
  kelompok: AgeGroup | string;
  kelompok_awal: string;
  status_aktif: StudentStatus;
  posisi?: PlayerPosition;
  tinggi_cm?: number;
  berat_kg?: number;
  no_whatsapp?: string;
  catatan_data?: string;
}

export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type Semester = 'GANJIL' | 'GENAP';

export const QUARTERS: Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];
export const ACADEMIC_YEARS: string[] = getDynamicAcademicYears();

export type SkillLevel =
  | 'BEGINNER'
  | 'BASIC'
  | 'INTERMEDIATE'
  | 'ADVANCE'
  | 'EXPERT';

export type SkillParamKey =
  | 'pass_technik'
  | 'pass_power'
  | 'pass_accuracy'
  | 'dribble_speed'
  | 'dribble_skills'
  | 'shoot_basic'
  | 'shoot_layup'
  | 'shoot_under_basket'
  | 'ability_agility'
  | 'ability_speed'
  | 'ability_jump'
  | 'ability_acceleration'
  | 'ability_power'
  | 'mentality_attitude'
  | 'mentality_discipline';

export const ALL_SKILL_PARAM_KEYS: SkillParamKey[] = [
  'pass_technik',
  'pass_power',
  'pass_accuracy',
  'dribble_speed',
  'dribble_skills',
  'shoot_basic',
  'shoot_layup',
  'shoot_under_basket',
  'ability_agility',
  'ability_speed',
  'ability_jump',
  'ability_acceleration',
  'ability_power',
  'mentality_attitude',
  'mentality_discipline',
];

export interface EvaluationScores {
  pass_technik: number;
  pass_power: number;
  pass_accuracy: number;
  dribble_speed: number;
  dribble_skills: number;
  shoot_basic: number;
  shoot_layup: number;
  shoot_under_basket: number;
  ability_agility: number;
  ability_speed: number;
  ability_jump: number;
  ability_acceleration: number;
  ability_power: number;
  mentality_attitude: number;
  mentality_discipline: number;
}

export interface Evaluation extends EvaluationScores {
  id: string;
  unique_key: string; // `${nomor_id}_${tahun_ajaran}_${quarter}`
  nomor_id: string;
  tahun_ajaran: string;
  quarter: Quarter;
  semester: Semester;
  jumlah_hadir: number;
  jumlah_jadwal: number;
  keterlambatan: number;
  coach_name: string;
  catatan_coach: string;
  tinggi_cm: number;
  berat_kg: number;
  updated_at: string;
}

export type DocumentType =
  | 'Akta Kelahiran'
  | 'Kartu Keluarga'
  | 'Sertifikat Lomba'
  | 'Raport Tahunan';

export const DOCUMENT_TYPES: DocumentType[] = [
  'Akta Kelahiran',
  'Kartu Keluarga',
  'Sertifikat Lomba',
  'Raport Tahunan',
];

export interface StudentDocument {
  id: string;
  nomor_id: string;
  jenis_dokumen: DocumentType;
  judul_dokumen: string;
  tahun_ajaran: string;
  tanggal_upload: string;
  file_url: string;
  keterangan: string;
}

export type MediaType = 'Foto' | 'Video';
export type EventCategory =
  | 'Champion'
  | 'Latihan Rutin'
  | 'Sparring'
  | 'Flyer Event';
export type ParticipationEventCategory = 'Champion' | 'Sparring';

export const EVENT_CATEGORIES: EventCategory[] = [
  'Champion',
  'Latihan Rutin',
  'Sparring',
  'Flyer Event',
];

export const PARTICIPATION_EVENT_CATEGORIES: ParticipationEventCategory[] = [
  'Champion',
  'Sparring',
];

export function normalizeEventCategory(raw?: string | null): EventCategory {
  const norm = String(raw || '').trim().toLowerCase();
  if (norm === 'champion' || norm === 'turnamen' || norm === 'event') {
    return 'Champion';
  }
  if (norm === 'sparring' || norm === 'sparing') return 'Sparring';
  if (norm === 'flyer event' || norm === 'flyer') return 'Flyer Event';
  return 'Latihan Rutin';
}

export type StudentPhotoMap = Record<string, string>;

export interface MediaItem {
  id: string;
  judul: string;
  tipe: MediaType;
  kelompok: string;
  kategori_event: EventCategory;
  tanggal_upload: string;
  uploader: string;
  url: string;
  thumbnail_url?: string;
  durasi?: string;
}

export type DayOfWeek =
  | 'Senin'
  | 'Selasa'
  | 'Rabu'
  | 'Kamis'
  | 'Jumat'
  | 'Sabtu'
  | 'Minggu';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

export type ScheduleCycleMode = 'weekly' | 'once';

export interface TrainingSchedule {
  id: string;
  hari: DayOfWeek;
  waktu_masuk: string;
  waktu_pulang: string;
  kelompok: string;
  jumlah_coach: number;
  lokasi?: string;
  coach_names?: string[];
  schedule_mode?: ScheduleCycleMode; // 'weekly' (siklus 1 minggu) | 'once' (hanya sekali)
  tanggal_khusus?: string; // YYYY-MM-DD when schedule_mode === 'once'
  catatan_perubahan?: string;
}

export type PaymentMethod = 'Transfer' | 'QRIS' | 'Tunai';

export const PAYMENT_METHODS: PaymentMethod[] = ['Transfer', 'QRIS', 'Tunai'];

export const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const PAYMENT_YEARS: number[] = getDynamicPaymentYears();

export const DEFAULT_MONTHLY_FEE = 150000;

export interface TuitionPayment {
  id: string;
  unique_key: string; // `${nomor_id}_${tahun}_${bulan}`
  nomor_id: string;
  bulan: number; // 1-12
  tahun: number;
  nominal: number;
  status: 'Lunas';
  metode: PaymentMethod;
  tanggal_bayar: string; // YYYY-MM-DD (WIB)
  waktu_bayar_wib?: string; // HH:mm:ss WIB
  updated_at?: string; // ISO timestamp
  catatan: string;
  updated_by?: string;
}

export interface WaAutoConfig {
  enabled: boolean;
  dueDay: number; // Tanggal jatuh tempo per bulan (1-28)
  delayDays: number; // Default 5 (otomatis H+5 setelah jatuh tempo)
  lastSentMap: Record<string, string>; // key `${nomor_id}_${tahun}_${bulan}` -> ISO timestamp
}

export type AttendanceStatus = 'Hadir Tepat Waktu' | 'Terlambat' | 'Izin';

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Hadir Tepat Waktu',
  'Terlambat',
  'Izin',
];

export interface AttendanceLog {
  id: string;
  tanggal: string; // YYYY-MM-DD
  waktu_wib: string; // HH:mm:ss WIB
  nomor_id: string;
  nama_siswa: string;
  kelompok: string;
  status: AttendanceStatus;
  pencatat: string;
  created_at: string;
  alasan_izin?: string;
  catatan_izin?: string;
}

// Coach Roster, Attendance & Payroll (Attachment 2 + Items #13 & #14)
export interface CoachProfile {
  id: string;
  nama: string;
  no_telepon: string;
  fee_per_coming: number;
  barcode_code: string;
  photo_url?: string;
}

export type CoachAttendanceStatus = 'Hadir' | 'Izin' | 'Tidak Hadir';

export const COACH_ATTENDANCE_STATUSES: CoachAttendanceStatus[] = [
  'Hadir',
  'Izin',
  'Tidak Hadir',
];

export interface CoachAttendanceLog {
  id: string;
  coach_id: string;
  coach_name: string;
  tanggal: string; // YYYY-MM-DD
  waktu_wib: string; // HH:mm:ss WIB
  kelompok: string;
  status: CoachAttendanceStatus;
  catatan?: string;
  pencatat: string;
  created_at: string;
}

export interface CoachPayrollRecord {
  id: string;
  unique_key: string; // `${coach_id}_${tahun}_${bulan}`
  coach_id: string;
  coach_name: string;
  bulan: number; // 1-12
  tahun: number;
  jumlah_hadir: number;
  fee_per_coming: number;
  total_gaji: number;
  status: 'Lunas' | 'Belum Dibayar';
  tanggal_bayar?: string;
  referensi_transfer?: string;
  catatan?: string;
}

export type GalleryTab = 'gallery' | 'events' | 'schedule';

export interface NavigationIntent {
  page: NavPage;
  studentNomorId?: string;
  documentId?: string;
  tahunAjaran?: string;
  quarter?: Quarter;
  galleryTab?: GalleryTab;
}
