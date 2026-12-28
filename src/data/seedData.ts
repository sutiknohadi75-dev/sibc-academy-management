import type {
  AttendanceLog,
  Evaluation,
  MediaItem,
  PaymentMethod,
  Personnel,
  Quarter,
  Student,
  StudentDocument,
  TrainingSchedule,
  TuitionPayment,
} from '../types';
import { DEFAULT_MONTHLY_FEE } from '../types';
import {
  DEFAULT_ACADEMIC_YEAR,
  getSemesterFromQuarter,
  makeEvaluationKey,
} from '../utils/calculations';
import { SEED_STUDENTS } from './seedStudents';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_sibc_training_1798432858616.jpg';
export const GALLERY_IMAGES = {
  dribble: '/src/assets/images/gallery_dribble_drill_1798432858657.jpg',
  sparring: '/src/assets/images/gallery_sparring_match_1798432858759.jpg',
  shooting: '/src/assets/images/gallery_shooting_clinic_1798432860508.jpg',
  hero: '/src/assets/images/hero_sibc_training_1798432858616.jpg',
};

const COACH_POOL = [
  'Coach Hendra Wijaya',
  'Coach Raka Pratama',
  'Coach Dimas Santoso',
  'Coach Nadia Kusuma',
  'Coach Bagus Setiawan',
];

const COACH_NOTES_POOL = [
  'Perkembangan ball handling dan visi passing meningkat signifikan. Tetap jaga konsistensi tembakan jarak menengah dan komunikasi saat defense.',
  'Sangat disiplin hadir tepat waktu dan menunjukkan etos kerja tinggi di setiap drill. Perlu peningkatan kekuatan lay-up tangan kiri.',
  'Memiliki kecepatan transisi yang sangat baik dan berani mengambil keputusan saat fast break. Terus latih balance dan follow-through saat shooting.',
  'Attitude positif dan cepat menyerap instruksi taktis dari pelatih. Fokus quarter berikutnya pada kelincahan footwork dan box-out rebound.',
  'Potensi fisik sangat menjanjikan untuk kelompok umurnya. Perlu memperbanyak repetisi chest pass yang tajam serta menjaga fokus hingga akhir sesi.',
  'Menunjukkan jiwa kepemimpinan yang baik saat scrimmage. Tingkatkan akurasi under basket dalam situasi tekanan lawan.',
];

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function buildEvaluation(
  student: Student,
  quarter: Quarter,
  idx: number,
  qIndex: number,
  tahunAjaran: string = DEFAULT_ACADEMIC_YEAR,
  scoreOffset = 0
): Evaluation {
  const yearSeed = tahunAjaran === '2024-2025' ? 401 : 0;
  const rand = seededRand(Number(student.nomor_id) + qIndex * 97 + idx * 13 + yearSeed);
  const ageFactor = Math.max(0, (student.umur - 8) * 0.28);
  const base = 4.6 + ageFactor + rand() * 2.2 + qIndex * 0.35 + scoreOffset;
  const jitter = () => (rand() - 0.45) * 2.2;

  const jadwal = 12;
  // Make a small realistic subset need attendance/discipline attention in Q2
  let hadir = clamp(9 + rand() * 3, 8, jadwal);
  let telat = clamp(rand() * 2.2, 0, 2);

  if (tahunAjaran === DEFAULT_ACADEMIC_YEAR && quarter === 'Q2' && [2, 11, 24, 34, 65, 88].includes(idx)) {
    hadir = clamp(6 + rand() * 2, 5, 8); // < 75%
    telat = clamp(2 + rand() * 2, 1, 4);
  } else if (tahunAjaran === DEFAULT_ACADEMIC_YEAR && quarter === 'Q2' && [6, 29, 77].includes(idx)) {
    hadir = 10;
    telat = 4; // > 3x late
  }

  const baseHeight = 122 + (student.umur - 8) * 6.4 + (rand() - 0.5) * 8 + qIndex * 0.4 + (tahunAjaran === '2024-2025' ? -3 : 0);
  const height = Math.round(baseHeight);
  const targetBmi = 17.2 + (student.umur - 8) * 0.32 + (rand() - 0.5) * 2.8;
  const weight = Math.round(targetBmi * (height / 100) * (height / 100));

  const coach = COACH_POOL[(idx + student.kelompok.length) % COACH_POOL.length];
  const note = COACH_NOTES_POOL[(idx + qIndex) % COACH_NOTES_POOL.length];

  const isPrev = tahunAjaran === '2024-2025';
  const monthMap: Record<Quarter, string> = isPrev
    ? {
        Q1: '2024-09-20',
        Q2: '2024-12-16',
        Q3: '2025-03-19',
        Q4: '2025-06-14',
      }
    : {
        Q1: '2025-09-24',
        Q2: '2025-12-18',
        Q3: '2026-03-20',
        Q4: '2026-06-15',
      };

  return {
    id: `eval-${student.nomor_id}-${tahunAjaran}-${quarter}`,
    unique_key: makeEvaluationKey(student.nomor_id, tahunAjaran, quarter),
    nomor_id: student.nomor_id,
    tahun_ajaran: tahunAjaran,
    quarter,
    semester: getSemesterFromQuarter(quarter),
    jumlah_hadir: hadir,
    jumlah_jadwal: jadwal,
    keterlambatan: telat,
    coach_name: coach,
    catatan_coach: note,
    tinggi_cm: height,
    berat_kg: weight,
    updated_at: `${monthMap[quarter]}T16:30:00.000Z`,
    pass_technik: clamp(base + jitter(), 1, 10),
    pass_power: clamp(base + jitter() - 0.2, 1, 10),
    pass_accuracy: clamp(base + jitter(), 1, 10),
    dribble_speed: clamp(base + jitter(), 1, 10),
    dribble_skills: clamp(base + jitter() + 0.1, 1, 10),
    shoot_basic: clamp(base + jitter(), 1, 10),
    shoot_layup: clamp(base + jitter() + 0.2, 1, 10),
    shoot_under_basket: clamp(base + jitter() + 0.3, 1, 10),
    ability_agility: clamp(base + jitter(), 1, 10),
    ability_speed: clamp(base + jitter() + 0.1, 1, 10),
    ability_jump: clamp(base + jitter() - 0.3, 1, 10),
    ability_acceleration: clamp(base + jitter(), 1, 10),
    ability_power: clamp(base + jitter() - 0.2, 1, 10),
    mentality_attitude: clamp(base + 0.9 + jitter() * 0.6, 2, 10),
    mentality_discipline: clamp(base + 0.7 + jitter() * 0.6, 2, 10),
  };
}

