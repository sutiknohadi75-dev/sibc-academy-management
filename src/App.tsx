import React, { useCallback, useEffect, useState } from 'react';
import { Menu, ScanBarcode } from 'lucide-react';
import type {
  AttendanceLog,
  AuthSession,
  CoachAttendanceLog,
  CoachPayrollRecord,
  CoachProfile,
  CurriculumStoreState,
  CurriculumTab,
  CustomReportParameter,
  DispensationLetter,
  DispensationStoreState,
  Evaluation,
  GalleryTab,
  MediaItem,
  MonthlyCurriculumPlan,
  NavigationIntent,
  NavPage,
  Personnel,
  Quarter,
  SessionCurriculumPlan,
  SkillParamKey,
  Student,
  StudentDocument,
  StudentPhotoMap,
  TrainingSchedule,
  TuitionPayment,
  WaAutoConfig,
  WeeklyCurriculumPlan,
} from './types';
import {
  academyService,
  applyCustomScoresToEvaluations,
  applyMetaToCoaches,
  applyMetaToPersonnel,
  applyMetaToStudents,
  isSupabaseConfigured,
  type StudentExtraMeta,
} from './services/academyService';
import {
  calculateAgeOnDate,
  computeAge,
  getAutoKUFromBirthDate,
} from './utils/calculations';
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
import { CurriculumPage } from './components/CurriculumPage';
import { DatabasePage } from './components/DatabasePage';
import { DispensationPage } from './components/DispensationPage';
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
  dispensation: {
    title: 'Permohonan Dispensasi SGBC',
    breadcrumb: 'Permohonan Dispensasi',
  },
  'report-card': { title: 'Raport Siswa (Siap Cetak A4)', breadcrumb: 'Raport Siswa' },
  gallery: { title: 'Galeri Media & Jadwal', breadcrumb: 'Galeri & Jadwal' },
  curriculum: {
    title: 'Kurikulum Latihan per Kelompok Umur',
    breadcrumb: 'Kurikulum Latihan',
  },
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
  const [customReportParams, setCustomReportParams] = useState<CustomReportParameter[]>(
    initial.customReportParams
  );
  const [waAutoConfig, setWaAutoConfig] = useState<WaAutoConfig>(initial.waAutoConfig);
  const [dispensationState, setDispensationState] = useState<DispensationStoreState>(
    initial.dispensationState
  );
  const [curriculumState, setCurriculumState] = useState<CurriculumStoreState>(
    initial.curriculumState
  );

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
  const [focusCurriculumGroup, setFocusCurriculumGroup] = useState<string | undefined>();
  const [focusCurriculumTab, setFocusCurriculumTab] = useState<
    CurriculumTab | undefined
  >();
  const [focusScheduleId, setFocusScheduleId] = useState<string | undefined>();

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
  useEffect(
    () => academyService.saveCustomReportParams(customReportParams),
    [customReportParams]
  );
  useEffect(() => academyService.saveWaAutoConfig(waAutoConfig), [waAutoConfig]);
  useEffect(
    () => academyService.saveDispensationState(dispensationState),
    [dispensationState]
  );
  useEffect(
    () => academyService.saveCurriculumState(curriculumState),
    [curriculumState]
  );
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

        // Non-destructively integrate the 294-student Arsip SGBA CSV dataset AND linked operational tables
        // (evaluations, documents, tuition payments, attendance logs) with the existing Supabase database
        const integrated =
          await academyService.syncFullDatabaseIntegrationToSupabase(initial, snap);

        if (cancelled) return;
        const authoritative = Boolean(snap.initialSyncCompleted);

        const latestStudents =
          integrated.students && integrated.students.length > 0
            ? integrated.students
            : snap.students;
        const latestEvaluations =
          integrated.evaluations && integrated.evaluations.length > 0
            ? integrated.evaluations
            : snap.evaluations;
        const latestDocuments =
          integrated.documents && integrated.documents.length > 0
            ? integrated.documents
            : snap.documents;
        const latestPayments =
          integrated.payments && integrated.payments.length > 0
            ? integrated.payments
            : snap.payments;
        const latestAttendanceLogs =
          integrated.attendanceLogs && integrated.attendanceLogs.length > 0
            ? integrated.attendanceLogs
            : snap.attendanceLogs;

        if (latestStudents && latestStudents.length > 0) {
          setStudents(latestStudents);
        }
        if (
          snap.studentPhotos &&
          (authoritative || Object.keys(snap.studentPhotos).length > 0)
        ) {
          setStudentPhotos(snap.studentPhotos);
        }
        if (latestEvaluations && latestEvaluations.length > 0) {
          setEvaluations(latestEvaluations);
        }
        if (latestDocuments && latestDocuments.length > 0) {
          setDocuments(latestDocuments);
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
        if (latestPayments && latestPayments.length > 0) {
          setPayments(latestPayments);
        }
        if (latestAttendanceLogs && latestAttendanceLogs.length > 0) {
          setAttendanceLogs(latestAttendanceLogs);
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
        if (snap.customReportParams) {
          setCustomReportParams(snap.customReportParams);
        }
        if (snap.waAutoConfig) {
          setWaAutoConfig(snap.waAutoConfig);
        }
        if (snap.dispensationState) {
          setDispensationState(snap.dispensationState);
        }
        if (snap.curriculumState) {
          setCurriculumState(snap.curriculumState);
        }
      })
      .catch((err) => {
        console.warn('Gagal memuat data dari Supabase, menggunakan fallback lokal:', err);
      });

    const unsubscribeRealtime = academyService.subscribeAllRealtime({
      onStudents: (rows) => !cancelled && rows.length > 0 && setStudents(rows),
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
        if (settings.customReportParams) {
          setCustomReportParams(settings.customReportParams);
        }
        if (settings.customParamScoresMap) {
          setEvaluations((prev) =>
            applyCustomScoresToEvaluations(prev, settings.customParamScoresMap || {})
          );
        }
        if (settings.waAutoConfig) {
          setWaAutoConfig(settings.waAutoConfig);
        }
        if (settings.dispensationState) {
          setDispensationState(settings.dispensationState);
        }
        if (settings.curriculumState) {
          setCurriculumState(settings.curriculumState);
        }
        if (
          settings.birthDatesMap ||
          settings.kuManualMap ||
          settings.studentExtraMetaMap
        ) {
          setStudents((prev) =>
            applyMetaToStudents(
              prev,
              settings.birthDatesMap || {},
              settings.kuManualMap || {},
              settings.studentExtraMetaMap || {}
            )
          );
        }
        if (settings.birthDatesMap) {
          setCoachProfiles((prev) =>
            applyMetaToCoaches(prev, settings.birthDatesMap || {})
          );
        }
        if (settings.birthDatesMap || settings.personnelPhonesMap) {
          setPersonnel((prev) =>
            applyMetaToPersonnel(
              prev,
              settings.birthDatesMap || {},
              settings.personnelPhonesMap || {}
            )
          );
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
      setFocusCurriculumGroup(intent.curriculumGroup);
      setFocusCurriculumTab(intent.curriculumTab);
      setFocusScheduleId(intent.scheduleId);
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
    academyService.saveEvaluationCustomScores(
      evaluation.unique_key,
      evaluation.custom_scores
    );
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
    setStudents((prev) => [...prev, student]);
    academyService.saveBirthDatesMetaBulk({
      [`stu:${student.nomor_id}`]: student.tanggal_lahir,
    });
    academyService.saveKuManualMetaBulk({
      [student.nomor_id]: student.ku_manual,
    });
    academyService.saveStudentExtraMetaBulk({
      [student.nomor_id]: {
        no_urut: student.no_urut,
        kelas: student.kelas,
        nama_jersey: student.nama_jersey,
        size_jersey: student.size_jersey,
      },
    });
    void academyService.upsertStudents([student]);
  }, []);

  const handleUpdateStudent = useCallback((student: Student) => {
    setStudents((prev) => prev.map((s) => (s.id === student.id ? student : s)));
    academyService.saveBirthDatesMetaBulk({
      [`stu:${student.nomor_id}`]: student.tanggal_lahir,
    });
    academyService.saveKuManualMetaBulk({
      [student.nomor_id]: student.ku_manual,
    });
    academyService.saveStudentExtraMetaBulk({
      [student.nomor_id]: {
        no_urut: student.no_urut,
        kelas: student.kelas,
        nama_jersey: student.nama_jersey,
        size_jersey: student.size_jersey,
      },
    });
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
      const birthMeta: Record<string, string | undefined> = {};
      const kuManualMeta: Record<string, string | undefined> = {};
      const extraMeta: Record<string, StudentExtraMeta> = {};

      imported.forEach((s) => {
        const existing = map.get(s.nomor_id);
        const merged: Student = existing
          ? {
              ...existing,
              ...s,
              id: existing.id,
              no_urut: s.no_urut ?? existing.no_urut,
              tanggal_lahir: s.tanggal_lahir ?? existing.tanggal_lahir,
              ku_manual: s.ku_manual ?? existing.ku_manual,
              kelas: s.kelas !== undefined ? s.kelas : existing.kelas,
              nama_jersey:
                s.nama_jersey !== undefined ? s.nama_jersey : existing.nama_jersey,
              size_jersey:
                s.size_jersey !== undefined ? s.size_jersey : existing.size_jersey,
            }
          : s;
        map.set(s.nomor_id, merged);
        normalizedToSync.push(merged);
        if (merged.tanggal_lahir) {
          birthMeta[`stu:${merged.nomor_id}`] = merged.tanggal_lahir;
        }
        if (merged.ku_manual !== undefined) {
          kuManualMeta[merged.nomor_id] = merged.ku_manual;
        }
        extraMeta[merged.nomor_id] = {
          no_urut: merged.no_urut,
          kelas: merged.kelas,
          nama_jersey: merged.nama_jersey,
          size_jersey: merged.size_jersey,
        };
      });

      if (Object.keys(birthMeta).length > 0) {
        academyService.saveBirthDatesMetaBulk(birthMeta);
      }
      if (Object.keys(kuManualMeta).length > 0) {
        academyService.saveKuManualMetaBulk(kuManualMeta);
      }
      if (Object.keys(extraMeta).length > 0) {
        academyService.saveStudentExtraMetaBulk(extraMeta);
      }
      if (normalizedToSync.length > 0) {
        void academyService.upsertStudents(normalizedToSync);
      }
      return Array.from(map.values()).sort(
        (a, b) => (a.no_urut ?? 999999) - (b.no_urut ?? 999999)
      );
    });
  }, []);

  const handleSyncAutoKu = useCallback(() => {
    const now = new Date();
    setStudents((prev) => {
      const changed: Student[] = [];
      const next = prev.map((s) => {
        const nextAge = calculateAgeOnDate(s.tanggal_lahir, now, s.tahun_kelahiran);
        if (nextAge === null) {
          return s;
        }
        const nextKu = s.ku_manual?.trim()
          ? s.kelompok
          : getAutoKUFromBirthDate(s.tanggal_lahir, s.gender, s.tahun_kelahiran, now);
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
    academyService.saveBirthDatesMetaBulk({
      [`per:${person.id}`]: person.tanggal_lahir,
    });
    academyService.savePersonnelPhoneMeta(person.id, person.no_telepon);
    void academyService.upsertPersonnel(person);
  }, []);

  const handleUpdatePersonnel = useCallback((person: Personnel) => {
    setPersonnel((prev) => prev.map((p) => (p.id === person.id ? person : p)));
    academyService.saveBirthDatesMetaBulk({
      [`per:${person.id}`]: person.tanggal_lahir,
    });
    academyService.savePersonnelPhoneMeta(person.id, person.no_telepon);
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
    setAttendanceLogs((prev) => {
      const existingIdx = prev.findIndex(
        (l) =>
          l.id === log.id ||
          (l.nomor_id === log.nomor_id && l.tanggal === log.tanggal)
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = log;
        return next;
      }
      return [log, ...prev];
    });
    void academyService.upsertAttendanceLog(log);
  }, []);

  const handleAddAttendanceLogsBulk = useCallback((newLogs: AttendanceLog[]) => {
    if (newLogs.length === 0) return;
    setAttendanceLogs((prev) => {
      const incomingByKey = new Map<string, AttendanceLog>();
      newLogs.forEach((l) => incomingByKey.set(`${l.nomor_id}__${l.tanggal}`, l));
      const remaining = prev.filter(
        (l) => !incomingByKey.has(`${l.nomor_id}__${l.tanggal}`)
      );
      return [...newLogs, ...remaining];
    });
    void academyService.upsertAttendanceLogs(newLogs);
  }, []);

  const handleDeleteAttendanceLog = useCallback((id: string) => {
    setAttendanceLogs((prev) => prev.filter((l) => l.id !== id));
    void academyService.deleteAttendanceLogRecord(id);
  }, []);

  const handleUpdateCoachProfile = useCallback((coach: CoachProfile) => {
    setCoachProfiles((prev) => prev.map((c) => (c.id === coach.id ? coach : c)));
    academyService.saveBirthDatesMetaBulk({
      [`coach:${coach.id}`]: coach.tanggal_lahir,
    });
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

  const handleDeleteCoachPayroll = useCallback((id: string) => {
    setCoachPayroll((prev) => prev.filter((r) => r.id !== id));
    void academyService.deleteCoachPayrollRecord(id);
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

  const handleChangeCustomReportParams = useCallback(
    (params: CustomReportParameter[]) => {
      setCustomReportParams(params);
      void academyService.upsertAppSetting('custom_report_params', params);
    },
    []
  );

  const handleUpdateWaAutoConfig = useCallback((config: WaAutoConfig) => {
    setWaAutoConfig(config);
    void academyService.upsertAppSetting('wa_auto_config', config);
  }, []);

  const handleSaveDispensationLetter = useCallback(
    (letter: DispensationLetter, isNew: boolean) => {
      setDispensationState((prev) => {
        const nextLetters = isNew
          ? [letter, ...prev.letters]
          : prev.letters.map((item) => (item.id === letter.id ? letter : item));
        const nextLastSeq = Math.max(prev.lastSeq, letter.nomor_urut, 151);
        const nextState: DispensationStoreState = {
          lastSeq: nextLastSeq,
          letters: nextLetters,
        };
        void academyService.upsertAppSetting('dispensation_letters_state', nextState);
        return nextState;
      });
    },
    []
  );

  const handleDeleteDispensationLetter = useCallback((id: string) => {
    setDispensationState((prev) => {
      const nextState: DispensationStoreState = {
        lastSeq: prev.lastSeq,
        letters: prev.letters.filter((item) => item.id !== id),
      };
      void academyService.upsertAppSetting('dispensation_letters_state', nextState);
      return nextState;
    });
  }, []);

  const handleSaveMonthlyCurriculum = useCallback((plan: MonthlyCurriculumPlan) => {
    setCurriculumState((prev) => {
      const exists = prev.monthly.some((m) => m.id === plan.id);
      const nextMonthly = exists
        ? prev.monthly.map((m) => (m.id === plan.id ? plan : m))
        : [plan, ...prev.monthly];
      const nextState: CurriculumStoreState = { ...prev, monthly: nextMonthly };
      void academyService.upsertAppSetting('training_curriculum_state', nextState);
      return nextState;
    });
  }, []);

  const handleDeleteMonthlyCurriculum = useCallback((id: string) => {
    setCurriculumState((prev) => {
      const nextState: CurriculumStoreState = {
        ...prev,
        monthly: prev.monthly.filter((m) => m.id !== id),
      };
      void academyService.upsertAppSetting('training_curriculum_state', nextState);
      return nextState;
    });
  }, []);

  const handleSaveWeeklyCurriculum = useCallback((plan: WeeklyCurriculumPlan) => {
    setCurriculumState((prev) => {
      const exists = prev.weekly.some((w) => w.id === plan.id);
      const nextWeekly = exists
        ? prev.weekly.map((w) => (w.id === plan.id ? plan : w))
        : [plan, ...prev.weekly];
      const nextState: CurriculumStoreState = { ...prev, weekly: nextWeekly };
      void academyService.upsertAppSetting('training_curriculum_state', nextState);
      return nextState;
    });
  }, []);

  const handleDeleteWeeklyCurriculum = useCallback((id: string) => {
    setCurriculumState((prev) => {
      const nextState: CurriculumStoreState = {
        ...prev,
        weekly: prev.weekly.filter((w) => w.id !== id),
      };
      void academyService.upsertAppSetting('training_curriculum_state', nextState);
      return nextState;
    });
  }, []);

  const handleSaveSessionCurriculum = useCallback((plan: SessionCurriculumPlan) => {
    setCurriculumState((prev) => {
      const exists = prev.sessions.some((s) => s.id === plan.id);
      const nextSessions = exists
        ? prev.sessions.map((s) => (s.id === plan.id ? plan : s))
        : [plan, ...prev.sessions];
      const nextState: CurriculumStoreState = { ...prev, sessions: nextSessions };
      void academyService.upsertAppSetting('training_curriculum_state', nextState);
      return nextState;
    });
  }, []);

  const handleDeleteSessionCurriculum = useCallback((id: string) => {
    setCurriculumState((prev) => {
      const nextState: CurriculumStoreState = {
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== id),
      };
      void academyService.upsertAppSetting('training_curriculum_state', nextState);
      return nextState;
    });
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
              personnel={personnel}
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
              customReportParams={customReportParams}
              onChangeVisibleReportParams={handleChangeVisibleReportParams}
              onChangeCustomReportParams={handleChangeCustomReportParams}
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
                studentPhotos={studentPhotos}
                logs={attendanceLogs}
                schedules={schedules}
                recorderName={
                  role === 'Admin'
                    ? 'Administrator'
                    : authSession.personnel?.nama || coachName || 'Coach'
                }
                onAddLog={handleAddAttendanceLog}
                onBulkAddLogs={handleAddAttendanceLogsBulk}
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
              onDeletePayroll={handleDeleteCoachPayroll}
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

          {activePage === 'dispensation' &&
            canRoleAccessPage(role, 'dispensation') && (
              <DispensationPage
                students={students}
                store={dispensationState}
                actorName={authSession.personnel?.nama || role}
                onSaveLetter={handleSaveDispensationLetter}
                onDeleteLetter={handleDeleteDispensationLetter}
                onNotify={notify}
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
              customReportParams={customReportParams}
              onChangeVisibleReportParams={handleChangeVisibleReportParams}
              onChangeCustomReportParams={handleChangeCustomReportParams}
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
              curriculum={curriculumState}
              role={role}
              coachName={coachName}
              initialTab={focusGalleryTab}
              onAddMedia={handleAddMedia}
              onDeleteMedia={handleDeleteMedia}
              onAddSchedule={handleAddSchedule}
              onUpdateSchedule={handleUpdateSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onNavigate={handleNavigate}
              onNotify={notify}
            />
          )}

          {activePage === 'curriculum' && canRoleAccessPage(role, 'curriculum') && (
            <CurriculumPage
              curriculum={curriculumState}
              schedules={schedules}
              role={role}
              actorName={authSession.personnel?.nama || role}
              initialGroup={focusCurriculumGroup}
              initialTab={focusCurriculumTab}
              initialScheduleId={focusScheduleId}
              onSaveMonthly={handleSaveMonthlyCurriculum}
              onDeleteMonthly={handleDeleteMonthlyCurriculum}
              onSaveWeekly={handleSaveWeeklyCurriculum}
              onDeleteWeekly={handleDeleteWeeklyCurriculum}
              onSaveSession={handleSaveSessionCurriculum}
              onDeleteSession={handleDeleteSessionCurriculum}
              onNavigate={handleNavigate}
              onNotify={notify}
            />
          )}

          {activePage === 'coach-schedule' &&
            canRoleAccessPage(role, 'coach-schedule') && (
              <CoachSchedulePage
                schedules={schedules}
                personnel={personnel}
                curriculum={curriculumState}
                onNavigate={handleNavigate}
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
              onUpdatePersonnel={handleUpdatePersonnel}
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
