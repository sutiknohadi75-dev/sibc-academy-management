import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Images,
  Maximize2,
  Megaphone,
  Pause,
  Play,
  ScanBarcode,
  Trophy,
  User,
  UserCheck,
  Users,
  ZoomIn,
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
  CoachProfile,
  DayOfWeek,
  Evaluation,
  EventCategory,
  MediaItem,
  NavigationIntent,
  Personnel,
  Quarter,
  Student,
  StudentPhotoMap,
  TrainingSchedule,
  UserRole,
} from '../types';
import {
  ACADEMIC_YEARS,
  AGE_GROUPS,
  EVENT_CATEGORIES,
  PARTICIPATION_EVENT_CATEGORIES,
  QUARTERS,
} from '../types';
import { HERO_BANNER_IMAGE } from '../data/seedData';
import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  formatDynamicAge,
  formatIndonesianDate,
  getAttendancePercent,
  getEffectiveKuInfo,
  getStudentInitials,
  getTotalPoints,
  needsDisciplineAttention,
} from '../utils/calculations';
import { getTodayWibIsoDate } from '../utils/wibTime';
import { BirthdayBanner } from './BirthdayBanner';
import { MediaRenderer } from './MediaRenderer';
import { MediaZoomLightbox } from './MediaZoomLightbox';

interface OverviewPageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  evaluations: Evaluation[];
  media: MediaItem[];
  schedules: TrainingSchedule[];
  coachProfiles: CoachProfile[];
  personnel: Personnel[];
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

const INDONESIAN_DAYS: DayOfWeek[] = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

function getTodayIndonesianDayName(isoDate: string): DayOfWeek {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  return INDONESIAN_DAYS[dt.getUTCDay()];
}