export function createHistoricalEvaluations2024(): Evaluation[] {
  const list: Evaluation[] = [];
  const activeStudents = SEED_STUDENTS.filter((s) => s.status_aktif === 'Aktif');
  activeStudents.forEach((student, idx) => {
    // Slightly lower scores (-0.85) in 2024-2025 so YoY growth shows realistically
    list.push(buildEvaluation(student, 'Q1', idx, 0, '2024-2025', -0.9));
    list.push(buildEvaluation(student, 'Q2', idx, 1, '2024-2025', -0.8));
  });
  return list;
}

export function createSeedEvaluations(): Evaluation[] {
  const list: Evaluation[] = [...createHistoricalEvaluations2024()];
  const activeStudents = SEED_STUDENTS.filter((s) => s.status_aktif === 'Aktif');

  activeStudents.forEach((student, idx) => {
    // Q1 completed for 92% of active students so sparklines look rich
    if (idx % 14 !== 0) {
      list.push(buildEvaluation(student, 'Q1', idx, 0));
    }
    // Q2 (active quarter) completed for ~78% so Progress KPI is realistic and coaches can still fill remaining ones
    if (idx < 80) {
      list.push(buildEvaluation(student, 'Q2', idx, 1));
    }
    // Add Q3/Q4 historical samples for the first 12 showcase students so the A4 report card sparkline demonstrates all 4 quarters
    if (idx < 12) {
      list.push(buildEvaluation(student, 'Q3', idx, 2));
      list.push(buildEvaluation(student, 'Q4', idx, 3));
    }
  });

  return list;
}

