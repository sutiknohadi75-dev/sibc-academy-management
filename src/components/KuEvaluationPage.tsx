import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileSpreadsheet,
  GitCompare,
  History,
  LineChart as LineChartIcon,
  Plus,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Evaluation,
  NavigationIntent,
  Quarter,
  Student,
} from '../types';
import { ACADEMIC_YEARS, AGE_GROUPS, QUARTERS } from '../types';
import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  getAttendancePercent,
  getAverageLevel,
  getAverageScore,
  getCategoryAverage,
  getLevelStyle,
  getTotalPoints,
  makeEvaluationKey,
  PREV_ACADEMIC_YEAR,
  SKILL_CATEGORIES,
} from '../utils/calculations';
import {
  buildAllKuResumes,
  buildEvaluatedStudentDetails,
  CATEGORY_DISPLAY_LABELS,
} from '../utils/evaluationAnalytics';
import { EvaluationResumeSection } from './EvaluationResumeSection';
import { QuarterProgressSection } from './QuarterProgressSection';

interface KuEvaluationPageProps {
  students: Student[];
  evaluations: Evaluation[];
  onNavigate: (intent: NavigationIntent) => void;
  onNotify?: (text: string, type: 'success' | 'error') => void;
}

type EvalTab =
  | 'ku'
  | 'quarter-progress'
  | 'compare-students'
  | 'compare-ku'
  | 'compare-year';

const MAX_COMPARE_STUDENTS = 5;

const STUDENT_COMPARE_COLORS = [
  '#C8232C', // SGBA Crimson
  '#142157', // SGBA Royal Navy
  '#0284C7', // Sky Blue
  '#16A34A', // Emerald
  '#9333EA', // Purple
] as const;

