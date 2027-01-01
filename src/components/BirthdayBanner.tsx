import React, { useMemo } from 'react';
import { Cake, MessageCircle, Sparkles, Trophy } from 'lucide-react';
import type { CoachProfile, Personnel, Student, StudentPhotoMap } from '../types';
import {
  calculateAgeOnDate,
  formatBirthDateDisplay,
  getEffectiveKuInfo,
  getStudentInitials,
  isBirthdayToday,
  normalizeWhatsappNumber,
} from '../utils/calculations';

interface BirthdayBannerProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  coachProfiles: CoachProfile[];
  personnel: Personnel[];
}

interface BirthdayCelebrant {
  id: string;
  kind: 'student' | 'coach' | 'admin';
  name: string;
  photoUrl?: string;
  badgePrimary: string;
  badgeSecondary?: string;
  age: number | null;
  birthDate: string;
  phone?: string;
  wish: string;
  waMessage: string;
}

const STUDENT_WISHES: readonly string[] = [
  'Terus asah fundamental, jaga semangat latihan, dan jadilah shooter paling percaya diri di setiap pertandingan! Selamat ulang tahun, bintang lapangan!',
  'Semoga di usia baru ini dribble makin tajam, defense makin kokoh, dan setiap langkahmu membawa prestasi juara bersama tim!',
  'Selamat ulang tahun! Tetap disiplin di lapangan, berani bermimpi besar, dan raih rebound demi rebound menuju masa depan yang gemilang!',
  'Tambah usia, tambah matang visi bermainmu! Terus kerja keras di setiap sesi latihan—lapangan selalu menanti aksi terbaikmu!',
  'Happy Birthday! Semoga sehat selalu, stamina makin prima, dan setiap tembakanmu selalu menemukan jaring menuju kemenangan!',
];

const COACH_WISHES: readonly string[] = [
  'Terima kasih atas dedikasi, strategi, dan energi luar biasa dalam membentuk mental juara para atlet muda. Selamat ulang tahun, Coach! Terus menginspirasi di pinggir maupun tengah lapangan!',
  'Selamat ulang tahun, Coach! Semoga selalu diberi kesehatan, kekuatan, dan visi kepelatihan yang semakin tajam untuk mencetak generasi pebasket hebat!',
  'Di balik setiap tim tangguh, selalu ada pelatih hebat yang tak kenal lelah membimbing. Selamat ulang tahun, Coach—semoga tahun ini penuh kemenangan dan berkah!',
  'Happy Birthday, Coach! Terus menjadi mentor terbaik yang menanamkan sportivitas, disiplin, dan semangat pantang menyerah di setiap sesi latihan!',
  'Selamat bertambah usia, Coach! Semoga setiap playbook dan bimbingan yang diberikan berbuah prestasi membanggakan bagi seluruh keluarga besar akademi!',
];

function pickDeterministicIndex(seed: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return length > 0 ? hash % length : 0;
}

function normalizeStaffKey(name: string): string {
  return name.replace(/^Coach\s+/i, '').trim().toLowerCase();
}

