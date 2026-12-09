import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { BulananTab } from './components/BulananTab';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardTab } from './components/DashboardTab';
import { DatabaseTab } from './components/DatabaseTab';
import { HarianTab } from './components/HarianTab';
import { LoginScreen } from './components/LoginScreen';
import { LogoWebTab } from './components/LogoWebTab';
import { PetunjukTab } from './components/PetunjukTab';
import { RaporTab } from './components/RaporTab';
import { RekapKepsekTab } from './components/RekapKepsekTab';
import { Sidebar } from './components/Sidebar';
import { StatusAjuanTab } from './components/StatusAjuanTab';
import { SupabaseConfigTab } from './components/SupabaseConfigTab';
import { VerifikasiTab } from './components/VerifikasiTab';
import { ASPEK_NAMES } from './data/seedData';
import type {
  AkunPengguna,
  CatatanHarian,
  EraporDatabase,
  Jenjang,
  MonthlyScoreEntry,
  Pejabat,
  SchoolIdentity,
  SessionUser,
  Siswa,
  SupabaseConfig,
  TabKey,
  WorkflowStatus,
} from './types/erapor';
import {
  buildRekapOverview,
  extractAspekDefs,
  filterSiswaByRole,
  getParsedMenuPerms,
  getParsedScaleConfig,
  mergeImportedAkunRows,
  mergeImportedIndikatorRows,
  mergeImportedPejabatRows,
  mergeImportedSiswaRows,
} from './utils/scoring';
import {
  addCatatanHarian,
  authenticateUser,
  clearPersistedSession,
  clearSupabaseConfig,
  deleteAkunByUsername,
  deleteCatatanHarianById,
  deleteIndikatorItem,
  deletePejabatById,
  deleteSiswaByNis,
  loadDatabase,
  loadSavedSession,
  loadSupabaseConfig,
  persistSession,
  pruneOrphanScoresByIndikator,
  recalculateCachedScoresForDb,
  reconcileSessionUser,
  sanitizeDatabase,
  saveDatabase,
  saveStudentAssessmentToDb,
  saveSupabaseConfig,
  seedSampleStudentsToDb,
  STORAGE_KEY,
  SUPABASE_KEY,
  syncMasterIndikatorToDb,
  updateSchoolIdentity,
  updateSiswaPhoto,
  updateStudentWorkflowInDb,
  upsertAkun,
  upsertIndikator,
  upsertPejabat,
  upsertSiswa,
} from './utils/storage';
import {
  pullDatabaseFromSupabase,
  pushDatabaseToSupabase,
  testSupabaseConnection,
  validateSupabaseConfig,
} from './utils/supabaseSync';

const ALL_TABS: TabKey[] = [
  'dashboard',
  'petunjuk',
  'database',
  'harian',
  'bulanan',
  'status_ajuan',
  'verifikasi',
  'rekap_kepsek',
  'rapor',
  'logo_web',
  'supabase',
];

const IDLE_TIMEOUT_MS = 5 * 60 * 1000;

