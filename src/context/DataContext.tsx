import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { Study, WorkLog, Training, Issue, WaitingItem, StudyContact, StudyMilestone, EmailTemplate, DashboardSummary } from '../types';
import { MOCK_STUDIES, MOCK_CONTACTS, MOCK_MILESTONES, MOCK_WORK_LOGS, MOCK_TRAININGS, MOCK_ISSUES, MOCK_WAITING, MOCK_EMAIL_TEMPLATES } from '../lib/mockData';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { format, addDays } from 'date-fns';

interface DataContextType {
  studies: Study[];
  contacts: StudyContact[];
  milestones: StudyMilestone[];
  workLogs: WorkLog[];
  trainings: Training[];
  issues: Issue[];
  waitingItems: WaitingItem[];
  emailTemplates: EmailTemplate[];
  loading: boolean;
  isOnline: boolean;
  isDemoMode: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  hasPendingSync: boolean;
  resetDemoData: () => void;
  syncAllToSupabase: (silent?: boolean) => Promise<{ success: boolean; message: string }>;
  
  // Handlers
  addWorkLog: (log: Omit<WorkLog, 'id' | 'created_at'>) => Promise<void>;
  updateWorkLog: (id: string, updates: Partial<WorkLog>) => Promise<void>;
  completePlannedWorkLog: (id: string) => Promise<void>;
  deleteWorkLog: (id: string) => Promise<void>;
  
  addStudy: (study: Omit<Study, 'id' | 'created_at' | 'updated_at'>) => Promise<Study>;
  updateStudy: (id: string, updates: Partial<Study>) => Promise<void>;
  deleteStudy: (id: string) => Promise<void>;

  addContact: (contact: Omit<StudyContact, 'id'>) => Promise<void>;
  deleteContact: (id: string) => Promise<void>;
  
  toggleMilestone: (id: string) => Promise<void>;
  addMilestone: (milestone: Omit<StudyMilestone, 'id'>) => Promise<void>;
  deleteMilestone: (id: string) => Promise<void>;

