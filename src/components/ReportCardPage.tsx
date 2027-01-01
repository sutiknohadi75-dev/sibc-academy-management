import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardEdit,
  Download,
  Eye,
  Loader2,
  LogOut,
  RotateCcw,
} from 'lucide-react';
import { SKILL_CATEGORY_IMAGES } from '../data/seedData';
import type {
  AttendanceLog,
  CustomReportParameter,
  Evaluation,
  NavigationIntent,
  Quarter,
  SkillCategoryId,
  SkillParamKey,
  Student,
  StudentPhotoMap,
  UserRole,
} from '../types';
import { ACADEMIC_YEARS, ALL_SKILL_PARAM_KEYS, QUARTERS } from '../types';
import {
  calculateBMI,
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  formatBirthDateDisplay,
  formatDynamicAge,
  formatIndonesianDate,
  getAttendancePercent,
  getAverageLevel,
  getEffectiveKuInfo,
  getLevelStyle,
  getScoreLevel,
  getSemesterFromQuarter,
  getStudentInitials,
  makeEvaluationKey,
  SKILL_CATEGORIES,
} from '../utils/calculations';
import { downloadReportCardPdf } from '../utils/pdfExport';
import { AcademyLogo } from './AcademyLogo';
import { StudentBarcode } from './StudentBarcode';
import { StudentPortalGate } from './StudentPortalGate';

interface ReportCardPageProps {
  students: Student[];
  studentPhotos: StudentPhotoMap;
  evaluations: Evaluation[];
  attendanceLogs: AttendanceLog[];
  role: UserRole;
  visibleReportParams: SkillParamKey[];
  customReportParams: CustomReportParameter[];
  onChangeVisibleReportParams: (params: SkillParamKey[]) => void;
  onChangeCustomReportParams: (params: CustomReportParameter[]) => void;
  onNavigate: (intent: NavigationIntent) => void;
  onNotify?: (text: string, type: 'success' | 'error') => void;
  initialStudentId?: string;
  initialYear?: string;
  initialQuarter?: Quarter;
}

const CATEGORY_CARTOON_MAP: Record<SkillCategoryId, string> = {
  PASS: SKILL_CATEGORY_IMAGES.passing,
  DRIBBLE: SKILL_CATEGORY_IMAGES.dribbling,
  SHOOT: SKILL_CATEGORY_IMAGES.shooting,
  ABILITY: SKILL_CATEGORY_IMAGES.ability,
  MENTALITY: SKILL_CATEGORY_IMAGES.mentality,
  CUSTOM: SKILL_CATEGORY_IMAGES.ability,
};

interface UnifiedReportParamItem {
  id: string;
  shortLabel: string;
  isCustom: boolean;
  builtInKey?: SkillParamKey;
}

interface UnifiedReportCategory {
  id: SkillCategoryId;
  label: string;
  params: UnifiedReportParamItem[];
}

function getUnifiedParamScore(
  ev: Evaluation | undefined,
  param: UnifiedReportParamItem
): number {
  if (!ev) return 0;
  if (param.isCustom) {
    return Number(ev.custom_scores?.[param.id] ?? 0) || 0;
  }
  return param.builtInKey ? Number(ev[param.builtInKey] || 0) : 0;
}

function getUnifiedCategoryAvg(
  ev: Evaluation,
  params: UnifiedReportParamItem[]
): number {
  if (params.length === 0) return 0;
  const total = params.reduce((sum, p) => sum + getUnifiedParamScore(ev, p), 0);
  return total / params.length;
}