export const BirthdayBanner: React.FC<BirthdayBannerProps> = ({
  students,
  studentPhotos,
  coachProfiles,
  personnel,
}) => {
  const celebrants = useMemo<BirthdayCelebrant[]>(() => {
    const today = new Date();
    const yearKey = today.getFullYear();
    const list: BirthdayCelebrant[] = [];

    // 1. Students celebrating today (only active students)
    students.forEach((stu) => {
      if (stu.status_aktif !== 'Aktif') return;
      if (!stu.tanggal_lahir || !isBirthdayToday(stu.tanggal_lahir, today)) return;
      const kuInfo = getEffectiveKuInfo(stu, today);
      const age = kuInfo.age;
      const wishIdx = pickDeterministicIndex(
        `stu-${stu.nomor_id}-${yearKey}`,
        STUDENT_WISHES.length
      );
      const wish = STUDENT_WISHES[wishIdx];
      const agePhrase = age !== null ? ` yang ke-${age}` : '';
      const kuBadge = kuInfo.effectiveKu !== '-' ? kuInfo.effectiveKu : stu.kelompok;
      const waMessage =
        `Halo ${stu.nama}! Selamat Ulang Tahun${agePhrase} dari keluarga besar SGBA (Semen Gresik Basketball Academy)! ` +
        `${wish} Tetap semangat latihan bersama ${stu.kelompok}!`;

      list.push({
        id: `bday-stu-${stu.id}`,
        kind: 'student',
        name: stu.nama,
        photoUrl: studentPhotos[stu.nomor_id],
        badgePrimary: kuBadge,
        badgeSecondary: kuBadge !== stu.kelompok ? stu.kelompok : undefined,
        age,
        birthDate: stu.tanggal_lahir,
        phone: stu.no_whatsapp,
        wish,
        waMessage,
      });
    });

    // 2. Coaches & Personnel celebrating today (deduplicated between coachProfiles & personnel)
    const seenBarcodes = new Set<string>();
    const seenStaffNames = new Set<string>();

    const personnelByBarcode = new Map<string, Personnel>();
    const personnelByName = new Map<string, Personnel>();
    personnel.forEach((p) => {
      if (p.barcode_code) personnelByBarcode.set(p.barcode_code.toUpperCase(), p);
      personnelByName.set(normalizeStaffKey(p.nama), p);
    });

    coachProfiles.forEach((coach) => {
      const matchedPersonnel =
        personnelByBarcode.get(coach.barcode_code.toUpperCase()) ||
        personnelByName.get(normalizeStaffKey(coach.nama));

      const birthDate = coach.tanggal_lahir || matchedPersonnel?.tanggal_lahir;
      if (coach.barcode_code) seenBarcodes.add(coach.barcode_code.toUpperCase());
      seenStaffNames.add(normalizeStaffKey(coach.nama));

      if (!birthDate || !isBirthdayToday(birthDate, today)) return;
      const age = calculateAgeOnDate(birthDate, today);
      const wishIdx = pickDeterministicIndex(
        `coach-${coach.id}-${yearKey}`,
        COACH_WISHES.length
      );
      const wish = COACH_WISHES[wishIdx];
      const displayName = /^Coach\s+/i.test(coach.nama)
        ? coach.nama
        : `Coach ${coach.nama}`;
      const agePhrase = age !== null ? ` yang ke-${age}` : '';
      const waMessage =
        `Halo ${displayName}! Selamat Ulang Tahun${agePhrase} dari seluruh keluarga besar SGBA (Semen Gresik Basketball Academy)! ` +
        `${wish}`;

      list.push({
        id: `bday-coach-${coach.id}`,
        kind: 'coach',
        name: displayName,
        photoUrl: coach.photo_url,
        badgePrimary: 'Coach',
        age,
        birthDate,
        phone: coach.no_telepon || matchedPersonnel?.no_telepon,
        wish,
        waMessage,
      });
    });

    personnel.forEach((p) => {
      const codeUpper = p.barcode_code.toUpperCase();
      const normName = normalizeStaffKey(p.nama);
      if (seenBarcodes.has(codeUpper) || seenStaffNames.has(normName)) return;
      if (!p.tanggal_lahir || !isBirthdayToday(p.tanggal_lahir, today)) return;

      const age = calculateAgeOnDate(p.tanggal_lahir, today);
      const wishIdx = pickDeterministicIndex(
        `per-${p.id}-${yearKey}`,
        COACH_WISHES.length
      );
      const wish = COACH_WISHES[wishIdx];
      const agePhrase = age !== null ? ` yang ke-${age}` : '';
      const waMessage =
        `Halo ${p.nama}! Selamat Ulang Tahun${agePhrase} dari seluruh keluarga besar SGBA (Semen Gresik Basketball Academy)! ` +
        `${wish}`;

      list.push({
        id: `bday-per-${p.id}`,
        kind: p.role === 'Admin' ? 'admin' : 'coach',
        name: p.nama,
        badgePrimary: p.role === 'Admin' ? 'Admin' : 'Coach',
        age,
        birthDate: p.tanggal_lahir,
        phone: p.no_telepon,
        wish,
        waMessage,
      });
    });

    return list;
  }, [students, studentPhotos, coachProfiles, personnel]);

  if (celebrants.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Ucapan Selamat Ulang Tahun Hari Ini"
      className="relative rounded-2xl overflow-hidden border border-[#F97316]/35 bg-gradient-to-br from-[#142157] via-[#1B2C6F] to-[#231942] text-white shadow-md"
    >
      {/* Subtle celebratory court accent glow */}
      <div
        className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-[#F97316]/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-[#C8232C]/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F97316] to-[#C8232C] flex items-center justify-center shadow-sm shrink-0">
              <Cake className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#FDBA74]">
                <Sparkles className="w-3.5 h-3.5" />
                Happy Birthday · SGBA Family
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight leading-snug">
                Selamat Ulang Tahun Hari Ini!
              </h3>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-[#FDBA74] tabular-nums">
            <Trophy className="w-3.5 h-3.5" />
            {celebrants.length} Orang Berulang Tahun
          </span>
        </div>

        <div
          className={`grid grid-cols-1 ${
            celebrants.length > 1 ? 'lg:grid-cols-2' : ''
          } gap-4`}
        >
          {celebrants.map((person) => {
            const waNum = normalizeWhatsappNumber(person.phone);
            const waHref = waNum
              ? `https://wa.me/${waNum}?text=${encodeURIComponent(person.waMessage)}`
              : null;

            return (
              <div
                key={person.id}
                className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-4 flex flex-col sm:flex-row items-start gap-4 hover:bg-white/14 transition-colors"
              >
                {/* Avatar (Database Foto or Navy-Orange Gradient Initials Fallback) */}
                <div className="relative shrink-0">
                  {person.photoUrl ? (
                    <img
                      src={person.photoUrl}
                      alt={person.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-2xl object-cover ring-2 ring-[#F97316] shadow-md"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#142157] to-[#F97316] ring-2 ring-[#FDBA74]/80 shadow-md flex items-center justify-center text-white text-xl font-extrabold tracking-tight">
                      {getStudentInitials(person.name)}
                    </div>
                  )}
                  {person.age !== null && (
                    <span className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-lg bg-[#F97316] text-white text-[10px] font-extrabold shadow-sm tabular-nums">
                      {person.age} th
                    </span>
                  )}
                </div>

                {/* Details & Basketball Wish */}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm sm:text-base font-extrabold text-white leading-tight">
                      {person.name}
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${
                        person.kind === 'student'
                          ? 'bg-[#F97316]/25 text-[#FED7AA] border border-[#F97316]/50'
                          : 'bg-[#C8232C]/80 text-white border border-white/20'
                      }`}
                    >
                      {person.badgePrimary}
                    </span>
                    {person.badgeSecondary && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/10 text-blue-100">
                        {person.badgeSecondary}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] font-semibold text-[#FDBA74] tabular-nums">
                    {formatBirthDateDisplay(person.birthDate)}
                    {person.age !== null ? ` · Genap ${person.age} Tahun` : ''}
                  </p>

                  <p className="text-xs text-blue-100/95 leading-relaxed">
                    “{person.wish}”
                  </p>

                  {waHref && (
                    <div className="pt-1">
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Kirim Ucapan WA
                      </a>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