  addTraining: (training: Omit<Training, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  updateTraining: (id: string, updates: Partial<Training>) => Promise<void>;
  deleteTraining: (id: string) => Promise<void>;

  addIssue: (issue: Omit<Issue, 'id' | 'created_at' | 'last_updated'>) => Promise<void>;
  updateIssue: (id: string, updates: Partial<Issue>) => Promise<void>;
  deleteIssue: (id: string) => Promise<void>;

  addWaitingItem: (item: Omit<WaitingItem, 'id' | 'created_at'>) => Promise<void>;
  toggleWaitingResolved: (id: string) => Promise<void>;

  addEmailTemplate: (template: Omit<EmailTemplate, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  updateEmailTemplate: (id: string, updates: Partial<EmailTemplate>) => Promise<void>;
  deleteEmailTemplate: (id: string) => Promise<void>;
  togglePinEmailTemplate: (id: string) => Promise<void>;

  getDashboardSummary: () => DashboardSummary;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

const getStorageKeys = (prefix: string) => ({
  STUDIES: `${prefix}_cra_monitoring_studies`,
  CONTACTS: `${prefix}_cra_monitoring_contacts`,
  MILESTONES: `${prefix}_cra_monitoring_milestones`,
  WORK_LOGS: `${prefix}_cra_monitoring_work_logs`,
  TRAININGS: `${prefix}_cra_monitoring_trainings`,
  ISSUES: `${prefix}_cra_monitoring_issues`,
  WAITING: `${prefix}_cra_monitoring_waiting`,
  EMAIL_TEMPLATES: `${prefix}_cra_monitoring_email_templates`,
});

const isUUID = (str?: string | null) => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
};

const createLocalId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

interface DataProviderProps {
  children: React.ReactNode;
  userId?: string | null;   // null/undefined = guest (demo) mode
  isGuest?: boolean;
}

export const DataProvider: React.FC<DataProviderProps> = ({ children, userId, isGuest = false }) => {
  const [studies, setStudies] = useState<Study[]>([]);
  const [contacts, setContacts] = useState<StudyContact[]>([]);
  const [milestones, setMilestones] = useState<StudyMilestone[]>([]);
  const [workLogs, setWorkLogs] = useState<WorkLog[]>([]);
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [waitingItems, setWaitingItems] = useState<WaitingItem[]>([]);
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  const isSyncingRef = useRef(false);

  const markSynced = useCallback(() => {
    setLastSyncedAt(format(new Date(), 'HH:mm:ss'));
    setHasPendingSync(false);
  }, []);

  const handleSupabaseError = (error: any, actionDesc: string) => {
    if (error) {
      console.error(`${actionDesc} Supabase Error:`, error);
      setHasPendingSync(true);
      return true;
    }
    markSynced();
    return false;
  };

  // localStorage 키 prefix: 로그인 유저는 userId, 데모는 'guest'
  const storagePrefix = userId ? `user_${userId}` : 'guest';

  // Helper to load sample mock data into state
  const loadMockData = useCallback((keys: ReturnType<typeof getStorageKeys>) => {
    setStudies(MOCK_STUDIES);
    setContacts(MOCK_CONTACTS);
    setMilestones(MOCK_MILESTONES);
    setWorkLogs(MOCK_WORK_LOGS);
    setTrainings(MOCK_TRAININGS);
    setIssues(MOCK_ISSUES);
    setWaitingItems(MOCK_WAITING);
    setEmailTemplates(MOCK_EMAIL_TEMPLATES);

    localStorage.setItem(keys.STUDIES, JSON.stringify(MOCK_STUDIES));
    localStorage.setItem(keys.CONTACTS, JSON.stringify(MOCK_CONTACTS));
    localStorage.setItem(keys.MILESTONES, JSON.stringify(MOCK_MILESTONES));
    localStorage.setItem(keys.WORK_LOGS, JSON.stringify(MOCK_WORK_LOGS));
    localStorage.setItem(keys.TRAININGS, JSON.stringify(MOCK_TRAININGS));
    localStorage.setItem(keys.ISSUES, JSON.stringify(MOCK_ISSUES));
    localStorage.setItem(keys.WAITING, JSON.stringify(MOCK_WAITING));
    localStorage.setItem(keys.EMAIL_TEMPLATES, JSON.stringify(MOCK_EMAIL_TEMPLATES));
  }, []);

  // Reset/restore sample data manually
  const resetDemoData = useCallback(() => {
    const keys = getStorageKeys(storagePrefix);
    localStorage.removeItem(keys.STUDIES);
    localStorage.removeItem(keys.CONTACTS);
    localStorage.removeItem(keys.MILESTONES);
    localStorage.removeItem(keys.WORK_LOGS);
    localStorage.removeItem(keys.TRAININGS);
    localStorage.removeItem(keys.ISSUES);
    localStorage.removeItem(keys.WAITING);
    localStorage.removeItem(keys.EMAIL_TEMPLATES);
    loadMockData(keys);
  }, [storagePrefix, loadMockData]);

  // Helper to hydrate issues with active waiting_items state
  const hydrateIssuesWithWaiting = useCallback((loadedIssues: Issue[], loadedWaiting: WaitingItem[]): Issue[] => {
    const activeWaitingByIssueId = new Map<string, WaitingItem>();
    loadedWaiting.forEach((w) => {
      if (w.issue_id && !w.resolved) {
        activeWaitingByIssueId.set(w.issue_id, w);
      }
    });
    return loadedIssues.map((issue) => {
      const linked = activeWaitingByIssueId.get(issue.id);
      if (linked && issue.status !== '해결') {
        return {
          ...issue,
          is_waiting_item: true,
          waiting_target: issue.waiting_target || linked.waiting_on,
        };
      }
      return issue;
    });
  }, []);

  // Sync All current local state to Supabase manually/automatically
  const syncAllToSupabase = async (silent: boolean = false) => {
    if (!isSupabaseConfigured || isGuest || !userId) {
      if (!silent) return { success: false, message: 'Supabase 로그인 상태가 아닙니다.' };
      return { success: false, message: '' };
    }
    if (isSyncingRef.current) {
      return { success: true, message: '이미 동기화가 진행 중입니다.' };
    }
    isSyncingRef.current = true;
    setIsSyncing(true);
    let successCount = 0;
    let failCount = 0;
    let lastError: any = null;

    const recordResult = (error: any) => {
      if (error) {
        failCount++;
        lastError = error;
      } else {
        successCount++;
      }
    };

    try {
      // 1. Studies
      const studyIdMap: Record<string, string> = {};
      for (const s of studies) {
        if (isUUID(s.id)) {
          const { error } = await supabase.from('studies').upsert({
            id: s.id,
            user_id: userId,
            name: s.name,
            sponsor: s.sponsor || null,
            phase: s.phase || null,
            status: s.status,
            site_total: s.site_total,
            site_closed: s.site_closed
          });
          recordResult(error);
          studyIdMap[s.id] = s.id;
        } else {
          const { data, error } = await supabase.from('studies').insert([{
            user_id: userId,
            name: s.name,
            sponsor: s.sponsor || null,
            phase: s.phase || null,
            status: s.status,
            site_total: s.site_total,
            site_closed: s.site_closed
          }]).select().single();
          recordResult(error);
          if (data) studyIdMap[s.id] = data.id;
        }
      }

      // 1-1. Contacts
      for (const c of contacts) {
        const studyId = isUUID(c.study_id) ? c.study_id : (studyIdMap[c.study_id] || null);
        if (isUUID(c.id)) {
          const { error } = await supabase.from('study_contacts').upsert({
            id: c.id,
            user_id: userId,
            study_id: studyId,
            role: c.role,
            name: c.name,
            org: c.org || null,
            email: c.email || null,
            phone: c.phone || null
          });
          recordResult(error);
        } else {
          const { error } = await supabase.from('study_contacts').insert([{
            user_id: userId,
            study_id: studyId,
            role: c.role,
            name: c.name,
            org: c.org || null,
            email: c.email || null,
            phone: c.phone || null
          }]);
          recordResult(error);
        }
      }

      // 1-2. Milestones
      for (const m of milestones) {
        const studyId = isUUID(m.study_id) ? m.study_id : (studyIdMap[m.study_id] || null);
        if (isUUID(m.id)) {
          const { error } = await supabase.from('study_milestones').upsert({
            id: m.id,
            user_id: userId,
            study_id: studyId,
            title: m.title,
            done: m.done,
            due_date: m.due_date || null,
            done_date: m.done_date || null,
            sort_order: m.sort_order || 0
          });
          recordResult(error);
        } else {
          const { error } = await supabase.from('study_milestones').insert([{
            user_id: userId,
            study_id: studyId,
            title: m.title,
            done: m.done,
            due_date: m.due_date || null,
            done_date: m.done_date || null,
            sort_order: m.sort_order || 0
          }]);
          recordResult(error);
        }
      }

      // 2. WorkLogs
      for (const w of workLogs) {
        const studyId = isUUID(w.study_id) ? w.study_id : (studyIdMap[w.study_id || ''] || null);
        if (isUUID(w.id)) {
          const { error } = await supabase.from('work_logs').upsert({
            id: w.id,
            user_id: userId,
            date: w.date,
            study_id: studyId,
            work_type: w.work_type,
            content: w.content,
            hours: w.hours,
            needs_followup: w.needs_followup,
            next_action: w.next_action || null,
            due_date: w.due_date || null,
            is_planned: Boolean(w.is_planned)
          });
          recordResult(error);
        } else {
          const { error } = await supabase.from('work_logs').insert([{
            user_id: userId,
            date: w.date,
            study_id: studyId,
            work_type: w.work_type,
            content: w.content,
            hours: w.hours,
            needs_followup: w.needs_followup,
            next_action: w.next_action || null,
            due_date: w.due_date || null,
            is_planned: Boolean(w.is_planned)
          }]);
          recordResult(error);
        }
      }

      // 3. Issues
      const issueIdMap: Record<string, string> = {};
      for (const i of issues) {
        const studyId = isUUID(i.study_id) ? i.study_id : (studyIdMap[i.study_id || ''] || null);
        if (isUUID(i.id)) {
          const { error } = await supabase.from('issues').upsert({
            id: i.id,
            user_id: userId,
            study_id: studyId,
            title: i.title,
            description: i.description || null,
            category: i.category || null,
            priority: i.priority || 'Medium',
            owner: i.owner || null,
            due_date: i.due_date || null,
            status: i.status,
            is_waiting_item: Boolean(i.is_waiting_item && i.status !== '해결'),
            waiting_target: i.is_waiting_item && i.status !== '해결' ? (i.waiting_target || null) : null,
            discovered_date: i.discovered_date || null,
            related_files: i.related_files || null
          });
          recordResult(error);
          issueIdMap[i.id] = i.id;
        } else {
          const { data, error } = await supabase.from('issues').insert([{
            user_id: userId,
            study_id: studyId,
            title: i.title,
            description: i.description || null,
            category: i.category || null,
            priority: i.priority || 'Medium',
            owner: i.owner || null,
            due_date: i.due_date || null,
            status: i.status,
            is_waiting_item: Boolean(i.is_waiting_item && i.status !== '해결'),
            waiting_target: i.is_waiting_item && i.status !== '해결' ? (i.waiting_target || null) : null,
            discovered_date: i.discovered_date || null,
            related_files: i.related_files || null
          }]).select().single();
          recordResult(error);
          if (data) issueIdMap[i.id] = data.id;
        }
      }

      // 4. Trainings
      for (const t of trainings) {
        if (isUUID(t.id)) {
          const { error } = await supabase.from('trainings').upsert({
            id: t.id,
            user_id: userId,
            name: t.name,
            status: t.status,
            due_date: t.due_date || null,
            link: t.link || null,
            completed_date: t.completed_date || null,
            certificate_file_url: t.certificate_file_url || null
          });
          recordResult(error);
        } else {
          const { error } = await supabase.from('trainings').insert([{
            user_id: userId,
            name: t.name,
            status: t.status,
            due_date: t.due_date || null,
            link: t.link || null,
            completed_date: t.completed_date || null,
            certificate_file_url: t.certificate_file_url || null
          }]);
          recordResult(error);
        }
      }

      // 5. Waiting Items
      for (const wt of waitingItems) {
        const studyId = isUUID(wt.study_id) ? wt.study_id : (studyIdMap[wt.study_id || ''] || null);
        const issueId = isUUID(wt.issue_id) ? wt.issue_id : (issueIdMap[wt.issue_id || ''] || null);
        if (isUUID(wt.id)) {
          const { error } = await supabase.from('waiting_items').upsert({
            id: wt.id,
            user_id: userId,
            issue_id: issueId,
            study_id: studyId,
            title: wt.title,
            waiting_on: wt.waiting_on,
            created_date: wt.created_date,
            resolved: wt.resolved
          });
          recordResult(error);
        } else {
          const { error } = await supabase.from('waiting_items').insert([{
            user_id: userId,
            issue_id: issueId,
            study_id: studyId,
            title: wt.title,
            waiting_on: wt.waiting_on,
            created_date: wt.created_date,
            resolved: wt.resolved
          }]);
          recordResult(error);
        }
      }

      // 6. Email Templates
      for (const et of emailTemplates) {
        if (isUUID(et.id)) {
          const { error } = await supabase.from('email_templates').upsert({
            id: et.id,
            user_id: userId,
            title: et.title,
            category: et.category || '기타',
            subject: et.subject || null,
            body: et.body,
            is_pinned: Boolean(et.is_pinned),
            updated_at: new Date().toISOString(),
          });
          recordResult(error);
        } else {
          const { error } = await supabase.from('email_templates').insert([{
            user_id: userId,
            title: et.title,
            category: et.category || '기타',
            subject: et.subject || null,
            body: et.body,
            is_pinned: Boolean(et.is_pinned),
          }]);
          recordResult(error);
        }
      }

      isSyncingRef.current = false;
      setIsSyncing(false);
      
      if (failCount === 0) {
        // 성공 시 완전한 UUID 동기화를 위해 서버에서 최신 상태를 강제로 가져와 리셋합니다.
        const [sRes, cRes, mRes, wRes, tRes, iRes, wtRes, etRes] = await Promise.all([
          supabase.from('studies').select('*').order('created_at', { ascending: false }),
          supabase.from('study_contacts').select('*'),
          supabase.from('study_milestones').select('*').order('sort_order'),
          supabase.from('work_logs').select('*, studies(name)').order('date', { ascending: false }),
          supabase.from('trainings').select('*').order('due_date'),
          supabase.from('issues').select('*, studies(name)').order('due_date'),
          supabase.from('waiting_items').select('*, studies(name), issues(title)'),
          supabase.from('email_templates').select('*').order('is_pinned', { ascending: false }).order('updated_at', { ascending: false })
        ]);
        const loadedWaiting = wtRes.data || [];
        if (sRes.data) setStudies(sRes.data);
        if (cRes.data) setContacts(cRes.data);
        if (mRes.data) setMilestones(mRes.data);
        if (wRes.data) setWorkLogs(wRes.data);
        if (tRes.data) setTrainings(tRes.data);
        if (iRes.data) setIssues(hydrateIssuesWithWaiting(iRes.data, loadedWaiting));
        if (wtRes.data) setWaitingItems(loadedWaiting);
        if (etRes.data) setEmailTemplates(etRes.data);
        markSynced();
      }

      if (failCount > 0) {
        console.error('syncAllToSupabase Error:', lastError);
        setHasPendingSync(true);
        if (!silent) return { success: false, message: `⚠️ ${failCount}건 저장 실패: ${lastError?.message || '알 수 없는 오류'} (30초 후 자동 재시도)` };
        return { success: false, message: '' };
      }
      if (!silent) return { success: true, message: `✅ 서버 동기화 완료 (${successCount}건)` };
      return { success: true, message: '' };

    } catch (err: any) {
      isSyncingRef.current = false;
      setIsSyncing(false);
      setHasPendingSync(true);
      console.error('syncAllToSupabase Exception:', err);
      return { success: false, message: '저장 중 예기치 않은 예외 발생: ' + (err?.message || err) };
    }
  };

  // Initialize data from Supabase or localStorage/Mock
  useEffect(() => {
    const keys = getStorageKeys(storagePrefix);

    async function loadData() {
      setLoading(true);

      // 데모(게스트) 모드 또는 Supabase 미설정시: mock 데이터(localStorage)에서 로드
      if (isGuest || !isSupabaseConfigured || !userId) {
        loadFromLocalOrMock(keys);
        setLoading(false);
        return;
      }

      // Supabase 세션 가드 (Auth Race Condition 방지)
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !session || session.user.id !== userId) {
          console.warn('Supabase session not fully ready or mismatch. Falling back to local data.');
          loadFromLocalOrMock(keys, true); // true = safeguard (do not wipe)
          setLoading(false);
          return;
        }
      } catch (e) {
        console.warn('Session check failed:', e);
        loadFromLocalOrMock(keys, true);
        setLoading(false);
        return;
      }

      // Supabase 연결 + 로그인 유저: DB에서 로드
      try {
        const [sRes, cRes, mRes, wRes, tRes, iRes, wtRes, etRes] = await Promise.all([
          supabase.from('studies').select('*').order('created_at', { ascending: false }),
          supabase.from('study_contacts').select('*'),
          supabase.from('study_milestones').select('*').order('sort_order'),
          supabase.from('work_logs').select('*, studies(name)').order('date', { ascending: false }),
          supabase.from('trainings').select('*').order('due_date'),
          supabase.from('issues').select('*, studies(name)').order('due_date'),
          supabase.from('waiting_items').select('*, studies(name), issues(title)'),
          supabase.from('email_templates').select('*').order('is_pinned', { ascending: false }).order('updated_at', { ascending: false }),
        ]);

        if (sRes.error) throw sRes.error;

        const loadedWaiting = wtRes.data || [];
        setStudies(sRes.data || []);
        setContacts(cRes.data || []);
        setMilestones(mRes.data || []);
        setWorkLogs(wRes.data || []);
        setTrainings(tRes.data || []);
        setIssues(hydrateIssuesWithWaiting(iRes.data || [], loadedWaiting));
        setWaitingItems(loadedWaiting);
        setEmailTemplates(etRes.data || []);
        markSynced();

      } catch (err) {
        console.warn('Supabase fetch failed, falling back to local data gracefully:', err);
        setHasPendingSync(true);
        loadFromLocalOrMock(keys, true); // safeguard enabled
      }
      setLoading(false);
    }

    function loadFromLocalOrMock(k: ReturnType<typeof getStorageKeys>, safeguard: boolean = false) {
      const getLocal = <T,>(key: string, fallback: T): T => {
        try {
          const item = localStorage.getItem(key);
          return item ? JSON.parse(item) : fallback;
        } catch (err) {
          console.warn(`Failed to parse localStorage key "${key}":`, err);
          return fallback;
        }
      };

      const loadedStudies = getLocal<Study[] | null>(k.STUDIES, null);

      // safeguard가 true이면, 로컬 데이터가 로드되지 않았다고 해서 상태를 비우면 안 됩니다.
      if (!loadedStudies || loadedStudies.length === 0) {
        if (isGuest) {
          loadMockData(k);
        } else if (!safeguard) {
          // safeguard가 아닐 때만 초기화 (신규 유저)
          setStudies([]);
          setContacts([]);
          setMilestones([]);
          setWorkLogs([]);
          setTrainings([]);
          setIssues([]);
          setWaitingItems([]);
          setEmailTemplates([]);
        }
        return;
      }

      const emptyArr: never[] = [];
      const loadedWaiting = getLocal<WaitingItem[]>(k.WAITING, emptyArr);
      const loadedIssues = getLocal<Issue[]>(k.ISSUES, emptyArr);
      setStudies(loadedStudies);
      setContacts(getLocal(k.CONTACTS, emptyArr));
      setMilestones(getLocal(k.MILESTONES, emptyArr));
      setWorkLogs(getLocal(k.WORK_LOGS, emptyArr));
      setTrainings(getLocal(k.TRAININGS, emptyArr));
      setIssues(hydrateIssuesWithWaiting(loadedIssues, loadedWaiting));
      setWaitingItems(loadedWaiting);
      setEmailTemplates(getLocal(k.EMAIL_TEMPLATES, isGuest ? MOCK_EMAIL_TEMPLATES : emptyArr));
    }

    loadData();
  }, [userId, isGuest, storagePrefix, loadMockData, hydrateIssuesWithWaiting, markSynced]);

