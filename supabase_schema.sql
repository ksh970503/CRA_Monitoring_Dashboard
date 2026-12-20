-- ========================================================
-- CRA/PL Work Management Web App - Supabase Schema
-- ========================================================

-- 1. studies: 과제 마스터
CREATE TABLE IF NOT EXISTS public.studies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  name        TEXT NOT NULL,
  sponsor     TEXT,
  phase       TEXT,                           -- Phase I / II / III / IV / NIS 등
  status      TEXT NOT NULL DEFAULT 'Active',  -- Active / Closed / Suspended / Completed
  site_total  INTEGER DEFAULT 0,
  site_closed INTEGER DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- 2. study_contacts: 과제 담당자
CREATE TABLE IF NOT EXISTS public.study_contacts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  study_id   UUID REFERENCES public.studies(id) ON DELETE CASCADE,
  role       TEXT NOT NULL,  -- CRA / DM / Safety / PV / 통계 / 의뢰자 / 기타
  name       TEXT NOT NULL,
  org        TEXT,
  email      TEXT,
  phone      TEXT
);

-- 3. study_milestones: 마일스톤 체크리스트
CREATE TABLE IF NOT EXISTS public.study_milestones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  study_id    UUID REFERENCES public.studies(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,   -- COV / 재심사보고서 / IRB 종료 / TMF close / Study close 등
  done        BOOLEAN DEFAULT FALSE,
  due_date    DATE,
  done_date   DATE,
  sort_order  INTEGER DEFAULT 0
);

-- 4. work_logs: 업무일지 (is_planned = true 인 경우 업무 계획)
CREATE TABLE IF NOT EXISTS public.work_logs (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  date           DATE NOT NULL DEFAULT CURRENT_DATE,
  study_id       UUID REFERENCES public.studies(id) ON DELETE SET NULL,  -- nullable: 공통업무
  work_type      TEXT NOT NULL,  -- CRA / PL / Client communication / Meeting / Admin / IRB / Monitoring / Report / 기타
  content        TEXT NOT NULL,
  hours          NUMERIC(4,1) DEFAULT 1.0,
  needs_followup BOOLEAN DEFAULT FALSE,
  next_action    TEXT,
  due_date       DATE,
  is_planned     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ DEFAULT now()
);

-- 5. trainings: RMP 교육
CREATE TABLE IF NOT EXISTS public.trainings (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  name                 TEXT NOT NULL,
  status               TEXT NOT NULL DEFAULT '미수강', -- 완료 / 예정 / 미수강
  due_date             DATE,
  link                 TEXT,
  completed_date       DATE,
  certificate_file_url TEXT,
  created_at           TIMESTAMPTZ DEFAULT now(),
  updated_at           TIMESTAMPTZ DEFAULT now()
);

