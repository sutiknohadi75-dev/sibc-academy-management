import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  LineChart as LineChartIcon,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AGE_GROUPS, QUARTERS, type Quarter } from '../types';
import {
  CATEGORY_DISPLAY_LABELS,
  getQuarterMetricValue,
  type KuSummaryResume,
  type QuarterProgressMetric,
} from '../utils/evaluationAnalytics';

interface QuarterProgressSectionProps {
  kuResumes: KuSummaryResume[];
  tahunAjaran: string;
  activeQuarter: Quarter;
  selectedKu: string;
  onSelectKuDetail: (ku: string) => void;
}

const METRIC_OPTIONS: { id: QuarterProgressMetric; label: string; unit: string; max: number }[] = [
  { id: 'TOTAL', label: 'Total Poin (/150)', unit: 'poin', max: 150 },
  { id: 'PASS', label: CATEGORY_DISPLAY_LABELS.PASS, unit: '/10', max: 10 },
  { id: 'DRIBBLE', label: CATEGORY_DISPLAY_LABELS.DRIBBLE, unit: '/10', max: 10 },
  { id: 'SHOOT', label: CATEGORY_DISPLAY_LABELS.SHOOT, unit: '/10', max: 10 },
  { id: 'ABILITY', label: CATEGORY_DISPLAY_LABELS.ABILITY, unit: '/10', max: 10 },
  { id: 'MENTALITY', label: CATEGORY_DISPLAY_LABELS.MENTALITY, unit: '/10', max: 10 },
];

type GroupPreset = 'ALL' | 'PA' | 'PI' | 'CUSTOM';

interface LineTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number | null;
  color?: string;
  payload?: Record<string, string | number | null>;
}

interface BarTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number | null;
  color?: string;
  payload?: {
    ku: string;
    shortLabel: string;
    delta: number | null;
    deltaLabel: string | null;
  };
}

