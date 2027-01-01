import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckSquare,
  Download,
  FileDown,
  FileSpreadsheet,
  ListChecks,
  Loader2,
  Medal,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  Evaluation,
  NavigationIntent,
  Quarter,
  SkillParamKey,
  Student,
  StudentPhotoMap,
} from '../types';
import {
  ACADEMIC_YEARS,
  AGE_GROUPS,
  ALL_SKILL_PARAM_KEYS,
  PLAYER_POSITIONS,
  QUARTERS,
} from '../types';
import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  getAttendancePercent,
  getAverageLevel,
  getAverageScore,
  getStudentInitials,
  getTotalPoints,
  makeEvaluationKey,
  SKILL_CATEGORIES,
} from '../utils/calculations';
import {
  downloadRosterExcel,
  downloadRosterPdf,
  printRosterSheet,
  type RosterCategoryId,
  type RosterColumnView,
  type RosterExportConfig,
} from '../utils/rosterExport';

interface RosterPageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  evaluations: Evaluation[];
  visibleReportParams?: SkillParamKey[];
  onNavigate: (intent: NavigationIntent) => void;
  onNotify?: (text: string, type: 'success' | 'error') => void;
}

type RosterSortBasis = 'selected_params' | 'total_points' | 'kehadiran';

const PRESET_COUNTS = [5, 10, 12, 15] as const;

