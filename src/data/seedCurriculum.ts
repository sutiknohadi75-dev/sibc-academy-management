import type { CurriculumStoreState } from '../types';
import { getCurrentMonthWib, getCurrentYearWib, getTodayWibIsoDate } from '../utils/wibTime';

export function createSeedCurriculumState(): CurriculumStoreState {
  const year = getCurrentYearWib();
  const month = getCurrentMonthWib();
  const nowIso = getTodayWibIsoDate();

  return {
    monthly: [
      {
        id: 'cur-m-u10pa-1',
        kelompok: 'SIBA U10 PA',
        tahun: year,
        bulan: month,
        tema_utama: 'Fundamental Ball Control & Koordinasi Gerak Dasar',
        tujuan_bulanan:
          'Membangun kenyamanan dribble dua tangan, koordinasi kaki (triple threat & pivot), serta kesenangan bermain basket.',
        fokus_skill: [
          'Ball Handling & Dribbling',
          'Passing & Catching',
          'Footwork & Finishing',
        ],
        target_evaluasi:
          'Siswa mampu dribble zig-zag kanan-kiri tanpa melihat bola dan melakukan chest pass akurat jarak 4 meter.',
        catatan: 'Gunakan bola ukuran 5 dan ring tinggi standar mini-basketball.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-m-u12pa-1',
        kelompok: 'SIBA U12 PA',
        tahun: year,
        bulan: month,
        tema_utama: 'Fundamental Passing, Lay-Up Dua Sisi & Man-to-Man Dasar',
        tujuan_bulanan:
          'Meningkatkan kecepatan eksekusi lay-up kanan-kiri, akurasi passing bergerak, dan posisi bertahan man-to-man.',
        fokus_skill: [
          'Passing & Catching',
          'Shooting & Lay-Up',
          'Defense & Rebound',
        ],
        target_evaluasi:
          'Minimal 75% keberhasilan lay-up kanan-kiri dari dribble dan transisi bertahan cepat setelah kehilangan bola.',
        catatan: 'Tekankan komunikasi verbal saat bertahan dan spacing 4-out.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-m-u14pa-1',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        tema_utama: 'Attacking Closeout, Pick & Roll Dasar & Help Defense',
        tujuan_bulanan:
          'Mengembangkan pengambilan keputusan saat menyerang (drive vs kick), eksekusi pick & roll sederhana, serta rotasi help defense.',
        fokus_skill: [
          'Ball Handling & Dribbling',
          'Footwork & Finishing',
          'Defense & Rebound',
          'Team Play & Spacing',
        ],
        target_evaluasi:
          'Mampu membaca defender pada 3v3 half-court, finish dengan euro-step/floater, dan melakukan box-out konsisten.',
        catatan: 'Integrasi persiapan turnamen antar klub Jawa Timur.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-m-u14pi-1',
        kelompok: 'SIBA U14 PI',
        tahun: year,
        bulan: month,
        tema_utama: 'Shooting Mechanics, Catch & Shoot & Full-Court Transition',
        tujuan_bulanan:
          'Memperkuat fondasi shooting form (BEEF), footwork catch-and-shoot, serta kecepatan transisi fastbreak 3-lane.',
        fokus_skill: [
          'Shooting & Lay-Up',
          'Passing & Catching',
          'Physical & Conditioning',
        ],
        target_evaluasi:
          'Konsistensi form tembakan mid-range 10 repetisi dan akurasi outlet pass transisi cepat.',
        catatan: 'Perhatikan follow-through dan keseimbangan pendaratan.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-m-u16pa-1',
        kelompok: 'SIBA U16 PA',
        tahun: year,
        bulan: month,
        tema_utama: 'Motion Offense 5-Out, Shell Defense & Game Conditioning',
        tujuan_bulanan:
          'Mematangkan eksekusi pola serangan 5-Out Motion, kedisiplinan Shell Defense (ball-deny-help), serta daya tahan fisik pertandingan 4 kuarter.',
        fokus_skill: [
          'Team Play & Spacing',
          'Defense & Rebound',
          'Physical & Conditioning',
          'Game IQ & Mentality',
        ],
        target_evaluasi:
          'Eksekusi motion offense tanpa turnover selama 24 detik shot clock & intensitas closeout tinggi.',
        catatan: 'Wajib evaluasi statistik turnover dan free-throw tiap akhir pekan.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-m-u16pi-1',
        kelompok: 'SIBA U16 PI',
        tahun: year,
        bulan: month,
        tema_utama: 'Perimeter Shooting, Pressure Defense & Decision Making',
        tujuan_bulanan:
          'Meningkatkan kepercayaan diri tembakan perimeter & 3-point, tekanan pertahanan half-court, dan kepemimpinan di lapangan.',
        fokus_skill: [
          'Shooting & Lay-Up',
          'Defense & Rebound',
          'Game IQ & Mentality',
        ],
        target_evaluasi:
          'Akurasi free-throw minimal 70% dan konsistensi komunikasi switch/hedge defense.',
        catatan: 'Sertakan sesi film/evaluasi singkat 10 menit di akhir sesi.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
    ],
    weekly: [
      {
        id: 'cur-w-u14pa-1',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        judul_mingguan: 'Minggu 1 — Stabilitas Ball Handling & Footwork Triple Threat',
        fokus_mingguan:
          'Penguatan dribble rendah dengan tekanan, jab step, pivot depan-belakang, dan finishing lay-up dua langkah tanpa travel.',
        intensitas: 'Sedang',
        target_mingguan: 'Zero travelling pada drill attack closeout 1v1.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-w-u14pa-2',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 2,
        judul_mingguan: 'Minggu 2 — Passing Under Pressure & Pick-and-Roll 2v2',
        fokus_mingguan:
          'Bounce pass, pocket pass masuk ke roller, sudut screen yang legal, serta membaca defender hedge vs drop.',
        intensitas: 'Tinggi',
        target_mingguan: 'Minimal 5 dari 7 eksekusi 2v2 pick-and-roll menghasilkan open look.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-w-u14pa-3',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 3,
        judul_mingguan: 'Minggu 3 — Shell Defense 4v4, Rotasi Help & Box-Out',
        fokus_mingguan:
          'Stance bertahan rendah, posisi jump-to-the-ball, rotasi help-the-helper, serta pengamanan defensive rebound.',
        intensitas: 'Tinggi',
        target_mingguan: 'Maksimal 1 offensive rebound lawan dalam scrimmage 10 menit.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-w-u14pa-4',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 4,
        judul_mingguan: 'Minggu 4 — Integrasi 5v5 Scrimmage & Evaluasi Bulanan',
        fokus_mingguan:
          'Simulasi situasi pertandingan (special situation, baseline out of bounds, end-of-quarter) dan evaluasi parameter skill.',
        intensitas: 'Pertandingan',
        target_mingguan: 'Penerapan spacing & komunikasi defensif selama 2×10 menit scrimmage.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-w-u16pa-1',
        kelompok: 'SIBA U16 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        judul_mingguan: 'Minggu 1 — Prinsip Spacing 5-Out & Pass-Cut-Replace',
        fokus_mingguan:
          'Menjaga jarak antar pemain 4–5 meter, kecepatan backdoor cut, dan timing fill spot.',
        intensitas: 'Sedang',
        target_mingguan: 'Aliran bola lancar minimal 4 umpan sebelum penetrasi.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-w-u12pa-1',
        kelompok: 'SIBA U12 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        judul_mingguan: 'Minggu 1 — Lay-Up Kanan-Kiri & Passing Bergerak',
        fokus_mingguan:
          'Koordinasi langkah kanan-kiri / kiri-kanan, perlindungan bola saat drive, dan 2-man weave passing.',
        intensitas: 'Sedang',
        target_mingguan: 'Semua siswa mampu menyelesaikan lay-up tangan lemah dengan benar.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-w-u10pa-1',
        kelompok: 'SIBA U10 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        judul_mingguan: 'Minggu 1 — Fun Dribbling Games & Chest Pass Dasar',
        fokus_mingguan:
          'Dribble stationary, red-light green-light dribble, dan passing berpasangan dengan target dada.',
        intensitas: 'Ringan',
        target_mingguan: 'Siswa antusias dan mampu menjaga kontrol bola selama 30 detik.',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
    ],
    sessions: [
      {
        id: 'cur-s-u14pa-1',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        sesi_ke: 1,
        schedule_id: 'sch-1',
        hari: 'Senin',
        judul_sesi: 'Sesi 1 — Two-Ball Dribble, Closeout Attack & 1v1 Wing',
        durasi_menit: 120,
        pemanasan:
          '15 mnt: Dynamic stretching, defensive slide zig-zag, ball wraps & fingertip tap.',
        materi_inti:
          '1) Two-Ball Dribble (pound, alternate, crossover) — 20 mnt\n2) Jab Step & Attack Closeout Finish (kanan & kiri) — 25 mnt\n3) 1v1 Wing Live dari posisi Triple Threat — 20 mnt',
        game_situasi:
          '25 mnt: 3v3 Half-Court (wajib minimal 2 passing sebelum drive, fokus spacing & kick-out).',
        pendinginan:
          '15 mnt: Free-throw challenge (target 5 masuk beruntun), static stretching, evaluasi coach.',
        peralatan: 'Bola size 6/7 (15 buah), 12 cone, rompi 2 warna, stopwatch & peluit',
        catatan_coach: 'Pastikan lutut ditekuk saat triple threat dan pandangan tetap ke ring/rekan.',
        status: 'Terjadwal',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-s-u14pa-2',
        kelompok: 'SIBA U14 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        sesi_ke: 2,
        schedule_id: 'sch-7',
        hari: 'Kamis',
        judul_sesi: 'Sesi 2 — Drive & Kick, Finishing Contact & 4v4 Shell',
        durasi_menit: 120,
        pemanasan:
          '15 mnt: Jogging + agility ladder, form shooting jarak dekat 20 repetisi.',
        materi_inti:
          '1) Mikan Drill & Reverse Lay-Up Finishing — 20 mnt\n2) Drive & Kick Passing ke Corner Shooter — 25 mnt\n3) 4v4 Shell Defense (posisi ball-deny-help) — 25 mnt',
        game_situasi:
          '25 mnt: 4v4 Continuous Transition (poin bonus +1 jika tercipta dari assist kick-out).',
        pendinginan:
          '10 mnt: Pendinginan berpasangan, evaluasi disiplin rotasi defense.',
        peralatan: 'Bola size 6/7, agility ladder, 8 cone, rompi 2 warna',
        catatan_coach: 'Tekankan komunikasi "BALL!", "HELP!", dan "BOX OUT!" dengan lantang.',
        status: 'Terjadwal',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-s-u16pa-1',
        kelompok: 'SIBA U16 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        sesi_ke: 1,
        schedule_id: 'sch-2',
        hari: 'Senin',
        judul_sesi: 'Sesi 1 — 5-Out Motion Pass & Cut + Full-Court Conditioning',
        durasi_menit: 120,
        pemanasan:
          '15 mnt: Mobility drill, sprint 3/4 court progressive, partner form shooting.',
        materi_inti:
          '1) 5-Out Breakdown 3v0 & 5v0 Pass-Cut-Fill — 25 mnt\n2) Catch & Shoot off Screen (5 spot perimeter) — 25 mnt\n3) 5v5 Half-Court Controlled Motion Offense — 25 mnt',
        game_situasi:
          '20 mnt: Scrimmage 5v5 dengan shot clock 24 detik (penalti sprint jika turnover unforced).',
        pendinginan:
          '10 mnt: 10 free throws under fatigue, stretching & debriefing taktik.',
        peralatan: 'Bola size 7, stopwatch, papan taktik coach, rompi 2 warna',
        catatan_coach: 'Fokus pada ketajaman V-cut sebelum menerima bola di wing.',
        status: 'Terjadwal',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-s-u14pi-1',
        kelompok: 'SIBA U14 PI',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        sesi_ke: 1,
        schedule_id: 'sch-3',
        hari: 'Selasa',
        judul_sesi: 'Sesi 1 — BEEF Shooting Form & 3-Lane Fastbreak',
        durasi_menit: 120,
        pemanasan:
          '15 mnt: Dynamic warm-up, one-hand form shooting 1 meter dari ring.',
        materi_inti:
          '1) Catch & Shoot Footwork (1-2 step & hop) — 25 mnt\n2) 3-Man Weave + Outlet Pass Fastbreak — 25 mnt\n3) Pull-Up Jumper setelah 1 dribble — 20 mnt',
        game_situasi:
          '25 mnt: 3v3 & 4v4 Transition Game (fokus mengisi lane kiri, tengah, kanan).',
        pendinginan:
          '10 mnt: Free throw berpasangan, stretching & motivasi coach.',
        peralatan: 'Bola size 6, 10 cone, rompi 2 warna',
        catatan_coach: 'Jaga siku tetap sejajar ring dan tahan follow-through sampai bola masuk.',
        status: 'Terjadwal',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-s-u12pa-1',
        kelompok: 'SIBA U12 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        sesi_ke: 1,
        schedule_id: 'sch-5',
        hari: 'Rabu',
        judul_sesi: 'Sesi 1 — Lay-Up Kanan-Kiri & 2-Man Passing',
        durasi_menit: 90,
        pemanasan:
          '15 mnt: Ball handling stationary, relay dribble ringan antar cone.',
        materi_inti:
          '1) Footwork Lay-Up Kanan & Kiri (tanpa dribble → 1 dribble → full speed) — 25 mnt\n2) Chest Pass & Bounce Pass bergerak 2 jalur — 20 mnt',
        game_situasi:
          '20 mnt: 3v3 Mini Game (poin dobel untuk lay-up tangan kiri).',
        pendinginan:
          '10 mnt: Shooting game "Knockout", stretching & evaluasi singkat.',
        peralatan: 'Bola size 5/6, 10 cone, rompi',
        catatan_coach: 'Berikan apresiasi setiap percobaan lay-up dengan tangan non-dominan.',
        status: 'Terjadwal',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
      {
        id: 'cur-s-u10pa-1',
        kelompok: 'SIBA U10 PA',
        tahun: year,
        bulan: month,
        minggu_ke: 1,
        sesi_ke: 1,
        schedule_id: 'sch-8',
        hari: 'Kamis',
        judul_sesi: 'Sesi 1 — Fun Dribble Tag, Pivot Dasar & Mini Lay-Up',
        durasi_menit: 90,
        pemanasan:
          '15 mnt: Permainan kejar-kejaran dribble (Dribble Tag) & peregangan ceria.',
        materi_inti:
          '1) Dribble kanan-kiri sambil angkat kepala (baca angka jari coach) — 20 mnt\n2) Stop & Pivot (jump stop + pivot kanan/kiri) — 20 mnt\n3) Under-basket & Mini Lay-Up — 15 mnt',
        game_situasi:
          '15 mnt: 3v3 Half-Court fun game dengan aturan semua pemain wajib sentuh bola.',
        pendinginan:
          '5 mnt: Pendinginan, tepuk semangat SGBA & pesan latihan rumah.',
        peralatan: 'Bola size 5, cone warna-warni, rompi',
        catatan_coach: 'Jaga suasana positif, instruksi singkat dan perbanyak demonstrasi visual.',
        status: 'Terjadwal',
        updated_at: nowIso,
        updated_by: 'Admin Utama SIBC',
      },
    ],
  };
}
