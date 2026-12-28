import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarCheck2,
  ClipboardCheck,
  Clock,
  Images,
  Play,
  ScanBarcode,
  Trophy,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Evaluation,
  EventCategory,
  MediaItem,
  NavigationIntent,
  Quarter,
  Student,
  StudentPhotoMap,
  UserRole,
} from '../types';
import {
  ACADEMIC_YEARS,
  AGE_GROUPS,
  PARTICIPATION_EVENT_CATEGORIES,
  QUARTERS,
} from '../types';
import { HERO_BANNER_IMAGE } from '../data/seedData';
import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  formatIndonesianDate,
  getAttendancePercent,
  getStudentInitials,
  getTotalPoints,
  needsDisciplineAttention,
} from '../utils/calculations';

interface OverviewPageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  evaluations: Evaluation[];
  media: MediaItem[];
  role: UserRole;
  onNavigate: (intent: NavigationIntent) => void;
  onOpenLogin: () => void;
}

interface TopKuLeader {
  kuFull: string;
  kuShort: string;
  student: Student;
  totalPoints: number;
}

function getEventCategoryBadgeClass(cat: EventCategory): string {
  switch (cat) {
    case 'Turnamen':
      return 'bg-[#EA580C] text-white';
    case 'Sparring':
      return 'bg-sky-600 text-white';
    case 'Event':
      return 'bg-emerald-600 text-white';
    default:
      return 'bg-slate-700 text-white';
  }
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  students,
  studentPhotos,
  evaluations,
  media,
  role,
  onNavigate,
  onOpenLogin,
}) => {
  const isPublic = role === 'Umum';
  const [selectedYear, setSelectedYear] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [selectedQuarter, setSelectedQuarter] = useState<Quarter>(DEFAULT_QUARTER);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const genderCounts = useMemo(() => {
    const putra = students.filter((s) => s.gender === 'Putra').length;
    const putri = students.filter((s) => s.gender === 'Putri').length;
    return { putra, putri };
  }, [students]);

  const activeQuarterEvals = useMemo(
    () =>
      evaluations.filter(
        (e) => e.tahun_ajaran === selectedYear && e.quarter === selectedQuarter
      ),
    [evaluations, selectedYear, selectedQuarter]
  );

  const evalByStudent = useMemo(() => {
    const map = new Map<string, Evaluation>();
    activeQuarterEvals.forEach((e) => map.set(e.nomor_id, e));
    return map;
  }, [activeQuarterEvals]);

  // Ranking 1 per Kelompok Umur (KU) for selected Tahun Ajaran & Quarter
  const topKuLeaders = useMemo<TopKuLeader[]>(() => {
    const leaders: TopKuLeader[] = [];
    AGE_GROUPS.forEach((ku) => {
      const candidates = activeStudents
        .filter((s) => s.kelompok === ku)
        .map((student) => {
          const evaluation = evalByStudent.get(student.nomor_id);
          if (!evaluation) return null;
          return {
            student,
            totalPoints: getTotalPoints(evaluation),
            attendancePct: getAttendancePercent(
              evaluation.jumlah_hadir,
              evaluation.jumlah_jadwal
            ),
          };
        })
        .filter(
          (
            item
          ): item is { student: Student; totalPoints: number; attendancePct: number } =>
            item !== null
        );

      if (candidates.length === 0) return;

      candidates.sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.attendancePct !== a.attendancePct) {
          return b.attendancePct - a.attendancePct;
        }
        return a.student.nama.localeCompare(b.student.nama);
      });

      const best = candidates[0];
      leaders.push({
        kuFull: ku,
        kuShort: ku.replace(/^SIBA\s+/i, ''),
        student: best.student,
        totalPoints: best.totalPoints,
      });
    });
    return leaders;
  }, [activeStudents, evalByStudent]);

  const kpis = useMemo(() => {
    const total = students.length;
    const active = activeStudents.length;
    const evaluatedCount = activeStudents.filter((s) =>
      evalByStudent.has(s.nomor_id)
    ).length;
    const progressPct = active > 0 ? Math.round((evaluatedCount / active) * 100) : 0;

    let sumPct = 0;
    let countPct = 0;
    activeQuarterEvals.forEach((e) => {
      if (e.jumlah_jadwal > 0) {
        sumPct += getAttendancePercent(e.jumlah_hadir, e.jumlah_jadwal);
        countPct += 1;
      }
    });
    const avgAttendance = countPct > 0 ? Math.round(sumPct / countPct) : 0;

    return { total, active, evaluatedCount, progressPct, avgAttendance };
  }, [students, activeStudents, activeQuarterEvals, evalByStudent]);

  // Stacked bar chart: Putra vs Putri per KU bracket (U8, U10, U12, U14, U16)
  const genderPerBracket = useMemo(() => {
    const brackets = ['U8', 'U10', 'U12', 'U14', 'U16'];
    return brackets.map((b) => {
      const inBracket = students.filter((s) => s.kelompok.includes(` ${b} `));
      return {
        ku: b,
        Putra: inBracket.filter((s) => s.gender === 'Putra').length,
        Putri: inBracket.filter((s) => s.gender === 'Putri').length,
      };
    });
  }, [students]);

  // Attendance per exact KU
  const attendancePerKu = useMemo(() => {
    return AGE_GROUPS.map((ku) => {
      const inKu = activeStudents.filter((s) => s.kelompok === ku);
      const evals = inKu
        .map((s) => evalByStudent.get(s.nomor_id))
        .filter((e): e is Evaluation => Boolean(e && e.jumlah_jadwal > 0));
      const avg =
        evals.length > 0
          ? Math.round(
              evals.reduce(
                (acc, e) => acc + getAttendancePercent(e.jumlah_hadir, e.jumlah_jadwal),
                0
              ) / evals.length
            )
          : 0;
      return {
        ku: ku.replace('SIBA ', ''),
        hadir: avg,
        count: evals.length,
      };
    });
  }, [activeStudents, evalByStudent]);

  // Discipline warning list (staff only)
  const warningList = useMemo(() => {
    if (isPublic) return [];
    return activeStudents
      .map((student) => ({
        student,
        evaluation: evalByStudent.get(student.nomor_id),
      }))
      .filter(
        (item): item is { student: Student; evaluation: Evaluation } =>
          Boolean(item.evaluation) && needsDisciplineAttention(item.evaluation)
      )
      .sort((a, b) => {
        const pctA = getAttendancePercent(
          a.evaluation.jumlah_hadir,
          a.evaluation.jumlah_jadwal
        );
        const pctB = getAttendancePercent(
          b.evaluation.jumlah_hadir,
          b.evaluation.jumlah_jadwal
        );
        return pctA - pctB;
      });
  }, [activeStudents, evalByStudent, isPublic]);

  // Prioritize videos + latest photos for the public showcase
  const publicShowcaseMedia = useMemo(() => {
    const videos = media.filter((m) => m.tipe === 'Video');
    const photos = media.filter((m) => m.tipe === 'Foto');
    return [...videos.slice(0, 2), ...photos.slice(0, 4)].slice(0, 4);
  }, [media]);

  // Dedicated Event Participation gallery items (Turnamen, Sparring, Event)
  const eventGalleryMedia = useMemo(() => {
    const eventCats = new Set<EventCategory>(PARTICIPATION_EVENT_CATEGORIES);
    return media
      .filter((m) => eventCats.has(m.kategori_event))
      .sort((a, b) => b.tanggal_upload.localeCompare(a.tanggal_upload));
  }, [media]);

  const recentMedia = useMemo(() => media.slice(0, 4), [media]);

  const renderTickerTrack = (copyKey: string) => (
    <div key={copyKey} className="flex items-center shrink-0">
      {topKuLeaders.map((leader) => {
        const photoUrl = studentPhotos[leader.student.nomor_id];
        const initials = getStudentInitials(leader.student.nama);
        const itemContent = (
          <>
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={leader.student.nama}
                className="w-6 h-6 rounded-full object-cover ring-1 ring-white/25 shrink-0"
              />
            ) : (
              <span
                className="w-6 h-6 rounded-full bg-gradient-to-br from-[#0F172A] to-[#EA580C] text-white text-[10px] font-extrabold inline-flex items-center justify-center ring-1 ring-white/25 shrink-0"
                aria-hidden="true"
              >
                {initials}
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#FB923C] border border-white/10 text-[10px] font-bold tracking-wide shrink-0">
              {leader.kuShort}
            </span>
            <span className="font-bold text-white text-xs whitespace-nowrap">
              {leader.student.nama}
            </span>
            <span className="text-[11px] text-slate-400 font-mono tabular-nums whitespace-nowrap">
              (#{leader.student.nomor_punggung})
            </span>
            <span className="text-xs font-extrabold text-[#FB923C] tabular-nums whitespace-nowrap">
              {leader.totalPoints} pts
            </span>
            <span className="text-slate-600 px-2 select-none" aria-hidden="true">
              •
            </span>
          </>
        );

        if (!isPublic) {
          return (
            <button
              key={`${copyKey}-${leader.kuFull}`}
              type="button"
              onClick={() =>
                onNavigate({
                  page: 'report-card',
                  studentNomorId: leader.student.nomor_id,
                  tahunAjaran: selectedYear,
                  quarter: selectedQuarter,
                })
              }
              title={`Buka Raport ${leader.student.nama} (${leader.kuFull})`}
              className="inline-flex items-center gap-2 py-1 pl-1.5 pr-1 hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
            >
              {itemContent}
            </button>
          );
        }

        return (
          <div
            key={`${copyKey}-${leader.kuFull}`}
            className="inline-flex items-center gap-2 py-1 pl-1.5 pr-1"
          >
            {itemContent}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* TOP KU Running Text / Marquee Ticker */}
      <section
        aria-label="Ranking 1 per Kelompok Umur (TOP KU)"
        className="rounded-2xl bg-[#0F172A] text-white border border-slate-800 shadow-sm overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center">
          {/* Left Label */}
          <div className="flex items-center justify-between sm:justify-start gap-2.5 px-4 py-2.5 bg-[#EA580C] text-white shrink-0">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 shrink-0" />
              <span className="text-xs font-extrabold tracking-wider uppercase whitespace-nowrap">
                TOP KU
              </span>
            </div>
            <span className="text-[11px] font-semibold text-orange-100 sm:hidden">
              Rank #1 · {selectedYear} {selectedQuarter}
            </span>
          </div>

          {/* Smooth Scrolling Track (Pauses on Hover) */}
          <div className="sibc-marquee-container relative flex-1 min-w-0 overflow-hidden py-2 px-3">
            {topKuLeaders.length === 0 ? (
              <p className="text-xs text-slate-400 px-2 py-0.5 truncate">
                Belum ada data penilaian raport untuk periode {selectedYear} ·{' '}
                {selectedQuarter}.
              </p>
            ) : (
              <div className="sibc-marquee-track">
                {renderTickerTrack('a')}
                {renderTickerTrack('b')}
              </div>
            )}
          </div>

          {/* Compact Period Selector for TOP KU & Dashboard */}
          <div className="flex items-center justify-end gap-1.5 px-3 py-2 sm:py-1.5 border-t sm:border-t-0 sm:border-l border-slate-800 bg-slate-900/80 shrink-0">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Pilih Tahun Ajaran"
              className="bg-slate-800 text-slate-100 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-[#EA580C]"
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  TA {y}
                </option>
              ))}
            </select>
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(e.target.value as Quarter)}
              aria-label="Pilih Quarter"
              className="bg-slate-800 text-slate-100 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-[#EA580C]"
            >
              {QUARTERS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* PUBLIC MODE: Highlight Galeri Video & Foto Terbaru right at the top */}
      {isPublic ? (
        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#EA580C]">
                SEMEN INDONESIA BASKETBALL ACADEMY
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5 text-balance">
                Galeri Video & Foto Terbaru
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Dokumentasi latihan rutin, sparring, dan momen terbaik atlet SIBC Academy
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'gallery', galleryTab: 'gallery' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Images className="w-4 h-4" />
                Lihat Semua Galeri
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <ScanBarcode className="w-4 h-4 text-[#EA580C]" />
                Masuk Staf
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {publicShowcaseMedia.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate({ page: 'gallery', galleryTab: 'gallery' })}
                className="group text-left rounded-xl overflow-hidden border border-slate-200/80 bg-white hover:border-[#EA580C] transition-colors flex flex-col focus:outline-none"
              >
                <div className="relative aspect-4/3 bg-slate-100 overflow-hidden w-full">
                  <img
                    src={item.thumbnail_url || item.url}
                    alt={item.judul}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                  {item.tipe === 'Video' && (
                    <>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono text-[11px] font-semibold tabular-nums">
                        <Clock className="w-3 h-3 text-[#FB923C]" />
                        {item.durasi || '03:20'}
                      </span>
                    </>
                  )}
                  <span className="absolute bottom-2.5 left-2.5 text-[11px] font-semibold text-white">
                    {item.kelompok}
                  </span>
                </div>
                <div className="p-3.5 space-y-1.5 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#EA580C] transition-colors">
                    {item.judul}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {item.kategori_event} · {item.tipe} ·{' '}
                    {formatIndonesianDate(item.tanggal_upload)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        /* ADMIN / COACH MODE: Hero Banner */
        <section className="relative rounded-2xl overflow-hidden bg-[#0F172A] min-h-[220px] sm:min-h-[250px] flex items-end shadow-sm">
          <img
            src={HERO_BANNER_IMAGE}
            alt="Latihan basket Semen Indonesia Basketball Academy"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/95 via-[#0F172A]/75 to-[#0F172A]/25" />
          <div className="relative z-10 p-6 sm:p-8 max-w-2xl space-y-3">
            <p className="text-xs font-bold tracking-widest text-[#FB923C]">
              WELCOME TO SIBC
            </p>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight text-balance">
              Developing Future Champions
            </h2>
            <p className="text-sm text-slate-200 font-medium">
              Performance · Discipline · Teamwork
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'coach-input' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Mulai Input Coach
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'report-card' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold backdrop-blur-xs transition-colors whitespace-nowrap"
              >
                Lihat Raport A4
              </button>
            </div>
          </div>
        </section>
      )}

      {/* KPI Cards: 3 public cards for Umum, 4 cards (including Report Progress) for Admin/Coach */}
      <section
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isPublic ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
        } gap-4`}
      >
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Siswa Aktif</span>
            <UserCheck className="w-5 h-5 text-[#EA580C]" />
          </div>
          <div>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
              {kpis.active}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              dari {kpis.total} total data terdaftar
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Putra / Putri</span>
            <Users className="w-5 h-5 text-[#EA580C]" />
          </div>
          <div>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
              {genderCounts.putra} / {genderCounts.putri}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {kpis.total > 0
                ? `${Math.round((genderCounts.putra / kpis.total) * 100)}% Putra · ${Math.round(
                    (genderCounts.putri / kpis.total) * 100
                  )}% Putri`
                : 'Belum ada data'}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Rata-rata Kehadiran
            </span>
            <CalendarCheck2 className="w-5 h-5 text-[#EA580C]" />
          </div>
          <div>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
              {kpis.avgAttendance}%
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {selectedQuarter} · {selectedYear}
            </p>
          </div>
        </div>

        {!isPublic && (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Progress Raport {selectedQuarter}
              </span>
              <ClipboardCheck className="w-5 h-5 text-[#EA580C]" />
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {kpis.progressPct}%
                </p>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {kpis.evaluatedCount}/{kpis.active}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[#EA580C] rounded-full transition-all duration-300"
                  style={{ width: `${kpis.progressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dedicated Section: Galeri Event (Turnamen, Kejurkab, SIBA Cup, Sparring, Event) */}
      <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#EA580C]">
              <Trophy className="w-3.5 h-3.5" />
              TURNAMEN · SPARRING · EVENT RESMI
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Galeri Event
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Dokumentasi resmi turnamen, Kejurkab, SIBA Cup, sparring, dan kejuaraan yang diikuti SIBC Academy
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'gallery', galleryTab: 'events' })}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Lihat Semua Galeri Event ({eventGalleryMedia.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {eventGalleryMedia.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Belum ada dokumentasi event yang diunggah.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {eventGalleryMedia.slice(0, 4).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate({ page: 'gallery', galleryTab: 'events' })}
                className="group text-left rounded-xl overflow-hidden border border-slate-200/80 bg-white hover:border-[#EA580C] transition-colors flex flex-col focus:outline-none"
              >
                <div className="relative aspect-4/3 bg-slate-100 overflow-hidden w-full">
                  <img
                    src={item.thumbnail_url || item.url}
                    alt={item.judul}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />
                  <span
                    className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide shadow-sm ${getEventCategoryBadgeClass(
                      item.kategori_event
                    )}`}
                  >
                    {item.kategori_event}
                  </span>
                  {item.tipe === 'Video' && (
                    <>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-10 h-10 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono text-[10px] font-semibold tabular-nums">
                        <Clock className="w-3 h-3 text-[#FB923C]" />
                        {item.durasi || '03:30'}
                      </span>
                    </>
                  )}
                  <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-bold">
                    {item.kelompok}
                  </span>
                </div>

                <div className="p-3.5 flex flex-col justify-between gap-2.5 flex-1">
                  <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#EA580C] transition-colors">
                    {item.judul}
                  </h4>
                  <div className="space-y-1 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    <p className="flex items-center gap-1.5 truncate">
                      <Calendar className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                      <span>{formatIndonesianDate(item.tanggal_upload)}</span>
                    </p>
                    <p className="flex items-center gap-1.5 truncate">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.uploader}</span>
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Public-Safe Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Stacked Bar Chart: Putra vs Putri per KU */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Distribusi Siswa per Kelompok Umur
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan jumlah atlet Putra dan Putri dari U8 hingga U16
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={genderPerBracket} barSize={36}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="ku"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar dataKey="Putra" stackId="a" fill="#0F172A" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Putri" stackId="a" fill="#EA580C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Attendance per KU */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Rata-rata Kehadiran per KU ({selectedQuarter} · {selectedYear})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Garis putus-putus menandai standar kehadiran latihan akademi 75%
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendancePerKu} barSize={26}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="ku"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [`${value}%`, 'Rata-rata Hadir']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine y={75} stroke="#DC2626" strokeDasharray="4 4" />
                <Bar dataKey="hadir" radius={[6, 6, 0, 0]}>
                  {attendancePerKu.map((entry) => (
                    <Cell
                      key={entry.ku}
                      fill={
                        entry.hadir === 0
                          ? '#CBD5E1'
                          : entry.hadir < 75
                          ? '#DC2626'
                          : '#EA580C'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Staff-Only Bottom Row: Discipline Warnings & Recent Media */}
      {!isPublic && (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Discipline Alerts */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Peringatan Disiplin ({selectedQuarter})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Siswa dengan kehadiran di bawah 75% atau keterlambatan lebih dari 3 kali
                </p>
              </div>
              <span className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
                {warningList.length} Siswa
              </span>
            </div>

            {warningList.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Seluruh siswa yang telah dinilai memenuhi standar kehadiran dan disiplin.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto -mx-2 px-2">
                {warningList.map(({ student, evaluation }) => {
                  const pct = getAttendancePercent(
                    evaluation.jumlah_hadir,
                    evaluation.jumlah_jadwal
                  );
                  return (
                    <div
                      key={student.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {student.nama}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {student.kelompok} · Hadir {evaluation.jumlah_hadir}/
                          {evaluation.jumlah_jadwal} ({pct}%) · Telat{' '}
                          {evaluation.keterlambatan}x
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 px-2 py-1 rounded-md border border-red-200 whitespace-nowrap">
                          <AlertTriangle className="w-3 h-3" />
                          Perlu Perhatian
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({
                              page: 'coach-input',
                              studentNomorId: student.nomor_id,
                              quarter: selectedQuarter,
                            })
                          }
                          className="text-xs font-semibold text-[#EA580C] hover:underline whitespace-nowrap"
                        >
                          Tinjau
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Media Feed */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Dokumentasi Terbaru
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Foto dan video latihan rutin, sparring, serta kegiatan akademi
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'gallery', galleryTab: 'gallery' })}
                className="text-xs font-semibold text-[#EA580C] hover:underline whitespace-nowrap"
              >
                Lihat Semua
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {recentMedia.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'gallery', galleryTab: 'gallery' })}
                  className="group text-left space-y-2 focus:outline-none"
                >
                  <div className="relative aspect-4/3 rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src={item.thumbnail_url || item.url}
                      alt={item.judul}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {item.tipe === 'Video' && (
                      <>
                        <div className="absolute inset-0 bg-slate-900/35 flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-sm">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </div>
                        {item.durasi && (
                          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-950/80 text-white font-mono text-[10px] font-semibold">
                            {item.durasi}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 line-clamp-1 group-hover:text-[#EA580C] transition-colors">
                      {item.judul}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {item.kelompok} · {item.kategori_event} ·{' '}
                      {formatIndonesianDate(item.tanggal_upload)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