export const RosterPage: React.FC<RosterPageProps> = ({
  students,
  studentPhotos,
  evaluations,
  visibleReportParams,
  onNavigate,
  onNotify,
}) => {
  const [selectedKu, setSelectedKu] = useState<string>(AGE_GROUPS[4]); // SIBA U12 PA default
  const [tahunAjaran, setTahunAjaran] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [quarter, setQuarter] = useState<Quarter>(DEFAULT_QUARTER);
  const [positionFilter, setPositionFilter] = useState<string>('ALL');
  const [kelasFilter, setKelasFilter] = useState<string>('ALL');
  const [limitCount, setLimitCount] = useState<number>(12);
  const [showAll, setShowAll] = useState<boolean>(false);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.kelas?.trim()) set.add(s.kelas.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students]);

  // Selectable Report Card parameter choices (multi-select)
  const [selectedParams, setSelectedParams] = useState<SkillParamKey[]>(() =>
    visibleReportParams && visibleReportParams.length > 0
      ? [...visibleReportParams]
      : [...ALL_SKILL_PARAM_KEYS]
  );
  const [sortBasis, setSortBasis] = useState<RosterSortBasis>('selected_params');
  const [columnView, setColumnView] = useState<RosterColumnView>('categories');
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  const evalMap = useMemo(() => {
    const map = new Map<string, Evaluation>();
    evaluations.forEach((ev) => {
      map.set(ev.unique_key, ev);
    });
    return map;
  }, [evaluations]);

  const effectiveParams = useMemo<SkillParamKey[]>(
    () => (selectedParams.length > 0 ? selectedParams : ALL_SKILL_PARAM_KEYS),
    [selectedParams]
  );

  const selectedParamSet = useMemo(() => new Set(selectedParams), [selectedParams]);
  const effectiveParamSet = useMemo(() => new Set(effectiveParams), [effectiveParams]);

  const activeCategories = useMemo(
    () =>
      SKILL_CATEGORIES.map((cat) => ({
        ...cat,
        activeParams: cat.params.filter((p) => effectiveParamSet.has(p.key)),
      })).filter((cat) => cat.activeParams.length > 0),
    [effectiveParamSet]
  );

  const activeDetailParams = useMemo(() => {
    const list: { key: SkillParamKey; shortLabel: string; label: string; category: string }[] = [];
    SKILL_CATEGORIES.forEach((cat) => {
      cat.params.forEach((p) => {
        if (effectiveParamSet.has(p.key)) {
          list.push({
            key: p.key,
            shortLabel: p.shortLabel,
            label: p.label,
            category: cat.label,
          });
        }
      });
    });
    return list;
  }, [effectiveParamSet]);

  const paramMeta = useMemo(() => {
    if (sortBasis === 'kehadiran') {
      return { label: 'Persentase Kehadiran', maxLabel: '%', unit: '%' };
    }
    if (sortBasis === 'total_points' || selectedParams.length === 0) {
      return { label: 'Total Poin Raport', maxLabel: '/ 150', unit: 'poin' };
    }
    if (selectedParams.length === 1) {
      const onlyKey = selectedParams[0];
      for (const cat of SKILL_CATEGORIES) {
        const found = cat.params.find((p) => p.key === onlyKey);
        if (found) {
          return {
            label: `${found.label} (${cat.label})`,
            maxLabel: '/ 10',
            unit: 'poin',
          };
        }
      }
    }
    if (selectedParams.length === ALL_SKILL_PARAM_KEYS.length) {
      return { label: 'Total Poin Raport', maxLabel: '/ 150', unit: 'poin' };
    }
    return {
      label: `Skor ${selectedParams.length} Parameter Pilihan`,
      maxLabel: `/ ${selectedParams.length * 10}`,
      unit: 'poin',
    };
  }, [sortBasis, selectedParams]);

  const rankedRoster = useMemo(() => {
    const kuStudents = students.filter((s) => {
      if (s.status_aktif !== 'Aktif' || s.kelompok !== selectedKu) return false;
      if (positionFilter !== 'ALL' && s.posisi !== positionFilter) return false;
      if (kelasFilter !== 'ALL' && (s.kelas || '') !== kelasFilter) return false;
      return true;
    });

    const rows = kuStudents.map((stu) => {
      const ev = evalMap.get(makeEvaluationKey(stu.nomor_id, tahunAjaran, quarter));
      const totalPoints = ev ? getTotalPoints(ev) : 0;
      const avgScore = ev ? getAverageScore(ev) : 0;
      const level = ev ? getAverageLevel(avgScore) : 'Belum Dinilai';
      const attendance = ev
        ? getAttendancePercent(ev.jumlah_hadir, ev.jumlah_jadwal)
        : 0;

      const selectedSum = ev
        ? effectiveParams.reduce((acc, key) => acc + (Number(ev[key]) || 0), 0)
        : 0;
      const selectedAvgScore =
        ev && effectiveParams.length > 0
          ? Number((selectedSum / effectiveParams.length).toFixed(2))
          : 0;

      let metricScore = 0;
      if (ev) {
        if (sortBasis === 'kehadiran') {
          metricScore = attendance;
        } else if (sortBasis === 'total_points' || selectedParams.length === 0) {
          metricScore = totalPoints;
        } else {
          metricScore = selectedSum;
        }
      }

      return {
        student: stu,
        evaluation: ev,
        metricScore,
        selectedAvgScore,
        totalPoints,
        level,
        attendance,
      };
    });

    rows.sort((a, b) => {
      if (b.metricScore !== a.metricScore) return b.metricScore - a.metricScore;
      if (b.selectedAvgScore !== a.selectedAvgScore) {
        return b.selectedAvgScore - a.selectedAvgScore;
      }
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.attendance !== a.attendance) return b.attendance - a.attendance;
      return a.student.nama.localeCompare(b.student.nama);
    });

    return rows;
  }, [
    students,
    selectedKu,
    positionFilter,
    kelasFilter,
    evalMap,
    tahunAjaran,
    quarter,
    sortBasis,
    selectedParams.length,
    effectiveParams,
  ]);

  const displayedRoster = useMemo(() => {
    if (showAll) return rankedRoster;
    const safeLimit = Math.max(1, Math.min(rankedRoster.length || 1, limitCount));
    return rankedRoster.slice(0, safeLimit);
  }, [rankedRoster, showAll, limitCount]);

  const topThree = displayedRoster.slice(0, 3);

  const handleToggleParam = (key: SkillParamKey) => {
    setSortBasis('selected_params');
    setSelectedParams((prev) => {
      const next = prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key];
      if (next.length > 0 && next.length <= 6) {
        setColumnView('detailed');
      }
      return next;
    });
  };

  const handleToggleCategory = (catId: RosterCategoryId) => {
    const cat = SKILL_CATEGORIES.find((c) => c.id === catId);
    if (!cat) return;
    const catKeys = cat.params.map((p) => p.key);
    setSortBasis('selected_params');
    setSelectedParams((prev) => {
      const allSelected = catKeys.every((k) => prev.includes(k));
      const next = allSelected
        ? prev.filter((k) => !catKeys.includes(k))
        : Array.from(new Set([...prev, ...catKeys]));
      if (next.length > 0 && next.length <= 6) {
        setColumnView('detailed');
      }
      return next;
    });
  };

  const handleSelectOnlyCategory = (catId: RosterCategoryId) => {
    const cat = SKILL_CATEGORIES.find((c) => c.id === catId);
    if (!cat) return;
    setSelectedParams(cat.params.map((p) => p.key));
    setSortBasis('selected_params');
    setColumnView('detailed');
  };

  const handleSelectAllParams = () => {
    setSelectedParams([...ALL_SKILL_PARAM_KEYS]);
    setSortBasis('selected_params');
    setColumnView('categories');
  };

  const handleClearParams = () => {
    setSelectedParams([]);
    setSortBasis('selected_params');
  };

  const handleSyncReportParams = () => {
    if (!visibleReportParams || visibleReportParams.length === 0) return;
    setSelectedParams([...visibleReportParams]);
    setSortBasis('selected_params');
    setColumnView(visibleReportParams.length <= 6 ? 'detailed' : 'categories');
    onNotify?.(
      `Pilihan parameter disinkronkan dengan Raport (${visibleReportParams.length}/15 parameter).`,
      'success'
    );
  };

  const buildExportConfig = (): RosterExportConfig => ({
    kelompok: selectedKu,
    tahunAjaran,
    quarter,
    positionFilter,
    sortLabel: paramMeta.label,
    sortMaxLabel: paramMeta.maxLabel,
    selectedParams: effectiveParams,
    columnView,
    rows: displayedRoster.map((item, idx) => ({
      rank: idx + 1,
      student: item.student,
      evaluation: item.evaluation,
      metricScore: item.metricScore,
      selectedAvgScore: item.selectedAvgScore,
      totalPoints: item.totalPoints,
      attendance: item.attendance,
      level: item.level,
    })),
  });

  const handleDownloadPdf = async () => {
    if (displayedRoster.length === 0) {
      onNotify?.('Tidak ada data siswa pada roaster untuk diunduh.', 'error');
      return;
    }
    setDownloadingPdf(true);
    try {
      const filename = await downloadRosterPdf(buildExportConfig());
      onNotify?.(`Berhasil mengunduh PDF Roaster: ${filename}`, 'success');
    } catch {
      onNotify?.('Gagal membuat file PDF Roaster. Silakan coba Unduh Excel.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = () => {
    if (displayedRoster.length === 0) {
      onNotify?.('Tidak ada data siswa pada roaster untuk diekspor.', 'error');
      return;
    }
    try {
      const filename = downloadRosterExcel(buildExportConfig());
      onNotify?.(`Berhasil mengunduh Excel Roaster: ${filename}`, 'success');
    } catch {
      onNotify?.('Gagal mengekspor Excel Roaster.', 'error');
    }
  };

  const handlePrintRoster = () => {
    if (displayedRoster.length === 0) {
      onNotify?.('Tidak ada data siswa pada roaster untuk dicetak.', 'error');
      return;
    }
    const result = printRosterSheet(buildExportConfig());
    if (result.usedFallbackDownload) {
      onNotify?.(
        'Dialog cetak dibatasi oleh preview. File HTML siap cetak telah diunduh otomatis — gunakan juga tombol Unduh PDF.',
        'success'
      );
    } else {
      onNotify?.(
        'Dialog cetak Roaster SGBA dibuka. Jika tidak muncul di preview, klik tombol Unduh PDF.',
        'success'
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Main Filter, Export & Selectable Report Parameter Navigation Card */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#142157] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#C8232C]" />
              Penyusunan Roaster Siswa per KU
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih parameter raport yang ingin dinilai untuk menyusun peringkat tertinggi siswa
              secara otomatis, lalu unduh PDF / Excel atau cetak langsung.
            </p>
          </div>

          {/* Download PDF, Export Excel & Print Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingPdf || displayedRoster.length === 0}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              {downloadingPdf
                ? 'Menyiapkan PDF...'
                : `Unduh PDF Roaster (${displayedRoster.length})`}
            </button>
            <button
              type="button"
              disabled={displayedRoster.length === 0}
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Excel
            </button>
            <button
              type="button"
              disabled={displayedRoster.length === 0}
              onClick={handlePrintRoster}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#142157] hover:bg-[#1E327D] disabled:opacity-50 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
          </div>
        </div>

        {/* Core Filters: KU, Kelas, Tahun Ajaran, Quarter, Posisi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Kelompok Umur (KU)
            </label>
            <select
              value={selectedKu}
              onChange={(e) => setSelectedKu(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {AGE_GROUPS.map((ku) => (
                <option key={ku} value={ku}>
                  {ku}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Filter Kelas
            </label>
            <select
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              <option value="ALL">Semua Kelas</option>
              {availableClasses.map((kls) => (
                <option key={kls} value={kls}>
                  {kls}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Tahun Ajaran
            </label>
            <select
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {ACADEMIC_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Quarter Raport
            </label>
            <select
              value={quarter}
              onChange={(e) => setQuarter(e.target.value as Quarter)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              {QUARTERS.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Filter Posisi Pemain
            </label>
            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#C8232C]"
            >
              <option value="ALL">Semua Posisi</option>
              {PLAYER_POSITIONS.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selectable Report Parameter Navigation (Pilihan Multi-Parameter Sesuai Raport) */}
        <div className="rounded-xl bg-[#F5F7FC] border border-slate-200/90 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#142157]">
                <ListChecks className="w-4 h-4 text-[#C8232C]" />
                Pilihan Parameter Raport
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#142157] text-white text-[11px] font-bold tabular-nums">
                {selectedParams.length} / {ALL_SKILL_PARAM_KEYS.length} Dipilih
              </span>
              {selectedParams.length === 0 && (
                <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                  Pilih 1 atau lebih parameter di bawah (default: Total Poin /150)
                </span>
              )}
            </div>

            {/* Quick Choice Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectAllParams}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-[#142157] hover:border-[#142157] transition-colors"
              >
                <CheckSquare className="w-3.5 h-3.5 text-[#142157]" />
                Pilih Semua (15)
              </button>
              {visibleReportParams && visibleReportParams.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncReportParams}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-[#142157] hover:border-[#C8232C] transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#C8232C]" />
                  Ikuti Raport ({visibleReportParams.length})
                </button>
              )}
              <button
                type="button"
                onClick={handleClearParams}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-600 hover:border-red-300 hover:text-[#C8232C] transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
                Kosongkan Pilihan
              </button>
            </div>
          </div>

          {/* 5 Report Card Category Cards — Every Category & Sub-Parameter is Directly Checkable */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {SKILL_CATEGORIES.map((cat) => {
              const selectedInCat = cat.params.filter((p) => selectedParamSet.has(p.key)).length;
              const allInCat = selectedInCat === cat.params.length;
              const someInCat = selectedInCat > 0 && !allInCat;
              return (
                <div
                  key={`choice-${cat.id}`}
                  className={`rounded-xl bg-white border transition-colors p-2.5 space-y-2 ${
                    allInCat
                      ? 'border-[#142157]/40 shadow-2xs'
                      : someInCat
                        ? 'border-[#C8232C]/40'
                        : 'border-slate-200/80'
                  }`}
                >
                  {/* Category Header Toggle */}
                  <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleToggleCategory(cat.id)}
                      className="flex items-center gap-1.5 text-left min-w-0 flex-1 group"
                      title={`Pilih / batalkan semua parameter ${cat.label}`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 transition-colors ${
                          allInCat
                            ? 'bg-[#142157] text-white'
                            : someInCat
                              ? 'bg-[#C8232C] text-white'
                              : 'border border-slate-300 bg-white group-hover:border-[#142157]'
                        }`}
                      >
                        {(allInCat || someInCat) && <Check className="w-3 h-3" />}
                      </span>
                      <span className="text-xs font-extrabold text-[#142157] truncate">
                        {cat.label}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectOnlyCategory(cat.id)}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 hover:bg-[#C8232C] hover:text-white text-slate-600 transition-colors shrink-0"
                      title={`Pilih hanya kategori ${cat.label}`}
                    >
                      Hanya ini
                    </button>
                  </div>

                  {/* Individual Parameter Checkable Choices */}
                  <div className="space-y-1">
                    {cat.params.map((p) => {
                      const checked = selectedParamSet.has(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => handleToggleParam(p.key)}
                          aria-pressed={checked}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-left border transition-colors ${
                            checked
                              ? 'bg-red-50/70 border-[#C8232C]/35 text-[#142157]'
                              : 'bg-white border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-[#C8232C] text-white'
                                : 'border border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5" />}
                          </span>
                          <span className="truncate">{p.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sort Basis & Table Column Display Mode */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-600 mr-1">
                Dasar Urutan Tertinggi:
              </span>
              <button
                type="button"
                onClick={() => setSortBasis('selected_params')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  sortBasis === 'selected_params'
                    ? 'bg-[#C8232C] border-[#C8232C] text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-[#C8232C]'
                }`}
              >
                Parameter Pilihan ({selectedParams.length > 0 ? selectedParams.length : 15})
              </button>
              <button
                type="button"
                onClick={() => setSortBasis('total_points')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  sortBasis === 'total_points'
                    ? 'bg-[#142157] border-[#142157] text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-[#142157]'
                }`}
              >
                Total Poin Raport (/150)
              </button>
              <button
                type="button"
                onClick={() => setSortBasis('kehadiran')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  sortBasis === 'kehadiran'
                    ? 'bg-[#142157] border-[#142157] text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-[#142157]'
                }`}
              >
                Kehadiran (%)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-600">Kolom Tabel & PDF:</span>
              <button
                type="button"
                onClick={() => setColumnView('categories')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  columnView === 'categories'
                    ? 'bg-[#142157] border-[#142157] text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-[#142157]'
                }`}
              >
                Per Kategori ({activeCategories.length})
              </button>
              <button
                type="button"
                onClick={() => setColumnView('detailed')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                  columnView === 'detailed'
                    ? 'bg-[#C8232C] border-[#C8232C] text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-[#C8232C]'
                }`}
              >
                Detail Parameter ({activeDetailParams.length})
              </button>
            </div>
          </div>
        </div>

        {/* Selectable Student Count Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#C8232C]" />
              Jumlah Siswa Roaster:
            </span>
            {PRESET_COUNTS.map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => {
                  setShowAll(false);
                  setLimitCount(cnt);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  !showAll && limitCount === cnt
                    ? 'bg-[#142157] text-white border-[#142157]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#C8232C]'
                }`}
              >
                Top {cnt}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                showAll
                  ? 'bg-[#C8232C] text-white border-[#C8232C]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#C8232C]'
              }`}
            >
              Semua ({rankedRoster.length})
            </button>
            <div className="inline-flex items-center gap-1.5 ml-1">
              <span className="text-[11px] text-slate-500">Custom:</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, rankedRoster.length)}
                value={showAll ? rankedRoster.length : limitCount}
                onChange={(e) => {
                  setShowAll(false);
                  setLimitCount(Math.max(1, Number(e.target.value) || 1));
                }}
                aria-label="Jumlah siswa custom"
                className="w-16 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-[#C8232C]"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 tabular-nums">
            Menampilkan <strong className="text-[#142157]">{displayedRoster.length}</strong> dari{' '}
            {rankedRoster.length} siswa aktif di <strong>{selectedKu}</strong>
          </p>
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 no-print">
          {topThree.map((item, idx) => {
            const rank = idx + 1;
            const ringColor =
              rank === 1
                ? 'border-amber-300 bg-gradient-to-br from-amber-50/70 to-white'
                : rank === 2
                  ? 'border-slate-300 bg-gradient-to-br from-slate-50 to-white'
                  : 'border-orange-200 bg-gradient-to-br from-orange-50/50 to-white';
            const badgeColor =
              rank === 1
                ? 'bg-amber-500 text-white'
                : rank === 2
                  ? 'bg-slate-600 text-white'
                  : 'bg-[#C8232C] text-white';
            return (
              <div
                key={`podium-${item.student.id}`}
                className={`rounded-2xl p-4 border shadow-sm flex items-center gap-3.5 ${ringColor}`}
              >
                <div className="relative shrink-0">
                  {studentPhotos[item.student.nomor_id] ? (
                    <img
                      src={studentPhotos[item.student.nomor_id]}
                      alt={item.student.nama}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-xl object-cover border-2 border-white shadow-sm"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#142157] to-[#C8232C] text-white font-extrabold text-base flex items-center justify-center shadow-sm">
                      {getStudentInitials(item.student.nama)}
                    </div>
                  )}
                  <span
                    className={`absolute -top-2 -left-2 w-6 h-6 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shadow-sm ${badgeColor}`}
                  >
                    #{rank}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {rank === 1 ? (
                      <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : (
                      <Medal className="w-3.5 h-3.5 text-[#142157] shrink-0" />
                    )}
                    <p className="text-sm font-extrabold text-[#142157] truncate">
                      {item.student.nama}
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    #{item.student.nomor_punggung} · {item.student.posisi || item.student.gender}
                  </p>
                  <div className="flex items-baseline gap-1.5 mt-1.5">
                    <span className="text-xl font-extrabold text-[#C8232C] tabular-nums">
                      {item.metricScore}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 truncate">
                      {paramMeta.maxLabel} ({paramMeta.label})
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Ranked Roster Table (Printable Sheet) */}
      <div className="print-only-sheet bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b-4 border-[#C8232C] flex flex-wrap items-center justify-between gap-2 bg-[#142157] text-white">
          <div>
            <p className="text-[10px] font-bold tracking-widest uppercase text-[#FCA5A5]">
              SGBA — Semen Gresik Basketball Academy
            </p>
            <h3 className="text-base font-extrabold mt-0.5">
              ROASTER {selectedKu} · Top {displayedRoster.length} ({paramMeta.label})
            </h3>
          </div>
          <div className="text-right">
            <span className="text-xs font-semibold text-blue-200 block">
              TA {tahunAjaran} · {quarter}
            </span>
            <span className="text-[10px] text-blue-200/80">
              {effectiveParams.length}/15 Parameter Raport Terpilih
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold tracking-wider text-slate-500">
                <th className="py-3 px-3 w-12 text-center">RANK</th>
                <th className="py-3 px-3">ATLET & NO. PUNGGUNG</th>
                <th className="py-3 px-3">POSISI</th>
                <th className="py-3 px-3">TB / BB</th>

                {/* Dynamic Report Card Parameter Columns */}
                {columnView === 'categories'
                  ? activeCategories.map((cat) => (
                      <th
                        key={`th-cat-${cat.id}`}
                        className="py-3 px-2.5 text-center whitespace-nowrap"
                      >
                        <span className="block text-[#142157]">{cat.label}</span>
                        <span className="text-[9px] font-normal text-slate-400">
                          ({cat.activeParams.length} param)
                        </span>
                      </th>
                    ))
                  : activeDetailParams.map((p) => (
                      <th
                        key={`th-p-${p.key}`}
                        className="py-3 px-2 text-center whitespace-nowrap"
                        title={`${p.label} (${p.category})`}
                      >
                        <span className="block text-[#142157]">{p.shortLabel}</span>
                        <span className="text-[9px] font-normal text-slate-400">
                          {p.category.slice(0, 4)}
                        </span>
                      </th>
                    ))}

                <th className="py-3 px-3 text-center bg-red-50/70 text-[#C8232C] whitespace-nowrap">
                  {paramMeta.label.toUpperCase()}
                </th>
                <th className="py-3 px-3 text-center whitespace-nowrap">TOTAL POIN</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">HADIR</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">LEVEL</th>
                <th className="py-3 px-3 text-right no-print">RAPORT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {displayedRoster.length === 0 ? (
                <tr>
                  <td
                    colSpan={
                      9 +
                      (columnView === 'categories'
                        ? activeCategories.length
                        : activeDetailParams.length)
                    }
                    className="py-12 text-center text-slate-500 text-xs"
                  >
                    Belum ada siswa aktif pada Kelompok Umur {selectedKu}
                    {positionFilter !== 'ALL' ? ` dengan posisi ${positionFilter}` : ''}.
                  </td>
                </tr>
              ) : (
                displayedRoster.map((item, idx) => {
                  const rank = idx + 1;
                  return (
                    <tr
                      key={item.student.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-3 text-center font-mono font-extrabold text-sm tabular-nums">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs ${
                            rank === 1
                              ? 'bg-amber-100 text-amber-800'
                              : rank === 2
                                ? 'bg-slate-200 text-slate-800'
                                : rank === 3
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'text-slate-600'
                          }`}
                        >
                          {rank}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {studentPhotos[item.student.nomor_id] ? (
                            <img
                              src={studentPhotos[item.student.nomor_id]}
                              alt={item.student.nama}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#142157] to-[#C8232C] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                              {getStudentInitials(item.student.nama)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {item.student.nama}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">
                              ID: {item.student.nomor_id} · #{item.student.nomor_punggung}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs font-semibold text-[#142157] whitespace-nowrap">
                        {item.student.posisi || (
                          <span className="text-slate-400 font-normal">Belum diatur</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono text-slate-600 whitespace-nowrap tabular-nums">
                        {item.student.tinggi_cm ? `${item.student.tinggi_cm} cm` : '-'} /{' '}
                        {item.student.berat_kg ? `${item.student.berat_kg} kg` : '-'}
                      </td>

                      {/* Dynamic Parameter Scores */}
                      {columnView === 'categories'
                        ? activeCategories.map((cat) => {
                            const val = item.evaluation
                              ? (
                                  cat.activeParams.reduce(
                                    (sum, p) => sum + (Number(item.evaluation?.[p.key]) || 0),
                                    0
                                  ) / cat.activeParams.length
                                ).toFixed(1)
                              : '-';
                            return (
                              <td
                                key={`td-cat-${item.student.id}-${cat.id}`}
                                className="py-3 px-2.5 text-center font-mono text-xs font-bold text-slate-700 tabular-nums"
                              >
                                {val}
                              </td>
                            );
                          })
                        : activeDetailParams.map((p) => (
                            <td
                              key={`td-p-${item.student.id}-${p.key}`}
                              className="py-3 px-2 text-center font-mono text-xs font-bold text-slate-700 tabular-nums"
                            >
                              {item.evaluation ? item.evaluation[p.key] ?? 0 : '-'}
                            </td>
                          ))}

                      <td className="py-3 px-3 text-center bg-red-50/40 font-mono font-extrabold text-base text-[#C8232C] tabular-nums whitespace-nowrap">
                        {item.evaluation ? (
                          <>
                            {item.metricScore}
                            <span className="text-[10px] font-semibold text-slate-500 ml-0.5">
                              {paramMeta.maxLabel}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-normal text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-xs font-bold text-[#142157] tabular-nums whitespace-nowrap">
                        {item.evaluation ? `${item.totalPoints} / 150` : '-'}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                        {item.evaluation ? `${item.attendance}%` : '-'}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#F5F7FC] text-[#142157] border border-slate-200">
                          <Award className="w-3 h-3 text-[#C8232C]" />
                          {item.level}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap no-print">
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
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#142157] bg-slate-100 hover:bg-[#142157] hover:text-white transition-colors"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Raport
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