export const QuarterProgressSection: React.FC<QuarterProgressSectionProps> = ({
  kuResumes,
  tahunAjaran,
  activeQuarter,
  selectedKu,
  onSelectKuDetail,
}) => {
  const [metric, setMetric] = useState<QuarterProgressMetric>('TOTAL');
  const [preset, setPreset] = useState<GroupPreset>('ALL');
  const [visibleKus, setVisibleKus] = useState<string[]>(() => [...AGE_GROUPS]);

  const metricMeta = useMemo(
    () => METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0],
    [metric]
  );

  const handleSelectPreset = (next: 'ALL' | 'PA' | 'PI') => {
    setPreset(next);
    if (next === 'ALL') {
      setVisibleKus([...AGE_GROUPS]);
    } else if (next === 'PA') {
      setVisibleKus(AGE_GROUPS.filter((ku) => ku.includes('PA')));
    } else {
      setVisibleKus(AGE_GROUPS.filter((ku) => ku.includes('PI')));
    }
  };

  const handleToggleKu = (ku: string) => {
    setPreset('CUSTOM');
    setVisibleKus((prev) => {
      if (prev.includes(ku)) {
        if (prev.length === 1) return prev; // Keep at least 1 KU visible
        return prev.filter((item) => item !== ku);
      }
      return [...prev, ku];
    });
  };

  const filteredResumes = useMemo(
    () => kuResumes.filter((item) => visibleKus.includes(item.ku)),
    [kuResumes, visibleKus]
  );

  // Line Chart data: X-axis = Q1, Q2, Q3, Q4; series = each visible KU
  const lineChartData = useMemo(() => {
    return QUARTERS.map((q) => {
      const row: Record<string, string | number | null> = { quarter: q };
      filteredResumes.forEach((kuItem) => {
        const snap = kuItem.quarterSnapshots[q];
        row[kuItem.ku] = getQuarterMetricValue(snap, metric);
        row[`${kuItem.ku}__count`] = snap.evaluatedCount;
      });
      return row;
    });
  }, [filteredResumes, metric]);

  // Grouped Bar Chart data: X-axis = KU; 4 bars = Q1, Q2, Q3, Q4
  const groupedBarData = useMemo(() => {
    return filteredResumes.map((kuItem) => {
      const qVals = QUARTERS.map((q) =>
        getQuarterMetricValue(kuItem.quarterSnapshots[q], metric)
      );
      const validIndices = qVals
        .map((v, idx) => (v !== null ? idx : -1))
        .filter((idx) => idx >= 0);

      let delta: number | null = null;
      let deltaLabel: string | null = null;
      if (validIndices.length >= 2) {
        const firstIdx = validIndices[0];
        const lastIdx = validIndices[validIndices.length - 1];
        const firstVal = qVals[firstIdx]!;
        const lastVal = qVals[lastIdx]!;
        delta = Number((lastVal - firstVal).toFixed(metric === 'TOTAL' ? 1 : 2));
        deltaLabel = `${QUARTERS[firstIdx]}→${QUARTERS[lastIdx]}`;
      }

      return {
        ku: kuItem.ku,
        shortLabel: kuItem.shortLabel,
        Q1: qVals[0],
        Q2: qVals[1],
        Q3: qVals[2],
        Q4: qVals[3],
        delta,
        deltaLabel,
      };
    });
  }, [filteredResumes, metric]);

  const hasAnyQuarterData = useMemo(
    () =>
      filteredResumes.some((kuItem) =>
        QUARTERS.some((q) => kuItem.quarterSnapshots[q].evaluatedCount > 0)
      ),
    [filteredResumes]
  );

  const highlightSummary = useMemo(() => {
    const withTrend = groupedBarData.filter((d) => d.delta !== null);
    const bestGrowth =
      withTrend.length > 0
        ? [...withTrend].sort((a, b) => (b.delta ?? -999) - (a.delta ?? -999))[0]
        : null;

    const withActive = filteredResumes.filter(
      (k) => getQuarterMetricValue(k.quarterSnapshots[activeQuarter], metric) !== null
    );
    const topKu =
      withActive.length > 0
        ? [...withActive].sort(
            (a, b) =>
              (getQuarterMetricValue(b.quarterSnapshots[activeQuarter], metric) ?? 0) -
              (getQuarterMetricValue(a.quarterSnapshots[activeQuarter], metric) ?? 0)
          )[0]
        : null;

    const needFocusKu =
      withActive.length > 1
        ? [...withActive].sort(
            (a, b) =>
              (getQuarterMetricValue(a.quarterSnapshots[activeQuarter], metric) ?? 999) -
              (getQuarterMetricValue(b.quarterSnapshots[activeQuarter], metric) ?? 999)
          )[0]
        : null;

    return { bestGrowth, topKu, needFocusKu };
  }, [groupedBarData, filteredResumes, activeQuarter, metric]);

  const formatMetricVal = (val: number | null) => {
    if (val === null) return '—';
    return metric === 'TOTAL' ? val.toFixed(1) : val.toFixed(2);
  };

  return (
    <div className="space-y-5">
      {/* Control Bar: Metric Switcher + KU Group Filter */}
      <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Perbandingan Progres per Kelompok Usia — Q1 s/d Q4 (TA {tahunAjaran})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau tren kenaikan dan penurunan rata-rata nilai raport setiap KU antar quarter dalam satu tahun ajaran
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => handleSelectPreset('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                preset === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua KU ({AGE_GROUPS.length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset('PA')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                preset === 'PA'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Putra (PA)
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset('PI')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                preset === 'PI'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Putri (PI)
            </button>
          </div>
        </div>

        {/* Metric Selector */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-500 mr-1">Parameter Grafik:</span>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
            {METRIC_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetric(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  metric === opt.id
                    ? 'bg-[#142157] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Individual KU Filter Toggles */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-500 mr-1">Pilih KU:</span>
          {kuResumes.map((kuItem) => {
            const active = visibleKus.includes(kuItem.ku);
            return (
              <button
                key={kuItem.ku}
                type="button"
                onClick={() => handleToggleKu(kuItem.ku)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                    : 'bg-slate-50 border-slate-200/70 text-slate-400 hover:text-slate-600'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0 transition-opacity"
                  style={{
                    backgroundColor: kuItem.color,
                    opacity: active ? 1 : 0.25,
                  }}
                />
                {kuItem.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Highlight Strip */}
        {hasAnyQuarterData && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Tertinggi di {activeQuarter} ({metricMeta.label})
              </p>
              {highlightSummary.topKu ? (
                <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                  {highlightSummary.topKu.ku}{' '}
                  <span className="font-mono text-[#142157]">
                    ·{' '}
                    {formatMetricVal(
                      getQuarterMetricValue(
                        highlightSummary.topKu.quarterSnapshots[activeQuarter],
                        metric
                      )
                    )}{' '}
                    {metricMeta.unit}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-0.5">Belum ada data di {activeQuarter}</p>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Progres Kenaikan Tertinggi (TA {tahunAjaran})
              </p>
              {highlightSummary.bestGrowth && highlightSummary.bestGrowth.delta !== null ? (
                <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                  {highlightSummary.bestGrowth.ku}{' '}
                  <span
                    className={`font-mono ${
                      highlightSummary.bestGrowth.delta >= 0
                        ? 'text-emerald-700'
                        : 'text-red-600'
                    }`}
                  >
                    · {highlightSummary.bestGrowth.delta >= 0 ? '+' : ''}
                    {highlightSummary.bestGrowth.delta} {metricMeta.unit} (
                    {highlightSummary.bestGrowth.deltaLabel})
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-0.5">
                  Perlu minimal 2 quarter terisi untuk menghitung tren
                </p>
              )}
            </div>

            <div>
              <p className="text-[11px] font-semibold text-slate-500">
                Prioritas Pendampingan di {activeQuarter}
              </p>
              {highlightSummary.needFocusKu ? (
                <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                  {highlightSummary.needFocusKu.ku}{' '}
                  <span className="font-mono text-[#C8232C]">
                    ·{' '}
                    {formatMetricVal(
                      getQuarterMetricValue(
                        highlightSummary.needFocusKu.quarterSnapshots[activeQuarter],
                        metric
                      )
                    )}{' '}
                    {metricMeta.unit}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-400 mt-0.5">—</p>
              )}
            </div>
          </div>
        )}
      </section>

      {!hasAnyQuarterData ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200/80 shadow-sm text-center space-y-2">
          <LineChartIcon className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            Belum Ada Data Raport di TA {tahunAjaran}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Silakan isi evaluasi raport siswa pada menu Input Raport atau ganti Tahun Ajaran untuk melihat grafik progres antar quarter.
          </p>
        </div>
      ) : (
        <>
          {/* Two Complementary Visual Charts */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Chart 1: Multi-KU Quarterly Trajectory Line Chart */}
            <div className="xl:col-span-6 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <LineChartIcon className="w-4 h-4 text-[#C8232C]" />
                    <h3 className="text-base font-bold text-slate-900">
                      Tren Progres Antar KU (Q1 → Q4)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {metricMeta.label} · TA {tahunAjaran} · Quarter kosong tidak ditarik ke nol
                  </p>
                </div>
              </div>

              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={lineChartData}
                    margin={{ top: 12, right: 18, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E2E8F0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="quarter"
                      tick={{ fontSize: 12, fill: '#334155', fontWeight: 700 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, metricMeta.max]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const items = (payload as readonly LineTooltipPayloadItem[])
                          .filter((p) => p.value !== null && p.value !== undefined)
                          .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0));
                        if (items.length === 0) return null;
                        return (
                          <div className="bg-slate-900 text-white rounded-xl shadow-lg border border-slate-700/80 p-3 min-w-[210px] text-xs">
                            <p className="font-bold text-slate-100 pb-1.5 mb-1.5 border-b border-slate-700/80">
                              Periode {label} · TA {tahunAjaran}
                            </p>
                            <div className="space-y-1">
                              {items.map((item) => {
                                const kuKey = String(item.dataKey ?? '');
                                const cnt = item.payload?.[`${kuKey}__count`];
                                return (
                                  <div
                                    key={kuKey}
                                    className="flex items-center justify-between gap-3"
                                  >
                                    <span className="flex items-center gap-1.5 text-slate-200 truncate">
                                      <span
                                        className="w-2 h-2 rounded-xs shrink-0"
                                        style={{ backgroundColor: item.color }}
                                      />
                                      {item.name}
                                    </span>
                                    <span className="font-mono font-bold tabular-nums text-white whitespace-nowrap">
                                      {formatMetricVal(Number(item.value))}
                                      <span className="text-[10px] text-slate-400 font-normal ml-1">
                                        ({cnt ?? 0} siswa)
                                      </span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                      iconType="plainline"
                    />
                    {filteredResumes.map((kuItem) => (
                      <Line
                        key={kuItem.ku}
                        type="monotone"
                        dataKey={kuItem.ku}
                        name={kuItem.shortLabel}
                        stroke={kuItem.color}
                        strokeWidth={kuItem.ku === selectedKu ? 3.2 : 2.1}
                        dot={{
                          r: kuItem.ku === selectedKu ? 5 : 3.5,
                          fill: kuItem.color,
                          stroke: '#FFFFFF',
                          strokeWidth: 1.5,
                        }}
                        activeDot={{
                          r: 6,
                          fill: kuItem.color,
                          stroke: '#FFFFFF',
                          strokeWidth: 2,
                        }}
                        connectNulls={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Grouped Quarter Bar Chart per KU */}
            <div className="xl:col-span-6 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#142157]" />
                    <h3 className="text-base font-bold text-slate-900">
                      Perbandingan Q1–Q4 per Kelompok Usia
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Perbandingan langsung antar quarter pada masing-masing kelompok usia ({metricMeta.label})
                  </p>
                </div>
              </div>

              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={groupedBarData}
                    margin={{ top: 12, right: 12, left: 0, bottom: 20 }}
                    barGap={2}
                  >
                    <defs>
                      <linearGradient id="sgbaGradQ1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#94A3B8" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#64748B" stopOpacity={0.85} />
                      </linearGradient>
                      <linearGradient id="sgbaGradQ2" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#0284C7" stopOpacity={0.88} />
                      </linearGradient>
                      <linearGradient id="sgbaGradQ3" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#283B89" stopOpacity={0.96} />
                        <stop offset="100%" stopColor="#142157" stopOpacity={0.9} />
                      </linearGradient>
                      <linearGradient id="sgbaGradQ4" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#E11D48" stopOpacity={0.96} />
                        <stop offset="100%" stopColor="#C8232C" stopOpacity={0.9} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E2E8F0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }}
                      angle={-20}
                      textAnchor="end"
                      interval={0}
                      height={44}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, metricMeta.max]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip
                      cursor={{ fill: '#F1F5F9', opacity: 0.7 }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const items = payload as readonly BarTooltipPayloadItem[];
                        const row = items[0]?.payload;
                        if (!row) return null;
                        return (
                          <div className="bg-slate-900 text-white rounded-xl shadow-lg border border-slate-700/80 p-3 min-w-[200px] text-xs">
                            <p className="font-bold text-slate-100 pb-1.5 mb-1.5 border-b border-slate-700/80">
                              {row.ku}
                            </p>
                            <div className="space-y-1">
                              {items.map((item) => (
                                <div
                                  key={String(item.dataKey)}
                                  className="flex items-center justify-between gap-4"
                                >
                                  <span className="text-slate-300">{item.name}</span>
                                  <span className="font-mono font-bold tabular-nums">
                                    {item.value !== null && item.value !== undefined
                                      ? `${formatMetricVal(Number(item.value))} ${metricMeta.unit}`
                                      : 'Belum ada'}
                                  </span>
                                </div>
                              ))}
                            </div>
                            {row.delta !== null && row.deltaLabel && (
                              <div className="mt-2 pt-1.5 border-t border-slate-700/80 flex items-center justify-between">
                                <span className="text-slate-400">Progres {row.deltaLabel}</span>
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    row.delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {row.delta >= 0 ? `+${row.delta}` : row.delta} {metricMeta.unit}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                    <Bar
                      dataKey="Q1"
                      name="Q1"
                      fill="url(#sgbaGradQ1)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={16}
                    />
                    <Bar
                      dataKey="Q2"
                      name="Q2"
                      fill="url(#sgbaGradQ2)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={16}
                    />
                    <Bar
                      dataKey="Q3"
                      name="Q3"
                      fill="url(#sgbaGradQ3)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={16}
                    />
                    <Bar
                      dataKey="Q4"
                      name="Q4"
                      fill="url(#sgbaGradQ4)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={16}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Matrix & Resume Progres Quarter per KU */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Matriks Progres &amp; Resume per Kelompok Usia (TA {tahunAjaran})
                </h3>
                <p className="text-xs text-slate-500">
                  Menampilkan rata-rata {metricMeta.label} tiap quarter, tren perubahan, serta fokus pembinaan setiap KU
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {filteredResumes.length} Kelompok Usia
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold tracking-wider text-slate-500">
                    <th className="py-3 px-4">KELOMPOK USIA</th>
                    {QUARTERS.map((q) => (
                      <th
                        key={q}
                        className={`py-3 px-3 text-right ${
                          q === activeQuarter ? 'text-[#C8232C]' : ''
                        }`}
                      >
                        {q}
                      </th>
                    ))}
                    <th className="py-3 px-4 text-right">PROGRES</th>
                    <th className="py-3 px-4">RESUME PERKEMBANGAN ({activeQuarter})</th>
                    <th className="py-3 px-4 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredResumes.map((kuItem) => {
                    const rowBar = groupedBarData.find((b) => b.ku === kuItem.ku);
                    const delta = rowBar?.delta ?? null;
                    const deltaLabel = rowBar?.deltaLabel ?? null;
                    return (
                      <tr
                        key={kuItem.ku}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          kuItem.ku === selectedKu ? 'bg-red-50/30' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: kuItem.color }}
                            />
                            <div>
                              <p className="font-bold text-slate-900">{kuItem.ku}</p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {kuItem.evaluatedCount}/{kuItem.rosterCount} siswa dinilai ({activeQuarter})
                              </p>
                            </div>
                          </div>
                        </td>

                        {QUARTERS.map((q) => {
                          const val = getQuarterMetricValue(kuItem.quarterSnapshots[q], metric);
                          const cnt = kuItem.quarterSnapshots[q].evaluatedCount;
                          return (
                            <td
                              key={q}
                              className={`py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                                q === activeQuarter
                                  ? 'font-bold text-slate-900 bg-slate-50/70'
                                  : 'text-slate-700'
                              }`}
                            >
                              {val !== null ? (
                                <div>
                                  <span>{formatMetricVal(val)}</span>
                                  <span className="block text-[10px] text-slate-400 font-sans">
                                    {cnt} siswa
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                          );
                        })}

                        <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                          {delta !== null && deltaLabel ? (
                            <div className="inline-flex flex-col items-end">
                              <span
                                className={`inline-flex items-center gap-1 font-mono font-bold ${
                                  delta > 0
                                    ? 'text-emerald-700'
                                    : delta < 0
                                    ? 'text-red-600'
                                    : 'text-slate-600'
                                }`}
                              >
                                {delta > 0 ? (
                                  <TrendingUp className="w-3.5 h-3.5" />
                                ) : delta < 0 ? (
                                  <TrendingDown className="w-3.5 h-3.5" />
                                ) : null}
                                {delta > 0 ? `+${delta}` : delta}
                              </span>
                              <span className="text-[10px] text-slate-400">{deltaLabel}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 max-w-md">
                          <p className="text-slate-700 leading-relaxed">{kuItem.autoResume}</p>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectKuDetail(kuItem.ku)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-[#142157] hover:text-white text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            Detail KU
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