export function createSeedDocuments(): StudentDocument[] {
  const docs: StudentDocument[] = [];
  const activeStudents = SEED_STUDENTS.filter((s) => s.status_aktif === 'Aktif');

  activeStudents.forEach((student, idx) => {
    if (idx % 5 !== 4) {
      docs.push({
        id: `doc-akta-${student.nomor_id}`,
        nomor_id: student.nomor_id,
        jenis_dokumen: 'Akta Kelahiran',
        judul_dokumen: `Akta Kelahiran — ${student.nama}`,
        tahun_ajaran: DEFAULT_ACADEMIC_YEAR,
        tanggal_upload: '2025-07-14',
        file_url: '',
        keterangan: 'Terverifikasi saat registrasi ulang musim 2025/2026.',
      });
    }
    if (idx % 4 !== 3) {
      docs.push({
        id: `doc-kk-${student.nomor_id}`,
        nomor_id: student.nomor_id,
        jenis_dokumen: 'Kartu Keluarga',
        judul_dokumen: `Kartu Keluarga — ${student.nama}`,
        tahun_ajaran: DEFAULT_ACADEMIC_YEAR,
        tanggal_upload: '2025-07-14',
        file_url: '',
        keterangan: 'Salinan digital KK resmi untuk verifikasi kelompok umur.',
      });
    }
    if (idx % 3 === 0) {
      docs.push({
        id: `doc-sert-${student.nomor_id}`,
        nomor_id: student.nomor_id,
        jenis_dokumen: 'Sertifikat Lomba',
        judul_dokumen: `Piagam Kejurkab Gresik — ${student.kelompok}`,
        tahun_ajaran: DEFAULT_ACADEMIC_YEAR,
        tanggal_upload: '2025-10-28',
        file_url: '',
        keterangan: 'Peserta & kontributor resmi Kejuaraan Basket Pelajar.',
      });
    }
    if (idx < 35) {
      docs.push({
        id: `doc-raport-${student.nomor_id}`,
        nomor_id: student.nomor_id,
        jenis_dokumen: 'Raport Tahunan',
        judul_dokumen: `Raport Evaluasi 2025/2026 — ${student.nama}`,
        tahun_ajaran: DEFAULT_ACADEMIC_YEAR,
        tanggal_upload: '2025-12-19',
        file_url: '',
        keterangan: 'Arsip raport evaluasi resmi SIBC Academy (Q1–Q2).',
      });
    }
  });

  return docs;
}

export const SEED_MEDIA: MediaItem[] = [
  {
    id: 'med-7',
    judul: 'Kejurkab Basket Pelajar Gresik 2025 — Final U16 Putra',
    tipe: 'Foto',
    kelompok: 'SIBA U16 PA',
    kategori_event: 'Turnamen',
    tanggal_upload: '2025-12-20',
    uploader: 'Admin SIBC',
    url: GALLERY_IMAGES.sparring,
  },
  {
    id: 'med-8',
    judul: 'SIBA Cup 2025 — Highlight Pertandingan Semifinal U14',
    tipe: 'Video',
    kelompok: 'SIBA U14 PA',
    kategori_event: 'Turnamen',
    tanggal_upload: '2025-12-18',
    uploader: 'Coach Hendra Wijaya',
    url: GALLERY_IMAGES.hero,
    thumbnail_url: GALLERY_IMAGES.hero,
    durasi: '04:18',
  },
  {
    id: 'med-1',
    judul: 'Latihan Fast Break & Transisi Skuad Putra',
    tipe: 'Foto',
    kelompok: 'SIBA U16 PA',
    kategori_event: 'Latihan Rutin',
    tanggal_upload: '2025-12-16',
    uploader: 'Coach Hendra Wijaya',
    url: GALLERY_IMAGES.hero,
  },
  {
    id: 'med-2',
    judul: 'Drill Ball Handling & Cone Agility',
    tipe: 'Foto',
    kelompok: 'SIBA U14 PA',
    kategori_event: 'Latihan Rutin',
    tanggal_upload: '2025-12-14',
    uploader: 'Coach Raka Pratama',
    url: GALLERY_IMAGES.dribble,
  },
  {
    id: 'med-3',
    judul: 'Shooting Clinic & Evaluasi Form Tembakan Putri',
    tipe: 'Foto',
    kelompok: 'SIBA U14 PI',
    kategori_event: 'Event',
    tanggal_upload: '2025-12-11',
    uploader: 'Coach Nadia Kusuma',
    url: GALLERY_IMAGES.shooting,
  },
  {
    id: 'med-4',
    judul: 'Sparring Weekend vs Akademi Surabaya',
    tipe: 'Foto',
    kelompok: 'SIBA U14 PA',
    kategori_event: 'Sparring',
    tanggal_upload: '2025-12-07',
    uploader: 'Coach Dimas Santoso',
    url: GALLERY_IMAGES.sparring,
  },
  {
    id: 'med-5',
    judul: 'Highlight Quarter 4 — Uji Coba U12 & U14',
    tipe: 'Video',
    kelompok: 'SIBA U12 PA',
    kategori_event: 'Sparring',
    tanggal_upload: '2025-12-05',
    uploader: 'Admin SIBC',
    url: GALLERY_IMAGES.sparring,
    thumbnail_url: GALLERY_IMAGES.sparring,
    durasi: '03:45',
  },
  {
    id: 'med-6',
    judul: 'Dokumentasi Fundamental Camp U10 Putri',
    tipe: 'Video',
    kelompok: 'SIBA U10 PI',
    kategori_event: 'Event',
    tanggal_upload: '2025-11-29',
    uploader: 'Coach Nadia Kusuma',
    url: GALLERY_IMAGES.shooting,
    thumbnail_url: GALLERY_IMAGES.shooting,
    durasi: '05:12',
  },
];

