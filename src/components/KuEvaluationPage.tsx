import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  GitCompare,
  History,
  TrendingDown,
  TrendingUp,
  Users,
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
  SKILL_CATEGORIES,
} from '../utils/calculations';

interface KuEvaluationPageProps {
  students: Student[];
  evaluations: Evaluation[];
  onNavigate: (intent: NavigationIntent) => void;
}

type EvalTab = 'ku' | 'compare-ku' | 'compare-year';

export const KuEvaluationPage: React.FC<KuEvaluationPageProps> = ({
  students,
  evaluations,
  onNavigate,
}) => {
  const [selectedKu, setSelectedKu] = useState<string>('SIBA U14 PA');
  const [tahunAjaran, setTahunAjaran] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [quarter, setQuarter] = useState<Quarter>(DEFAULT_QUARTER);
  const [activeTab, setActiveTab] = useState<EvalTab>('ku');

  const [compareKu, setCompareKu] = useState<string>('SIBA U12 PA');
  const [compareYear, setCompareYear] = useState<string>('2024-2025');

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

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

        {/* 3 Comparison Mode Tabs */}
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
        </div>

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

      {/* Summary Evaluation Table */}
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
    </div>
  );
};