export const KuEvaluationPage: React.FC<KuEvaluationPageProps> = ({
  students,
  evaluations,
  onNavigate,
  onNotify,
}) => {
  const [selectedKu, setSelectedKu] = useState<string>('SIBA U14 PA');
  const [tahunAjaran, setTahunAjaran] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [quarter, setQuarter] = useState<Quarter>(DEFAULT_QUARTER);
  const [activeTab, setActiveTab] = useState<EvalTab>('ku');

  const [compareKu, setCompareKu] = useState<string>('SIBA U12 PA');
  const [compareYear, setCompareYear] = useState<string>(PREV_ACADEMIC_YEAR);

  // Student-to-student comparison state (max 5 students)
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(() => {
    const active = students.filter((s) => s.status_aktif === 'Aktif');
    const u14 = active.filter((s) => s.kelompok === 'SIBA U14 PA');
    const pool = u14.length >= 2 ? u14 : active;
    return pool.slice(0, 2).map((s) => s.nomor_id);
  });
  const [studentSearch, setStudentSearch] = useState('');
  const [studentKuFilter, setStudentKuFilter] = useState('ALL');
  const [limitWarning, setLimitWarning] = useState('');

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const studentByNomorId = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.nomor_id, s));
    return map;
  }, [students]);

  const evalMap = useMemo(() => {
    const map = new Map<string, Evaluation>();
    evaluations.forEach((e) => map.set(e.unique_key, e));
    return map;
  }, [evaluations]);

  // Helper to compute 5-category averages and overall average for any (KU, Year, Quarter)
  const getGroupMetrics = (ku: string, year: string, q: Quarter) => {
    const roster = activeStudents.filter((s) => s.kelompok === ku);
    const items = roster.map((student) => {
      const ev = evalMap.get(makeEvaluationKey(student.nomor_id, year, q));
      const totalPoints = ev ? getTotalPoints(ev) : null;
      return { student, evaluation: ev, totalPoints };
    });

    const evaluated = items.filter(
      (i): i is { student: Student; evaluation: Evaluation; totalPoints: number } =>
        Boolean(i.evaluation && i.totalPoints !== null)
    );

    const categoryAvgs: Record<string, number> = {};
    SKILL_CATEGORIES.forEach((cat) => {
      if (evaluated.length === 0) {
        categoryAvgs[cat.id] = 0;
      } else {
        const sum = evaluated.reduce(
          (acc, i) => acc + getCategoryAverage(i.evaluation, cat.id),
          0
        );
        categoryAvgs[cat.id] = Number((sum / evaluated.length).toFixed(2));
      }
    });

    const avgPoints =
      evaluated.length > 0
        ? Number(
            (
              evaluated.reduce((acc, i) => acc + i.totalPoints, 0) / evaluated.length
            ).toFixed(1)
          )
        : 0;

    return {
      roster,
      items,
      evaluated,
      categoryAvgs,
      avgPoints,
    };
  };

  const primaryMetrics = useMemo(
    () => getGroupMetrics(selectedKu, tahunAjaran, quarter),
    [selectedKu, tahunAjaran, quarter, activeStudents, evalMap]
  );

  const compareKuMetrics = useMemo(
    () => getGroupMetrics(compareKu, tahunAjaran, quarter),
    [compareKu, tahunAjaran, quarter, activeStudents, evalMap]
  );

  const compareYearMetrics = useMemo(
    () => getGroupMetrics(selectedKu, compareYear, quarter),
    [selectedKu, compareYear, quarter, activeStudents, evalMap]
  );

  // Detailed ranked student metrics for selected KU (for bottom-3 / rank>=3 resume & enriched bar chart)
  const selectedKuDetails = useMemo(
    () =>
      buildEvaluatedStudentDetails(
        primaryMetrics.roster,
        tahunAjaran,
        quarter,
        evalMap
      ),
    [primaryMetrics.roster, tahunAjaran, quarter, evalMap]
  );

  // All 10 KU resumes & Q1..Q4 progression snapshots
  const allKuResumes = useMemo(
    () => buildAllKuResumes(activeStudents, tahunAjaran, quarter, evalMap),
    [activeStudents, tahunAjaran, quarter, evalMap]
  );

  const activeKuResume = useMemo(
    () => allKuResumes.find((k) => k.ku === selectedKu) ?? null,
    [allKuResumes, selectedKu]
  );

  // Selected KU quarterly trajectory (Q1 -> Q4) for AreaChart
  const selectedKuQuarterTrend = useMemo(() => {
    if (!activeKuResume) return [];
    return QUARTERS.map((q) => {
      const snap = activeKuResume.quarterSnapshots[q];
      return {
        quarter: q,
        avgPoints: snap.avgPoints,
        evaluatedCount: snap.evaluatedCount,
        isCurrent: q === quarter,
      };
    });
  }, [activeKuResume, quarter]);

  const hasSelectedKuQuarterData = useMemo(
    () => selectedKuQuarterTrend.some((row) => row.avgPoints !== null),
    [selectedKuQuarterTrend]
  );

  // Tab 1: Radar data for selected KU
  const singleRadarData = useMemo(
    () =>
      SKILL_CATEGORIES.map((cat) => {
        const skor = primaryMetrics.categoryAvgs[cat.id];
        return {
          id: cat.id,
          category: CATEGORY_DISPLAY_LABELS[cat.id] || cat.label,
          shortLabel: cat.label,
          skor,
          level: skor > 0 ? getAverageLevel(skor) : null,
        };
      }),
    [primaryMetrics]
  );

  // Tab 1: Student total points bar chart sorted descending with rank & tier highlight
  const studentBarData = useMemo(() => {
    const sorted = selectedKuDetails.ranked;
    const total = sorted.length;
    const shortNameCounts = new Map<string, number>();
    sorted.forEach((item) => {
      const sn = item.student.nama.split(' ').slice(0, 2).join(' ');
      shortNameCounts.set(sn, (shortNameCounts.get(sn) || 0) + 1);
    });

    return sorted.map((item) => {
      const shortName = item.student.nama.split(' ').slice(0, 2).join(' ');
      const hasDupShortName = (shortNameCounts.get(shortName) || 0) > 1;
      const displayLabel = hasDupShortName
        ? `${shortName} #${item.student.nomor_punggung}`
        : shortName;

      const isBottomThree = total >= 4 ? item.rank > total - 3 : item.rank === total && total > 1;
      const isTopThree = item.rank <= 3 && !isBottomThree;

      const tier: 'top' | 'mid' | 'bottom' = isBottomThree
        ? 'bottom'
        : isTopThree
        ? 'top'
        : 'mid';

      const fillId =
        tier === 'top'
          ? 'url(#sgbaBarTop)'
          : tier === 'bottom'
          ? 'url(#sgbaBarBottom)'
          : 'url(#sgbaBarMid)';

      return {
        id: item.student.id,
        barKey: item.student.nomor_id,
        name: displayLabel,
        fullName: item.student.nama,
        jersey: item.student.nomor_punggung,
        poin: item.totalPoints,
        rank: item.rank,
        totalEvaluated: total,
        level: item.level,
        gap: item.gapFromKuAvg,
        weakestLabel: item.weakestCategories[0]?.label ?? '-',
        tier,
        fillId,
      };
    });
  }, [selectedKuDetails]);

  const studentBarLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    studentBarData.forEach((entry) => map.set(entry.barKey, entry.name));
    return map;
  }, [studentBarData]);

  // Tab 2: Overlay Radar & Grouped Bar comparing two KUs
  const compareKuChartData = useMemo(
    () =>
      SKILL_CATEGORIES.map((cat) => ({
        category: CATEGORY_DISPLAY_LABELS[cat.id] || cat.label,
        primary: primaryMetrics.categoryAvgs[cat.id],
        secondary: compareKuMetrics.categoryAvgs[cat.id],
      })),
    [primaryMetrics, compareKuMetrics]
  );

  // Tab 3: Overlay Radar & Grouped Bar comparing two Academic Years
  const compareYearChartData = useMemo(
    () =>
      SKILL_CATEGORIES.map((cat) => {
        const cur = primaryMetrics.categoryAvgs[cat.id];
        const prev = compareYearMetrics.categoryAvgs[cat.id];
        return {
          category: CATEGORY_DISPLAY_LABELS[cat.id] || cat.label,
          current: cur,
          previous: prev,
          delta: Number((cur - prev).toFixed(2)),
        };
      }),
    [primaryMetrics, compareYearMetrics]
  );

  // Table rows sorted by evaluated highest first, then unevaluated
  const summaryRows = useMemo(() => {
    return [...primaryMetrics.items].sort((a, b) => {
      if (a.totalPoints !== null && b.totalPoints !== null) {
        return b.totalPoints - a.totalPoints;
      }
      if (a.totalPoints !== null) return -1;
      if (b.totalPoints !== null) return 1;
      return a.student.nama.localeCompare(b.student.nama);
    });
  }, [primaryMetrics]);

  const rankByNomorId = useMemo(() => {
    const map = new Map<string, number>();
    selectedKuDetails.ranked.forEach((item) => {
      map.set(item.student.nomor_id, item.rank);
    });
    return map;
  }, [selectedKuDetails]);

  const yearPointsDelta = Number(
    (primaryMetrics.avgPoints - compareYearMetrics.avgPoints).toFixed(1)
  );

  // Selected students for student-to-student comparison (max 5)
  const comparedStudents = useMemo(() => {
    return selectedStudentIds
      .map((nomorId, idx) => {
        const student = studentByNomorId.get(nomorId);
        if (!student) return null;
        const evaluation = evalMap.get(
          makeEvaluationKey(student.nomor_id, tahunAjaran, quarter)
        );
        const totalPoints = evaluation ? getTotalPoints(evaluation) : null;
        const avgScore = evaluation ? getAverageScore(evaluation) : null;
        const level = avgScore !== null ? getAverageLevel(avgScore) : null;
        const attendPct = evaluation
          ? getAttendancePercent(evaluation.jumlah_hadir, evaluation.jumlah_jadwal)
          : null;
        const categoryScores: Record<string, number> = {};
        SKILL_CATEGORIES.forEach((cat) => {
          categoryScores[cat.id] = evaluation
            ? Number(getCategoryAverage(evaluation, cat.id).toFixed(2))
            : 0;
        });

        return {
          slotKey: `s_${idx}`,
          color: STUDENT_COMPARE_COLORS[idx % STUDENT_COMPARE_COLORS.length],
          student,
          shortName: student.nama.split(' ').slice(0, 2).join(' '),
          evaluation,
          totalPoints,
          avgScore,
          level,
          attendPct,
          categoryScores,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [selectedStudentIds, studentByNomorId, evalMap, tahunAjaran, quarter]);

  const compareStudentsChartData = useMemo(() => {
    return SKILL_CATEGORIES.map((cat) => {
      const row: Record<string, string | number> = {
        category: CATEGORY_DISPLAY_LABELS[cat.id] || cat.label,
      };
      comparedStudents.forEach((item) => {
        row[item.slotKey] = item.evaluation ? item.categoryScores[cat.id] : 0;
      });
      return row;
    });
  }, [comparedStudents]);

  const maxComparedPoints = useMemo(() => {
    const valid = comparedStudents
      .map((c) => c.totalPoints)
      .filter((v): v is number => v !== null);
    return valid.length > 0 ? Math.max(...valid) : null;
  }, [comparedStudents]);

  const searchableStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (studentKuFilter !== 'ALL' && s.kelompok !== studentKuFilter) return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nomor_id.toLowerCase().includes(q) ||
        s.nomor_punggung.toLowerCase().includes(q) ||
        s.kelompok.toLowerCase().includes(q)
      );
    });
  }, [activeStudents, studentSearch, studentKuFilter]);

  const handleToggleStudentCompare = (nomorId: string) => {
    if (selectedStudentIds.includes(nomorId)) {
      setSelectedStudentIds((prev) => prev.filter((id) => id !== nomorId));
      setLimitWarning('');
      return;
    }
    if (selectedStudentIds.length >= MAX_COMPARE_STUDENTS) {
      const msg = `Maksimal ${MAX_COMPARE_STUDENTS} siswa dapat dibandingkan secara bersamaan. Hapus salah satu siswa terlebih dahulu.`;
      setLimitWarning(msg);
      onNotify?.(msg, 'error');
      return;
    }
    setSelectedStudentIds((prev) => [...prev, nomorId]);
    setLimitWarning('');
  };

  const handleRemoveComparedStudent = (nomorId: string) => {
    setSelectedStudentIds((prev) => prev.filter((id) => id !== nomorId));
    setLimitWarning('');
  };

  const handleResetComparedStudents = () => {
    setSelectedStudentIds([]);
    setLimitWarning('');
  };

  const handleJumpToKuDetail = (ku: string) => {
    setSelectedKu(ku);
    setActiveTab('ku');
  };

  const topStudent = selectedKuDetails.ranked[0] ?? null;
  const lowestStudent =
    selectedKuDetails.ranked.length > 0
      ? selectedKuDetails.ranked[selectedKuDetails.ranked.length - 1]
      : null;
  const belowAvgCount = useMemo(
    () => selectedKuDetails.ranked.filter((s) => s.gapFromKuAvg < 0).length,
    [selectedKuDetails]
  );

  return (
    <div className="space-y-5">
      {/* Primary Filters */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Kelompok Umur (KU)
            </label>
            <select
              value={selectedKu}
              onChange={(e) => setSelectedKu(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {AGE_GROUPS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Tahun Ajaran
            </label>
            <select
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  TA {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Quarter
            </label>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100">
              {QUARTERS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuarter(q)}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    quarter === q
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5 Comparison Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setActiveTab('ku')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'ku'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Evaluasi &amp; Resume KU
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quarter-progress')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'quarter-progress'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LineChartIcon className="w-3.5 h-3.5" />
              Progres KU per Quarter (Q1–Q4)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare-students')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'compare-students'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Bandingkan Antar Siswa
              {selectedStudentIds.length > 0 && (
                <span className="ml-0.5 font-mono text-[10px] font-bold text-[#C8232C]">
                  ({selectedStudentIds.length}/{MAX_COMPARE_STUDENTS})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare-ku')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'compare-ku'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              Bandingkan Antar KU
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare-year')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'compare-year'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Bandingkan Tahun
            </button>
          </div>

          {activeTab === 'compare-students' ? (
            <p className="text-xs text-slate-500 tabular-nums">
              Dipilih:{' '}
              <strong className="text-[#C8232C] font-mono">
                {comparedStudents.length}/{MAX_COMPARE_STUDENTS} Siswa
              </strong>{' '}
              · Periode TA {tahunAjaran} ({quarter})
            </p>
          ) : activeTab === 'quarter-progress' ? (
            <p className="text-xs text-slate-500 tabular-nums">
              Cakupan: <strong className="text-slate-900">{AGE_GROUPS.length} KU</strong> ·
              Periode <strong className="text-[#142157]">Q1–Q4 (TA {tahunAjaran})</strong>
            </p>
          ) : (
            <p className="text-xs text-slate-500 tabular-nums">
              Dinilai:{' '}
              <strong className="text-slate-900">
                {primaryMetrics.evaluated.length}/{primaryMetrics.roster.length}
              </strong>{' '}
              · Rata-rata Poin:{' '}
              <strong className="text-[#C8232C] font-mono">
                {primaryMetrics.avgPoints}/150
              </strong>
            </p>
          )}
        </div>

        {/* Student Selector Panel for Tab: Bandingkan Antar Siswa */}
        {activeTab === 'compare-students' && (
          <div className="pt-3 border-t border-slate-100 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Pilih Siswa untuk Dibandingkan (Maksimal {MAX_COMPARE_STUDENTS} Orang)
                </p>
                <p className="text-[11px] text-slate-500">
                  Cari siswa lintas KU atau filter berdasarkan KU untuk melihat perbandingan skor raport TA {tahunAjaran} · {quarter}
                </p>
              </div>
              {selectedStudentIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetComparedStudents}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold text-slate-600 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Semua
                </button>
              )}
            </div>

            {/* Selected Students Strip */}
            <div className="flex flex-wrap gap-2">
              {comparedStudents.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-1">
                  Belum ada siswa yang dipilih. Klik siswa dari daftar di bawah untuk mulai membandingkan.
                </p>
              ) : (
                comparedStudents.map((item) => (
                  <div
                    key={item.student.nomor_id}
                    className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-bold text-slate-900">{item.student.nama}</span>
                    <span className="text-[11px] text-slate-500">
                      ({item.student.kelompok})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveComparedStudent(item.student.nomor_id)}
                      className="p-1 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      title={`Hapus ${item.student.nama}`}
                      aria-label={`Hapus ${item.student.nama}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {limitWarning && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{limitWarning}</span>
              </div>
            )}

            {/* Search & KU Filter for Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="relative sm:col-span-8">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Cari nama siswa, no. punggung, nomor ID, atau KU..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#C8232C]"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={studentKuFilter}
                  onChange={(e) => setStudentKuFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#C8232C]"
                >
                  <option value="ALL">Semua Kelompok Umur (KU)</option>
                  {AGE_GROUPS.map((ku) => (
                    <option key={ku} value={ku}>
                      {ku}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Scrollable Student Picker List */}
            <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
              {searchableStudents.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Tidak ada siswa yang cocok dengan pencarian ini.
                </div>
              ) : (
                searchableStudents.slice(0, 40).map((stu) => {
                  const isSelected = selectedStudentIds.includes(stu.nomor_id);
                  const ev = evalMap.get(
                    makeEvaluationKey(stu.nomor_id, tahunAjaran, quarter)
                  );
                  const pts = ev ? getTotalPoints(ev) : null;
                  const slotIdx = selectedStudentIds.indexOf(stu.nomor_id);
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => handleToggleStudentCompare(stu.nomor_id)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-red-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? 'text-white border-transparent'
                              : 'border-slate-300 bg-white text-slate-400'
                          }`}
                          style={
                            isSelected && slotIdx >= 0
                              ? {
                                  backgroundColor:
                                    STUDENT_COMPARE_COLORS[
                                      slotIdx % STUDENT_COMPARE_COLORS.length
                                    ],
                                }
                              : undefined
                          }
                        >
                          {isSelected ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {stu.nama}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono truncate">
                            #{stu.nomor_punggung} · {stu.nomor_id} · {stu.kelompok}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold shrink-0 tabular-nums ${
                          pts !== null ? 'text-slate-700' : 'text-slate-400'
                        }`}
                      >
                        {pts !== null ? `${pts}/150` : 'Belum dinilai'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Secondary Comparison Selector for Tab Compare KU & Compare Year */}
        {activeTab === 'compare-ku' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <label className="text-xs font-semibold text-slate-600">
              KU Pembanding:
            </label>
            <select
              value={compareKu}
              onChange={(e) => setCompareKu(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C] focus:bg-white"
            >
              {AGE_GROUPS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500 tabular-nums">
              {selectedKu} ({primaryMetrics.avgPoints} poin) vs {compareKu} (
              {compareKuMetrics.avgPoints} poin)
            </span>
          </div>
        )}

        {activeTab === 'compare-year' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <label className="text-xs font-semibold text-slate-600">
              Tahun Ajaran Pembanding:
            </label>
            <select
              value={compareYear}
              onChange={(e) => setCompareYear(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C] focus:bg-white"
            >
              {ACADEMIC_YEARS.map((y) => (
                <option key={y} value={y}>
                  TA {y}
                </option>
              ))}
            </select>
            {primaryMetrics.evaluated.length > 0 &&
              compareYearMetrics.evaluated.length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                    yearPointsDelta >= 0 ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {yearPointsDelta >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {yearPointsDelta >= 0 ? `+${yearPointsDelta}` : yearPointsDelta} poin
                  rata-rata ({tahunAjaran} vs {compareYear})
                </span>
              )}
          </div>
        )}
      </div>

      {/* TAB 1: Evaluasi & Resume KU */}
      {activeTab === 'ku' && (
        <div className="space-y-5">
          {/* 4-Column KPI Summary Strip */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
            <div className="p-4 sm:p-5">
              <p className="text-[11px] font-semibold text-slate-500">
                Rata-rata Raport · {selectedKu}
              </p>
              <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                <span className="text-2xl font-extrabold font-mono text-[#142157]">
                  {primaryMetrics.evaluated.length > 0 ? primaryMetrics.avgPoints : '—'}
                </span>
                <span className="text-xs text-slate-400 font-mono">/ 150 poin</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {activeKuResume?.level ? (
                  <>
                    Level <strong className="text-slate-800">{activeKuResume.level}</strong>
                    {activeKuResume.trendDelta !== null && activeKuResume.trendRangeLabel && (
                      <>
                        {' · '}
                        <span
                          className={`font-mono font-semibold ${
                            activeKuResume.trendDelta >= 0
                              ? 'text-emerald-700'
                              : 'text-red-600'
                          }`}
                        >
                          {activeKuResume.trendDelta >= 0 ? '+' : ''}
                          {activeKuResume.trendDelta} ({activeKuResume.trendRangeLabel})
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  'Belum ada data evaluasi'
                )}
              </p>
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-[11px] font-semibold text-slate-500">
                Rentang Poin Siswa ({quarter})
              </p>
              <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                <span className="text-2xl font-extrabold font-mono text-emerald-700">
                  {topStudent ? topStudent.totalPoints : '—'}
                </span>
                <span className="text-xs text-slate-400">s/d</span>
                <span className="text-xl font-extrabold font-mono text-[#C8232C]">
                  {lowestStudent ? lowestStudent.totalPoints : '—'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate">
                {topStudent && lowestStudent
                  ? `Tertinggi: ${topStudent.student.nama.split(' ')[0]} · Terendah: ${lowestStudent.student.nama.split(' ')[0]}`
                  : 'Menunggu input nilai raport'}
              </p>
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-[11px] font-semibold text-slate-500">
                Kekuatan &amp; Fokus Latihan KU
              </p>
              {activeKuResume?.strongestCategory && activeKuResume?.weakestCategory ? (
                <>
                  <p className="text-sm font-bold text-slate-900 mt-1.5 tabular-nums">
                    Kuat:{' '}
                    <span className="text-emerald-700">
                      {activeKuResume.strongestCategory.label} (
                      {activeKuResume.strongestCategory.score.toFixed(1)})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    Fokus:{' '}
                    <strong className="text-[#C8232C]">
                      {activeKuResume.weakestCategory.label} (
                      {activeKuResume.weakestCategory.score.toFixed(1)}/10)
                    </strong>
                  </p>
                </>
              ) : (
                <p className="text-sm font-semibold text-slate-400 mt-2">—</p>
              )}
            </div>

            <div className="p-4 sm:p-5">
              <p className="text-[11px] font-semibold text-slate-500">
                Prioritas Pembinaan &amp; Kehadiran
              </p>
              <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                <span className="text-2xl font-extrabold font-mono text-[#C8232C]">
                  {belowAvgCount}
                </span>
                <span className="text-xs text-slate-500">siswa di bawah rata-rata</span>
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Rata-rata hadir:{' '}
                <strong className="font-mono text-slate-800">
                  {selectedKuDetails.ranked.length > 0
                    ? `${selectedKuDetails.kuAvgAttendance}%`
                    : '—'}
                </strong>{' '}
                · {primaryMetrics.evaluated.length}/{primaryMetrics.roster.length} dinilai
              </p>
            </div>
          </section>

          {/* Upgraded Charts Grid: Radar + Student Ranking Bar */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Radar Chart: 5 Skill Categories + Category Progress Bars */}
            <div className="xl:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="mb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Profil 5 Kategori Skill — {selectedKu}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Skala 0–10 per kategori raport ({tahunAjaran} · {quarter})
                </p>
              </div>
              {primaryMetrics.evaluated.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-xs text-slate-400">
                  Belum ada data evaluasi pada periode ini.
                </div>
              ) : (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={singleRadarData} outerRadius="74%">
                        <defs>
                          <linearGradient
                            id="sgbaRadarGradient"
                            x1="0"
                            y1="0"
                            x2="1"
                            y2="1"
                          >
                            <stop offset="0%" stopColor="#C8232C" stopOpacity={0.55} />
                            <stop offset="100%" stopColor="#142157" stopOpacity={0.28} />
                          </linearGradient>
                        </defs>
                        <PolarGrid stroke="#CBD5E1" strokeDasharray="3 3" />
                        <PolarAngleAxis
                          dataKey="shortLabel"
                          tick={{ fontSize: 11, fill: '#1E293B', fontWeight: 700 }}
                        />
                        <PolarRadiusAxis
                          domain={[0, 10]}
                          tickCount={6}
                          tick={{ fontSize: 10, fill: '#64748B' }}
                          axisLine={false}
                        />
                        <Radar
                          name={selectedKu}
                          dataKey="skor"
                          stroke="#C8232C"
                          fill="url(#sgbaRadarGradient)"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: '#C8232C', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                          activeDot={{ r: 6, fill: '#142157', stroke: '#FFFFFF', strokeWidth: 2 }}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const row = payload[0]?.payload as
                              | { category: string; skor: number; level: string | null }
                              | undefined;
                            if (!row) return null;
                            return (
                              <div className="bg-slate-900 text-white rounded-xl shadow-lg border border-slate-700/80 px-3 py-2 text-xs">
                                <p className="font-bold text-slate-100">{row.category}</p>
                                <p className="font-mono font-bold text-red-300 mt-0.5 tabular-nums">
                                  {row.skor.toFixed(2)} / 10
                                  {row.level ? ` · ${row.level}` : ''}
                                </p>
                              </div>
                            );
                          }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Clean Category Mini-Bars */}
                  <div className="pt-3 mt-2 border-t border-slate-100 space-y-2">
                    {singleRadarData.map((cat) => {
                      const pct = Math.min(100, Math.round((cat.skor / 10) * 100));
                      const isWeakest =
                        activeKuResume?.weakestCategory?.id === cat.id;
                      return (
                        <div key={cat.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span
                              className={`font-semibold ${
                                isWeakest ? 'text-[#C8232C]' : 'text-slate-700'
                              }`}
                            >
                              {cat.category}
                              {isWeakest && (
                                <span className="ml-1.5 text-[10px] font-bold text-[#C8232C]">
                                  (Fokus Utama)
                                </span>
                              )}
                            </span>
                            <span className="font-mono font-bold text-slate-900">
                              {cat.skor.toFixed(2)} / 10
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isWeakest
                                  ? 'bg-[#C8232C]'
                                  : cat.skor >= 7.5
                                  ? 'bg-emerald-600'
                                  : 'bg-[#142157]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Upgraded Bar Chart: Student Total Points (0-150) + Average Reference Line */}
            <div className="xl:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Peringkat Total Poin Siswa (0–150)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Diurutkan dari tertinggi ke terendah dengan garis rata-rata KU ({primaryMetrics.avgPoints} poin)
                  </p>
                </div>
                {studentBarData.length > 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                      Top 3
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#142157]" />
                      Menengah
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#C8232C]" />
                      3 Terbawah
                    </span>
                  </div>
                )}
              </div>

              {studentBarData.length === 0 ? (
                <div className="h-80 flex items-center justify-center text-xs text-slate-400">
                  Belum ada siswa yang dinilai pada {selectedKu} ({tahunAjaran} · {quarter}).
                </div>
              ) : (
                <div className="h-[340px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={studentBarData}
                      margin={{ top: 22, right: 16, left: 0, bottom: 32 }}
                    >
                      <defs>
                        <linearGradient id="sgbaBarTop" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10B981" stopOpacity={0.96} />
                          <stop offset="100%" stopColor="#047857" stopOpacity={0.9} />
                        </linearGradient>
                        <linearGradient id="sgbaBarMid" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#283B89" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#142157" stopOpacity={0.88} />
                        </linearGradient>
                        <linearGradient id="sgbaBarBottom" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#EF4444" stopOpacity={0.96} />
                          <stop offset="100%" stopColor="#B91C1C" stopOpacity={0.9} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#E2E8F0"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="barKey"
                        tickFormatter={(val: string) => studentBarLabelMap.get(val) ?? val}
                        angle={-25}
                        textAnchor="end"
                        interval={0}
                        height={56}
                        tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 150]}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        width={36}
                      />
                      <ReferenceLine
                        y={primaryMetrics.avgPoints}
                        stroke="#D97706"
                        strokeDasharray="5 4"
                        strokeWidth={1.8}
                        label={{
                          value: `Rata-rata ${primaryMetrics.avgPoints}`,
                          position: 'insideTopRight',
                          fill: '#B45309',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      />
                      <Tooltip
                        cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const row = payload[0]?.payload as
                            | (typeof studentBarData)[number]
                            | undefined;
                          if (!row) return null;
                          return (
                            <div className="bg-slate-900 text-white rounded-xl shadow-lg border border-slate-700/80 p-3 min-w-[210px] text-xs space-y-1">
                              <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-700/80">
                                <span className="font-bold text-white truncate">
                                  {row.fullName}
                                </span>
                                <span className="font-mono text-slate-300 shrink-0">
                                  #{row.jersey}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">Peringkat</span>
                                <span className="font-mono font-bold">
                                  #{row.rank} dari {row.totalEvaluated}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">Total Skor</span>
                                <span className="font-mono font-bold text-emerald-300">
                                  {row.poin} / 150 ({row.level})
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">vs Rata-rata KU</span>
                                <span
                                  className={`font-mono font-bold ${
                                    row.gap >= 0 ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {row.gap >= 0 ? `+${row.gap.toFixed(1)}` : row.gap.toFixed(1)} poin
                                </span>
                              </div>
                              <div className="flex items-center justify-between pt-0.5">
                                <span className="text-slate-400">Fokus Latihan</span>
                                <span className="font-semibold text-amber-300">
                                  {row.weakestLabel}
                                </span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="poin" radius={[6, 6, 0, 0]} maxBarSize={36}>
                        {studentBarData.map((entry) => (
                          <Cell key={entry.id} fill={entry.fillId} />
                        ))}
                        <LabelList
                          dataKey="poin"
                          position="top"
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            fill: '#334155',
                          }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Selected KU Quarterly Progress Area Chart (Q1 -> Q4) */}
          <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Grafik Progres Quarter {selectedKu} (Q1 → Q4 · TA {tahunAjaran})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perkembangan rata-rata total poin kelompok {selectedKu} di setiap quarter tahun ajaran berjalan
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('quarter-progress')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#142157] hover:bg-[#1e2f78] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <LineChartIcon className="w-3.5 h-3.5" />
                Bandingkan Semua KU (Q1–Q4)
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!hasSelectedKuQuarterData ? (
              <div className="h-52 flex items-center justify-center text-xs text-slate-400">
                Belum ada data raport untuk {selectedKu} di TA {tahunAjaran}.
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={selectedKuQuarterTrend}
                    margin={{ top: 22, right: 24, left: 0, bottom: 6 }}
                  >
                    <defs>
                      <linearGradient id="sgbaAreaQuarter" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#142157" stopOpacity={0.32} />
                        <stop offset="65%" stopColor="#C8232C" stopOpacity={0.1} />
                        <stop offset="100%" stopColor="#C8232C" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E2E8F0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="quarter"
                      tick={{ fontSize: 12, fill: '#1E293B', fontWeight: 700 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 150]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0]?.payload as
                          | { quarter: Quarter; avgPoints: number | null; evaluatedCount: number }
                          | undefined;
                        if (!row || row.avgPoints === null) return null;
                        return (
                          <div className="bg-slate-900 text-white rounded-xl shadow-lg border border-slate-700/80 px-3 py-2 text-xs">
                            <p className="font-bold text-slate-100">
                              {selectedKu} · {row.quarter} (TA {tahunAjaran})
                            </p>
                            <p className="font-mono font-bold text-sky-300 mt-0.5 tabular-nums">
                              Rata-rata: {row.avgPoints.toFixed(1)} / 150 poin
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {row.evaluatedCount} siswa dinilai
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="avgPoints"
                      name={`Rata-rata ${selectedKu}`}
                      stroke="#142157"
                      strokeWidth={3}
                      fill="url(#sgbaAreaQuarter)"
                      connectNulls={false}
                      dot={{
                        r: 5,
                        fill: '#C8232C',
                        stroke: '#FFFFFF',
                        strokeWidth: 2,
                      }}
                      activeDot={{
                        r: 7,
                        fill: '#142157',
                        stroke: '#FFFFFF',
                        strokeWidth: 2,
                      }}
                    >
                      <LabelList
                        dataKey="avgPoints"
                        position="top"
                        offset={10}
                        formatter={(val: unknown) =>
                          typeof val === 'number' ? `${val.toFixed(1)}` : ''
                        }
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          fill: '#142157',
                        }}
                      />
                    </Area>
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Requirement #1: Catatan/Resume Peringkat 3 ke Bawah & Resume per Kelompok Usia */}
          <EvaluationResumeSection
            selectedKu={selectedKu}
            tahunAjaran={tahunAjaran}
            quarter={quarter}
            rankedStudents={selectedKuDetails.ranked}
            kuAvgPoints={selectedKuDetails.kuAvgPoints}
            allKuResumes={allKuResumes}
            onSelectKu={setSelectedKu}
            onNavigate={onNavigate}
          />
        </div>
      )}

      {/* TAB 2: Requirement #3 — Perbandingan Grafik Progres per Kelompok Usia di Tiap Quarter */}
      {activeTab === 'quarter-progress' && (
        <QuarterProgressSection
          kuResumes={allKuResumes}
          tahunAjaran={tahunAjaran}
          activeQuarter={quarter}
          selectedKu={selectedKu}
          onSelectKuDetail={handleJumpToKuDetail}
        />
      )}

      {/* TAB 3: Bandingkan Antar KU */}
      {activeTab === 'compare-ku' && (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* Overlay Radar Chart */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Radar Perbandingan Antar KU
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedKu} vs {compareKu} ({tahunAjaran} · {quarter})
              </p>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={compareKuChartData} outerRadius="70%">
                  <PolarGrid stroke="#CBD5E1" strokeDasharray="3 3" />
                  <PolarAngleAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                  />
                  <PolarRadiusAxis domain={[0, 10]} tickCount={6} tick={{ fontSize: 10 }} />
                  <Radar
                    name={selectedKu}
                    dataKey="primary"
                    stroke="#C8232C"
                    fill="#C8232C"
                    fillOpacity={0.3}
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#C8232C', stroke: '#fff', strokeWidth: 1.5 }}
                  />
                  <Radar
                    name={compareKu}
                    dataKey="secondary"
                    stroke="#142157"
                    fill="#142157"
                    fillOpacity={0.18}
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#142157', stroke: '#fff', strokeWidth: 1.5 }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #334155',
                      backgroundColor: '#0F172A',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Grouped Bar Chart */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Perbandingan Skor 5 Kategori
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Skala 0–10 per kategori skill ({selectedKu} vs {compareKu})
              </p>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareKuChartData} barGap={6} margin={{ top: 18, right: 10, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="sgbaCmpRed" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E11D48" stopOpacity={0.96} />
                      <stop offset="100%" stopColor="#C8232C" stopOpacity={0.88} />
                    </linearGradient>
                    <linearGradient id="sgbaCmpNavy" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#283B89" stopOpacity={0.96} />
                      <stop offset="100%" stopColor="#142157" stopOpacity={0.88} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #334155',
                      backgroundColor: '#0F172A',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="primary"
                    name={selectedKu}
                    fill="url(#sgbaCmpRed)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  >
                    <LabelList
                      dataKey="primary"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 700, fill: '#C8232C' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="secondary"
                    name={compareKu}
                    fill="url(#sgbaCmpNavy)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  >
                    <LabelList
                      dataKey="secondary"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 700, fill: '#142157' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: Bandingkan Tahun Sebelumnya */}
      {activeTab === 'compare-year' && (
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* YoY Overlay Radar */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Radar Perkembangan Tahunan — {selectedKu}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                TA {tahunAjaran} vs TA {compareYear} ({quarter})
              </p>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={compareYearChartData} outerRadius="70%">
                  <PolarGrid stroke="#CBD5E1" strokeDasharray="3 3" />
                  <PolarAngleAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                  />
                  <PolarRadiusAxis domain={[0, 10]} tickCount={6} tick={{ fontSize: 10 }} />
                  <Radar
                    name={`TA ${tahunAjaran}`}
                    dataKey="current"
                    stroke="#C8232C"
                    fill="#C8232C"
                    fillOpacity={0.32}
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#C8232C', stroke: '#fff', strokeWidth: 1.5 }}
                  />
                  <Radar
                    name={`TA ${compareYear}`}
                    dataKey="previous"
                    stroke="#142157"
                    fill="#142157"
                    fillOpacity={0.16}
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#142157', stroke: '#fff', strokeWidth: 1.5 }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #334155',
                      backgroundColor: '#0F172A',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* YoY Grouped Bar Chart */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Kenaikan / Penurunan per Kategori
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan rata-rata 5 kategori ({selectedKu} · {quarter})
              </p>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compareYearChartData} barGap={6} margin={{ top: 18, right: 10, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="sgbaYoyCur" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E11D48" stopOpacity={0.96} />
                      <stop offset="100%" stopColor="#C8232C" stopOpacity={0.88} />
                    </linearGradient>
                    <linearGradient id="sgbaYoyPrev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#283B89" stopOpacity={0.96} />
                      <stop offset="100%" stopColor="#142157" stopOpacity={0.88} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #334155',
                      backgroundColor: '#0F172A',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="current"
                    name={`TA ${tahunAjaran}`}
                    fill="url(#sgbaYoyCur)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  >
                    <LabelList
                      dataKey="current"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 700, fill: '#C8232C' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="previous"
                    name={`TA ${compareYear}`}
                    fill="url(#sgbaYoyPrev)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  >
                    <LabelList
                      dataKey="previous"
                      position="top"
                      style={{ fontSize: 10, fontWeight: 700, fill: '#142157' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: Bandingkan Antar Siswa */}
      {activeTab === 'compare-students' && (
        <div className="space-y-5">
          {comparedStudents.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200/80 shadow-sm text-center space-y-2">
              <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                Belum Ada Siswa yang Dipilih
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Pilih hingga {MAX_COMPARE_STUDENTS} siswa pada panel pencarian di atas untuk menampilkan grafik radar, grafik batang, dan tabel perbandingan berdampingan.
              </p>
            </div>
          ) : (
            <>
              {/* Multi-student Radar + Grouped Bar Charts */}
              <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {/* Multi-student Overlay Radar Chart */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
                  <div className="mb-3">
                    <h3 className="text-base font-bold text-slate-900">
                      Radar Perbandingan Antar Siswa
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      5 kategori skill skala 0–10 · TA {tahunAjaran} ({quarter})
                    </p>
                  </div>
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={compareStudentsChartData} outerRadius="68%">
                        <PolarGrid stroke="#CBD5E1" strokeDasharray="3 3" />
                        <PolarAngleAxis
                          dataKey="category"
                          tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                        />
                        <PolarRadiusAxis
                          domain={[0, 10]}
                          tickCount={6}
                          tick={{ fontSize: 10, fill: '#64748B' }}
                        />
                        {comparedStudents.map((item) => (
                          <Radar
                            key={item.student.nomor_id}
                            name={item.shortName}
                            dataKey={item.slotKey}
                            stroke={item.color}
                            fill={item.color}
                            fillOpacity={0.14}
                            strokeWidth={2.4}
                            dot={{ r: 3, fill: item.color, stroke: '#fff', strokeWidth: 1.2 }}
                          />
                        ))}
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Tooltip
                          formatter={(val) => [`${val} / 10`]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #334155',
                            backgroundColor: '#0F172A',
                            color: '#F8FAFC',
                            fontSize: '12px',
                          }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Multi-student Grouped Bar Chart */}
                <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
                  <div className="mb-3">
                    <h3 className="text-base font-bold text-slate-900">
                      Grafik Batang 5 Kategori Skill
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Passing, Dribbling, Shooting, Physical/Ability &amp; Mentality ({quarter})
                    </p>
                  </div>
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={compareStudentsChartData} barGap={3}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E2E8F0"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="category"
                          tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 10]}
                          tick={{ fontSize: 11, fill: '#475569' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                          formatter={(val) => [`${val} / 10`]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #334155',
                            backgroundColor: '#0F172A',
                            color: '#F8FAFC',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        {comparedStudents.map((item) => (
                          <Bar
                            key={item.student.nomor_id}
                            dataKey={item.slotKey}
                            name={item.shortName}
                            fill={item.color}
                            radius={[5, 5, 0, 0]}
                            maxBarSize={22}
                          />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>

              {/* Side-by-Side Comparison Table */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Tabel Perbandingan Antar Siswa
                    </h3>
                    <p className="text-xs text-slate-500">
                      Perbandingan berdampingan Total Poin, Level, Kehadiran &amp; Skor 5 Kategori · TA {tahunAjaran} ({quarter})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetComparedStudents}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold text-slate-600 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Pilihan
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs">
                        <th className="py-3.5 px-4 text-[11px] font-bold tracking-wider text-slate-500 w-48">
                          METRIK EVALUASI
                        </th>
                        {comparedStudents.map((item) => (
                          <th
                            key={item.student.nomor_id}
                            className="py-3.5 px-4 min-w-[165px] align-top"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                                    style={{ backgroundColor: item.color }}
                                  />
                                  <span className="font-bold text-slate-900 truncate">
                                    {item.student.nama}
                                  </span>
                                </div>
                                <p className="text-[11px] font-mono text-slate-500 font-normal mt-0.5">
                                  #{item.student.nomor_punggung} · {item.student.kelompok}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveComparedStudent(item.student.nomor_id)
                                }
                                className="p-1 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
                                title={`Hapus ${item.student.nama}`}
                                aria-label={`Hapus ${item.student.nama}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {/* Total Poin */}
                      <tr className="bg-red-50/30">
                        <td className="py-3 px-4 text-xs font-bold text-slate-700">
                          Total Poin (/150)
                        </td>
                        {comparedStudents.map((item) => {
                          const isTop =
                            item.totalPoints !== null &&
                            maxComparedPoints !== null &&
                            item.totalPoints === maxComparedPoints;
                          return (
                            <td
                              key={item.student.nomor_id}
                              className="py-3 px-4 font-mono tabular-nums whitespace-nowrap"
                            >
                              {item.totalPoints !== null ? (
                                <span
                                  className={`text-sm font-extrabold ${
                                    isTop ? 'text-[#C8232C]' : 'text-slate-900'
                                  }`}
                                >
                                  {item.totalPoints} / 150
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400 font-sans">
                                  Belum Dinilai
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Level Keseluruhan */}
                      <tr>
                        <td className="py-3 px-4 text-xs font-bold text-slate-700">
                          Level Keseluruhan
                        </td>
                        {comparedStudents.map((item) => {
                          const style = item.level ? getLevelStyle(item.level) : null;
                          return (
                            <td
                              key={item.student.nomor_id}
                              className="py-3 px-4 whitespace-nowrap"
                            >
                              {item.level && style ? (
                                <span
                                  className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${style.bg} ${style.text} ${style.border}`}
                                >
                                  {item.level}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Persentase Kehadiran */}
                      <tr>
                        <td className="py-3 px-4 text-xs font-bold text-slate-700">
                          Persentase Kehadiran
                        </td>
                        {comparedStudents.map((item) => (
                          <td
                            key={item.student.nomor_id}
                            className="py-3 px-4 text-xs font-mono tabular-nums whitespace-nowrap"
                          >
                            {item.attendPct !== null && item.evaluation ? (
                              <span
                                className={
                                  item.attendPct < 75
                                    ? 'font-bold text-red-600'
                                    : 'font-semibold text-slate-800'
                                }
                              >
                                {item.attendPct}% ({item.evaluation.jumlah_hadir}/
                                {item.evaluation.jumlah_jadwal})
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        ))}
                      </tr>

                      {/* 5 Skill Categories */}
                      {SKILL_CATEGORIES.map((cat) => {
                        const catVals = comparedStudents
                          .filter((c) => Boolean(c.evaluation))
                          .map((c) => c.categoryScores[cat.id]);
                        const maxCatVal =
                          catVals.length > 0 ? Math.max(...catVals) : null;

                        return (
                          <tr key={cat.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 text-xs font-semibold text-slate-600">
                              {CATEGORY_DISPLAY_LABELS[cat.id] || cat.label} (/10)
                            </td>
                            {comparedStudents.map((item) => {
                              const val = item.categoryScores[cat.id];
                              const isBest =
                                Boolean(item.evaluation) &&
                                maxCatVal !== null &&
                                val === maxCatVal;
                              return (
                                <td
                                  key={item.student.nomor_id}
                                  className="py-2.5 px-4 text-xs font-mono tabular-nums whitespace-nowrap"
                                >
                                  {item.evaluation ? (
                                    <span
                                      className={
                                        isBest
                                          ? 'font-extrabold text-emerald-700'
                                          : 'font-semibold text-slate-800'
                                      }
                                    >
                                      {val.toFixed(2)} / 10
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}

                      {/* Action Row: Open A4 Report Card */}
                      <tr className="bg-slate-50/60">
                        <td className="py-3 px-4 text-xs font-bold text-slate-700">
                          Raport Siswa
                        </td>
                        {comparedStudents.map((item) => (
                          <td
                            key={item.student.nomor_id}
                            className="py-3 px-4 whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({
                                  page: 'report-card',
                                  studentNomorId: item.student.nomor_id,
                                  tahunAjaran,
                                  quarter,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#C8232C] text-xs font-semibold transition-colors"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              Lihat Raport
                            </button>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* Summary Evaluation Table (shown on KU-focused tabs) */}
      {activeTab !== 'compare-students' && activeTab !== 'quarter-progress' && (
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tabel Ringkasan Evaluasi — {selectedKu}
              </h3>
              <p className="text-xs text-slate-500">
                TA {tahunAjaran} · {quarter} · Klik Lihat Raport untuk membuka cetak A4
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {summaryRows.length} Siswa Aktif
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                  <th className="py-3 px-4 w-16">RANK</th>
                  <th className="py-3 px-4">SISWA</th>
                  <th className="py-3 px-4">TOTAL POIN</th>
                  <th className="py-3 px-4">LEVEL</th>
                  <th className="py-3 px-4">KEHADIRAN</th>
                  <th className="py-3 px-4">COACH PENGISI</th>
                  <th className="py-3 px-4 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {summaryRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Tidak ada siswa aktif pada kelompok {selectedKu}.
                    </td>
                  </tr>
                ) : (
                  summaryRows.map(({ student, evaluation, totalPoints }) => {
                    const avg = evaluation ? getAverageScore(evaluation) : 0;
                    const level = evaluation ? getAverageLevel(avg) : null;
                    const style = level ? getLevelStyle(level) : null;
                    const attendPct = evaluation
                      ? getAttendancePercent(
                          evaluation.jumlah_hadir,
                          evaluation.jumlah_jadwal
                        )
                      : null;
                    const rank = rankByNomorId.get(student.nomor_id) ?? null;
                    const totalEval = selectedKuDetails.ranked.length;
                    const isBottomThree =
                      rank !== null && totalEval >= 4 && rank > totalEval - 3;

                    return (
                      <tr
                        key={student.id}
                        className={`transition-colors ${
                          isBottomThree
                            ? 'bg-red-50/35 hover:bg-red-50/60'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                          {rank !== null ? (
                            <span
                              className={
                                rank <= 3
                                  ? 'text-emerald-700'
                                  : isBottomThree
                                  ? 'text-[#C8232C]'
                                  : 'text-slate-600'
                              }
                            >
                              #{rank}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{student.nama}</p>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            #{student.nomor_punggung} · {student.nomor_id}
                            {isBottomThree && (
                              <span className="font-sans font-semibold text-[#C8232C] ml-1.5">
                                · Prioritas Pembinaan
                              </span>
                            )}
                          </p>
                        </td>

                        <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {totalPoints !== null ? `${totalPoints} / 150` : '—'}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          {level && style ? (
                            <span
                              className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${style.bg} ${style.text} ${style.border}`}
                            >
                              {level}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Belum Dinilai</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-xs font-mono tabular-nums whitespace-nowrap">
                          {attendPct !== null && evaluation ? (
                            <span
                              className={
                                attendPct < 75
                                  ? 'font-bold text-red-600'
                                  : 'font-semibold text-slate-700'
                              }
                            >
                              {attendPct}% ({evaluation.jumlah_hadir}/{evaluation.jumlah_jadwal})
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {evaluation?.coach_name || (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate({
                                page: 'report-card',
                                studentNomorId: student.nomor_id,
                                tahunAjaran,
                                quarter,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#C8232C] text-xs font-semibold transition-colors"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            Lihat Raport
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