export const SEED_PERSONNEL: Personnel[] = [
  {
    id: 'per-adm-001',
    nama: 'Admin Utama SIBC',
    role: 'Admin',
    barcode_code: 'ADM-2026-001',
    created_at: '2025-07-01',
  },
  {
    id: 'per-cch-001',
    nama: 'Coach Hendra Wijaya',
    role: 'Coach',
    barcode_code: 'CCH-2026-001',
    created_at: '2025-07-01',
  },
  {
    id: 'per-cch-002',
    nama: 'Coach Nadia Kusuma',
    role: 'Coach',
    barcode_code: 'CCH-2026-002',
    created_at: '2025-07-05',
  },
  {
    id: 'per-cch-003',
    nama: 'Coach Raka Pratama',
    role: 'Coach',
    barcode_code: 'CCH-2026-003',
    created_at: '2025-07-10',
  },
];

export const SEED_SCHEDULES: TrainingSchedule[] = [
  {
    id: 'sch-1',
    hari: 'Senin',
    waktu_masuk: '15:30',
    waktu_pulang: '17:30',
    kelompok: 'SIBA U14 PA',
    jumlah_coach: 3,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Hendra Wijaya', 'Coach Raka Pratama', 'Coach Dimas Santoso'],
  },
  {
    id: 'sch-2',
    hari: 'Senin',
    waktu_masuk: '17:30',
    waktu_pulang: '19:30',
    kelompok: 'SIBA U16 PA',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Hendra Wijaya', 'Coach Bagus Setiawan'],
  },
  {
    id: 'sch-3',
    hari: 'Selasa',
    waktu_masuk: '15:30',
    waktu_pulang: '17:30',
    kelompok: 'SIBA U14 PI',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Nadia Kusuma', 'Coach Dimas Santoso'],
  },
  {
    id: 'sch-4',
    hari: 'Selasa',
    waktu_masuk: '15:30',
    waktu_pulang: '17:00',
    kelompok: 'SIBA U12 PI',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. B',
    coach_names: ['Coach Nadia Kusuma', 'Coach Raka Pratama'],
  },
  {
    id: 'sch-5',
    hari: 'Rabu',
    waktu_masuk: '15:30',
    waktu_pulang: '17:00',
    kelompok: 'SIBA U12 PA',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Raka Pratama', 'Coach Bagus Setiawan'],
  },
  {
    id: 'sch-6',
    hari: 'Rabu',
    waktu_masuk: '17:30',
    waktu_pulang: '19:30',
    kelompok: 'SIBA U16 PI',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Nadia Kusuma', 'Coach Hendra Wijaya'],
  },
  {
    id: 'sch-7',
    hari: 'Kamis',
    waktu_masuk: '15:30',
    waktu_pulang: '17:30',
    kelompok: 'SIBA U14 PA',
    jumlah_coach: 3,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Hendra Wijaya', 'Coach Raka Pratama', 'Coach Dimas Santoso'],
  },
  {
    id: 'sch-8',
    hari: 'Kamis',
    waktu_masuk: '15:30',
    waktu_pulang: '17:00',
    kelompok: 'SIBA U10 PA',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. B',
    coach_names: ['Coach Bagus Setiawan', 'Coach Dimas Santoso'],
  },
  {
    id: 'sch-9',
    hari: 'Jumat',
    waktu_masuk: '15:30',
    waktu_pulang: '17:00',
    kelompok: 'SIBA U10 PI',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. B',
    coach_names: ['Coach Nadia Kusuma', 'Coach Bagus Setiawan'],
  },
  {
    id: 'sch-10',
    hari: 'Jumat',
    waktu_masuk: '15:30',
    waktu_pulang: '16:45',
    kelompok: 'SIBA U8 PI',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. B',
    coach_names: ['Coach Nadia Kusuma', 'Coach Raka Pratama'],
  },
  {
    id: 'sch-11',
    hari: 'Sabtu',
    waktu_masuk: '07:00',
    waktu_pulang: '09:00',
    kelompok: 'SIBA U10 PA',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Bagus Setiawan', 'Coach Raka Pratama'],
  },
  {
    id: 'sch-12',
    hari: 'Sabtu',
    waktu_masuk: '09:00',
    waktu_pulang: '11:00',
    kelompok: 'SIBA U12 PA',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. A',
    coach_names: ['Coach Raka Pratama', 'Coach Dimas Santoso'],
  },
  {
    id: 'sch-13',
    hari: 'Minggu',
    waktu_masuk: '07:30',
    waktu_pulang: '10:00',
    kelompok: 'SIBA U16 PA',
    jumlah_coach: 3,
    lokasi: 'GOR Tri Dharma — Scrimmage',
    coach_names: ['Coach Hendra Wijaya', 'Coach Dimas Santoso', 'Coach Bagus Setiawan'],
  },
  {
    id: 'sch-14',
    hari: 'Minggu',
    waktu_masuk: '07:30',
    waktu_pulang: '09:30',
    kelompok: 'SIBA U14 PI',
    jumlah_coach: 2,
    lokasi: 'GOR Tri Dharma — Lap. B',
    coach_names: ['Coach Nadia Kusuma', 'Coach Hendra Wijaya'],
  },
];

