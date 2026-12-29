import React, { useCallback, useEffect, useState } from 'react';
import { Menu, ScanBarcode } from 'lucide-react';
import type {
  AttendanceLog,
  AuthSession,
  CoachAttendanceLog,
  CoachPayrollRecord,
  CoachProfile,
  Evaluation,
  GalleryTab,
  MediaItem,
  NavigationIntent,
  NavPage,
  Personnel,
  Quarter,
  SkillParamKey,
  Student,
  StudentDocument,
  StudentPhotoMap,
  TrainingSchedule,
  TuitionPayment,
  WaAutoConfig,
} from './types';
import { academyService, isSupabaseConfigured } from './services/academyService';
import { computeAge, getAutoKU } from './utils/calculations';
import { getCurrentYearWib } from './utils/wibTime';
import { AcademyLogo } from './components/AcademyLogo';
import { ArchivePage } from './components/ArchivePage';
import { BarcodeAttendancePage } from './components/BarcodeAttendancePage';
import { BarcodeLoginModal } from './components/BarcodeLoginModal';
import { BottomNav } from './components/BottomNav';
import { CoachAttendancePage } from './components/CoachAttendancePage';
import { CoachInputPage } from './components/CoachInputPage';
import { CoachPayrollPage } from './components/CoachPayrollPage';
import { CoachSchedulePage } from './components/CoachSchedulePage';
import { DatabasePage } from './components/DatabasePage';
import { FinancialReportPage } from './components/FinancialReportPage';
import { GallerySchedulePage } from './components/GallerySchedulePage';
import { KuEvaluationPage } from './components/KuEvaluationPage';
import { LiveWibClock } from './components/LiveWibClock';
import { OverviewPage } from './components/OverviewPage';
import { PermitAttendancePage } from './components/PermitAttendancePage';
import { PersonnelPage } from './components/PersonnelPage';
import { ReportCardPage } from './components/ReportCardPage';
import { RosterPage } from './components/RosterPage';
import { canRoleAccessPage, Sidebar } from './components/Sidebar';
import { Toast, type ToastMessage } from './components/Toast';
import { TuitionPage } from './components/TuitionPage';

const PAGE_META: Record<NavPage, { title: string; breadcrumb: string }> = {
  overview: { title: 'Overview & Dashboard', breadcrumb: 'Overview' },
  'coach-input': { title: 'Input Raport (Penilaian & Parameter)', breadcrumb: 'Input Raport' },
  'ku-evaluation': { title: 'Evaluasi Siswa', breadcrumb: 'Evaluasi Siswa' },
  roster: { title: 'Roaster Siswa per Kelompok Umur', breadcrumb: 'Roaster Siswa' },
  'barcode-attendance': { title: 'Absensi Siswa Harian', breadcrumb: 'Absensi Siswa' },
  'absensi-izin': { title: 'Absensi Izin Siswa', breadcrumb: 'Absensi Izin' },
  'coach-attendance': { title: 'Absensi Pelatih SGBA', breadcrumb: 'Absensi Pelatih' },
  'coach-payroll': { title: 'Pembayaran & Laporan Pelatih', breadcrumb: 'Pembayaran Pelatih' },
  'financial-report': {
    title: 'Laporan Keuangan (Iuran & Payroll)',
    breadcrumb: 'Laporan Keuangan',
  },
  database: { title: 'Database & Search Siswa', breadcrumb: 'Database Siswa' },
  tuition: { title: 'Iuran Siswa & Tunggakan', breadcrumb: 'Iuran Siswa' },
  archive: { title: 'Arsip Dokumen Siswa', breadcrumb: 'Arsip Dokumen' },
  'report-card': { title: 'Raport Siswa (Siap Cetak A4)', breadcrumb: 'Raport Siswa' },
  gallery: { title: 'Galeri Media & Jadwal', breadcrumb: 'Galeri & Jadwal' },
  'coach-schedule': { title: 'Jadwal Pelatih (Coach)', breadcrumb: 'Jadwal Pelatih' },
  personnel: { title: 'Kelola Personil (Admin & Coach)', breadcrumb: 'Kelola Personil' },
};