export default function App() {
  const [db, setDb] = useState<EraporDatabase>(() => loadDatabase());
  const [currentUser, setCurrentUser] = useState<SessionUser | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const adminUser: SessionUser = {
        Username: 'admin',
        Role: 'ADMIN',
        ID_Pejabat: 'PJ-02',
        Nama_Tampilan: 'Administrator Asrama',
      };
      persistSession(adminUser);
      return adminUser;
    }
    const saved = loadSavedSession();
    if (saved && Date.now() - saved.lastActivity < IDLE_TIMEOUT_MS) {
      return saved.user;
    }
    return null;
  });

  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [selectedStudentNis, setSelectedStudentNis] = useState<string>('');
  const [raporSemester, setRaporSemester] = useState<string>(db.school.Semester || 'Ganjil');
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());
  const [cloudBootstrapped, setCloudBootstrapped] = useState(false);
  const skipNextAutoPushRef = useRef(true);
  const lastSyncedDbJsonRef = useRef<string>('');
  const hasPendingLocalChangeRef = useRef(false);
  const isSyncingCloudRef = useRef(false);
  const pendingCloudPushRef = useRef(false);
  const localMutationSeqRef = useRef(0);
  const lastPullAtRef = useRef(0);
  const dbRef = useRef(db);
  const supabaseConfigRef = useRef(supabaseConfig);
  dbRef.current = db;
  supabaseConfigRef.current = supabaseConfig;
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    message: string;
    onConfirm: () => void;
  }>({ open: false, message: '', onConfirm: () => {} });

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3400);
  }, []);

  const askConfirm = useCallback((message: string, onConfirm: () => void) => {
    setConfirmDialog({ open: true, message, onConfirm });
  }, []);

  const flushCloudPush = useCallback(async () => {
    const cfg = supabaseConfigRef.current;
    if (!cfg.autoSync || !validateSupabaseConfig(cfg).valid) return;
    if (isSyncingCloudRef.current) {
      pendingCloudPushRef.current = true;
      return;
    }
    pendingCloudPushRef.current = false;
    const snapshot = dbRef.current;
    const snapshotJson = JSON.stringify(snapshot);
    if (snapshotJson === lastSyncedDbJsonRef.current) {
      hasPendingLocalChangeRef.current = false;
      return;
    }
    isSyncingCloudRef.current = true;
    try {
      const res = await pushDatabaseToSupabase(cfg, snapshot);
      if (res.ok) {
        lastSyncedDbJsonRef.current = snapshotJson;
        if (JSON.stringify(dbRef.current) === snapshotJson) {
          hasPendingLocalChangeRef.current = false;
        } else {
          pendingCloudPushRef.current = true;
        }
        const updatedCfg = {
          ...supabaseConfigRef.current,
          lastSyncAt: new Date().toISOString(),
        };
        saveSupabaseConfig(updatedCfg);
        setSupabaseConfig(updatedCfg);
      }
    } finally {
      isSyncingCloudRef.current = false;
      if (pendingCloudPushRef.current) {
        pendingCloudPushRef.current = false;
        window.setTimeout(() => {
          void flushCloudPush();
        }, 200);
      }
    }
  }, []);

  const syncPullFromCloud = useCallback(
    async (
      cfg: SupabaseConfig,
      options: { force?: boolean; currentFallback?: EraporDatabase } = {}
    ): Promise<EraporDatabase | null> => {
      if (!validateSupabaseConfig(cfg).valid) return null;
      if (
        !options.force &&
        (isSyncingCloudRef.current ||
          hasPendingLocalChangeRef.current ||
          pendingCloudPushRef.current)
      ) {
        return null;
      }
      const seqAtStart = localMutationSeqRef.current;
      isSyncingCloudRef.current = true;
      try {
        const baseDb = options.currentFallback || dbRef.current;
        const res = await pullDatabaseFromSupabase(cfg, baseDb);
        lastPullAtRef.current = Date.now();
        if (!res.ok || !res.db) return null;
        if (
          seqAtStart !== localMutationSeqRef.current ||
          hasPendingLocalChangeRef.current ||
          pendingCloudPushRef.current
        ) {
          return null;
        }
        const cleaned = sanitizeDatabase(res.db);
        const cleanedJson = JSON.stringify(cleaned);
        lastSyncedDbJsonRef.current = cleanedJson;
        hasPendingLocalChangeRef.current = false;
        if (cleanedJson !== JSON.stringify(dbRef.current)) {
          skipNextAutoPushRef.current = true;
          saveDatabase(cleaned);
          setDb(cleaned);
          if (cleaned.school.Semester) {
            setRaporSemester(cleaned.school.Semester);
          }
        }
        return cleaned;
      } finally {
        isSyncingCloudRef.current = false;
        if (pendingCloudPushRef.current) {
          pendingCloudPushRef.current = false;
          window.setTimeout(() => {
            void flushCloudPush();
          }, 200);
        }
      }
    },
    [flushCloudPush]
  );

  // Update browser document title when school brand changes
  useEffect(() => {
    document.title =
      db.school.Judul_Web || 'E-Rapor Asrama Sekolah Rakyat Terintegrasi 16 Bandung';
  }, [db.school.Judul_Web]);

  // Initial pull from Supabase on startup so any device reads the live cloud database immediately
  useEffect(() => {
    let cancelled = false;
    if (!validateSupabaseConfig(supabaseConfig).valid) {
      setCloudBootstrapped(true);
      return;
    }
    setCloudBootstrapped(false);
    (async () => {
      const pulled = await syncPullFromCloud(supabaseConfig, {
        force: true,
        currentFallback: loadDatabase(),
      });
      if (cancelled) return;
      if (!pulled && !lastSyncedDbJsonRef.current) {
        lastSyncedDbJsonRef.current = JSON.stringify(dbRef.current);
      }
      skipNextAutoPushRef.current = true;
      setCloudBootstrapped(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabaseConfig.url, supabaseConfig.anonKey, syncPullFromCloud]);

  // Cross-tab localStorage sync on the same device
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = sanitizeDatabase(JSON.parse(e.newValue) as EraporDatabase);
          const parsedJson = JSON.stringify(parsed);
          if (parsedJson !== JSON.stringify(dbRef.current)) {
            lastSyncedDbJsonRef.current = parsedJson;
            hasPendingLocalChangeRef.current = false;
            skipNextAutoPushRef.current = true;
            setDb(parsed);
            if (parsed.school.Semester) {
              setRaporSemester(parsed.school.Semester);
            }
          }
        } catch {
          // ignore malformed storage event
        }
      } else if (e.key === SUPABASE_KEY) {
        setSupabaseConfig(loadSupabaseConfig());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Reconcile logged-in session with synced akunList & pejabat names
  useEffect(() => {
    if (!currentUser) return;
    const reconciled = reconcileSessionUser(currentUser, db);
    if (!reconciled.user) {
      clearPersistedSession();
      setCurrentUser(null);
      setLoginError(
        reconciled.reason || 'Akun Anda tidak lagi aktif. Silakan masuk kembali.'
      );
      return;
    }
    if (
      reconciled.user.Role !== currentUser.Role ||
      reconciled.user.ID_Pejabat !== currentUser.ID_Pejabat ||
      reconciled.user.Nama_Tampilan !== currentUser.Nama_Tampilan ||
      reconciled.user.Username !== currentUser.Username
    ) {
      persistSession(reconciled.user);
      setCurrentUser(reconciled.user);
    }
  }, [currentUser, db]);

  // Background auto-sync to Supabase when user changes local data
  useEffect(() => {
    if (!cloudBootstrapped) return;
    const currentJson = JSON.stringify(db);
    if (skipNextAutoPushRef.current || currentJson === lastSyncedDbJsonRef.current) {
      skipNextAutoPushRef.current = false;
      if (currentJson === lastSyncedDbJsonRef.current) {
        hasPendingLocalChangeRef.current = false;
      }
      return;
    }
    localMutationSeqRef.current += 1;
    hasPendingLocalChangeRef.current = true;
    lastPullAtRef.current = Date.now();
    const cfg = supabaseConfigRef.current;
    if (!cfg.autoSync || !validateSupabaseConfig(cfg).valid) return;

    const timer = window.setTimeout(() => {
      void flushCloudPush();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    db,
    cloudBootstrapped,
    supabaseConfig.autoSync,
    supabaseConfig.url,
    supabaseConfig.anonKey,
    flushCloudPush,
  ]);

  // Live cloud refresh on window focus, tab visibility, and periodic interval
  useEffect(() => {
    if (!cloudBootstrapped || !supabaseConfig.autoSync) return;
    if (!validateSupabaseConfig(supabaseConfig).valid) return;

    const triggerPull = () => {
      if (Date.now() - lastPullAtRef.current < 4000) return;
      if (hasPendingLocalChangeRef.current || pendingCloudPushRef.current) return;
      void syncPullFromCloud(supabaseConfigRef.current);
    };

    const onFocus = () => triggerPull();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerPull();
      } else if (hasPendingLocalChangeRef.current) {
        void flushCloudPush();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    const intervalId = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        !hasPendingLocalChangeRef.current &&
        !pendingCloudPushRef.current
      ) {
        void syncPullFromCloud(supabaseConfigRef.current);
      }
    }, 30000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [
    cloudBootstrapped,
    supabaseConfig.autoSync,
    supabaseConfig.url,
    supabaseConfig.anonKey,
    syncPullFromCloud,
    flushCloudPush,
  ]);

  // Idle timer (5 min)
  useEffect(() => {
    if (!currentUser) return;
    let timer = window.setTimeout(() => {
      clearPersistedSession();
      setCurrentUser(null);
      setLoginError(
        'Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 5 menit. Silakan masuk kembali.'
      );
    }, IDLE_TIMEOUT_MS);

    let lastUpdate = Date.now();
    const onActivity = () => {
      const now = Date.now();
      if (now - lastUpdate > 3000) {
        lastUpdate = now;
        persistSession(currentUser);
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        clearPersistedSession();
        setCurrentUser(null);
        setLoginError(
          'Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 5 menit. Silakan masuk kembali.'
        );
      }, IDLE_TIMEOUT_MS);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
    };
  }, [currentUser]);

  const allowedTabs = useMemo<TabKey[]>(() => {
    if (!currentUser) return [];
    if (currentUser.Role === 'ADMIN') return ALL_TABS;
    const perms = getParsedMenuPerms(db.school);
    const roleMenus = perms[currentUser.Role] || ['dashboard', 'petunjuk', 'rapor'];
    return ALL_TABS.filter((t) => roleMenus.includes(t));
  }, [currentUser, db.school]);

  // Keep activeTab valid for current role
  useEffect(() => {
    if (currentUser && allowedTabs.length > 0 && !allowedTabs.includes(activeTab)) {
      setActiveTab(allowedTabs[0]);
    }
  }, [currentUser, allowedTabs, activeTab]);

  const visibleStudents = useMemo(
    () => filterSiswaByRole(db.siswa, currentUser),
    [db.siswa, currentUser]
  );

  const visibleCatatanHarian = db.catatanHarian;

  const effectiveSelectedNis = useMemo(() => {
    if (selectedStudentNis && visibleStudents.some((s) => s.NIS === selectedStudentNis)) {
      return selectedStudentNis;
    }
    return visibleStudents[0]?.NIS || '';
  }, [selectedStudentNis, visibleStudents]);

  const scaleConfig = useMemo(() => getParsedScaleConfig(db.school), [db.school]);

  const rekapOverview = useMemo(() => {
    const activeSem = db.school.Semester || 'Ganjil';
    return buildRekapOverview(
      db.pejabat,
      visibleStudents,
      db.indikator,
      db.scores[activeSem] || {},
      db.catatanRapor[activeSem] || {},
      scaleConfig
    );
  }, [
    db.pejabat,
    visibleStudents,
    db.indikator,
    db.scores,
    db.catatanRapor,
    db.school.Semester,
    scaleConfig,
  ]);

  const handleLogin = async (username: string, password: string) => {
    setLoginError('');
    if (!username.trim() || !password.trim()) {
      setLoginError('Masukkan username dan kata sandi terlebih dahulu.');
      return;
    }
    let latestDb = dbRef.current;
    if (validateSupabaseConfig(supabaseConfigRef.current).valid) {
      const pulled = await syncPullFromCloud(supabaseConfigRef.current, {
        force: true,
        currentFallback: latestDb,
      });
      if (pulled) latestDb = pulled;
    }
    const res = authenticateUser(latestDb, username, password);
    if (res.status === 'error') {
      setLoginError(res.message);
      return;
    }
    const syncedUser = reconcileSessionUser(res.user, latestDb).user || res.user;
    persistSession(syncedUser);
    setCurrentUser(syncedUser);
    const perms = getParsedMenuPerms(latestDb.school);
    const firstTab =
      syncedUser.Role === 'ADMIN'
        ? 'dashboard'
        : ((perms[syncedUser.Role]?.find((k) => ALL_TABS.includes(k as TabKey)) as TabKey) ||
            'dashboard');
    setActiveTab(firstTab);
    setRaporSemester(latestDb.school.Semester || 'Ganjil');
  };

  const handleLogout = () => {
    clearPersistedSession();
    setCurrentUser(null);
    setLoginError('');
  };

  if (!currentUser) {
    return <LoginScreen school={db.school} errorMsg={loginError} onSubmit={handleLogin} />;
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar
        user={currentUser}
        school={db.school}
        activeTab={activeTab}
        allowedTabs={allowedTabs}
        onSelectTab={setActiveTab}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-7xl min-w-0 flex-1 p-3 sm:p-5 md:p-7">
        {activeTab === 'dashboard' && (
          <DashboardTab
            db={db}
            visibleStudents={visibleStudents}
            scale={scaleConfig}
            onOpenHistoricalRapor={(nis, semester) => {
              setSelectedStudentNis(nis);
              setRaporSemester(semester);
              setActiveTab('rapor');
            }}
          />
        )}

        {activeTab === 'petunjuk' && (
          <PetunjukTab indikatorList={db.indikator} scale={scaleConfig} />
        )}

        {activeTab === 'database' && (
          <DatabaseTab
            db={db}
            currentUser={currentUser}
            onSaveSchool={(patch: Partial<SchoolIdentity>) => {
              const next = updateSchoolIdentity(db, patch);
              setDb(next);
              if (patch.Semester) setRaporSemester(patch.Semester);
              showToast('Identitas sekolah & pengaturan berhasil disimpan.');
            }}
            onSyncMasterIndikator={() => {
              askConfirm(
                'Sinkronkan ulang Master Indikator SRMP (23 indikator) & SRMA (20 indikator)?',
                () => {
                  const next = syncMasterIndikatorToDb(db);
                  setDb(next);
                  showToast('Master Indikator SRMP & SRMA berhasil disinkronkan!');
                }
              );
            }}
            onSaveIndikator={(payload, isEdit) => {
              const res = upsertIndikator(db, payload, isEdit);
              setDb(res.db);
              showToast(res.message, res.status !== 'success');
              return res.status === 'success';
            }}
            onDeleteIndikator={(jg: Jenjang, no: number) => {
              askConfirm(`Hapus indikator #${no} (${jg})?`, () => {
                setDb(deleteIndikatorItem(db, jg, no));
                showToast(`Indikator #${no} (${jg}) berhasil dihapus.`);
              });
            }}
            onSavePejabat={(item: Pejabat) => {
              setDb(upsertPejabat(db, item));
              showToast('Data pejabat berhasil disimpan.');
            }}
            onDeletePejabat={(id: string) => {
              askConfirm('Hapus data pejabat ini?', () => {
                setDb(deletePejabatById(db, id));
                showToast('Data pejabat berhasil dihapus.');
              });
            }}
            onSaveAkun={(item: AkunPengguna) => {
              setDb(upsertAkun(db, item));
              showToast('Akun pengguna berhasil disimpan.');
            }}
            onDeleteAkun={(username: string) => {
              askConfirm(`Hapus akun pengguna "${username}"?`, () => {
                setDb(deleteAkunByUsername(db, username));
                showToast('Akun pengguna berhasil dihapus.');
              });
            }}
            onSaveSiswa={(item: Siswa, isEdit: boolean) => {
              const res = upsertSiswa(db, item, isEdit);
              setDb(res.db);
              showToast(res.message, res.status !== 'success');
              return res.status === 'success';
            }}
            onDeleteSiswa={(nis: string) => {
              askConfirm(`Hapus peserta didik dengan NIS ${nis}?`, () => {
                setDb(deleteSiswaByNis(db, nis));
                showToast('Data peserta didik berhasil dihapus.');
              });
            }}
            onUploadSiswaPhoto={(nis: string, dataUrl: string) => {
              setDb(updateSiswaPhoto(db, nis, dataUrl));
              showToast('Foto peserta didik berhasil diperbarui!');
            }}
            onSeedSampleStudents={() => {
              askConfirm('Tambahkan sampel peserta didik SRMP & SRMA ke database?', () => {
                const res = seedSampleStudentsToDb(db);
                setDb(res.db);
                showToast(`${res.added} sampel peserta didik SRMP & SRMA berhasil ditambahkan!`);
              });
            }}
            onBulkImport={(type, rows, options) => {
              let next = { ...dbRef.current };
              const commitBulkDb = (updatedDb: EraporDatabase, message: string) => {
                const cleaned = sanitizeDatabase(updatedDb);
                localMutationSeqRef.current += 1;
                hasPendingLocalChangeRef.current = true;
                pendingCloudPushRef.current = true;
                lastPullAtRef.current = Date.now();
                saveDatabase(cleaned);
                dbRef.current = cleaned;
                setDb(cleaned);
                showToast(message);
                void flushCloudPush();
              };

              if (type === 'pejabat') {
                const merged = mergeImportedPejabatRows(next.pejabat, next.akunList, rows);
                if (merged.added + merged.updated === 0) {
                  showToast(
                    'Tidak ada data pimpinan/pembina yang dapat diimpor. Pastikan kolom Nama Lengkap terisi.',
                    true
                  );
                  return;
                }
                next = {
                  ...next,
                  pejabat: merged.nextPejabat,
                  akunList: merged.nextAkunList,
                };
                commitBulkDb(
                  next,
                  `Impor Pimpinan & Pembina selesai: ${merged.added} ditambah, ${merged.updated} diperbarui${
                    merged.skipped > 0 ? `, ${merged.skipped} dilewati` : ''
                  }.`
                );
                return;
              }

              if (type === 'akun') {
                const merged = mergeImportedAkunRows(next.akunList, next.pejabat, rows);
                if (merged.added + merged.updated === 0) {
                  showToast(
                    'Tidak ada akun pengguna yang dapat diimpor. Pastikan kolom Username terisi.',
                    true
                  );
                  return;
                }
                next = {
                  ...next,
                  akunList: merged.nextAkunList,
                };
                commitBulkDb(
                  next,
                  `Impor Akun Pengguna selesai: ${merged.added} ditambah, ${merged.updated} diperbarui${
                    merged.skipped > 0 ? `, ${merged.skipped} dilewati` : ''
                  }.`
                );
                return;
              }

              if (type === 'siswa') {
                const merged = mergeImportedSiswaRows(next.siswa, rows, next.pejabat, options);
                if (merged.added + merged.updated === 0) {
                  showToast(
                    'Tidak ada data peserta didik yang dapat diimpor. Pastikan kolom Nama Siswa atau NIS/NISN terisi.',
                    true
                  );
                  return;
                }
                commitBulkDb(
                  { ...next, siswa: merged.nextSiswa },
                  `Impor Peserta Didik selesai: ${merged.added} ditambah, ${merged.updated} diperbarui${
                    merged.skipped > 0 ? `, ${merged.skipped} dilewati` : ''
                  }.`
                );
                return;
              }

              if (type === 'indikator') {
                const merged = mergeImportedIndikatorRows(
                  next.indikator,
                  rows,
                  ASPEK_NAMES,
                  options
                );
                if (merged.added + merged.updated === 0) {
                  showToast(
                    'Tidak ada indikator yang dapat diimpor. Pastikan kolom No dan Rumusan Indikator terisi.',
                    true
                  );
                  return;
                }
                next = { ...next, indikator: merged.nextIndikator };
                if (options?.replaceImportedJenjang && merged.replacedJenjangs.length > 0) {
                  next = pruneOrphanScoresByIndikator(next, merged.replacedJenjangs);
                }
                next = recalculateCachedScoresForDb(next);
                const summaryAspek = merged.replacedJenjangs
                  .map(
                    (jg) =>
                      `${jg}: ${extractAspekDefs(merged.nextIndikator, jg).length} Aspek`
                  )
                  .join(', ');
                commitBulkDb(
                  next,
                  `Impor Indikator selesai${summaryAspek ? ` (${summaryAspek})` : ''}: ${merged.added} ditambah, ${merged.updated} diperbarui${
                    merged.skipped > 0 ? `, ${merged.skipped} dilewati` : ''
                  }.`
                );
                return;
              }
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === 'harian' && (
          <HarianTab
            currentUser={currentUser}
            visibleStudents={visibleStudents}
            indikatorList={db.indikator}
            catatanHarian={visibleCatatanHarian}
            onSaveCatatan={(item: Omit<CatatanHarian, 'ID_Log'>) => {
              setDb(addCatatanHarian(db, item));
              showToast('Catatan observasi harian berhasil disimpan.');
            }}
            onDeleteCatatan={(idLog: string) => {
              askConfirm('Hapus catatan observasi harian ini?', () => {
                setDb(deleteCatatanHarianById(db, idLog));
                showToast('Catatan observasi harian dihapus.');
              });
            }}
          />
        )}

        {activeTab === 'bulanan' && (
          <BulananTab
            db={db}
            visibleStudents={visibleStudents}
            selectedNis={effectiveSelectedNis}
            scale={scaleConfig}
            onSelectNis={setSelectedStudentNis}
            onSaveScores={(nis: string, semester: string, entries: MonthlyScoreEntry[], silent?: boolean) => {
              setDb((prev) => saveStudentAssessmentToDb(prev, nis, semester, entries));
              if (!silent) {
                showToast('Nilai bulanan, predikat & deskripsi berhasil disinkronkan!');
              }
            }}
            onSubmitVerification={(nis: string, semester: string) => {
              askConfirm(
                'Ajukan nilai rapor siswa ini untuk diperiksa dan diverifikasi oleh Wali Asrama?',
                () => {
                  setDb((prev) =>
                    updateStudentWorkflowInDb(prev, currentUser, nis, semester, 'SUBMITTED_WALI_ASUH')
                  );
                  showToast('Status verifikasi diajukan ke Wali Asrama!');
                }
              );
            }}
            onOpenStatusAjuan={
              allowedTabs.includes('status_ajuan') ? () => setActiveTab('status_ajuan') : undefined
            }
          />
        )}

        {activeTab === 'status_ajuan' && (
          <StatusAjuanTab
            semester={db.school.Semester || 'Ganjil'}
            rekapList={rekapOverview}
            onSelectStudentForInput={(nis) => {
              setSelectedStudentNis(nis);
              setActiveTab('bulanan');
            }}
            onOpenRapor={(nis) => {
              setSelectedStudentNis(nis);
              setRaporSemester(db.school.Semester || 'Ganjil');
              setActiveTab('rapor');
            }}
          />
        )}

        {activeTab === 'verifikasi' && (
          <VerifikasiTab
            currentUser={currentUser}
            rekapList={rekapOverview}
            onOpenRapor={(nis) => {
              setSelectedStudentNis(nis);
              setRaporSemester(db.school.Semester || 'Ganjil');
              setActiveTab('rapor');
            }}
            onChangeWorkflow={(nis: string, nextStatus: WorkflowStatus) => {
              const semester = db.school.Semester || 'Ganjil';
              setDb((prev) => updateStudentWorkflowInDb(prev, currentUser, nis, semester, nextStatus));
              showToast(
                nextStatus === 'RETURNED_REVISION'
                  ? 'Rapor dikembalikan untuk revisi dan dihapus dari daftar alur verifikasi.'
                  : 'Status verifikasi & persetujuan berhasil diperbarui!'
              );
            }}
          />
        )}

        {activeTab === 'rekap_kepsek' && (
          <RekapKepsekTab
            rekapList={rekapOverview}
            indikatorList={db.indikator}
            scale={scaleConfig}
            onOpenRapor={(nis) => {
              setSelectedStudentNis(nis);
              setRaporSemester(db.school.Semester || 'Ganjil');
              setActiveTab('rapor');
            }}
          />
        )}

        {activeTab === 'rapor' && (
          <RaporTab
            db={db}
            currentUser={currentUser}
            visibleStudents={visibleStudents}
            selectedNis={effectiveSelectedNis}
            selectedSemester={raporSemester}
            scale={scaleConfig}
            onSelectNis={setSelectedStudentNis}
            onSelectSemester={setRaporSemester}
            onSaveCatatanRapor={(nis, semester, catatanWali, catatanWaliAsuh) => {
              const existingScores =
                (db.scores[semester] && db.scores[semester][nis]) || {};
              const entries = Object.values(existingScores);
              setDb((prev) =>
                saveStudentAssessmentToDb(
                  prev,
                  nis,
                  semester,
                  entries,
                  catatanWali,
                  catatanWaliAsuh
                )
              );
              showToast('Catatan Wali Asuh & Wali Asrama berhasil disimpan!');
            }}
            onUploadStudentPhoto={(nis, dataUrl) => {
              setDb((prev) => updateSiswaPhoto(prev, nis, dataUrl));
              showToast('Pas foto peserta didik berhasil diperbarui!');
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === 'logo_web' && (
          <LogoWebTab
            school={db.school}
            onSaveBrand={(patch) => {
              setDb(updateSchoolIdentity(db, patch));
              showToast('Foto/logo web & judul aplikasi berhasil disimpan.');
            }}
            onNotify={showToast}
          />
        )}

        {activeTab === 'supabase' && (
          <SupabaseConfigTab
            config={supabaseConfig}
            onSaveConfig={(cfg) => {
              saveSupabaseConfig(cfg);
              setSupabaseConfig(cfg);
              showToast('Konfigurasi Supabase berhasil disimpan.');
            }}
            onResetConfig={() => {
              const restored = clearSupabaseConfig();
              setSupabaseConfig(restored);
              showToast('Konfigurasi Supabase dikembalikan ke pengaturan default.');
            }}
            onTestConnection={async (cfg) => {
              const res = await testSupabaseConnection(cfg);
              showToast(res.message, !res.ok);
              return res;
            }}
            onPushToSupabase={async (cfg) => {
              const res = await pushDatabaseToSupabase(cfg, db);
              if (res.ok) {
                lastSyncedDbJsonRef.current = JSON.stringify(db);
                const updatedCfg = { ...cfg, lastSyncAt: new Date().toISOString() };
                saveSupabaseConfig(updatedCfg);
                setSupabaseConfig(updatedCfg);
              }
              showToast(res.message, !res.ok);
            }}
            onPullFromSupabase={async (cfg) => {
              askConfirm(
                'Tarik data dari Supabase? Data lokal saat ini akan diperbarui dengan data dari Supabase.',
                async () => {
                  const res = await pullDatabaseFromSupabase(cfg, dbRef.current);
                  if (res.ok && res.db) {
                    const cleanDb = sanitizeDatabase(res.db);
                    lastSyncedDbJsonRef.current = JSON.stringify(cleanDb);
                    hasPendingLocalChangeRef.current = false;
                    pendingCloudPushRef.current = false;
                    lastPullAtRef.current = Date.now();
                    skipNextAutoPushRef.current = true;
                    saveDatabase(cleanDb);
                    setDb(cleanDb);
                    if (cleanDb.school.Semester) {
                      setRaporSemester(cleanDb.school.Semester);
                    }
                    const updatedCfg = { ...cfg, lastSyncAt: new Date().toISOString() };
                    saveSupabaseConfig(updatedCfg);
                    setSupabaseConfig(updatedCfg);
                  }
                  showToast(res.message, !res.ok);
                }
              );
            }}
          />
        )}
      </main>

      <ConfirmModal
        open={confirmDialog.open}
        message={confirmDialog.message}
        onCancel={() => setConfirmDialog((p) => ({ ...p, open: false }))}
        onConfirm={() => {
          const fn = confirmDialog.onConfirm;
          setConfirmDialog((p) => ({ ...p, open: false }));
          fn();
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 left-4 z-50 sm:right-5 sm:bottom-5 sm:left-auto"
        >
          <div className="flex items-center gap-3 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white shadow-xl sm:px-5 sm:py-3.5">
            {toast.isError ? (
              <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            )}
            <span className="text-xs font-medium leading-snug sm:text-sm">{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}