export function createSeedPayments(): TuitionPayment[] {
  const list: TuitionPayment[] = [];
  const activeStudents = SEED_STUDENTS.filter((s) => s.status_aktif === 'Aktif');
  const methods: PaymentMethod[] = ['Transfer', 'QRIS', 'Tunai'];
  const year = 2026;

  activeStudents.forEach((student, idx) => {
    for (let month = 1; month <= 12; month++) {
      // Realistic payment distribution:
      // Jan-Sep: almost all paid (96%+)
      // Oct-Nov: ~85% paid (creates realistic 1-2 month arrears for ~15 students)
      // Dec (current): ~65% paid (mix of Lunas, Belum Bayar bulan berjalan, dan Ada Tunggakan Lalu)
      let isPaid = true;
      if (month === 10 && idx % 13 === 2) isPaid = false;
      if (month === 11 && (idx % 9 === 1 || idx % 13 === 2)) isPaid = false;
      if (month === 12 && (idx % 3 === 0 || idx % 9 === 1 || idx % 13 === 2)) {
        isPaid = false;
      }

      if (!isPaid) continue;

      const day = String(3 + ((idx * 3 + month) % 14)).padStart(2, '0');
      const monthStr = String(month).padStart(2, '0');
      const uniqueKey = `${student.nomor_id}_${year}_${month}`;

      list.push({
        id: `pay-${uniqueKey}`,
        unique_key: uniqueKey,
        nomor_id: student.nomor_id,
        bulan: month,
        tahun: year,
        nominal: DEFAULT_MONTHLY_FEE,
        status: 'Lunas',
        metode: methods[(idx + month) % methods.length],
        tanggal_bayar: `${year}-${monthStr}-${day}`,
        catatan: 'Iuran bulanan rutin SIBC Academy',
        updated_by: 'Admin Utama SIBC',
      });
    }
  });

  return list;
}

export function createSeedAttendanceLogs(): AttendanceLog[] {
  const today = new Date().toISOString().slice(0, 10);
  const sample = SEED_STUDENTS.filter((s) => s.status_aktif === 'Aktif').slice(1, 5);
  const presets: { waktu: string; status: AttendanceLog['status']; pencatat: string }[] = [
    { waktu: '15:24:12 WIB', status: 'Hadir Tepat Waktu', pencatat: 'Coach Hendra Wijaya' },
    { waktu: '15:27:45 WIB', status: 'Hadir Tepat Waktu', pencatat: 'Coach Hendra Wijaya' },
    { waktu: '15:41:08 WIB', status: 'Terlambat', pencatat: 'Coach Raka Pratama' },
    { waktu: '15:15:00 WIB', status: 'Izin', pencatat: 'Administrator' },
  ];

  return sample.map((s, idx) => ({
    id: `att-seed-${s.nomor_id}-${today}`,
    tanggal: today,
    waktu_wib: presets[idx].waktu,
    nomor_id: s.nomor_id,
    nama_siswa: s.nama,
    kelompok: s.kelompok,
    status: presets[idx].status,
    pencatat: presets[idx].pencatat,
    created_at: new Date().toISOString(),
  }));
}