  const hasUnsyncedLocalItems =
    studies.some(s => !isUUID(s.id)) ||
    contacts.some(c => !isUUID(c.id)) ||
    milestones.some(m => !isUUID(m.id)) ||
    workLogs.some(w => !isUUID(w.id)) ||
    trainings.some(t => !isUUID(t.id)) ||
    issues.some(i => !isUUID(i.id)) ||
    waitingItems.some(wt => !isUUID(wt.id)) ||
    emailTemplates.some(et => !isUUID(et.id));

  const syncRef = useRef(syncAllToSupabase);
  const needsAutoSyncRef = useRef(false);

  // 30초 간격 자동 서버 동기화 (실시간 CRUD 저장 + 미동기화 항목/오류 자동 복구)
  useEffect(() => {
    syncRef.current = syncAllToSupabase;
    needsAutoSyncRef.current = hasPendingSync || hasUnsyncedLocalItems;
  });

  // Track browser online/offline state
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (!isGuest && isSupabaseConfigured && userId) {
        syncRef.current(true);
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isGuest, userId]);

  // Sync to localStorage (유저별 prefix로 저장)
  useEffect(() => {
    if (!loading) {
      const keys = getStorageKeys(storagePrefix);
      localStorage.setItem(keys.STUDIES, JSON.stringify(studies));
      localStorage.setItem(keys.CONTACTS, JSON.stringify(contacts));
      localStorage.setItem(keys.MILESTONES, JSON.stringify(milestones));
      localStorage.setItem(keys.WORK_LOGS, JSON.stringify(workLogs));
      localStorage.setItem(keys.TRAININGS, JSON.stringify(trainings));
      localStorage.setItem(keys.ISSUES, JSON.stringify(issues));
      localStorage.setItem(keys.WAITING, JSON.stringify(waitingItems));
      localStorage.setItem(keys.EMAIL_TEMPLATES, JSON.stringify(emailTemplates));
    }
  }, [studies, contacts, milestones, workLogs, trainings, issues, waitingItems, emailTemplates, loading, storagePrefix]);

  useEffect(() => {
    if (isGuest || !isSupabaseConfigured || !userId) return;
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (needsAutoSyncRef.current) {
        syncRef.current(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [isGuest, userId]);

  const resolveStudyRelation = (studyId?: string | null) => {
    if (!studyId) return null;
    const found = studies.find(s => s.id === studyId);
    return found ? { name: found.name } : null;
  };

  // WorkLog Add + Auto Issue creation (future dates automatically become planned work items)
  const addWorkLog = async (logData: Omit<WorkLog, 'id' | 'created_at'>) => {
    const timestamp = Date.now();
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const normalizedStudyId = logData.study_id || null;
    const isPlanned = logData.is_planned ?? (logData.date > todayStr);
    const newLog: WorkLog = {
      ...logData,
      study_id: normalizedStudyId,
      is_planned: isPlanned,
      id: createLocalId('wl'),
      created_at: new Date(timestamp).toISOString(),
      studies: resolveStudyRelation(normalizedStudyId),
    };

    if (isSupabaseConfigured && !isGuest && userId) {
      const { data, error } = await supabase.from('work_logs').insert([{
        user_id: userId,
        date: logData.date,
        study_id: isUUID(normalizedStudyId) ? normalizedStudyId : null,
        work_type: logData.work_type,
        content: logData.content,
        hours: logData.hours,
        needs_followup: logData.needs_followup,
        next_action: logData.next_action || null,
        due_date: logData.due_date || null,
        is_planned: isPlanned,
      }]).select('*, studies(name)').single();
      
      handleSupabaseError(error, isPlanned ? '업무 계획 추가' : '업무일지 추가');
      if (!error && data) {
        newLog.id = data.id;
      }
    }

    setWorkLogs(prev => [newLog, ...prev]);

    // Requirements: If completed WorkLog has Follow-up = Yes, automatically create an Issue.
    // (For planned items, the Follow-up Issue is created once the user checks it off as completed.)
    if (!isPlanned && logData.needs_followup && logData.next_action) {
      await addIssue({
        study_id: normalizedStudyId,
        title: `[Follow-up] ${logData.next_action}`,
        description: `업무일지 자동 생성 (${logData.date} ${logData.work_type}): ${logData.content}`,
        category: logData.work_type,
        owner: '담당 CRA/PL',
        due_date: logData.due_date || logData.date,
        status: '진행중',
        discovered_date: logData.date,
        source_log_id: newLog.id,
      });
    }
  };

  const deleteWorkLog = async (id: string) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('work_logs').delete().eq('id', id);
      handleSupabaseError(error, '업무일지 삭제');
    }
    setWorkLogs(prev => prev.filter(w => w.id !== id));
  };

  const updateWorkLog = async (id: string, updates: Partial<WorkLog>) => {
    const existing = workLogs.find(w => w.id === id);
    const hasStudyUpdate = 'study_id' in updates;
    const nextStudyId = hasStudyUpdate ? (updates.study_id || null) : existing?.study_id ?? null;
    const nextIsPlanned = 'is_planned' in updates ? Boolean(updates.is_planned) : Boolean(existing?.is_planned);
    const localPatch: Partial<WorkLog> = {
      ...updates,
      ...(hasStudyUpdate ? { study_id: nextStudyId, studies: resolveStudyRelation(nextStudyId) } : {}),
    };

    if (isSupabaseConfigured && !isGuest && userId) {
      if (isUUID(id)) {
        const dbPayload: Record<string, unknown> = {};
        if ('date' in updates) dbPayload.date = updates.date;
        if (hasStudyUpdate) dbPayload.study_id = isUUID(nextStudyId) ? nextStudyId : null;
        if ('work_type' in updates) dbPayload.work_type = updates.work_type;
        if ('content' in updates) dbPayload.content = updates.content;
        if ('hours' in updates) dbPayload.hours = updates.hours;
        if ('needs_followup' in updates) dbPayload.needs_followup = updates.needs_followup;
        if ('next_action' in updates) dbPayload.next_action = updates.next_action || null;
        if ('due_date' in updates) dbPayload.due_date = updates.due_date || null;
        if ('is_planned' in updates) dbPayload.is_planned = nextIsPlanned;
        const { error } = await supabase.from('work_logs').update(dbPayload).eq('id', id);
        handleSupabaseError(error, '업무일지 수정(업데이트)');
      } else {
        // non-UUID (legacy string ID): insert as new row into Supabase
        const { data, error } = await supabase.from('work_logs').insert([{
          user_id: userId,
          date: updates.date || existing?.date || format(new Date(), 'yyyy-MM-dd'),
          study_id: isUUID(nextStudyId) ? nextStudyId : null,
          work_type: updates.work_type || existing?.work_type || 'Monitoring',
          content: updates.content ?? existing?.content ?? '',
          hours: updates.hours ?? existing?.hours ?? 1.0,
          needs_followup: updates.needs_followup ?? existing?.needs_followup ?? false,
          next_action: ('next_action' in updates ? updates.next_action : existing?.next_action) ?? null,
          due_date: ('due_date' in updates ? updates.due_date : existing?.due_date) ?? null,
          is_planned: nextIsPlanned,
        }]).select('*, studies(name)').single();
        handleSupabaseError(error, '업무일지 수정(신규 삽입)');
        if (data) localPatch.id = data.id;
      }
    }
    setWorkLogs(prev => prev.map(w => w.id === id ? { ...w, ...localPatch } : w));

    // If follow-up was newly turned on during edit (on a completed log) and no issue is linked yet, auto-create one
    if (
      existing &&
      !nextIsPlanned &&
      !existing.needs_followup &&
      updates.needs_followup &&
      updates.next_action &&
      !issues.some(i => i.source_log_id === id || (localPatch.id && i.source_log_id === localPatch.id))
    ) {
      await addIssue({
        study_id: nextStudyId,
        title: `[Follow-up] ${updates.next_action}`,
        description: `업무일지 자동 생성 (${updates.date || existing.date} ${updates.work_type || existing.work_type}): ${updates.content ?? existing.content}`,
        category: updates.work_type || existing.work_type,
        owner: '담당 CRA/PL',
        due_date: updates.due_date || updates.date || existing.date,
        status: '진행중',
        discovered_date: updates.date || existing.date,
        source_log_id: localPatch.id || id,
      });
    }
  };

  // Check off a Planned Work item and move it into completed WorkLog
  const completePlannedWorkLog = async (id: string) => {
    const target = workLogs.find(w => w.id === id);
    if (!target || !target.is_planned) return;

    const todayStr = format(new Date(), 'yyyy-MM-dd');
    // If completed ahead of its future planned date, record it under today's date;
    // if completing on/after the planned date, preserve the planned date.
    const completedDate = target.date > todayStr ? todayStr : target.date;

    await updateWorkLog(id, {
      is_planned: false,
      date: completedDate,
    });

    // If the planned item had Follow-up checked, auto-create the Follow-up Issue now if not already linked
    if (
      target.needs_followup &&
      target.next_action &&
      !issues.some(i => i.source_log_id === id)
    ) {
      await addIssue({
        study_id: target.study_id || null,
        title: `[Follow-up] ${target.next_action}`,
        description: `업무 계획 완료 자동 생성 (${completedDate} ${target.work_type}): ${target.content}`,
        category: target.work_type,
        owner: '담당 CRA/PL',
        due_date: target.due_date || completedDate,
        status: '진행중',
        discovered_date: completedDate,
        source_log_id: id,
      });
    }
  };

  // Study CRUD
  const addStudy = async (studyData: Omit<Study, 'id' | 'created_at' | 'updated_at'>) => {
    const safeTotal = Math.max(0, Number(studyData.site_total) || 0);
    const safeClosed = Math.min(safeTotal, Math.max(0, Number(studyData.site_closed) || 0));
    const normalized = {
      ...studyData,
      site_total: safeTotal,
      site_closed: safeClosed,
    };
    const newStudy: Study = {
      ...normalized,
      id: createLocalId('s'),
      created_at: new Date().toISOString(),
    };
    if (isSupabaseConfigured && !isGuest && userId) {
      const { data, error } = await supabase.from('studies').insert([{
        user_id: userId,
        name: normalized.name,
        sponsor: normalized.sponsor || null,
        phase: normalized.phase || null,
        status: normalized.status,
        site_total: normalized.site_total,
        site_closed: normalized.site_closed,
      }]).select().single();
      handleSupabaseError(error, '과제 추가');
      if (data) newStudy.id = data.id;
    }
    setStudies(prev => [newStudy, ...prev]);
    return newStudy;
  };

  const updateStudy = async (id: string, updates: Partial<Study>) => {
    const existing = studies.find(s => s.id === id);
    const normalizedUpdates: Partial<Study> = { ...updates };

    if (existing) {
      const nextTotal = normalizedUpdates.site_total !== undefined
        ? Math.max(0, Number(normalizedUpdates.site_total) || 0)
        : existing.site_total;
      const rawClosed = normalizedUpdates.site_closed !== undefined
        ? Number(normalizedUpdates.site_closed) || 0
        : existing.site_closed;
      if (normalizedUpdates.site_total !== undefined) {
        normalizedUpdates.site_total = nextTotal;
      }
      const clampedClosed = Math.min(nextTotal, Math.max(0, rawClosed));
      if (normalizedUpdates.site_closed !== undefined || clampedClosed !== existing.site_closed) {
        normalizedUpdates.site_closed = clampedClosed;
      }
    }

    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const dbUpdates: Record<string, unknown> = { ...normalizedUpdates };
      if ('sponsor' in normalizedUpdates) dbUpdates.sponsor = normalizedUpdates.sponsor || null;
      if ('phase' in normalizedUpdates) dbUpdates.phase = normalizedUpdates.phase || null;
      const { error } = await supabase.from('studies').update(dbUpdates).eq('id', id);
      handleSupabaseError(error, '과제 수정');
    }

    setStudies(prev => prev.map(s => s.id === id ? { ...s, ...normalizedUpdates } : s));

    // Propagate renamed study to embedded relation caches
    if (normalizedUpdates.name) {
      const updatedRel = { name: normalizedUpdates.name };
      setWorkLogs(prev => prev.map(w => w.study_id === id ? { ...w, studies: updatedRel } : w));
      setIssues(prev => prev.map(i => i.study_id === id ? { ...i, studies: updatedRel } : i));
      setWaitingItems(prev => prev.map(wt => wt.study_id === id ? { ...wt, studies: updatedRel } : wt));
    }
  };

  const deleteStudy = async (id: string) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('studies').delete().eq('id', id);
      handleSupabaseError(error, '과제 삭제');
    }
    setStudies(prev => prev.filter(s => s.id !== id));
    setContacts(prev => prev.filter(c => c.study_id !== id));
    setMilestones(prev => prev.filter(m => m.study_id !== id));
    setWorkLogs(prev => prev.map(w => w.study_id === id ? { ...w, study_id: null, studies: null } : w));
    setIssues(prev => prev.map(i => i.study_id === id ? { ...i, study_id: null, studies: null } : i));
    setWaitingItems(prev => prev.map(wt => wt.study_id === id ? { ...wt, study_id: null, studies: null } : wt));
  };

  // Contacts
  const addContact = async (contactData: Omit<StudyContact, 'id'>) => {
    const newContact: StudyContact = { ...contactData, id: createLocalId('c') };
    if (isSupabaseConfigured && !isGuest && userId) {
      const insertData = {
        user_id: userId,
        study_id: isUUID(contactData.study_id) ? contactData.study_id : null,
        role: contactData.role,
        name: contactData.name,
        org: contactData.org || null,
        email: contactData.email || null,
        phone: contactData.phone || null
      };
      const { data, error } = await supabase.from('study_contacts').insert([insertData]).select().single();
      handleSupabaseError(error, '담당자 추가');
      if (data) newContact.id = data.id;
    }
    setContacts(prev => [...prev, newContact]);
  };

  const deleteContact = async (id: string) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('study_contacts').delete().eq('id', id);
      handleSupabaseError(error, '담당자 삭제');
    }
    setContacts(prev => prev.filter(c => c.id !== id));
  };

  // Milestones
  const toggleMilestone = async (id: string) => {
    const target = milestones.find(m => m.id === id);
    if (!target) return;

    const newDone = !target.done;
    const newDate = newDone ? format(new Date(), 'yyyy-MM-dd') : undefined;

    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase
        .from('study_milestones')
        .update({ done: newDone, done_date: newDate ?? null })
        .eq('id', id);
      handleSupabaseError(error, '마일스톤 상태 변경');
    }

    setMilestones(prev => prev.map(m => m.id === id ? { ...m, done: newDone, done_date: newDate } : m));
  };

  const addMilestone = async (m: Omit<StudyMilestone, 'id'>) => {
    const newM: StudyMilestone = { ...m, id: createLocalId('m') };
    if (isSupabaseConfigured && !isGuest && userId) {
      const insertData = {
        user_id: userId,
        study_id: isUUID(m.study_id) ? m.study_id : null,
        title: m.title,
        done: m.done,
        due_date: m.due_date || null,
        done_date: m.done_date || null,
        sort_order: m.sort_order || 0
      };
      const { data, error } = await supabase.from('study_milestones').insert([insertData]).select().single();
      handleSupabaseError(error, '마일스톤 추가');
      if (data) newM.id = data.id;
    }
    setMilestones(prev => [...prev, newM]);
  };

  const deleteMilestone = async (id: string) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('study_milestones').delete().eq('id', id);
      handleSupabaseError(error, '마일스톤 삭제');
    }
    setMilestones(prev => prev.filter(m => m.id !== id));
  };

  // Trainings
  const addTraining = async (t: Omit<Training, 'id' | 'created_at' | 'updated_at'>) => {
    const newT: Training = { ...t, id: createLocalId('t') };
    if (isSupabaseConfigured && !isGuest && userId) {
      const { data, error } = await supabase.from('trainings').insert([{
        user_id: userId,
        name: t.name,
        status: t.status,
        due_date: t.due_date || null,
        link: t.link || null,
        completed_date: t.completed_date || null,
        certificate_file_url: t.certificate_file_url || null,
      }]).select().single();
      handleSupabaseError(error, '교육 추가');
      if (data) newT.id = data.id;
    }
    setTrainings(prev => [newT, ...prev]);
  };

  const updateTraining = async (id: string, updates: Partial<Training>) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const dbUpdates: Record<string, unknown> = {};
      if ('name' in updates) dbUpdates.name = updates.name;
      if ('status' in updates) dbUpdates.status = updates.status;
      if ('due_date' in updates) dbUpdates.due_date = updates.due_date || null;
      if ('link' in updates) dbUpdates.link = updates.link || null;
      if ('completed_date' in updates) dbUpdates.completed_date = updates.completed_date || null;
      if ('certificate_file_url' in updates) dbUpdates.certificate_file_url = updates.certificate_file_url || null;
      const { error } = await supabase.from('trainings').update(dbUpdates).eq('id', id);
      handleSupabaseError(error, '교육 수정');
    }
    setTrainings(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const deleteTraining = async (id: string) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('trainings').delete().eq('id', id);
      handleSupabaseError(error, '교육 삭제');
    }
    setTrainings(prev => prev.filter(t => t.id !== id));
  };

  // Waiting Items
  const addWaitingItem = async (item: Omit<WaitingItem, 'id' | 'created_at'>) => {
    const normalizedStudyId = item.study_id || null;
    const newItem: WaitingItem = {
      ...item,
      study_id: normalizedStudyId,
      id: createLocalId('w'),
      created_at: new Date().toISOString(),
      studies: resolveStudyRelation(normalizedStudyId),
    };

    if (isSupabaseConfigured && !isGuest && userId) {
      const { data, error } = await supabase.from('waiting_items').insert([{
        user_id: userId,
        issue_id: isUUID(item.issue_id) ? item.issue_id : null,
        study_id: isUUID(normalizedStudyId) ? normalizedStudyId : null,
        title: item.title,
        waiting_on: item.waiting_on,
        created_date: item.created_date,
        resolved: false
      }]).select('*, studies(name)').single();
      handleSupabaseError(error, '대기 항목 추가');
      if (data) newItem.id = data.id;
    }

    setWaitingItems(prev => [newItem, ...prev]);
  };

  const toggleWaitingResolved = async (id: string) => {
    const target = waitingItems.find(w => w.id === id);
    if (!target) return;

    const newResolved = !target.resolved;

    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('waiting_items').update({ resolved: newResolved }).eq('id', id);
      handleSupabaseError(error, '대기 항목 상태 변경');
    }

    setWaitingItems(prev => prev.map(w => w.id === id ? { ...w, resolved: newResolved } : w));

    // Keep linked Issue's is_waiting_item flag synchronized with Waiting For resolution
    if (target.issue_id) {
      const nextIsWaiting = !newResolved;
      const nextWaitingTarget = nextIsWaiting ? target.waiting_on : null;
      if (isSupabaseConfigured && !isGuest && isUUID(target.issue_id)) {
        await supabase.from('issues').update({
          is_waiting_item: nextIsWaiting,
          waiting_target: nextWaitingTarget,
          last_updated: new Date().toISOString(),
        }).eq('id', target.issue_id);
      }
      setIssues(prev =>
        prev.map(i =>
          i.id === target.issue_id
            ? {
                ...i,
                is_waiting_item: nextIsWaiting,
                waiting_target: nextIsWaiting ? (i.waiting_target || target.waiting_on) : undefined,
                last_updated: new Date().toISOString(),
              }
            : i
        )
      );
    }
  };

  // Issues (synchronized with Waiting Items)
  const addIssue = async (issueData: Omit<Issue, 'id' | 'created_at' | 'last_updated'>) => {
    const normalizedStudyId = issueData.study_id || null;
    const isActiveWaiting = Boolean(issueData.is_waiting_item && issueData.status !== '해결');
    const newIssue: Issue = {
      ...issueData,
      study_id: normalizedStudyId,
      is_waiting_item: isActiveWaiting,
      waiting_target: isActiveWaiting ? (issueData.waiting_target || '회신대기') : undefined,
      id: createLocalId('i'),
      created_at: new Date().toISOString(),
      last_updated: new Date().toISOString(),
      studies: resolveStudyRelation(normalizedStudyId),
    };

    if (isSupabaseConfigured && !isGuest && userId) {
      const { data, error } = await supabase.from('issues').insert([{
        user_id: userId,
        study_id: isUUID(normalizedStudyId) ? normalizedStudyId : null,
        title: issueData.title,
        description: issueData.description || null,
        category: issueData.category || null,
        priority: issueData.priority || 'Medium',
        owner: issueData.owner || null,
        due_date: issueData.due_date || null,
        status: issueData.status,
        is_waiting_item: isActiveWaiting,
        waiting_target: isActiveWaiting ? (issueData.waiting_target || '회신대기') : null,
        discovered_date: issueData.discovered_date || null,
        related_files: issueData.related_files || null,
        source_log_id: isUUID(issueData.source_log_id) ? issueData.source_log_id : null
      }]).select('*, studies(name)').single();
      handleSupabaseError(error, '이슈 추가');
      if (data) newIssue.id = data.id;
    }

    setIssues(prev => [newIssue, ...prev]);

    if (isActiveWaiting) {
      await addWaitingItem({
        issue_id: newIssue.id,
        study_id: normalizedStudyId,
        title: newIssue.title,
        waiting_on: newIssue.waiting_target || '회신대기',
        created_date: format(new Date(), 'yyyy-MM-dd'),
        resolved: false,
      });
    }
  };

  const updateIssue = async (id: string, updates: Partial<Issue>) => {
    const existing = issues.find(i => i.id === id);
    const hasStudyUpdate = 'study_id' in updates;
    const nextStudyId = hasStudyUpdate ? (updates.study_id || null) : existing?.study_id ?? null;

    const patch: Partial<Issue> = {
      ...updates,
      ...(hasStudyUpdate ? { study_id: nextStudyId, studies: resolveStudyRelation(nextStudyId) } : {}),
      last_updated: new Date().toISOString(),
    };

    const nextStatus = patch.status ?? existing?.status ?? '진행중';
    const nextIsWaiting = nextStatus === '해결'
      ? false
      : (patch.is_waiting_item ?? existing?.is_waiting_item ?? false);
    const nextWaitingTarget = nextIsWaiting
      ? (patch.waiting_target ?? existing?.waiting_target ?? '회신대기')
      : undefined;

    patch.is_waiting_item = nextIsWaiting;
    patch.waiting_target = nextWaitingTarget;

    if (isSupabaseConfigured && !isGuest && userId) {
      if (isUUID(id)) {
        const dbPayload: Record<string, unknown> = {
          title: patch.title,
          description: patch.description ?? null,
          category: patch.category ?? null,
          priority: patch.priority ?? existing?.priority ?? 'Medium',
          owner: patch.owner ?? null,
          due_date: patch.due_date ?? null,
          status: patch.status,
          is_waiting_item: nextIsWaiting,
          waiting_target: nextWaitingTarget ?? null,
          discovered_date: patch.discovered_date ?? null,
          related_files: patch.related_files ?? null,
          last_updated: patch.last_updated,
        };
        if (hasStudyUpdate) {
          dbPayload.study_id = isUUID(nextStudyId) ? nextStudyId : null;
        }
        const { error } = await supabase.from('issues').update(dbPayload).eq('id', id);
        handleSupabaseError(error, '이슈 수정(업데이트)');
      } else {
        // non-UUID legacy string: insert into Supabase
        const { data, error } = await supabase.from('issues').insert([{
          user_id: userId,
          study_id: isUUID(nextStudyId) ? nextStudyId : null,
          title: patch.title || existing?.title || '신규 이슈',
          description: patch.description ?? existing?.description ?? null,
          category: patch.category ?? existing?.category ?? null,
          priority: patch.priority ?? existing?.priority ?? 'Medium',
          owner: patch.owner ?? existing?.owner ?? null,
          due_date: patch.due_date ?? existing?.due_date ?? null,
          status: nextStatus,
          is_waiting_item: nextIsWaiting,
          waiting_target: nextWaitingTarget ?? null,
          discovered_date: patch.discovered_date ?? existing?.discovered_date ?? null,
          related_files: patch.related_files ?? existing?.related_files ?? null,
          source_log_id: isUUID(patch.source_log_id ?? existing?.source_log_id)
            ? (patch.source_log_id ?? existing?.source_log_id)
            : null
        }]).select('*, studies(name)').single();
        handleSupabaseError(error, '이슈 수정(신규 삽입)');
        if (data) patch.id = data.id;
      }
    }

    const finalIssueId = patch.id || id;
    const finalTitle = patch.title ?? existing?.title ?? '';
    const finalStudyRel = resolveStudyRelation(nextStudyId);

    setIssues(prev => prev.map(i => i.id === id ? { ...i, ...patch } : i));

    // Synchronize linked WaitingItem(s)
    const linkedWaiting = waitingItems.find(w => w.issue_id === id || w.issue_id === finalIssueId);
    if (nextIsWaiting) {
      if (linkedWaiting) {
        if (isSupabaseConfigured && !isGuest && isUUID(linkedWaiting.id)) {
          await supabase.from('waiting_items').update({
            issue_id: isUUID(finalIssueId) ? finalIssueId : null,
            study_id: isUUID(nextStudyId) ? nextStudyId : null,
            title: finalTitle,
            waiting_on: nextWaitingTarget || '회신대기',
            resolved: false,
          }).eq('id', linkedWaiting.id);
        }
        setWaitingItems(prev =>
          prev.map(w =>
            w.id === linkedWaiting.id
              ? {
                  ...w,
                  issue_id: finalIssueId,
                  study_id: nextStudyId,
                  studies: finalStudyRel,
                  title: finalTitle,
                  waiting_on: nextWaitingTarget || '회신대기',
                  resolved: false,
                }
              : w
          )
        );
      } else {
        await addWaitingItem({
          issue_id: finalIssueId,
          study_id: nextStudyId,
          title: finalTitle,
          waiting_on: nextWaitingTarget || '회신대기',
          created_date: format(new Date(), 'yyyy-MM-dd'),
          resolved: false,
        });
      }
    } else if (linkedWaiting && !linkedWaiting.resolved) {
      if (isSupabaseConfigured && !isGuest && isUUID(linkedWaiting.id)) {
        await supabase.from('waiting_items').update({ resolved: true }).eq('id', linkedWaiting.id);
      }
      setWaitingItems(prev =>
        prev.map(w => w.id === linkedWaiting.id ? { ...w, resolved: true } : w)
      );
    }
  };

  const deleteIssue = async (id: string) => {
    const linkedWaitingIds = waitingItems.filter(w => w.issue_id === id).map(w => w.id);
    if (isSupabaseConfigured && !isGuest) {
      if (isUUID(id)) {
        const { error } = await supabase.from('issues').delete().eq('id', id);
        handleSupabaseError(error, '이슈 삭제');
      }
      for (const wid of linkedWaitingIds) {
        if (isUUID(wid)) {
          await supabase.from('waiting_items').delete().eq('id', wid);
        }
      }
    }
    setIssues(prev => prev.filter(i => i.id !== id));
    if (linkedWaitingIds.length > 0) {
      setWaitingItems(prev => prev.filter(w => w.issue_id !== id));
    }
  };

  // Email Templates CRUD
  const addEmailTemplate = async (templateData: Omit<EmailTemplate, 'id' | 'created_at' | 'updated_at'>) => {
    const nowIso = new Date().toISOString();
    const newTemplate: EmailTemplate = {
      ...templateData,
      id: createLocalId('et'),
      category: templateData.category || '기타',
      is_pinned: Boolean(templateData.is_pinned),
      created_at: nowIso,
      updated_at: nowIso,
    };

    if (isSupabaseConfigured && !isGuest && userId) {
      const { data, error } = await supabase.from('email_templates').insert([{
        user_id: userId,
        title: newTemplate.title,
        category: newTemplate.category,
        subject: newTemplate.subject || null,
        body: newTemplate.body,
        is_pinned: newTemplate.is_pinned,
      }]).select().single();
      handleSupabaseError(error, '메일 양식 추가');
      if (data) newTemplate.id = data.id;
    }

    setEmailTemplates(prev => [newTemplate, ...prev]);
  };

  const updateEmailTemplate = async (id: string, updates: Partial<EmailTemplate>) => {
    const nowIso = new Date().toISOString();
    const patch: Partial<EmailTemplate> = { ...updates, updated_at: nowIso };

    if (isSupabaseConfigured && !isGuest && userId) {
      if (isUUID(id)) {
        const dbPayload: Record<string, unknown> = { updated_at: nowIso };
        if ('title' in updates) dbPayload.title = updates.title;
        if ('category' in updates) dbPayload.category = updates.category || '기타';
        if ('subject' in updates) dbPayload.subject = updates.subject || null;
        if ('body' in updates) dbPayload.body = updates.body;
        if ('is_pinned' in updates) dbPayload.is_pinned = Boolean(updates.is_pinned);
        const { error } = await supabase.from('email_templates').update(dbPayload).eq('id', id);
        handleSupabaseError(error, '메일 양식 수정');
      } else {
        const existing = emailTemplates.find(et => et.id === id);
        const { data, error } = await supabase.from('email_templates').insert([{
          user_id: userId,
          title: updates.title ?? existing?.title ?? '새 메일 양식',
          category: updates.category ?? existing?.category ?? '기타',
          subject: ('subject' in updates ? updates.subject : existing?.subject) || null,
          body: updates.body ?? existing?.body ?? '',
          is_pinned: updates.is_pinned ?? existing?.is_pinned ?? false,
        }]).select().single();
        handleSupabaseError(error, '메일 양식 저장');
        if (data) patch.id = data.id;
      }
    }

    setEmailTemplates(prev => prev.map(et => et.id === id ? { ...et, ...patch } : et));
  };

  const deleteEmailTemplate = async (id: string) => {
    if (isSupabaseConfigured && !isGuest && isUUID(id)) {
      const { error } = await supabase.from('email_templates').delete().eq('id', id);
      handleSupabaseError(error, '메일 양식 삭제');
    }
    setEmailTemplates(prev => prev.filter(et => et.id !== id));
  };

  const togglePinEmailTemplate = async (id: string) => {
    const target = emailTemplates.find(et => et.id === id);
    if (!target) return;
    await updateEmailTemplate(id, { is_pinned: !target.is_pinned });
  };

  const getDashboardSummary = (): DashboardSummary => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const in3DaysStr = format(addDays(new Date(), 3), 'yyyy-MM-dd');

    const dueTodayCount =
      issues.filter(i => i.status !== '해결' && i.due_date === todayStr).length +
      trainings.filter(t => t.status !== '완료' && t.due_date === todayStr).length;

    const dueWithin3DaysCount =
      issues.filter(i => i.status !== '해결' && i.due_date && i.due_date > todayStr && i.due_date <= in3DaysStr).length +
      trainings.filter(t => t.status !== '완료' && t.due_date && t.due_date > todayStr && t.due_date <= in3DaysStr).length;

    const overdueCount =
      issues.filter(i => i.status !== '해결' && i.due_date && i.due_date < todayStr).length +
      trainings.filter(t => t.status !== '완료' && t.due_date && t.due_date < todayStr).length;

    const trainingUpcomingCount = trainings.filter(t => t.status !== '완료').length;
    const waitingCount = waitingItems.filter(w => !w.resolved).length;

    const todayWorkLogs = workLogs.filter(w => w.date === todayStr && !w.is_planned);

    return {
      dueTodayCount,
      dueWithin3DaysCount,
      waitingCount,
      overdueCount,
      trainingUpcomingCount,
      workLogMissingToday: todayWorkLogs.length === 0,
    };
  };

  return (
    <DataContext.Provider
      value={{
        studies,
        contacts,
        milestones,
        workLogs,
        trainings,
        issues,
        waitingItems,
        emailTemplates,
        loading,
        isOnline,
        isDemoMode: isGuest || !isSupabaseConfigured,
        isSyncing,
        lastSyncedAt,
        hasPendingSync: hasPendingSync || hasUnsyncedLocalItems,
        resetDemoData,
        syncAllToSupabase,
        addWorkLog,
        updateWorkLog,
        completePlannedWorkLog,
        deleteWorkLog,
        addStudy,
        updateStudy,
        deleteStudy,
        addContact,
        deleteContact,
        toggleMilestone,
        addMilestone,
        deleteMilestone,
        addTraining,
        updateTraining,
        deleteTraining,
        addIssue,
        updateIssue,
        deleteIssue,
        addWaitingItem,
        toggleWaitingResolved,
        addEmailTemplate,
        updateEmailTemplate,
        deleteEmailTemplate,
        togglePinEmailTemplate,
        getDashboardSummary,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useData = () => {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within DataProvider');
  return context;
};