-- 6. issues: Outstanding Issue
CREATE TABLE IF NOT EXISTS public.issues (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  study_id        UUID REFERENCES public.studies(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  description     TEXT,
  category        TEXT,       -- Protocol deviation / Query / TMF / IRB / 기타
  priority        TEXT DEFAULT 'Medium', -- High / Medium / Low
  owner           TEXT,
  due_date        DATE,
  status          TEXT NOT NULL DEFAULT '진행중',  -- 진행중 / 보류 / 해결
  is_waiting_item BOOLEAN DEFAULT FALSE,
  waiting_target  TEXT,
  discovered_date DATE DEFAULT CURRENT_DATE,
  related_files   TEXT,       -- 파일/메일 링크
  last_updated    TIMESTAMPTZ DEFAULT now(),
  created_at      TIMESTAMPTZ DEFAULT now(),
  source_log_id   UUID REFERENCES public.work_logs(id) ON DELETE SET NULL
);

-- 7. waiting_items: Waiting for 목록
CREATE TABLE IF NOT EXISTS public.waiting_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  issue_id     UUID REFERENCES public.issues(id) ON DELETE SET NULL,
  study_id     UUID REFERENCES public.studies(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  waiting_on   TEXT NOT NULL,  -- 누구를 기다리는가
  created_date DATE DEFAULT CURRENT_DATE,
  resolved     BOOLEAN DEFAULT FALSE,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- 8. email_templates: 자주 쓰는 메일 양식
CREATE TABLE IF NOT EXISTS public.email_templates (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  title      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT '기타', -- 모니터링 / IRB / Safety / 사이트 / 의뢰자 / 기타
  subject    TEXT,
  body       TEXT NOT NULL,
  is_pinned  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Row Level Security (RLS) Enable & Policies
ALTER TABLE public.studies          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_contacts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_logs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trainings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waiting_items    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates  ENABLE ROW LEVEL SECURITY;

-- User isolated RLS Policies (optimized with (select auth.uid()) and TO authenticated)
CREATE POLICY "Users can manage own studies"          ON public.studies          FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own study_contacts"   ON public.study_contacts   FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own study_milestones" ON public.study_milestones FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own work_logs"        ON public.work_logs        FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own trainings"        ON public.trainings        FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own issues"           ON public.issues           FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own waiting_items"    ON public.waiting_items    FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can manage own email_templates"  ON public.email_templates  FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- Covering indexes on foreign keys
CREATE INDEX IF NOT EXISTS idx_studies_user_id           ON public.studies (user_id);
CREATE INDEX IF NOT EXISTS idx_study_contacts_user_id    ON public.study_contacts (user_id);
CREATE INDEX IF NOT EXISTS idx_study_contacts_study_id   ON public.study_contacts (study_id);
CREATE INDEX IF NOT EXISTS idx_study_milestones_user_id  ON public.study_milestones (user_id);
CREATE INDEX IF NOT EXISTS idx_study_milestones_study_id ON public.study_milestones (study_id);
CREATE INDEX IF NOT EXISTS idx_work_logs_user_id         ON public.work_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_work_logs_study_id        ON public.work_logs (study_id);
CREATE INDEX IF NOT EXISTS idx_trainings_user_id         ON public.trainings (user_id);
CREATE INDEX IF NOT EXISTS idx_issues_user_id            ON public.issues (user_id);
CREATE INDEX IF NOT EXISTS idx_issues_study_id           ON public.issues (study_id);
CREATE INDEX IF NOT EXISTS idx_issues_source_log_id      ON public.issues (source_log_id);
CREATE INDEX IF NOT EXISTS idx_waiting_items_user_id     ON public.waiting_items (user_id);
CREATE INDEX IF NOT EXISTS idx_waiting_items_study_id    ON public.waiting_items (study_id);
CREATE INDEX IF NOT EXISTS idx_waiting_items_issue_id    ON public.waiting_items (issue_id);
CREATE INDEX IF NOT EXISTS idx_email_templates_user_id   ON public.email_templates (user_id);

-- Storage bucket setup for certificates
INSERT INTO storage.buckets (id, name, public) 
VALUES ('certificates', 'certificates', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can upload certificates"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'certificates' AND auth.role() = 'authenticated');

CREATE POLICY "Anyone can view certificates"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'certificates');

-- Optional idempotent migration for existing deployments
ALTER TABLE public.study_contacts   ADD COLUMN IF NOT EXISTS org TEXT;
ALTER TABLE public.study_milestones ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE public.issues           ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'Medium';
ALTER TABLE public.issues           ADD COLUMN IF NOT EXISTS is_waiting_item BOOLEAN DEFAULT FALSE;
ALTER TABLE public.issues           ADD COLUMN IF NOT EXISTS waiting_target TEXT;
ALTER TABLE public.issues           ALTER COLUMN status SET DEFAULT '진행중';
ALTER TABLE public.work_logs        ADD COLUMN IF NOT EXISTS is_planned BOOLEAN NOT NULL DEFAULT FALSE;