function getEventCategoryBadgeClass(cat: EventCategory): string {
  switch (cat) {
    case 'Champion':
      return 'bg-[#C8232C] text-white';
    case 'Sparring':
      return 'bg-sky-600 text-white';
    case 'Flyer Event':
      return 'bg-amber-600 text-white';
    default:
      return 'bg-[#142157] text-white';
  }
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  students,
  studentPhotos,
  evaluations,
  media,
  schedules,
  coachProfiles,
  personnel,
  role,
  onNavigate,
  onOpenLogin,
}) => {
  const isPublic = role === 'Umum';
  const [selectedYear, setSelectedYear] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [selectedQuarter, setSelectedQuarter] = useState<Quarter>(DEFAULT_QUARTER);
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);
  const [lightboxList, setLightboxList] = useState<MediaItem[]>([]);
  const [championSlideIdx, setChampionSlideIdx] = useState(0);
  const [championAutoPlay, setChampionAutoPlay] = useState(true);
  const [championHovered, setChampionHovered] = useState(false);
  const [overviewGalleryFilter, setOverviewGalleryFilter] = useState<'ALL' | EventCategory>('ALL');

  const openLightbox = (item: MediaItem, list?: MediaItem[]) => {
    setLightboxItem(item);
    setLightboxList(list && list.length > 0 ? list : [item]);
  };

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const genderCounts = useMemo(() => {
    const putra = activeStudents.filter((s) => s.gender === 'Putra').length;
    const putri = activeStudents.filter((s) => s.gender === 'Putri').length;
    return { putra, putri };
  }, [activeStudents]);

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
    const inactive = Math.max(0, total - active);
    const activeIdSet = new Set(activeStudents.map((s) => s.nomor_id));
    const evaluatedCount = activeStudents.filter((s) =>
      evalByStudent.has(s.nomor_id)
    ).length;
    const progressPct = active > 0 ? Math.round((evaluatedCount / active) * 100) : 0;

    let sumPct = 0;
    let countPct = 0;
    activeQuarterEvals.forEach((e) => {
      if (activeIdSet.has(e.nomor_id) && e.jumlah_jadwal > 0) {
        sumPct += getAttendancePercent(e.jumlah_hadir, e.jumlah_jadwal);
        countPct += 1;
      }
    });
    const avgAttendance = countPct > 0 ? Math.round(sumPct / countPct) : 0;

    return { total, active, inactive, evaluatedCount, progressPct, avgAttendance };
  }, [students, activeStudents, activeQuarterEvals, evalByStudent]);

  // Stacked bar chart: Putra vs Putri per KU bracket (U8, U10, U12, U14, U16)
  const genderPerBracket = useMemo(() => {
    const brackets = ['U8', 'U10', 'U12', 'U14', 'U16'];
    return brackets.map((b) => {
      const inBracket = activeStudents.filter((s) => s.kelompok.includes(` ${b} `));
      return {
        ku: b,
        Putra: inBracket.filter((s) => s.gender === 'Putra').length,
        Putri: inBracket.filter((s) => s.gender === 'Putri').length,
      };
    });
  }, [activeStudents]);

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

  // Stable newest-first sort (tanggal_upload desc, preserving newest prepended upload order on ties)
  const sortedMediaNewest = useMemo(() => {
    return media
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const dateCmp = b.item.tanggal_upload.localeCompare(a.item.tanggal_upload);
        return dateCmp !== 0 ? dateCmp : a.idx - b.idx;
      })
      .map((entry) => entry.item);
  }, [media]);

  // Up to 10 newest Champion photos for automatic rotation
  const championLatestPhotos = useMemo(() => {
    return sortedMediaNewest
      .filter((m) => m.kategori_event === 'Champion' && m.tipe === 'Foto')
      .slice(0, 10);
  }, [sortedMediaNewest]);

  useEffect(() => {
    if (championLatestPhotos.length === 0) {
      setChampionSlideIdx(0);
    } else if (championSlideIdx >= championLatestPhotos.length) {
      setChampionSlideIdx(0);
    }
  }, [championLatestPhotos.length, championSlideIdx]);

  useEffect(() => {
    if (
      !championAutoPlay ||
      championHovered ||
      Boolean(lightboxItem) ||
      championLatestPhotos.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setChampionSlideIdx((prev) => (prev + 1) % championLatestPhotos.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [championAutoPlay, championHovered, lightboxItem, championLatestPhotos.length]);

  const activeChampionPhoto =
    championLatestPhotos.length > 0
      ? championLatestPhotos[championSlideIdx % championLatestPhotos.length]
      : null;

  // Ordered 4-category showcase: Champion -> Latihan Rutin -> Sparring -> Flyer Event
  const orderedCategoryShowcase = useMemo(() => {
    return EVENT_CATEGORIES.map((category) => {
      const catItems = sortedMediaNewest.filter((m) => m.kategori_event === category);
      const featured =
        category === 'Champion' && activeChampionPhoto
          ? activeChampionPhoto
          : catItems[0] ?? null;
      return {
        category,
        count: catItems.length,
        featured,
        items: catItems,
      };
    });
  }, [sortedMediaNewest, activeChampionPhoto]);

  // Media ordered strictly by category sequence: Champion -> Latihan Rutin -> Sparring -> Flyer Event
  const orderedGalleryMedia = useMemo(() => {
    return EVENT_CATEGORIES.flatMap((category) =>
      sortedMediaNewest.filter((m) => m.kategori_event === category)
    );
  }, [sortedMediaNewest]);

  const filteredOverviewGallery = useMemo(() => {
    if (overviewGalleryFilter === 'ALL') return orderedGalleryMedia;
    return orderedGalleryMedia.filter((m) => m.kategori_event === overviewGalleryFilter);
  }, [orderedGalleryMedia, overviewGalleryFilter]);

  const overviewCategoryCounts = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      Champion: 0,
      'Latihan Rutin': 0,
      Sparring: 0,
      'Flyer Event': 0,
    };
    sortedMediaNewest.forEach((m) => {
      counts[m.kategori_event] = (counts[m.kategori_event] || 0) + 1;
    });
    return counts;
  }, [sortedMediaNewest]);

  // Dedicated Event Participation count (Champion & Sparring)
  const eventGalleryMedia = useMemo(() => {
    const eventCats = new Set<EventCategory>(PARTICIPATION_EVENT_CATEGORIES);
    return sortedMediaNewest.filter((m) => eventCats.has(m.kategori_event));
  }, [sortedMediaNewest]);

  // Today's training schedule (WIB) for running text below "Developing Future Champions"
  const todayIso = useMemo(() => getTodayWibIsoDate(), []);
  const todayDayName = useMemo(() => getTodayIndonesianDayName(todayIso), [todayIso]);

  const coachByNameMap = useMemo(() => {
    const map = new Map<string, CoachProfile>();
    coachProfiles.forEach((c) => map.set(c.nama.toLowerCase(), c));
    return map;
  }, [coachProfiles]);

  const todaySchedules = useMemo(() => {
    const onceToday = schedules.filter(
      (s) => s.schedule_mode === 'once' && s.tanggal_khusus === todayIso
    );
    const weeklyToday = schedules.filter(
      (s) => s.schedule_mode !== 'once' && s.hari === todayDayName
    );
    const combined = [...onceToday, ...weeklyToday];
    combined.sort((a, b) => a.waktu_masuk.localeCompare(b.waktu_masuk));
    return combined;
  }, [schedules, todayIso, todayDayName]);

  const recentMedia = useMemo(() => media.slice(0, 4), [media]);

  const renderTickerTrack = (copyKey: string) => (
    <div key={copyKey} className="flex items-center shrink-0">
      {topKuLeaders.map((leader) => {
        const photoUrl = studentPhotos[leader.student.nomor_id];
        const initials = getStudentInitials(leader.student.nama);
        const kuInfo = getEffectiveKuInfo(leader.student);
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
                className="w-6 h-6 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[10px] font-extrabold inline-flex items-center justify-center ring-1 ring-white/25 shrink-0"
                aria-hidden="true"
              >
                {initials}
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#FCA5A5] border border-white/10 text-[10px] font-bold tracking-wide shrink-0">
              {kuInfo.effectiveKu !== '-' ? `${leader.kuShort} · ${kuInfo.effectiveKu}` : leader.kuShort}
            </span>
            <span className="font-bold text-white text-xs whitespace-nowrap">
              {leader.student.nama}
            </span>
            <span className="text-[11px] text-slate-400 font-mono tabular-nums whitespace-nowrap">
              (#{leader.student.nomor_punggung})
            </span>
            <span className="text-xs font-extrabold text-[#FCA5A5] tabular-nums whitespace-nowrap">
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
        className="rounded-2xl bg-[#142157] text-white border border-[#1E327D] shadow-sm overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center">
          {/* Left Label */}
          <div className="flex items-center justify-between sm:justify-start gap-2.5 px-4 py-2.5 bg-[#C8232C] text-white shrink-0">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 shrink-0" />
              <span className="text-xs font-extrabold tracking-wider uppercase whitespace-nowrap">
                TOP KU
              </span>
            </div>
            <span className="text-[11px] font-semibold text-red-100 sm:hidden">
              Rank #1 · {selectedYear} {selectedQuarter}
            </span>
          </div>

          {/* Smooth Scrolling Track (Pauses on Hover) */}
          <div className="sibc-marquee-container relative flex-1 min-w-0 overflow-hidden py-2 px-3">
            {topKuLeaders.length === 0 ? (
              <p className="text-xs text-blue-200/80 px-2 py-0.5 truncate">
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
          <div className="flex items-center justify-end gap-1.5 px-3 py-2 sm:py-1.5 border-t sm:border-t-0 sm:border-l border-white/10 bg-[#0E1740]/90 shrink-0">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Pilih Tahun Ajaran"
              className="bg-[#1E327D] text-white border border-white/15 rounded-lg px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-[#C8232C]"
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
              className="bg-[#1E327D] text-white border border-white/15 rounded-lg px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-[#C8232C]"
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

      {/* Hero Banner: Visible to all users; action buttons shown only for Admin / Coach */}
      <section className="relative rounded-2xl overflow-hidden bg-[#142157] min-h-[280px] sm:min-h-[320px] flex flex-col justify-between shadow-sm">
        <img
          src={HERO_BANNER_IMAGE}
          alt="Foto bersama atlet dan pelatih SGBA — Semen Gresik Basketball Academy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-[center_48%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#142157]/90 via-[#142157]/55 to-[#142157]/15" />

        {/* Top Corner 360-Degree Rotating Logos: PERBASI Transparent (Left) & Gresik Portland Cement (Right) */}
        <div className="relative z-10 w-full flex items-start justify-between px-5 pt-4 sm:px-8 sm:pt-5">
          <div className="sibc-logo-spin-stage">
            <div className="sibc-logo-spin-360 w-11 h-14 sm:w-14 sm:h-16 flex items-center justify-center">
              <img
                src="/assets/aistudio/perbasi-logo-transparent.png"
                alt="Logo PERBASI Kabupaten Tuban"
                className="w-full h-full object-contain drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)]"
              />
            </div>
          </div>
          <div className="sibc-logo-spin-stage">
            <div className="sibc-logo-spin-360 w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-black shadow-lg ring-1 ring-white/35 overflow-hidden flex items-center justify-center">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-29_at_21.20.35_7df5a2ba.jpeg"
                alt="Logo Gresik Portland Cement Indonesia"
                className="w-full h-full object-cover scale-[1.04] rounded-full"
              />
            </div>
          </div>
        </div>

        <div className="relative z-10 px-6 pb-6 pt-4 sm:px-8 sm:pb-8 max-w-3xl space-y-3">
          <p className="text-xs font-bold tracking-widest text-[#FCA5A5]">
            WELCOME TO SGBA · SEMEN GRESIK BASKETBALL ACADEMY
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight text-balance">
            Developing Future Champions
          </h2>
          <p className="text-sm text-slate-200 font-medium">
            Performance · Discipline · Teamwork
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <a
              href="https://www.instagram.com/sgba.academy?hvrq=MW5oOGtid2VnbGNwOA=="
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 backdrop-blur-xs text-white text-xs font-semibold transition-colors whitespace-nowrap"
              title="Instagram @sgba.academy"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="sgbaIgGrad1" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FD5949" />
                    <stop offset="50%" stopColor="#D6249F" />
                    <stop offset="100%" stopColor="#285AEB" />
                  </linearGradient>
                </defs>
                <rect width="24" height="24" rx="6" fill="url(#sgbaIgGrad1)" />
                <rect
                  x="5.5"
                  y="5.5"
                  width="13"
                  height="13"
                  rx="3.5"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="3.1"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle cx="16.1" cy="7.9" r="1" fill="#FFFFFF" />
              </svg>
              <span>@sgba.academy</span>
            </a>

            <a
              href="https://www.instagram.com/sgbc.officialclub?avpt=cXdvdW10eDBxaDV1"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 backdrop-blur-xs text-white text-xs font-semibold transition-colors whitespace-nowrap"
              title="Instagram @sgbc.officialclub"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="sgbaIgGrad2" x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FD5949" />
                    <stop offset="50%" stopColor="#D6249F" />
                    <stop offset="100%" stopColor="#285AEB" />
                  </linearGradient>
                </defs>
                <rect width="24" height="24" rx="6" fill="url(#sgbaIgGrad2)" />
                <rect
                  x="5.5"
                  y="5.5"
                  width="13"
                  height="13"
                  rx="3.5"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="3.1"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle cx="16.1" cy="7.9" r="1" fill="#FFFFFF" />
              </svg>
              <span>@sgbc.officialclub</span>
            </a>

            <a
              href="https://youtube.com/@semenindonesiabasketballclub?si=gofXY0NWoRXbx-IM"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 backdrop-blur-xs text-white text-xs font-semibold transition-colors whitespace-nowrap"
              title="YouTube @semenindonesiabasketballclub"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                <rect x="1.5" y="4" width="21" height="16" rx="4.5" fill="#FF0000" />
                <polygon points="10,8.5 16.5,12 10,15.5" fill="#FFFFFF" />
              </svg>
              <span>@semenindonesiabasketballclub</span>
            </a>
          </div>
          {!isPublic && (
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'coach-input' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Mulai Input Raport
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
          )}
        </div>
      </section>

      {/* Automatic Birthday Celebration Banner (Hidden automatically when nobody has a birthday today) */}
      <BirthdayBanner
        students={students}
        studentPhotos={studentPhotos}
        coachProfiles={coachProfiles}
        personnel={personnel}
      />

      {/* Running Text: Jadwal Latihan Hari Ini + Foto Coach (Directly Below Hero Banner) */}
      <section
        aria-label="Jadwal Latihan Hari Ini"
        className="rounded-2xl bg-white border border-slate-200/90 shadow-sm overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center">
          <div className="flex items-center justify-between sm:justify-start gap-2 px-4 py-2.5 bg-[#142157] text-white shrink-0">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#FCA5A5] shrink-0" />
              <span className="text-xs font-extrabold tracking-wider uppercase whitespace-nowrap">
                JADWAL HARI INI · {todayDayName.toUpperCase()}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-blue-200 sm:hidden">
              {formatIndonesianDate(todayIso)}
            </span>
          </div>

          <div className="sibc-marquee-container relative flex-1 min-w-0 overflow-hidden py-2 px-3 bg-[#F5F7FC]">
            {todaySchedules.length === 0 ? (
              <div className="flex items-center justify-between gap-2 px-2 py-0.5 text-xs text-slate-600">
                <span>
                  Tidak ada jadwal latihan rutin untuk hari <strong>{todayDayName}</strong> (
                  {formatIndonesianDate(todayIso)}).
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'gallery', galleryTab: 'schedule' })}
                  className="text-[#C8232C] font-bold hover:underline shrink-0"
                >
                  Lihat Jadwal Mingguan →
                </button>
              </div>
            ) : (
              <div className="sibc-marquee-track">
                {(['sched-a', 'sched-b'] as const).map((copyKey) => (
                  <div key={copyKey} className="flex items-center shrink-0">
                    {todaySchedules.map((sch) => {
                      const assigned =
                        sch.coach_names && sch.coach_names.length > 0
                          ? sch.coach_names
                          : ['Sumiati'];
                      return (
                        <button
                          key={`${copyKey}-${sch.id}`}
                          type="button"
                          onClick={() =>
                            onNavigate({ page: 'gallery', galleryTab: 'schedule' })
                          }
                          className="inline-flex items-center gap-2.5 py-1 pl-1.5 pr-3 mr-2 rounded-xl bg-white border border-slate-200/90 hover:border-[#C8232C] shadow-2xs transition-colors cursor-pointer shrink-0"
                        >
                          {/* Coach Photos */}
                          <div className="flex -space-x-1.5 shrink-0">
                            {assigned.slice(0, 3).map((rawName) => {
                              const clean = rawName.replace(/^Coach\s+/i, '').trim();
                              const prof = coachByNameMap.get(clean.toLowerCase());
                              return prof?.photo_url ? (
                                <img
                                  key={rawName}
                                  src={prof.photo_url}
                                  alt={`Coach ${clean}`}
                                  referrerPolicy="no-referrer"
                                  className="w-7 h-7 rounded-full object-cover ring-2 ring-white"
                                />
                              ) : (
                                <span
                                  key={rawName}
                                  className="w-7 h-7 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-[10px] font-extrabold inline-flex items-center justify-center ring-2 ring-white"
                                >
                                  {getStudentInitials(clean)}
                                </span>
                              );
                            })}
                          </div>
                          <span className="px-2 py-0.5 rounded bg-[#142157] text-white text-[10px] font-bold whitespace-nowrap">
                            {sch.kelompok}
                          </span>
                          <span className="text-xs font-extrabold text-[#C8232C] font-mono tabular-nums whitespace-nowrap">
                            {sch.waktu_masuk}–{sch.waktu_pulang} WIB
                          </span>
                          <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
                            Coach {assigned.map((n) => n.replace(/^Coach\s+/i, '')).join(', ')}
                          </span>
                          <span className="text-[11px] text-slate-500 whitespace-nowrap">
                            ({sch.lokasi || 'GOR Tri Dharma'})
                          </span>
                          {sch.schedule_mode === 'once' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold whitespace-nowrap">
                              Khusus
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate({ page: 'gallery', galleryTab: 'schedule' })}
            className="hidden sm:inline-flex items-center gap-1 px-3.5 py-2.5 text-[11px] font-bold text-[#142157] hover:text-[#C8232C] bg-white border-l border-slate-200 shrink-0 whitespace-nowrap"
          >
            Semua Jadwal
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* PUBLIC MODE: Highlight Galeri Video & Foto Terbaru (Urutan 4 Kategori) */}
      {isPublic && (
        <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-wider text-[#C8232C]">
                SGBA · SEMEN GRESIK BASKETBALL ACADEMY
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5 text-balance">
                Galeri Video &amp; Foto Terbaru
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Urutan kategori: Champion · Latihan Rutin · Sparring · Flyer Event — klik foto untuk zoom otomatis
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'gallery', galleryTab: 'gallery' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Images className="w-4 h-4" />
                Lihat Semua Galeri
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <ScanBarcode className="w-4 h-4 text-[#C8232C]" />
                Masuk Staf
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {orderedCategoryShowcase.map(({ category, count, featured, items }) => {
              const isChamp = category === 'Champion';
              return (
                <div
                  key={category}
                  onMouseEnter={isChamp ? () => setChampionHovered(true) : undefined}
                  onMouseLeave={isChamp ? () => setChampionHovered(false) : undefined}
                  className="group rounded-xl overflow-hidden border border-slate-200/80 bg-white hover:border-[#C8232C] transition-colors flex flex-col"
                >
                  {featured ? (
                    featured.tipe === 'Video' ? (
                      <div className="relative aspect-4/3 bg-slate-950 overflow-hidden w-full">
                        <MediaRenderer media={featured} className="w-full h-full" />
                        <button
                          type="button"
                          onClick={() => openLightbox(featured, items)}
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white transition-colors"
                          title="Perbesar Video"
                          aria-label="Perbesar Video"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                        {featured.durasi && (
                          <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono text-[10px] font-semibold tabular-nums">
                            <Clock className="w-3 h-3 text-[#FCA5A5]" />
                            {featured.durasi}
                          </span>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openLightbox(
                            featured,
                            isChamp && championLatestPhotos.length > 0
                              ? championLatestPhotos
                              : items
                          )
                        }
                        className="relative aspect-4/3 bg-slate-950 overflow-hidden w-full cursor-zoom-in text-left"
                        title="Klik untuk memperbesar (Zoom)"
                      >
                        <MediaRenderer
                          media={featured}
                          className="w-full h-full"
                          interactiveImageHover
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                        {isChamp && championLatestPhotos.length > 1 && (
                          <span className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#C8232C] text-white font-mono text-[10px] font-bold tabular-nums">
                            {(championSlideIdx % championLatestPhotos.length) + 1}/
                            {championLatestPhotos.length} Terbaru
                          </span>
                        )}
                        <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                          Zoom
                        </span>
                        <span className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/75 text-[10px] font-semibold text-white">
                          {featured.kelompok}
                        </span>
                      </button>
                    )
                  ) : (
                    <div className="aspect-4/3 bg-slate-50 flex flex-col items-center justify-center text-center p-4 text-slate-400">
                      {category === 'Flyer Event' ? (
                        <Megaphone className="w-6 h-6 mb-1.5 text-amber-500/70" />
                      ) : (
                        <Images className="w-6 h-6 mb-1.5 text-slate-300" />
                      )}
                      <span className="text-[11px] font-medium">
                        Belum ada media {category}
                      </span>
                    </div>
                  )}

                  {/* Category Name & Caption Below Photo */}
                  <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${getEventCategoryBadgeClass(
                            category
                          )}`}
                        >
                          {category}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {count} media
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {featured ? featured.judul : `Kategori ${category}`}
                      </h3>
                    </div>

                    <div className="pt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="truncate">
                        {featured
                          ? `${featured.tipe} · ${formatIndonesianDate(
                              featured.tanggal_upload
                            )}`
                          : 'Siap diunggah admin'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ page: 'gallery', galleryTab: 'gallery' })
                        }
                        className="text-[#C8232C] font-semibold hover:underline shrink-0"
                      >
                        Lihat
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* KPI Cards: 2 balanced public cards for Umum, 4 cards (including Attendance & Report Progress) for Admin/Coach */}
      <section
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isPublic ? 'lg:grid-cols-2' : 'xl:grid-cols-4'
        } gap-4`}
      >
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Siswa Aktif</span>
            <UserCheck className="w-5 h-5 text-[#C8232C]" />
          </div>
          <div>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
              {kpis.active}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {kpis.inactive > 0
                ? `dari ${kpis.total} total · ${kpis.inactive} tidak aktif`
                : `dari ${kpis.total} total data terdaftar`}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Putra / Putri (Aktif)</span>
            <Users className="w-5 h-5 text-[#C8232C]" />
          </div>
          <div>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
              {genderCounts.putra} / {genderCounts.putri}
            </p>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {kpis.active > 0
                ? `${Math.round((genderCounts.putra / kpis.active) * 100)}% Putra · ${Math.round(
                    (genderCounts.putri / kpis.active) * 100
                  )}% Putri`
                : 'Belum ada siswa aktif'}
            </p>
          </div>
        </div>

        {!isPublic && (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Rata-rata Kehadiran
              </span>
              <CalendarCheck2 className="w-5 h-5 text-[#C8232C]" />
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
        )}

        {!isPublic && (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Progress Raport {selectedQuarter}
              </span>
              <ClipboardCheck className="w-5 h-5 text-[#C8232C]" />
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
                  className="h-full bg-[#C8232C] rounded-full transition-all duration-300"
                  style={{ width: `${kpis.progressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dedicated Section: Galeri Champion (10 Foto Terbaru Bergantian) & 4 Kategori Berurutan */}
      <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#C8232C]">
              <Trophy className="w-3.5 h-3.5" />
              CHAMPION · LATIHAN RUTIN · SPARRING · FLYER EVENT
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Galeri Partisipasi Event &amp; Dokumentasi SGBA
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              10 foto Champion terbaru tampil bergantian otomatis dan tata letak galeri tersusun sesuai 4 kategori — klik foto untuk zoom otomatis
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'gallery', galleryTab: 'gallery' })}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#142157] hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Lihat Semua Galeri ({sortedMediaNewest.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Auto-Rotating 10 Latest Champion Photos Showcase */}
        {activeChampionPhoto && (
          <div
            onMouseEnter={() => setChampionHovered(true)}
            onMouseLeave={() => setChampionHovered(false)}
            className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 text-white"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <button
                type="button"
                onClick={() =>
                  openLightbox(activeChampionPhoto, championLatestPhotos)
                }
                className="lg:col-span-8 relative aspect-16/10 sm:aspect-16/9 bg-slate-950 overflow-hidden group cursor-zoom-in text-left w-full"
                title="Klik untuk memperbesar (Zoom)"
              >
                <img
                  key={activeChampionPhoto.id}
                  src={activeChampionPhoto.thumbnail_url || activeChampionPhoto.url}
                  alt={activeChampionPhoto.judul}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/20" />
                <span className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#C8232C] text-white text-[11px] font-bold tracking-wide shadow-sm">
                  Champion · Foto {(championSlideIdx % championLatestPhotos.length) + 1}/{championLatestPhotos.length}
                </span>
                <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-semibold group-hover:bg-[#C8232C] transition-colors">
                  <ZoomIn className="w-3.5 h-3.5" />
                  Klik untuk Zoom
                </span>
              </button>

              <div className="lg:col-span-4 p-4 sm:p-5 bg-[#142157] flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-blue-200 font-semibold">
                    <span>10 Foto Champion Terbaru (Bergantian)</span>
                    <span className="font-mono tabular-nums text-white">
                      {(championSlideIdx % championLatestPhotos.length) + 1}/
                      {championLatestPhotos.length}
                    </span>
                  </div>
                  <h4 className="text-base font-extrabold text-white leading-snug">
                    {activeChampionPhoto.judul}
                  </h4>
                  <p className="text-xs text-blue-200">
                    {activeChampionPhoto.kelompok} ·{' '}
                    {formatIndonesianDate(activeChampionPhoto.tanggal_upload)} ·{' '}
                    {activeChampionPhoto.uploader}
                  </p>
                </div>

                {/* Kontrol Jeda, Navigasi, dan Zoom */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setChampionSlideIdx(
                          (prev) =>
                            (prev - 1 + championLatestPhotos.length) %
                            championLatestPhotos.length
                        )
                      }
                      disabled={championLatestPhotos.length <= 1}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                      title="Foto sebelumnya"
                      aria-label="Foto Champion sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setChampionAutoPlay((p) => !p)}
                      disabled={championLatestPhotos.length <= 1}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                      title={championAutoPlay ? 'Jeda bergantian' : 'Mulai bergantian'}
                      aria-label={championAutoPlay ? 'Jeda bergantian' : 'Mulai bergantian'}
                    >
                      {championAutoPlay ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setChampionSlideIdx(
                          (prev) => (prev + 1) % championLatestPhotos.length
                        )
                      }
                      disabled={championLatestPhotos.length <= 1}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                      title="Foto berikutnya"
                      aria-label="Foto Champion berikutnya"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      openLightbox(activeChampionPhoto, championLatestPhotos)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    Zoom Foto
                  </button>
                </div>

                {/* Strip Thumbnail 10 Foto Terbaru */}
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <p className="text-[10px] font-semibold text-blue-200">
                    Strip {championLatestPhotos.length} Foto Champion Terbaru:
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {championLatestPhotos.map((photo, idx) => {
                      const isActive =
                        idx === championSlideIdx % championLatestPhotos.length;
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => setChampionSlideIdx(idx)}
                          className={`relative aspect-4/3 rounded-md overflow-hidden border-2 transition-all ${
                            isActive
                              ? 'border-[#C8232C] ring-1 ring-white/60 scale-[1.03]'
                              : 'border-transparent opacity-65 hover:opacity-100'
                          }`}
                          title={photo.judul}
                        >
                          <img
                            src={photo.thumbnail_url || photo.url}
                            alt={photo.judul}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Ordered 4-Category Filter Bar: Champion -> Latihan Rutin -> Sparring -> Flyer Event */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setOverviewGalleryFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                overviewGalleryFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua ({sortedMediaNewest.length})
            </button>
            {EVENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setOverviewGalleryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  overviewGalleryFilter === cat
                    ? 'bg-[#142157] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}{' '}
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    overviewGalleryFilter === cat ? 'text-blue-200' : 'text-slate-400'
                  }`}
                >
                  ({overviewCategoryCounts[cat] || 0})
                </span>
              </button>
            ))}
          </div>

          <span className="text-[11px] font-medium text-slate-500">
            Urutan: Champion · Latihan Rutin · Sparring · Flyer Event
          </span>
        </div>

        {filteredOverviewGallery.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Belum ada dokumentasi pada kategori{' '}
            <strong>
              {overviewGalleryFilter === 'ALL' ? 'ini' : overviewGalleryFilter}
            </strong>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {filteredOverviewGallery.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="group rounded-xl overflow-hidden border border-slate-200/80 bg-white hover:border-[#C8232C] transition-colors flex flex-col"
              >
                {item.tipe === 'Video' ? (
                  <div className="relative aspect-4/3 bg-slate-950 overflow-hidden w-full">
                    <MediaRenderer media={item} className="w-full h-full" />
                    <button
                      type="button"
                      onClick={() => openLightbox(item, filteredOverviewGallery)}
                      className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white transition-colors"
                      title="Perbesar Video"
                      aria-label="Perbesar Video"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    {item.durasi && (
                      <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono text-[10px] font-semibold tabular-nums">
                        <Clock className="w-3 h-3 text-[#FCA5A5]" />
                        {item.durasi}
                      </span>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openLightbox(item, filteredOverviewGallery)}
                    className="relative aspect-4/3 bg-slate-950 overflow-hidden w-full cursor-zoom-in text-left"
                    title="Klik untuk memperbesar (Zoom)"
                  >
                    <MediaRenderer
                      media={item}
                      className="w-full h-full"
                      interactiveImageHover
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />
                    <span className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-bold">
                      {item.kelompok}
                    </span>
                    <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                      <ZoomIn className="w-3 h-3" />
                      Zoom
                    </span>
                  </button>
                )}

                {/* Nama Kategori di Bawah Foto + Detail */}
                <div className="p-3.5 flex flex-col justify-between gap-2.5 flex-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide ${getEventCategoryBadgeClass(
                          item.kategori_event
                        )}`}
                      >
                        {item.kategori_event}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        {item.tipe}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                      {item.judul}
                    </h4>
                    {item.tipe === 'Video' && (
                      <p className="text-[11px] font-semibold text-slate-600">
                        {item.kelompok}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    <p className="flex items-center gap-1.5 truncate">
                      <Calendar className="w-3.5 h-3.5 text-[#C8232C] shrink-0" />
                      <span>{formatIndonesianDate(item.tanggal_upload)}</span>
                    </p>
                    <p className="flex items-center gap-1.5 truncate">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.uploader}</span>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Charts Row: Distribution is public; Attendance chart is Staff-only */}
      <section
        className={`grid grid-cols-1 ${isPublic ? '' : 'xl:grid-cols-2'} gap-6`}
      >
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
                <Bar dataKey="Putra" stackId="a" fill="#142157" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Putri" stackId="a" fill="#C8232C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Attendance per KU (Staff Only) */}
        {!isPublic && (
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
                            : '#C8232C'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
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
                          {student.kelompok}
                          {(() => {
                            const kuInfo = getEffectiveKuInfo(student);
                            return kuInfo.effectiveKu !== '-'
                              ? ` (${kuInfo.effectiveKu} · ${formatDynamicAge(
                                  student.tanggal_lahir,
                                  new Date(),
                                  '-',
                                  student.tahun_kelahiran
                                )})`
                              : '';
                          })()}{' '}
                          · Hadir {evaluation.jumlah_hadir}/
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
                          className="text-xs font-semibold text-[#C8232C] hover:underline whitespace-nowrap"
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
                className="text-xs font-semibold text-[#C8232C] hover:underline whitespace-nowrap"
              >
                Lihat Semua
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {recentMedia.map((item) => (
                <div key={item.id} className="group space-y-2">
                  {item.tipe === 'Video' ? (
                    <div className="relative aspect-4/3 rounded-xl overflow-hidden bg-slate-950">
                      <MediaRenderer media={item} className="w-full h-full" />
                      <button
                        type="button"
                        onClick={() => openLightbox(item, recentMedia)}
                        className="absolute top-2 right-2 p-1 rounded-md bg-slate-950/75 hover:bg-slate-950 text-white"
                        title="Perbesar Video"
                        aria-label="Perbesar Video"
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                      {item.durasi && (
                        <span className="pointer-events-none absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-950/80 text-white font-mono text-[10px] font-semibold">
                          {item.durasi}
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openLightbox(item, recentMedia)}
                      className="relative aspect-4/3 rounded-xl overflow-hidden bg-slate-950 w-full cursor-zoom-in block"
                      title="Klik untuk memperbesar (Zoom)"
                    >
                      <MediaRenderer
                        media={item}
                        className="w-full h-full"
                        interactiveImageHover
                      />
                      <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                        <ZoomIn className="w-3 h-3" />
                        Zoom
                      </span>
                    </button>
                  )}
                  <div className="space-y-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${getEventCategoryBadgeClass(
                        item.kategori_event
                      )}`}
                    >
                      {item.kategori_event}
                    </span>
                    <p className="text-xs font-semibold text-slate-900 line-clamp-1">
                      {item.judul}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.kelompok} · {formatIndonesianDate(item.tanggal_upload)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Interactive Auto-Zoom Lightbox for Overview Photos & Videos */}
      <MediaZoomLightbox
        item={lightboxItem}
        items={lightboxList}
        onSelectItem={(next) => setLightboxItem(next)}
        onClose={() => setLightboxItem(null)}
      />
    </div>
  );
};