export function App() {
  const [initial] = useState(() => academyService.loadAll());
  const [students, setStudents] = useState<Student[]>(initial.students);
  const [studentPhotos, setStudentPhotos] = useState<StudentPhotoMap>(
    initial.studentPhotos
  );
  const [evaluations, setEvaluations] = useState<Evaluation[]>(initial.evaluations);
  const [documents, setDocuments] = useState<StudentDocument[]>(initial.documents);
  const [media, setMedia] = useState<MediaItem[]>(initial.media);
  const [schedules, setSchedules] = useState<TrainingSchedule[]>(initial.schedules);
  const [personnel, setPersonnel] = useState<Personnel[]>(initial.personnel);
  const [payments, setPayments] = useState<TuitionPayment[]>(initial.payments);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>(
    initial.attendanceLogs
  );
  const [coachProfiles, setCoachProfiles] = useState<CoachProfile[]>(
    initial.coachProfiles
  );
  const [coachAttendanceLogs, setCoachAttendanceLogs] = useState<CoachAttendanceLog[]>(
    initial.coachAttendanceLogs
  );
  const [coachPayroll, setCoachPayroll] = useState<CoachPayrollRecord[]>(
    initial.coachPayroll
  );
  const [visibleReportParams, setVisibleReportParams] = useState<SkillParamKey[]>(
    initial.visibleReportParams
  );
  const [waAutoConfig, setWaAutoConfig] = useState<WaAutoConfig>(initial.waAutoConfig);

  const [authSession, setAuthSession] = useState<AuthSession>(() =>
    academyService.getAuthSession()
  );
  const [coachName, setCoachName] = useState<string>(() => academyService.getCoachName());
  const [activePage, setActivePage] = useState<NavPage>(() =>
    academyService.getAuthSession().role === 'Coach' ? 'coach-input' : 'overview'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginPromptReason, setLoginPromptReason] = useState<string | undefined>();

  // Cross-page navigation focus state
  const [focusStudentId, setFocusStudentId] = useState<string | undefined>();
  const [focusDocId, setFocusDocId] = useState<string | undefined>();
  const [focusYear, setFocusYear] = useState<string | undefined>();
  const [focusQuarter, setFocusQuarter] = useState<Quarter | undefined>();
  const [focusGalleryTab, setFocusGalleryTab] = useState<GalleryTab | undefined>();

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const role = authSession.role;
  const isStaff = role === 'Admin' || role === 'Coach';

  // Persist changes to localStorage
  useEffect(() => academyService.saveStudents(students), [students]);
  useEffect(() => academyService.saveStudentPhotos(studentPhotos), [studentPhotos]);
  useEffect(() => academyService.saveEvaluations(evaluations), [evaluations]);
  useEffect(() => academyService.saveDocuments(documents), [documents]);
  useEffect(() => academyService.saveMedia(media), [media]);
  useEffect(() => academyService.saveSchedules(schedules), [schedules]);
  useEffect(() => academyService.savePersonnel(personnel), [personnel]);
  useEffect(() => academyService.savePayments(payments), [payments]);
  useEffect(() => academyService.saveAttendanceLogs(attendanceLogs), [attendanceLogs]);
  useEffect(() => academyService.saveCoachProfiles(coachProfiles), [coachProfiles]);
  useEffect(
    () => academyService.saveCoachAttendanceLogs(coachAttendanceLogs),
    [coachAttendanceLogs]
  );
  useEffect(() => academyService.saveCoachPayroll(coachPayroll), [coachPayroll]);
  useEffect(
    () => academyService.saveVisibleReportParams(visibleReportParams),
    [visibleReportParams]
  );
  useEffect(() => academyService.saveWaAutoConfig(waAutoConfig), [waAutoConfig]);
  useEffect(() => academyService.setAuthSession(authSession), [authSession]);
  useEffect(() => academyService.setCoachName(coachName), [coachName]);

  // Sync all 13 tables from Supabase on load, auto-upload existing website data if Supabase tables are still empty,
  // and keep every table updated automatically via Unified Realtime WebSocket & periodic sync.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;

    academyService
      .fetchAllRemote()
      .then(async (snap) => {
        if (cancelled || !snap) return;

        // First-time connection: automatically save existing website data into any empty Supabase tables
        if (!snap.initialSyncCompleted) {
          await academyService.syncExistingDataToSupabase(initial, snap);
        }

        if (cancelled) return;
        const authoritative = Boolean(snap.initialSyncCompleted);

        if (snap.students && (authoritative || snap.students.length > 0)) {
          setStudents(snap.students);
        }
        if (
          snap.studentPhotos &&
          (authoritative || Object.keys(snap.studentPhotos).length > 0)
        ) {
          setStudentPhotos(snap.studentPhotos);
        }
        if (snap.evaluations && (authoritative || snap.evaluations.length > 0)) {
          setEvaluations(snap.evaluations);
        }
        if (snap.documents && (authoritative || snap.documents.length > 0)) {
          setDocuments(snap.documents);
        }
        if (snap.media && (authoritative || snap.media.length > 0)) {
          setMedia(snap.media);
        }
        if (snap.schedules && (authoritative || snap.schedules.length > 0)) {
          setSchedules(snap.schedules);
        }
        if (snap.personnel && (authoritative || snap.personnel.length > 0)) {
          setPersonnel(snap.personnel);
        }
        if (snap.payments && (authoritative || snap.payments.length > 0)) {
          setPayments(snap.payments);
        }
        if (
          snap.attendanceLogs &&
          (authoritative || snap.attendanceLogs.length > 0)
        ) {
          setAttendanceLogs(snap.attendanceLogs);
        }
        if (
          snap.coachProfiles &&
          (authoritative || snap.coachProfiles.length > 0)
        ) {
          setCoachProfiles(snap.coachProfiles);
        }
        if (
          snap.coachAttendanceLogs &&
          (authoritative || snap.coachAttendanceLogs.length > 0)
        ) {
          setCoachAttendanceLogs(snap.coachAttendanceLogs);
        }
        if (snap.coachPayroll && (authoritative || snap.coachPayroll.length > 0)) {
          setCoachPayroll(snap.coachPayroll);
        }
        if (snap.visibleReportParams) {
          setVisibleReportParams(snap.visibleReportParams);
        }
        if (snap.waAutoConfig) {
          setWaAutoConfig(snap.waAutoConfig);
        }
      })
      .catch((err) => {
        console.warn('Gagal memuat data dari Supabase, menggunakan fallback lokal:', err);
      });

    const unsubscribeRealtime = academyService.subscribeAllRealtime({
      onStudents: (rows) => !cancelled && setStudents(rows),
      onStudentPhotos: (map) => !cancelled && setStudentPhotos(map),
      onEvaluations: (rows) => !cancelled && setEvaluations(rows),
      onDocuments: (rows) => !cancelled && setDocuments(rows),
      onMedia: (rows) => !cancelled && setMedia(rows),
      onSchedules: (rows) => !cancelled && setSchedules(rows),
      onPersonnel: (rows) => !cancelled && setPersonnel(rows),
      onPayments: (rows) => !cancelled && setPayments(rows),
      onAttendanceLogs: (rows) => !cancelled && setAttendanceLogs(rows),
      onCoachProfiles: (rows) => !cancelled && setCoachProfiles(rows),
      onCoachAttendanceLogs: (rows) => !cancelled && setCoachAttendanceLogs(rows),
      onCoachPayroll: (rows) => !cancelled && setCoachPayroll(rows),
      onAppSettings: (settings) => {
        if (cancelled) return;
        if (settings.visibleReportParams) {
          setVisibleReportParams(settings.visibleReportParams);
        }
        if (settings.waAutoConfig) {
          setWaAutoConfig(settings.waAutoConfig);
        }
      },
    });

    return () => {
      cancelled = true;
      unsubscribeRealtime();
    };
  }, []);

  // Guard: keep current page strictly within role permissions
  useEffect(() => {
    if (!canRoleAccessPage(role, activePage)) {
      setActivePage(role === 'Coach' ? 'coach-input' : 'overview');
    }
  }, [role, activePage]);

  const notify = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    const id = String(Date.now());
    setToast({ id, text, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const openLoginModal = useCallback((reason?: string) => {
    setLoginPromptReason(reason);
    setLoginModalOpen(true);
  }, []);

  const handleLockedMenuClick = useCallback(
    (label: string) => {
      if (role === 'Coach') {
        notify(
          `Akses ditolak: Menu "${label}" khusus Admin. Menu Iuran Siswa, Arsip Dokumen, dan Kelola Personil hanya dapat diakses oleh Admin.`,
          'error'
        );
        return;
      }
      const msg = 'Menu ini khusus Admin & Coach. Silakan masuk dengan barcode.';
      notify(msg, 'error');
      openLoginModal(msg);
    },
    [role, notify, openLoginModal]
  );

  const handleLoginSuccess = useCallback(
    (person: Personnel) => {
      setAuthSession({ role: person.role, personnel: person });
      if (person.role === 'Coach') {
        setCoachName(person.nama);
        setActivePage('coach-input');
      }
      setLoginModalOpen(false);
      setLoginPromptReason(undefined);
      notify(
        person.role === 'Coach'
          ? `Selamat datang, ${person.nama} (Coach). Anda diarahkan ke menu Input Raport.`
          : `Selamat datang, ${person.nama} (Admin). Seluruh menu telah dibuka.`,
        'success'
      );
    },
    [notify]
  );

  const handleLogout = useCallback(() => {
    academyService.clearAuthSession();
    setAuthSession({ role: 'Umum', personnel: null });
    setActivePage('overview');
    notify('Berhasil logout. Anda kembali ke mode Pengguna Umum.', 'success');
  }, [notify]);

  const handleNavigate = useCallback(
    (intent: NavigationIntent) => {
      if (!canRoleAccessPage(role, intent.page)) {
        const label = PAGE_META[intent.page]?.breadcrumb || intent.page;
        handleLockedMenuClick(label);
        return;
      }
      setActivePage(intent.page);
      setFocusStudentId(intent.studentNomorId);
      setFocusDocId(intent.documentId);
      setFocusYear(intent.tahunAjaran);
      setFocusQuarter(intent.quarter);
      setFocusGalleryTab(intent.galleryTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [role, handleLockedMenuClick]
  );

  // Upsert evaluation by unique_key AND sync tinggi_cm / berat_kg back to Database Siswa
  const handleSaveEvaluation = useCallback((evaluation: Evaluation) => {
    setEvaluations((prev) => {
      const idx = prev.findIndex((e) => e.unique_key === evaluation.unique_key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = evaluation;
        return next;
      }
      return [...prev, evaluation];
    });
    void academyService.upsertEvaluations([evaluation]);
    if (evaluation.tinggi_cm > 0 || evaluation.berat_kg > 0) {
      setStudents((prev) => {
        let changedStudent: Student | null = null;
        const next = prev.map((s) => {
          if (s.nomor_id !== evaluation.nomor_id) return s;
          changedStudent = {
            ...s,
            tinggi_cm: evaluation.tinggi_cm > 0 ? evaluation.tinggi_cm : s.tinggi_cm,
            berat_kg: evaluation.berat_kg > 0 ? evaluation.berat_kg : s.berat_kg,
          };
          return changedStudent;
        });
        if (changedStudent) {
          void academyService.upsertStudents([changedStudent]);
        }
        return next;
      });
    }
  }, []);

  const handleAddStudent = useCallback((student: Student) => {
    setStudents((prev) => [student, ...prev]);
    void academyService.upsertStudents([student]);
  }, []);

  const handleUpdateStudent = useCallback((student: Student) => {
    setStudents((prev) => prev.map((s) => (s.id === student.id ? student : s)));
    void academyService.upsertStudents([student]);
  }, []);

  const handleDeleteStudent = useCallback((id: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== id));
    void academyService.deleteStudentRecord(id);
  }, []);

  const handleSaveStudentPhoto = useCallback(
    (nomorId: string, photoDataUrl: string | null) => {
      setStudentPhotos((prev) => {
        const next = { ...prev };
        if (photoDataUrl) {
          next[nomorId] = photoDataUrl;
        } else {
          delete next[nomorId];
        }
        return next;
      });
      if (photoDataUrl) {
        void academyService.upsertStudentPhoto(nomorId, photoDataUrl);
      } else {
        void academyService.deleteStudentPhoto(nomorId);
      }
    },
    []
  );

  const handleImportStudents = useCallback((imported: Student[]) => {
    setStudents((prev) => {
      const map = new Map<string, Student>();
      prev.forEach((s) => map.set(s.nomor_id, s));
      const normalizedToSync: Student[] = [];
      imported.forEach((s) => {
        const existing = map.get(s.nomor_id);
        const merged = existing ? { ...s, id: existing.id } : s;
        map.set(s.nomor_id, merged);
        normalizedToSync.push(merged);
      });
      if (normalizedToSync.length > 0) {
        void academyService.upsertStudents(normalizedToSync);
      }
      return Array.from(map.values());
    });
  }, []);

  const handleSyncAutoKu = useCallback(() => {
    const curYear = getCurrentYearWib();
    setStudents((prev) => {
      const changed: Student[] = [];
      const next = prev.map((s) => {
        if (!s.tahun_kelahiran || s.tahun_kelahiran < 1990) return s;
        const nextAge = computeAge(s.tahun_kelahiran, curYear);
        const nextKu = getAutoKU(s.tahun_kelahiran, s.gender, curYear);
        if (s.kelompok !== nextKu || s.umur !== nextAge) {
          const updated = { ...s, umur: nextAge, kelompok: nextKu };
          changed.push(updated);
          return updated;
        }
        return s;
      });
      if (changed.length > 0) {
        void academyService.upsertStudents(changed);
      }
      return next;
    });
  }, []);

  const handleAddDocument = useCallback((doc: StudentDocument) => {
    setDocuments((prev) => [doc, ...prev]);
    void academyService.upsertDocument(doc);
  }, []);

  const handleDeleteDocument = useCallback((id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    void academyService.deleteDocumentRecord(id);
  }, []);

  const handleAddMedia = useCallback((item: MediaItem) => {
    setMedia((prev) => [item, ...prev]);
  }, []);

  const handleDeleteMedia = useCallback(async (id: string) => {
    await academyService.deleteMediaRecord(id);
    setMedia((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleAddSchedule = useCallback((schedule: TrainingSchedule) => {
    setSchedules((prev) => [...prev, schedule]);
    void academyService.upsertSchedule(schedule);
  }, []);

  const handleUpdateSchedule = useCallback((schedule: TrainingSchedule) => {
    setSchedules((prev) => prev.map((s) => (s.id === schedule.id ? schedule : s)));
    void academyService.upsertSchedule(schedule);
  }, []);

  const handleDeleteSchedule = useCallback((id: string) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
    void academyService.deleteScheduleRecord(id);
  }, []);

  const handleAddPersonnel = useCallback((person: Personnel) => {
    setPersonnel((prev) => [person, ...prev]);
    void academyService.upsertPersonnel(person);
  }, []);

  const handleDeletePersonnel = useCallback((id: string) => {
    setPersonnel((prev) => prev.filter((p) => p.id !== id));
    void academyService.deletePersonnelRecord(id);
  }, []);

  const handleUpsertPayment = useCallback((payment: TuitionPayment) => {
    setPayments((prev) => {
      const idx = prev.findIndex((p) => p.unique_key === payment.unique_key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = payment;
        return next;
      }
      return [...prev, payment];
    });
    void academyService.upsertTuitionPayments([payment]);
  }, []);

  const handleBulkUpsertPayments = useCallback(async (records: TuitionPayment[]) => {
    if (records.length === 0) return { syncedToSupabase: false };
    setPayments((prev) => {
      const map = new Map<string, TuitionPayment>();
      prev.forEach((p) => map.set(p.unique_key, p));
      records.forEach((r) => map.set(r.unique_key, r));
      return Array.from(map.values());
    });
    return academyService.upsertTuitionPayments(records);
  }, []);

  const handleDeletePayment = useCallback((uniqueKey: string) => {
    setPayments((prev) => prev.filter((p) => p.unique_key !== uniqueKey));
    void academyService.deleteTuitionPayment(uniqueKey);
  }, []);

  const handleAddAttendanceLog = useCallback((log: AttendanceLog) => {
    setAttendanceLogs((prev) => [log, ...prev]);
    void academyService.upsertAttendanceLog(log);
  }, []);

  const handleDeleteAttendanceLog = useCallback((id: string) => {
    setAttendanceLogs((prev) => prev.filter((l) => l.id !== id));
    void academyService.deleteAttendanceLogRecord(id);
  }, []);

  const handleUpdateCoachProfile = useCallback((coach: CoachProfile) => {
    setCoachProfiles((prev) => prev.map((c) => (c.id === coach.id ? coach : c)));
    void academyService.upsertCoachProfiles([coach]);
  }, []);

  const handleAddCoachAttendanceLog = useCallback((log: CoachAttendanceLog) => {
    setCoachAttendanceLogs((prev) => [log, ...prev]);
    void academyService.upsertCoachAttendanceLog(log);
  }, []);

  const handleDeleteCoachAttendanceLog = useCallback((id: string) => {
    setCoachAttendanceLogs((prev) => prev.filter((l) => l.id !== id));
    void academyService.deleteCoachAttendanceLogRecord(id);
  }, []);

  const handleUpsertCoachPayroll = useCallback((record: CoachPayrollRecord) => {
    setCoachPayroll((prev) => {
      const idx = prev.findIndex((r) => r.unique_key === record.unique_key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = record;
        return next;
      }
      return [...prev, record];
    });
    void academyService.upsertCoachPayrollRecords([record]);
  }, []);

  const handleBulkImportCoachPayroll = useCallback(
    (updatedCoaches: CoachProfile[], updatedRecords: CoachPayrollRecord[]) => {
      setCoachProfiles(updatedCoaches);
      setCoachPayroll((prev) => {
        const map = new Map<string, CoachPayrollRecord>();
        prev.forEach((r) => map.set(r.unique_key, r));
        updatedRecords.forEach((r) => map.set(r.unique_key, r));
        return Array.from(map.values());
      });
      void academyService.upsertCoachProfiles(updatedCoaches);
      void academyService.upsertCoachPayrollRecords(updatedRecords);
    },
    []
  );

  const handleChangeVisibleReportParams = useCallback((params: SkillParamKey[]) => {
    setVisibleReportParams(params);
    void academyService.upsertAppSetting('visible_report_params', params);
  }, []);

  const handleUpdateWaAutoConfig = useCallback((config: WaAutoConfig) => {
    setWaAutoConfig(config);
    void academyService.upsertAppSetting('wa_auto_config', config);
  }, []);

  const meta = PAGE_META[activePage];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      <Sidebar
        activePage={activePage}
        role={role}
        activePersonnel={authSession.personnel}
        onOpenLogin={openLoginModal}
        onLogout={handleLogout}
        onNavigate={handleNavigate}
        onLockedMenuClick={handleLockedMenuClick}
        students={students}
        documents={documents}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 lg:pl-72 flex flex-col min-h-screen">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 h-14 bg-[#142157] text-white px-4 flex items-center justify-between gap-2 border-b border-white/10 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 -ml-2 rounded-lg text-blue-100 hover:bg-[#1E327D]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <AcademyLogo size="sm" />
              <div className="min-w-0 leading-tight">
                <p className="text-sm font-extrabold tracking-wider text-white truncate">
                  SGBA
                </p>
                <p className="text-[9px] text-blue-200 truncate">
                  Semen Gresik Basketball Academy
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LiveWibClock compact />
            {isStaff ? (
              <span className="text-xs font-semibold text-white bg-[#1E327D] border border-white/15 px-2.5 py-1 rounded-lg shrink-0">
                {role}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => openLoginModal()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22] px-2.5 py-1.5 rounded-lg shrink-0"
              >
                <ScanBarcode className="w-3.5 h-3.5" />
                Masuk
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {/* Content Header */}
          <div className="flex items-start justify-between gap-4 mb-6 no-print">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#142157] tracking-tight">
                {meta.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                SGBA · Semen Gresik Basketball Academy / {meta.breadcrumb}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <LiveWibClock />
              {isStaff ? (
                <div className="hidden sm:block text-right bg-white border border-slate-200/80 shadow-sm rounded-xl px-4 py-2 shrink-0">
                  <p className="text-xs font-bold text-[#142157]">
                    {authSession.personnel?.nama || role}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {role} · {authSession.personnel?.barcode_code}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openLoginModal()}
                  className="hidden sm:inline-flex items-center gap-2 bg-white hover:bg-red-50 border border-slate-200/80 hover:border-[#C8232C] shadow-sm rounded-xl px-4 py-2.5 text-xs font-semibold text-[#142157] transition-colors shrink-0 whitespace-nowrap"
                >
                  <ScanBarcode className="w-4 h-4 text-[#C8232C]" />
                  Masuk Admin / Coach
                </button>
              )}
            </div>
          </div>

          {activePage === 'overview' && canRoleAccessPage(role, 'overview') && (
            <OverviewPage
              students={students}
              studentPhotos={studentPhotos}
              evaluations={evaluations}
              media={media}
              schedules={schedules}
              coachProfiles={coachProfiles}
              role={role}
              onNavigate={handleNavigate}
              onOpenLogin={() => openLoginModal()}
            />
          )}

          {activePage === 'coach-input' && canRoleAccessPage(role, 'coach-input') && (
            <CoachInputPage
              students={students}
              evaluations={evaluations}
              coachName={coachName}
              visibleReportParams={visibleReportParams}
              onChangeVisibleReportParams={handleChangeVisibleReportParams}
              onCoachNameChange={setCoachName}
              onSaveEvaluation={handleSaveEvaluation}
              onNavigate={handleNavigate}
              onNotify={notify}
              initialStudentId={focusStudentId}
              initialQuarter={focusQuarter}
            />
          )}

          {activePage === 'ku-evaluation' && canRoleAccessPage(role, 'ku-evaluation') && (
            <KuEvaluationPage
              students={students}
              evaluations={evaluations}
              onNavigate={handleNavigate}
              onNotify={notify}
            />
          )}

          {activePage === 'roster' && canRoleAccessPage(role, 'roster') && (
            <RosterPage
              students={students}
              studentPhotos={studentPhotos}
              evaluations={evaluations}
              visibleReportParams={visibleReportParams}
              onNavigate={handleNavigate}
              onNotify={notify}
            />
          )}

          {activePage === 'barcode-attendance' &&
            canRoleAccessPage(role, 'barcode-attendance') && (
              <BarcodeAttendancePage
                students={students}
                logs={attendanceLogs}
                schedules={schedules}
                recorderName={
                  role === 'Admin'
                    ? 'Administrator'
                    : authSession.personnel?.nama || coachName || 'Coach'
                }
                onAddLog={handleAddAttendanceLog}
                onDeleteLog={handleDeleteAttendanceLog}
                onNotify={notify}
              />
            )}

          {activePage === 'absensi-izin' && canRoleAccessPage(role, 'absensi-izin') && (
            <PermitAttendancePage
              students={students}
              studentPhotos={studentPhotos}
              logs={attendanceLogs}
              role={role}
              recorderName={
                role === 'Admin'
                  ? 'Administrator'
                  : role === 'Coach'
                    ? authSession.personnel?.nama || coachName || 'Coach'
                    : 'Portal Mandiri Siswa'
              }
              onAddLog={handleAddAttendanceLog}
              onDeleteLog={handleDeleteAttendanceLog}
              onNotify={notify}
            />
          )}

          {activePage === 'coach-attendance' &&
            canRoleAccessPage(role, 'coach-attendance') && (
              <CoachAttendancePage
                coaches={coachProfiles}
                logs={coachAttendanceLogs}
                role={role}
                recorderName={
                  role === 'Admin'
                    ? 'Administrator'
                    : authSession.personnel?.nama || coachName || 'Coach'
                }
                onAddLog={handleAddCoachAttendanceLog}
                onDeleteLog={handleDeleteCoachAttendanceLog}
                onNotify={notify}
              />
            )}

          {activePage === 'coach-payroll' && role === 'Admin' && (
            <CoachPayrollPage
              coaches={coachProfiles}
              attendanceLogs={coachAttendanceLogs}
              payrollRecords={coachPayroll}
              onUpdateCoachProfile={handleUpdateCoachProfile}
              onUpsertPayroll={handleUpsertCoachPayroll}
              onBulkImportPayroll={handleBulkImportCoachPayroll}
              onNotify={notify}
            />
          )}

          {activePage === 'financial-report' && role === 'Admin' && (
            <FinancialReportPage
              students={students}
              payments={payments}
              coaches={coachProfiles}
              coachAttendanceLogs={coachAttendanceLogs}
              coachPayroll={coachPayroll}
              onNavigate={handleNavigate}
              onNotify={notify}
            />
          )}

          {activePage === 'database' && canRoleAccessPage(role, 'database') && (
            <DatabasePage
              students={students}
              studentPhotos={studentPhotos}
              documents={documents}
              role={role}
              onAddStudent={handleAddStudent}
              onUpdateStudent={handleUpdateStudent}
              onDeleteStudent={handleDeleteStudent}
              onSaveStudentPhoto={handleSaveStudentPhoto}
              onImportStudents={handleImportStudents}
              onSyncAutoKu={handleSyncAutoKu}
              onNavigate={handleNavigate}
              onNotify={notify}
            />
          )}

          {activePage === 'archive' && canRoleAccessPage(role, 'archive') && (
            <ArchivePage
              students={students}
              documents={documents}
              role={role}
              onAddDocument={handleAddDocument}
              onDeleteDocument={handleDeleteDocument}
              onNavigate={handleNavigate}
              onNotify={notify}
              initialStudentId={focusStudentId}
              initialDocumentId={focusDocId}
            />
          )}

          {activePage === 'report-card' && canRoleAccessPage(role, 'report-card') && (
            <ReportCardPage
              students={students}
              studentPhotos={studentPhotos}
              evaluations={evaluations}
              attendanceLogs={attendanceLogs}
              role={role}
              visibleReportParams={visibleReportParams}
              onChangeVisibleReportParams={handleChangeVisibleReportParams}
              onNavigate={handleNavigate}
              onNotify={notify}
              initialStudentId={focusStudentId}
              initialYear={focusYear}
              initialQuarter={focusQuarter}
            />
          )}

          {activePage === 'gallery' && canRoleAccessPage(role, 'gallery') && (
            <GallerySchedulePage
              media={media}
              schedules={schedules}
              coachProfiles={coachProfiles}
              role={role}
              coachName={coachName}
              initialTab={focusGalleryTab}
              onAddMedia={handleAddMedia}
              onDeleteMedia={handleDeleteMedia}
              onAddSchedule={handleAddSchedule}
              onUpdateSchedule={handleUpdateSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onNotify={notify}
            />
          )}

          {activePage === 'coach-schedule' &&
            canRoleAccessPage(role, 'coach-schedule') && (
              <CoachSchedulePage
                schedules={schedules}
                personnel={personnel}
                onNotify={notify}
              />
            )}

          {activePage === 'tuition' && canRoleAccessPage(role, 'tuition') && (
            <TuitionPage
              students={students}
              studentPhotos={studentPhotos}
              payments={payments}
              role={role}
              actorName={authSession.personnel?.nama || role}
              waAutoConfig={waAutoConfig}
              onUpdateWaAutoConfig={handleUpdateWaAutoConfig}
              onUpdateStudent={handleUpdateStudent}
              onUpsertPayment={handleUpsertPayment}
              onBulkUpsertPayments={handleBulkUpsertPayments}
              onDeletePayment={handleDeletePayment}
              onNotify={notify}
            />
          )}

          {activePage === 'personnel' && canRoleAccessPage(role, 'personnel') && (
            <PersonnelPage
              personnel={personnel}
              activePersonnelId={authSession.personnel?.id || null}
              onAddPersonnel={handleAddPersonnel}
              onDeletePersonnel={handleDeletePersonnel}
              onLoginAsPersonnel={handleLoginSuccess}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <BottomNav
        activePage={activePage}
        role={role}
        onSelect={(page) => handleNavigate({ page })}
        onOpenLogin={() => openLoginModal()}
      />
      <BarcodeLoginModal
        open={loginModalOpen}
        personnel={personnel}
        promptReason={loginPromptReason}
        onClose={() => {
          setLoginModalOpen(false);
          setLoginPromptReason(undefined);
        }}
        onSuccess={handleLoginSuccess}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export default App;