const CategorySparkline: React.FC<{
  values: (number | null)[];
  activeQuarter: Quarter;
}> = ({ values, activeQuarter }) => {
  const width = 128;
  const height = 46;
  const padX = 14;
  const padY = 10;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = values.map((v, i) => {
    const x = padX + (usableW / 3) * i;
    const y =
      v === null ? null : padY + usableH - (Math.max(0, Math.min(10, v)) / 10) * usableH;
    return { x, y, v, q: QUARTERS[i] };
  });

  const validPoints = points.filter(
    (p): p is { x: number; y: number; v: number; q: Quarter } => p.y !== null
  );
  const polyline = validPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height + 12}`}
      className="w-full max-w-[132px] h-auto mx-auto overflow-visible"
      aria-label="Grafik tren Q1 hingga Q4"
    >
      <line
        x1={padX}
        y1={padY}
        x2={width - padX}
        y2={padY}
        stroke="#E2E8F0"
        strokeWidth="0.7"
      />
      <line
        x1={padX}
        y1={padY + usableH / 2}
        x2={width - padX}
        y2={padY + usableH / 2}
        stroke="#E2E8F0"
        strokeWidth="0.7"
        strokeDasharray="2 2"
      />
      <line
        x1={padX}
        y1={padY + usableH}
        x2={width - padX}
        y2={padY + usableH}
        stroke="#CBD5E1"
        strokeWidth="0.8"
      />

      {validPoints.length > 1 && (
        <polyline
          fill="none"
          stroke="#142157"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
      )}

      {points.map((p) => {
        const isActive = p.q === activeQuarter;
        return (
          <g key={p.q}>
            {p.y !== null && (
              <>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isActive ? 3.5 : 2.5}
                  fill={isActive ? '#C8232C' : '#142157'}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
                <text
                  x={p.x}
                  y={p.y - 5}
                  textAnchor="middle"
                  fontSize="7"
                  fontWeight={isActive ? '700' : '500'}
                  fill={isActive ? '#C8232C' : '#475569'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {p.v?.toFixed(1)}
                </text>
              </>
            )}
            <text
              x={p.x}
              y={height + 9}
              textAnchor="middle"
              fontSize="7.5"
              fontWeight={isActive ? '700' : '500'}
              fill={isActive ? '#C8232C' : '#64748B'}
            >
              {p.q}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const ReportCardPage: React.FC<ReportCardPageProps> = ({
  students,
  studentPhotos,
  evaluations,
  attendanceLogs,
  role,
  visibleReportParams,
  customReportParams,
  onChangeVisibleReportParams,
  onChangeCustomReportParams,
  onNavigate,
  onNotify,
  initialStudentId,
  initialYear,
  initialQuarter,
}) => {
  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const [publicStudent, setPublicStudent] = useState<Student | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialStudentId || activeStudents[0]?.nomor_id || students[0]?.nomor_id || ''
  );
  const [tahunAjaran, setTahunAjaran] = useState(initialYear || DEFAULT_ACADEMIC_YEAR);
  const [quarter, setQuarter] = useState<Quarter>(initialQuarter || DEFAULT_QUARTER);
  const [paramPickerOpen, setParamPickerOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const isPublic = role === 'Umum';

  useEffect(() => {
    if (initialStudentId) setSelectedStudentId(initialStudentId);
    if (initialYear) setTahunAjaran(initialYear);
    if (initialQuarter) setQuarter(initialQuarter);
  }, [initialStudentId, initialYear, initialQuarter]);

  const student = useMemo(() => {
    if (isPublic) return publicStudent;
    return (
      students.find((s) => s.nomor_id === selectedStudentId) || activeStudents[0] || null
    );
  }, [isPublic, publicStudent, students, activeStudents, selectedStudentId]);

  const evalByKey = useMemo(() => {
    const map = new Map<string, Evaluation>();
    evaluations.forEach((e) => map.set(e.unique_key, e));
    return map;
  }, [evaluations]);

  const currentEval = useMemo(() => {
    if (!student) return undefined;
    return evalByKey.get(makeEvaluationKey(student.nomor_id, tahunAjaran, quarter));
  }, [student, evalByKey, tahunAjaran, quarter]);

  const quarterEvals = useMemo(() => {
    if (!student) return QUARTERS.map(() => undefined);
    return QUARTERS.map((q) =>
      evalByKey.get(makeEvaluationKey(student.nomor_id, tahunAjaran, q))
    );
  }, [student, evalByKey, tahunAjaran]);

  // Student's Izin logs integrated from Absensi Izin
  const studentPermitLogs = useMemo(() => {
    if (!student) return [];
    return attendanceLogs
      .filter((l) => l.nomor_id === student.nomor_id && l.status === 'Izin')
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [student, attendanceLogs]);

  // Filtered categories based on visibleReportParams + visible customReportParams
  const activeParamSet = useMemo(
    () => new Set(visibleReportParams),
    [visibleReportParams]
  );

  const visibleCustomCount = useMemo(
    () => customReportParams.filter((cp) => cp.visible).length,
    [customReportParams]
  );

  const visibleCategories = useMemo<UnifiedReportCategory[]>(() => {
    const builtInGroups: UnifiedReportCategory[] = SKILL_CATEGORIES.map((cat) => {
      const builtInItems: UnifiedReportParamItem[] = cat.params
        .filter((p) => activeParamSet.has(p.key))
        .map((p) => ({
          id: p.key,
          shortLabel: p.shortLabel,
          isCustom: false,
          builtInKey: p.key,
        }));
      const customItems: UnifiedReportParamItem[] = customReportParams
        .filter((cp) => cp.visible && cp.category === cat.id)
        .map((cp) => ({
          id: cp.id,
          shortLabel: cp.shortLabel,
          isCustom: true,
        }));
      return {
        id: cat.id,
        label: cat.label,
        params: [...builtInItems, ...customItems],
      };
    }).filter((cat) => cat.params.length > 0);

    const standaloneCustom: UnifiedReportParamItem[] = customReportParams
      .filter((cp) => cp.visible && cp.category === 'CUSTOM')
      .map((cp) => ({
        id: cp.id,
        shortLabel: cp.shortLabel,
        isCustom: true,
      }));

    if (standaloneCustom.length > 0) {
      builtInGroups.push({
        id: 'CUSTOM',
        label: 'TAMBAHAN',
        params: standaloneCustom,
      });
    }

    return builtInGroups;
  }, [activeParamSet, customReportParams]);

  const visibleItems = useMemo(
    () => visibleCategories.flatMap((c) => c.params),
    [visibleCategories]
  );

  const totalParamCatalogCount = ALL_SKILL_PARAM_KEYS.length + customReportParams.length;
  const maxVisiblePoints = visibleItems.length * 10;
  const totalVisiblePoints = useMemo(() => {
    if (!currentEval) return 0;
    return visibleItems.reduce(
      (sum, item) => sum + getUnifiedParamScore(currentEval, item),
      0
    );
  }, [currentEval, visibleItems]);

  const avgScore =
    currentEval && visibleItems.length > 0
      ? totalVisiblePoints / visibleItems.length
      : 0;
  const overallLevel = currentEval ? getAverageLevel(avgScore) : 'BEGINNER';
  const overallStyle = getLevelStyle(overallLevel);
  const attendancePct = currentEval
    ? getAttendancePercent(currentEval.jumlah_hadir, currentEval.jumlah_jadwal)
    : 0;

  const displayHeight = currentEval?.tinggi_cm || student?.tinggi_cm || 0;
  const displayWeight = currentEval?.berat_kg || student?.berat_kg || 0;
  const bmi = calculateBMI(displayHeight, displayWeight);

  const bmiMarkerPct = useMemo(() => {
    if (!bmi.value) return 50;
    return Math.max(4, Math.min(96, ((bmi.value - 12) / 18) * 100));
  }, [bmi.value]);

  const toggleParam = (key: SkillParamKey) => {
    const exists = activeParamSet.has(key);
    if (exists) {
      if (activeParamSet.size + visibleCustomCount <= 1) return;
      onChangeVisibleReportParams(visibleReportParams.filter((k) => k !== key));
    } else {
      onChangeVisibleReportParams([...visibleReportParams, key]);
    }
  };

  const toggleCustomParam = (paramId: string) => {
    const target = customReportParams.find((p) => p.id === paramId);
    if (!target) return;
    if (target.visible && activeParamSet.size + visibleCustomCount <= 1) return;
    onChangeCustomReportParams(
      customReportParams.map((p) =>
        p.id === paramId ? { ...p, visible: !p.visible } : p
      )
    );
  };

  // Public role gate: require student ID or camera barcode scan first
  if (isPublic && !publicStudent) {
    return (
      <StudentPortalGate
        title="Akses Raport Perkembangan Siswa"
        subtitle="Masukkan Nomor ID atau pindai barcode kartu anggota untuk melihat raport siswa."
        students={students}
        onVerified={(matched) => setPublicStudent(matched)}
      />
    );
  }

  const studentPhoto = student ? studentPhotos[student.nomor_id] : undefined;

  const handleDownloadPdf = async () => {
    if (!student || exportingPdf) return;
    setExportingPdf(true);
    try {
      const filename = await downloadReportCardPdf({
        student,
        studentPhoto,
        tahunAjaran,
        quarter,
        currentEval,
        quarterEvals,
        visibleReportParams,
        customReportParams,
        permitLogs: studentPermitLogs,
      });
      onNotify?.(`Berhasil mengunduh Raport PDF: ${filename}`, 'success');
    } catch {
      onNotify?.('Gagal membuat file PDF Raport. Silakan coba lagi.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Selector Bar (hidden on print) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            {isPublic && student ? (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#F5F7FC] border border-[#142157]/15">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Siswa Terverifikasi
                  </p>
                  <p className="text-sm font-extrabold text-[#142157] truncate">
                    {student.nama}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPublicStudent(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:text-[#C8232C] shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Ganti ID
                </button>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Pilih Siswa
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white font-medium focus:outline-none focus:border-[#C8232C]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.nomor_id}>
                      {s.nama} — {s.nomor_id} ({s.kelompok})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Tahun Ajaran
              </label>
              <select
                value={tahunAjaran}
                onChange={(e) => setTahunAjaran(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white font-medium focus:outline-none focus:border-[#C8232C]"
              >
                {ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isPublic && (
              <button
                type="button"
                onClick={() => setParamPickerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#142157] hover:bg-slate-50 whitespace-nowrap"
              >
                <Eye className="w-4 h-4 text-[#C8232C]" />
                Parameter ({visibleItems.length}/{totalParamCatalogCount})
                {paramPickerOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            {!isPublic && student && (
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    page: 'coach-input',
                    studentNomorId: student.nomor_id,
                    quarter,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ClipboardEdit className="w-4 h-4" />
                Input Raport
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!student || exportingPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm whitespace-nowrap"
            >
              {exportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {exportingPdf ? 'Menyiapkan PDF...' : 'Cetak / Unduh PDF (A4)'}
            </button>
          </div>
        </div>

        {/* Printable Parameter Selector Drawer */}
        {!isPublic && paramPickerOpen && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#142157]">
                Pilih Parameter Keterampilan yang Ditampilkan & Dicetak:
              </p>
              <button
                type="button"
                onClick={() => {
                  onChangeVisibleReportParams([...ALL_SKILL_PARAM_KEYS]);
                  if (customReportParams.length > 0) {
                    onChangeCustomReportParams(
                      customReportParams.map((p) => ({ ...p, visible: true }))
                    );
                  }
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#C8232C] hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                Tampilkan Semua ({totalParamCatalogCount})
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {SKILL_CATEGORIES.map((cat) => {
                const catCustom = customReportParams.filter((p) => p.category === cat.id);
                return (
                  <div
                    key={`rp-pick-${cat.id}`}
                    className="rounded-xl p-2.5 bg-slate-50 border border-slate-200 space-y-1.5"
                  >
                    <p className="text-[10px] font-extrabold text-[#142157] tracking-wider">
                      {cat.label}
                    </p>
                    {cat.params.map((p) => {
                      const checked = activeParamSet.has(p.key);
                      return (
                        <label
                          key={p.key}
                          className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleParam(p.key)}
                            className="rounded border-slate-300 text-[#C8232C] focus:ring-[#C8232C]"
                          />
                          <span>{p.shortLabel}</span>
                        </label>
                      );
                    })}
                    {catCustom.map((cp) => (
                      <label
                        key={cp.id}
                        className="flex items-center gap-1.5 text-xs text-[#142157] font-semibold cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={cp.visible}
                          onChange={() => toggleCustomParam(cp.id)}
                          className="rounded border-slate-300 text-[#C8232C] focus:ring-[#C8232C]"
                        />
                        <span className="truncate">{cp.shortLabel}</span>
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
            {customReportParams.some((p) => p.category === 'CUSTOM') && (
              <div className="rounded-xl p-2.5 bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-[10px] font-extrabold text-[#142157] tracking-wider">
                  PARAMETER TAMBAHAN (MANUAL)
                </p>
                <div className="flex flex-wrap gap-3">
                  {customReportParams
                    .filter((p) => p.category === 'CUSTOM')
                    .map((cp) => (
                      <label
                        key={cp.id}
                        className="inline-flex items-center gap-1.5 text-xs text-[#142157] font-semibold cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={cp.visible}
                          onChange={() => toggleCustomParam(cp.id)}
                          className="rounded border-slate-300 text-[#C8232C] focus:ring-[#C8232C]"
                        />
                        <span>{cp.shortLabel}</span>
                      </label>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* A4 Printable Sheet */}
      {!student ? (
        <div className="bg-white rounded-2xl p-10 text-center text-sm text-slate-500">
          Data siswa belum tersedia.
        </div>
      ) : (
        <article className="print-only-sheet max-w-[210mm] mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden text-slate-900">
          {/* Official Header Kop — Student Photo replaces QR Code */}
          <div className="bg-[#142157] text-white px-6 py-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <AcademyLogo size="lg" variant="shield" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-[0.2em] text-[#FCA5A5]">
                  OFFICIAL STUDENT PROGRESS REPORT
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-wider text-white leading-tight">
                  SGBA
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-blue-100">
                  Semen Gresik Basketball Academy
                </p>
                <p className="text-[11px] text-blue-200/80 mt-0.5">
                  Tahun Ajaran {tahunAjaran} · Quarter {quarter} (
                  {getSemesterFromQuarter(quarter)})
                </p>
              </div>
            </div>

            {/* Student Photo Frame (replaces square QR code) */}
            <div className="w-[72px] h-[88px] rounded-xl bg-white p-1 shrink-0 shadow-md overflow-hidden border-2 border-[#FCA5A5]/60">
              {studentPhoto ? (
                <img
                  src={studentPhoto}
                  alt={student.nama}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover rounded-lg"
                />
              ) : (
                <div className="w-full h-full rounded-lg bg-gradient-to-br from-[#142157] to-[#C8232C] flex flex-col items-center justify-center text-white">
                  <span className="text-lg font-extrabold leading-none">
                    {getStudentInitials(student.nama)}
                  </span>
                  <span className="text-[8px] font-bold tracking-widest text-blue-100 mt-1">
                    ATLET
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="h-1.5 bg-[#C8232C]" />

          <div className="p-5 sm:p-6 space-y-5">
            {/* Biodata + Barcode Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center border border-slate-200 rounded-xl p-3.5 bg-slate-50/70">
              <div className="sm:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
                <div>
                  <p className="text-[10px] text-slate-500">No Induk</p>
                  <p className="font-mono font-bold text-slate-900 tabular-nums">
                    {student.nomor_id}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[10px] text-slate-500">Nama Lengkap</p>
                  <p className="font-bold text-slate-900">{student.nama}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Jersey / Umur</p>
                  <p className="font-semibold text-slate-800 tabular-nums">
                    {student.nomor_punggung ? `#${student.nomor_punggung}` : '-'}
                    {student.nama_jersey ? ` ${student.nama_jersey}` : ''}
                    {student.size_jersey ? ` (${student.size_jersey})` : ''} ·{' '}
                    {formatDynamicAge(
                      student.tanggal_lahir,
                      new Date(),
                      '-',
                      student.tahun_kelahiran
                    )}{' '}
                    (
                    {student.tanggal_lahir
                      ? formatBirthDateDisplay(student.tanggal_lahir)
                      : student.tahun_kelahiran > 1920
                        ? `Th. ${student.tahun_kelahiran}`
                        : 'Belum diatur'}
                    )
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Kelas / Kelompok (KU)</p>
                  {(() => {
                    const kuInfo = getEffectiveKuInfo(student);
                    return (
                      <p className="font-bold text-[#C8232C]">
                        {student.kelas ? `${student.kelas} · ` : ''}
                        {student.kelompok} ({student.gender})
                        {kuInfo.effectiveKu !== '-' && (
                          <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-blue-50 text-[#142157] border border-blue-200 text-[10px] font-bold align-middle">
                            {kuInfo.effectiveKu}
                            {kuInfo.isManualOverride ? ' · Manual' : ''}
                          </span>
                        )}
                      </p>
                    );
                  })()}
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Posisi Pemain</p>
                  <p className="font-bold text-[#142157]">
                    {student.posisi || 'Belum diatur'}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-1 border-t border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <span className="text-[10px] text-slate-500 mr-1">Absensi / Telat:</span>
                    <strong className="text-slate-800 tabular-nums">
                      {currentEval
                        ? `${currentEval.jumlah_hadir}/${currentEval.jumlah_jadwal} (${attendancePct}%) · Telat ${currentEval.keterlambatan}x`
                        : 'Belum dinilai'}
                    </strong>
                  </span>
                  <span>
                    <span className="text-[10px] text-slate-500 mr-1">Absensi Izin:</span>
                    <strong className="text-sky-700 tabular-nums">
                      {studentPermitLogs.length} Kali
                    </strong>
                  </span>
                </div>
              </div>
              <div className="sm:col-span-4 flex justify-center sm:justify-end sm:border-l sm:border-slate-200 sm:pl-4">
                <StudentBarcode
                  value={student.nomor_id}
                  height={34}
                  width={1.35}
                  fontSize={9}
                />
              </div>
            </div>

            {!currentEval && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 font-medium no-print">
                Evaluasi untuk <strong>{student.nama}</strong> pada{' '}
                <strong>
                  {tahunAjaran} ({quarter})
                </strong>{' '}
                belum diisi.{!isPublic && ' Klik Input Raport untuk menginput skor.'}
              </div>
            )}

            {/* Main Course Table + SGBA Cartoon Illustrations + Horizontal Colored Bars + Sparkline */}
            <div className="overflow-x-auto border border-slate-300 rounded-xl">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#142157] text-white">
                    <th
                      colSpan={2}
                      className="py-2 px-3 text-left font-bold tracking-wider border-r border-slate-700"
                    >
                      COURSE & ILLUSTRATION
                    </th>
                    <th
                      colSpan={5}
                      className="py-1.5 px-2 text-center font-bold tracking-wider border-r border-slate-700"
                    >
                      SKILL ASSESSMENT LEVEL (0 – 10)
                    </th>
                    <th className="py-2 px-2 text-center font-bold tracking-wider w-36">
                      Q1 → Q4
                    </th>
                  </tr>
                  <tr className="bg-slate-100 text-[9px] font-bold text-slate-600 border-b border-slate-300">
                    <th className="py-1.5 px-2 text-center w-24 border-r border-slate-200">
                      KATEGORI
                    </th>
                    <th className="py-1.5 px-2 text-left w-28 border-r border-slate-300">
                      SUB-ITEM
                    </th>
                    <th className="py-1 px-1 text-center w-[10%] border-r border-slate-200">
                      BEGINNER
                    </th>
                    <th className="py-1 px-1 text-center w-[10%] border-r border-slate-200">
                      BASIC
                    </th>
                    <th className="py-1 px-1 text-center w-[10%] border-r border-slate-200">
                      INTERMED
                    </th>
                    <th className="py-1 px-1 text-center w-[10%] border-r border-slate-200">
                      ADVANCE
                    </th>
                    <th className="py-1 px-1 text-center w-[10%] border-r border-slate-300">
                      EXPERT
                    </th>
                    <th className="py-1 px-2 text-center">PROGRESS</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCategories.map((category) => {
                    const sparkValues = quarterEvals.map((ev) =>
                      ev ? getUnifiedCategoryAvg(ev, category.params) : null
                    );
                    const cartoonImg = CATEGORY_CARTOON_MAP[category.id];
                    return category.params.map((param, pIdx) => {
                      const score = getUnifiedParamScore(currentEval, param);
                      const level = getScoreLevel(score);
                      const style = getLevelStyle(level);
                      const pct = Math.max(0, Math.min(100, score * 10));
                      return (
                        <tr
                          key={param.id}
                          className={`border-b border-slate-200 ${
                            pIdx === 0 ? 'border-t border-t-slate-300' : ''
                          }`}
                        >
                          {pIdx === 0 && (
                            <td
                              rowSpan={category.params.length}
                              className="py-2 px-2 bg-slate-50 border-r border-slate-200 align-middle text-center"
                            >
                              <div className="flex flex-col items-center justify-center gap-1">
                                <img
                                  src={cartoonImg}
                                  alt={`Ilustrasi SGBA ${category.label}`}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-white shadow-xs"
                                />
                                <span className="font-extrabold text-[9.5px] tracking-wider text-[#142157]">
                                  {category.label}
                                </span>
                              </div>
                            </td>
                          )}
                          <td className="py-1.5 px-2 font-medium text-slate-800 border-r border-slate-300 whitespace-nowrap">
                            {param.shortLabel}
                          </td>
                          <td
                            colSpan={5}
                            className="py-1.5 px-2 border-r border-slate-300 relative"
                          >
                            <div className="relative h-4 rounded-sm bg-slate-100 overflow-hidden flex items-center">
                              <div className="absolute inset-0 grid grid-cols-5 pointer-events-none">
                                <div className="border-r border-white/80" />
                                <div className="border-r border-white/80" />
                                <div className="border-r border-white/80" />
                                <div className="border-r border-white/80" />
                                <div />
                              </div>
                              {currentEval && (
                                <div
                                  className="h-full rounded-r-sm transition-all duration-300 flex items-center justify-end pr-1.5"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: style.hex,
                                  }}
                                >
                                  {score >= 2 && (
                                    <span className="text-[9px] font-mono font-bold text-white leading-none">
                                      {score}
                                    </span>
                                  )}
                                </div>
                              )}
                              {currentEval && score < 2 && (
                                <span className="ml-1.5 text-[9px] font-mono font-bold text-slate-700">
                                  {score}
                                </span>
                              )}
                            </div>
                          </td>
                          {pIdx === 0 && (
                            <td
                              rowSpan={category.params.length}
                              className="py-1.5 px-2 align-middle bg-white"
                            >
                              <CategorySparkline
                                values={sparkValues}
                                activeQuarter={quarter}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    });
                  })}
                  {/* Overall Skill Category Row */}
                  <tr className="bg-slate-900 text-white">
                    <td
                      colSpan={2}
                      className="py-2.5 px-3 font-extrabold tracking-wider text-xs border-r border-slate-700"
                    >
                      SKILL CATEGORY
                    </td>
                    <td colSpan={6} className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-md text-xs font-extrabold text-white"
                          style={{
                            backgroundColor: currentEval ? overallStyle.hex : '#475569',
                          }}
                        >
                          {currentEval
                            ? `${overallLevel} (${totalVisiblePoints}/${maxVisiblePoints} Poin)`
                            : 'BELUM TERSEDIA'}
                        </span>
                        {currentEval && (
                          <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                            Rata-rata: {avgScore.toFixed(2)} / 10.00 ({visibleItems.length}{' '}
                            parameter)
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Nutrition, Permit Integration & Character Development */}
            <div className="space-y-2.5 print-break-avoid">
              <h3 className="text-xs font-extrabold tracking-widest text-white bg-[#142157] px-3.5 py-2 rounded-lg">
                NUTRITION, PERMIT RECORD & CHARACTER DEVELOPMENT
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                {/* Left: Grafik Nutrition */}
                <div className="sm:col-span-5 border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 flex flex-col justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-24 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 64 96" className="w-14 h-20" aria-hidden="true">
                        <circle cx="32" cy="14" r="8" fill="#142157" />
                        <path
                          d="M20 28c0-3 3-5 12-5s12 2 12 5l2 24H18l2-24z"
                          fill="#C8232C"
                        />
                        <path
                          d="M19 30l-9 18 5 3 7-14M45 30l9 18-5 3-7-14"
                          fill="#142157"
                        />
                        <path
                          d="M21 52h10l-2 36h-7l-1-36zM33 52h10l-1 36h-7l-2-36z"
                          fill="#142157"
                        />
                        <circle
                          cx="52"
                          cy="54"
                          r="6"
                          fill="#C8232C"
                          stroke="#142157"
                          strokeWidth="1.2"
                        />
                      </svg>
                    </div>
                    <div className="space-y-1.5 text-xs flex-1">
                      <p className="text-[10px] font-bold tracking-wider text-slate-500">
                        GRAFIK NUTRITION
                      </p>
                      <div className="flex justify-between border-b border-slate-200 pb-1">
                        <span className="text-slate-600">Tinggi Badan</span>
                        <strong className="font-mono tabular-nums">
                          {displayHeight || '-'} Cm
                        </strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1">
                        <span className="text-slate-600">Berat Badan</span>
                        <strong className="font-mono tabular-nums">
                          {displayWeight || '-'} Kg
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">BMI</span>
                        <strong className={`font-mono tabular-nums ${bmi.colorClass}`}>
                          {bmi.value || '-'} ({bmi.label})
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* BMI Horizontal Scale */}
                  <div>
                    <div className="relative h-2 rounded-full overflow-hidden flex">
                      <div className="w-[25%] bg-amber-400" />
                      <div className="w-[38%] bg-emerald-500" />
                      <div className="w-[37%] bg-red-500" />
                      {bmi.value > 0 && (
                        <div
                          className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-slate-900 border-2 border-white shadow"
                          style={{ left: `calc(${bmiMarkerPct}% - 5px)` }}
                        />
                      )}
                    </div>
                    <div className="flex justify-between text-[9px] text-slate-400 mt-1">
                      <span>Under</span>
                      <span>Ideal (16.5–22.9)</span>
                      <span>Over</span>
                    </div>
                  </div>
                </div>

                {/* Right: Nutrition, Character & Permit History */}
                <div className="sm:col-span-7 space-y-2.5">
                  <div className="border border-slate-200 rounded-xl p-3 bg-white">
                    <p className="text-[10px] font-extrabold tracking-wider text-[#C8232C] mb-1">
                      NUTRITION
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-700">
                      {bmi.guidance}
                    </p>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3 bg-white">
                    <p className="text-[10px] font-extrabold tracking-wider text-slate-900 mb-1">
                      CHARACTER
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-700">
                      {currentEval?.catatan_coach ||
                        'Belum ada catatan karakter khusus dari pelatih untuk quarter ini.'}
                    </p>
                  </div>
                  {studentPermitLogs.length > 0 && (
                    <div className="border border-sky-200 rounded-xl p-3 bg-sky-50/50">
                      <p className="text-[10px] font-extrabold tracking-wider text-sky-800 mb-1">
                        RIWAYAT ABSENSI IZIN ({studentPermitLogs.length} KALI)
                      </p>
                      <div className="space-y-0.5 text-[11px] text-slate-700">
                        {studentPermitLogs.slice(0, 3).map((pl) => (
                          <p key={pl.id}>
                            • <span className="font-mono font-semibold">{pl.tanggal}</span>:{' '}
                            <strong>{pl.alasan_izin || 'Izin'}</strong>
                            {pl.catatan_izin ? ` (${pl.catatan_izin})` : ''}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Signatures */}
            <div className="pt-4 grid grid-cols-2 gap-8 text-center text-xs print-break-avoid">
              <div className="space-y-12">
                <div>
                  <p className="text-[11px] text-slate-500">Mengetahui,</p>
                  <p className="font-bold text-slate-900">Head Coach</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                    {currentEval?.coach_name || '________________________'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    SGBA · Semen Gresik Basketball Academy
                  </p>
                </div>
              </div>

              <div className="space-y-12">
                <div>
                  <p className="text-[11px] text-slate-500">
                    Gresik,{' '}
                    {formatIndonesianDate(
                      currentEval?.updated_at || new Date().toISOString()
                    )}
                  </p>
                  <p className="font-bold text-slate-900">Management / Koordinator</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900 border-t border-slate-400 inline-block px-6 pt-1.5 min-w-[180px]">
                    Koordinator SGBA
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Semen Gresik Basketball Academy
                  </p>
                </div>
              </div>
            </div>
          </div>
        </article>
      )}
    </div>
  );
};
