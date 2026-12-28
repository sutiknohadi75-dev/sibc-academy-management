import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileSpreadsheet,
  GitCompare,
  History,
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
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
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

interface KuEvaluationPageProps {
  students: Student[];
  evaluations: Evaluation[];
  onNavigate: (intent: NavigationIntent) => void;
  onNotify?: (text: string, type: 'success' | 'error') => void;
}

type EvalTab = 'ku' | 'compare-students' | 'compare-ku' | 'compare-year';

const MAX_COMPARE_STUDENTS = 5;

const STUDENT_COMPARE_COLORS = [
  '#EA580C', // SIBC Orange
  '#0F172A', // SIBC Navy
  '#0284C7', // Sky Blue
  '#16A34A', // Emerald
  '#9333EA', // Purple
] as const;

const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
  PASS: 'Passing',
  DRIBBLE: 'Dribbling',
  SHOOT: 'Shooting',
  ABILITY: 'Physical/Ability',
  MENTALITY: 'Mentality',
};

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

  // Tab 1: Radar data for selected KU
  const singleRadarData = useMemo(
    () =>
      SKILL_CATEGORIES.map((cat) => ({
        category: cat.label,
        skor: primaryMetrics.categoryAvgs[cat.id],
      })),
    [primaryMetrics]
  );

  // Tab 1: Student total points bar chart sorted descending
  const studentBarData = useMemo(() => {
    return [...primaryMetrics.evaluated]
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .map((item) => {
        const shortName = item.student.nama.split(' ').slice(0, 2).join(' ');
        const avg = getAverageScore(item.evaluation);
        const lvl = getAverageLevel(avg);
        return {
          name: shortName,
          fullName: item.student.nama,
          poin: item.totalPoints,
          color: getLevelStyle(lvl).hex,
        };
      });
  }, [primaryMetrics]);

  // Tab 2: Overlay Radar & Grouped Bar comparing two KUs
  const compareKuChartData = useMemo(
    () =>
      SKILL_CATEGORIES.map((cat) => ({
        category: cat.label,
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
          category: cat.label,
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
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#EA580C]"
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
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#EA580C]"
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

        {/* 4 Comparison Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setActiveTab('ku')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'ku'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Evaluasi Siswa (KU Terpilih)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare-students')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'compare-students'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Bandingkan Antar Siswa
              {selectedStudentIds.length > 0 && (
                <span className="ml-0.5 font-mono text-[10px] font-bold text-[#EA580C]">
                  ({selectedStudentIds.length}/{MAX_COMPARE_STUDENTS})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare-ku')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'compare-year'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Bandingkan Tahun Sebelumnya
            </button>
          </div>

          {activeTab === 'compare-students' ? (
            <p className="text-xs text-slate-500 tabular-nums">
              Dipilih:{' '}
              <strong className="text-[#EA580C] font-mono">
                {comparedStudents.length}/{MAX_COMPARE_STUDENTS} Siswa
              </strong>{' '}
              · Periode TA {tahunAjaran} ({quarter})
            </p>
          ) : (
            <p className="text-xs text-slate-500 tabular-nums">
              Dinilai:{' '}
              <strong className="text-slate-900">
                {primaryMetrics.evaluated.length}/{primaryMetrics.roster.length}
              </strong>{' '}
              · Rata-rata Poin:{' '}
              <strong className="text-[#EA580C] font-mono">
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
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={studentKuFilter}
                  onChange={(e) => setStudentKuFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#EA580C]"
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
                        isSelected
                          ? 'bg-orange-50/70'
                          : 'hover:bg-slate-50'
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

        {/* Secondary Comparison Selector for Tab 2 & Tab 3 */}
        {activeTab === 'compare-ku' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <label className="text-xs font-semibold text-slate-600">
              KU Pembanding:
            </label>
            <select
              value={compareKu}
              onChange={(e) => setCompareKu(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#EA580C] focus:bg-white"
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
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#EA580C] focus:bg-white"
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

      {/* Charts Area */}
      {activeTab === 'ku' && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Radar Chart: 5 Skill Categories */}
          <div className="xl:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Profil 5 Kategori Skill — {selectedKu}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Rata-rata skala 0–10 ({tahunAjaran} · {quarter})
              </p>
            </div>
            {primaryMetrics.evaluated.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-xs text-slate-400">
                Belum ada data evaluasi pada periode ini.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={singleRadarData} outerRadius="72%">
                    <PolarGrid stroke="#CBD5E1" />
                    <PolarAngleAxis
                      dataKey="category"
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 10]}
                      tickCount={6}
                      tick={{ fontSize: 10, fill: '#64748B' }}
                    />
                    <Radar
                      name={selectedKu}
                      dataKey="skor"
                      stroke="#EA580C"
                      fill="#EA580C"
                      fillOpacity={0.32}
                      strokeWidth={2.2}
                    />
                    <Tooltip
                      formatter={(val) => [`${val} / 10`, 'Rata-rata']}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Bar Chart: Student Total Points (0-150) Descending */}
          <div className="xl:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
            <div className="mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Peringkat Total Poin Siswa (0–150)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Diurutkan dari skor tertinggi ke terendah dalam {selectedKu}
              </p>
            </div>
            {studentBarData.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-xs text-slate-400">
                Belum ada siswa yang dinilai pada {selectedKu} ({tahunAjaran} · {quarter}).
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={studentBarData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      angle={-25}
                      textAnchor="end"
                      interval={0}
                      height={50}
                      tick={{ fontSize: 10, fill: '#475569' }}
                    />
                    <YAxis
                      domain={[0, 150]}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [`${value} / 150 Poin`, 'Total Skor']}
                      labelFormatter={(_label, payload) =>
                        payload?.[0]?.payload?.fullName || ''
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="poin" radius={[6, 6, 0, 0]} maxBarSize={34}>
                      {studentBarData.map((entry) => (
                        <Cell key={entry.fullName} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      )}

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
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                  />
                  <PolarRadiusAxis domain={[0, 10]} tickCount={6} tick={{ fontSize: 10 }} />
                  <Radar
                    name={selectedKu}
                    dataKey="primary"
                    stroke="#EA580C"
                    fill="#EA580C"
                    fillOpacity={0.3}
                    strokeWidth={2.2}
                  />
                  <Radar
                    name={compareKu}
                    dataKey="secondary"
                    stroke="#0F172A"
                    fill="#0F172A"
                    fillOpacity={0.18}
                    strokeWidth={2.2}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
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
                <BarChart data={compareKuChartData} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    tick={{ fontSize: 11, fill: '#475569' }}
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="primary"
                    name={selectedKu}
                    fill="#EA580C"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="secondary"
                    name={compareKu}
                    fill="#0F172A"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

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
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                  />
                  <PolarRadiusAxis domain={[0, 10]} tickCount={6} tick={{ fontSize: 10 }} />
                  <Radar
                    name={`TA ${tahunAjaran}`}
                    dataKey="current"
                    stroke="#EA580C"
                    fill="#EA580C"
                    fillOpacity={0.32}
                    strokeWidth={2.2}
                  />
                  <Radar
                    name={`TA ${compareYear}`}
                    dataKey="previous"
                    stroke="#0F172A"
                    fill="#0F172A"
                    fillOpacity={0.16}
                    strokeWidth={2.2}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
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
                <BarChart data={compareYearChartData} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    tick={{ fontSize: 11, fill: '#475569' }}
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="current"
                    name={`TA ${tahunAjaran}`}
                    fill="#EA580C"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="previous"
                    name={`TA ${compareYear}`}
                    fill="#0F172A"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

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
                        <PolarGrid stroke="#CBD5E1" />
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
                            strokeWidth={2.2}
                          />
                        ))}
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Tooltip
                          formatter={(val) => [`${val} / 10`]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #E2E8F0',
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
                      Passing, Dribbling, Shooting, Physical/Ability & Mentality ({quarter})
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
                          tick={{ fontSize: 10, fill: '#475569' }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 10]}
                          tick={{ fontSize: 11, fill: '#475569' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [`${val} / 10`]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #E2E8F0',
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
                      Perbandingan berdampingan Total Poin, Level, Kehadiran & Skor 5 Kategori · TA {tahunAjaran} ({quarter})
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
                      <tr className="bg-orange-50/30">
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
                                    isTop ? 'text-[#EA580C]' : 'text-slate-900'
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#EA580C] text-xs font-semibold transition-colors"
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
      {activeTab !== 'compare-students' && (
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
                  <td colSpan={6} className="py-10 text-center text-slate-500">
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

                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{student.nama}</p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          #{student.nomor_punggung} · {student.nomor_id}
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#EA580C] text-xs font-semibold transition-colors"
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
