-- Garment Connect (FinanceAI) - Supabase PostgreSQL Schema & Migrations
-- Implements 17 tables with UUID PKs, constraints, duplicate import protection,
-- performance indexes, and organisation-level Row-Level Security (RLS).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. companies
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
    industry_sector TEXT NOT NULL DEFAULT 'garment_textile',
    country TEXT NOT NULL DEFAULT 'India',
    base_currency TEXT NOT NULL DEFAULT 'USD' CHECK (char_length(base_currency) BETWEEN 3 AND 10),
    company_size TEXT NOT NULL DEFAULT 'sme',
    objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
    profile_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. company_members
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.company_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    email TEXT,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'manager', 'analyst', 'viewer', 'worker')),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_company_members_user_id ON public.company_members(user_id);
CREATE INDEX IF NOT EXISTS idx_company_members_company_id ON public.company_members(company_id);

-- ============================================================================
-- 5. uploaded_datasets (defined before transaction tables so FKs resolve)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.uploaded_datasets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL,
    dataset_type TEXT NOT NULL CHECK (dataset_type IN ('financial_transactions', 'cross_border_movements', 'operations_data')),
    filename TEXT NOT NULL,
    file_format TEXT NOT NULL CHECK (file_format IN ('csv', 'xlsx')),
    file_sha256 TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes >= 0),
    total_rows INTEGER NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
    valid_rows INTEGER NOT NULL DEFAULT 0 CHECK (valid_rows >= 0),
    invalid_rows INTEGER NOT NULL DEFAULT 0 CHECK (invalid_rows >= 0),
    duplicate_rows INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_rows >= 0),
    quality_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, file_sha256)
);

CREATE INDEX IF NOT EXISTS idx_uploaded_datasets_company_created ON public.uploaded_datasets(company_id, created_at DESC);

-- ============================================================================
-- 3. financial_transactions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.financial_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    dataset_id UUID REFERENCES public.uploaded_datasets(id) ON DELETE SET NULL,
    external_transaction_id TEXT NOT NULL,
    transaction_date DATE NOT NULL,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('incoming', 'outgoing')),
    amount NUMERIC(18, 4) NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL CHECK (char_length(currency) BETWEEN 3 AND 10),
    exchange_rate NUMERIC(18, 6) CHECK (exchange_rate IS NULL OR exchange_rate > 0),
    country TEXT NOT NULL,
    supplier TEXT,
    buyer TEXT,
    category TEXT NOT NULL DEFAULT 'general',
    payment_status TEXT NOT NULL DEFAULT 'completed',
    expected_date DATE,
    actual_settlement_date DATE,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, external_transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_fin_tx_company_date ON public.financial_transactions(company_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_fin_tx_company_supplier ON public.financial_transactions(company_id, supplier);

-- ============================================================================
-- 4. weekly_financial_summaries
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.weekly_financial_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    week_start DATE NOT NULL,
    week_end DATE NOT NULL,
    week_label TEXT NOT NULL,
    total_incoming NUMERIC(18, 4) NOT NULL DEFAULT 0,
    total_outgoing NUMERIC(18, 4) NOT NULL DEFAULT 0,
    net_cash_flow NUMERIC(18, 4) NOT NULL DEFAULT 0,
    transaction_count INTEGER NOT NULL DEFAULT 0,
    delayed_count INTEGER NOT NULL DEFAULT 0,
    delayed_amount NUMERIC(18, 4) NOT NULL DEFAULT 0,
    metrics_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, week_start)
);

CREATE INDEX IF NOT EXISTS idx_weekly_fin_company_week ON public.weekly_financial_summaries(company_id, week_start DESC);

-- ============================================================================
-- 6. cross_border_movements
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cross_border_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    dataset_id UUID REFERENCES public.uploaded_datasets(id) ON DELETE SET NULL,
    external_transaction_id TEXT NOT NULL,
    origin_country TEXT NOT NULL,
    destination_country TEXT NOT NULL,
    currency TEXT NOT NULL CHECK (char_length(currency) BETWEEN 3 AND 10),
    amount NUMERIC(18, 4) NOT NULL CHECK (amount > 0),
    exchange_rate NUMERIC(18, 6) CHECK (exchange_rate IS NULL OR exchange_rate > 0),
    transaction_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    category TEXT NOT NULL DEFAULT 'supplier_payment',
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, external_transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_cbm_company_date ON public.cross_border_movements(company_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_cbm_company_dest ON public.cross_border_movements(company_id, destination_country);

-- ============================================================================
-- 7. operational_records
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.operational_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    record_date DATE NOT NULL,
    department TEXT NOT NULL,
    shift TEXT DEFAULT 'day',
    units_produced INTEGER CHECK (units_produced IS NULL OR units_produced >= 0),
    defect_rate_pct NUMERIC(5, 2) CHECK (defect_rate_pct IS NULL OR (defect_rate_pct >= 0 AND defect_rate_pct <= 100)),
    notes TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ops_records_company_date ON public.operational_records(company_id, record_date DESC);

-- ============================================================================
-- 8. turnaround_records
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.turnaround_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    order_id TEXT NOT NULL,
    department TEXT NOT NULL,
    order_created_at TIMESTAMPTZ NOT NULL,
    processing_started_at TIMESTAMPTZ,
    expected_completion_at TIMESTAMPTZ NOT NULL,
    actual_completion_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'in_progress',
    sla_hours NUMERIC(8, 2) NOT NULL DEFAULT 24.0 CHECK (sla_hours > 0),
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (company_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_turnaround_company_created ON public.turnaround_records(company_id, order_created_at DESC);

-- ============================================================================
-- 9. time_box_tasks
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.time_box_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    task_name TEXT NOT NULL,
    assigned_team TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    deadline TIMESTAMPTZ NOT NULL,
    estimated_duration_minutes INTEGER NOT NULL CHECK (estimated_duration_minutes > 0),
    actual_duration_minutes INTEGER CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes >= 0),
    completion_status TEXT NOT NULL CHECK (completion_status IN ('pending', 'in_progress', 'completed', 'delayed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_timebox_company_deadline ON public.time_box_tasks(company_id, deadline DESC);

-- ============================================================================
-- 10. hygiene_inspections
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.hygiene_inspections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    inspection_date DATE NOT NULL,
    factory_area TEXT NOT NULL,
    cleanliness_status TEXT NOT NULL CHECK (cleanliness_status IN ('pass', 'warning', 'fail')),
    hygiene_score NUMERIC(5, 2) NOT NULL CHECK (hygiene_score >= 0 AND hygiene_score <= 100),
    hygiene_checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
    inspection_result TEXT NOT NULL,
    corrective_action TEXT,
    responsible_team TEXT NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hygiene_company_date ON public.hygiene_inspections(company_id, inspection_date DESC);

-- ============================================================================
-- 11. worker_feedback
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.worker_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    submitted_by_user_id UUID,
    feedback_date DATE NOT NULL,
    department TEXT NOT NULL,
    satisfaction_score NUMERIC(3, 2) NOT NULL CHECK (satisfaction_score >= 1 AND satisfaction_score <= 5),
    feedback_category TEXT NOT NULL,
    comments TEXT,
    follow_up_status TEXT NOT NULL DEFAULT 'open' CHECK (follow_up_status IN ('open', 'in_review', 'resolved')),
    is_anonymous BOOLEAN NOT NULL DEFAULT true,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_worker_feedback_company_date ON public.worker_feedback(company_id, feedback_date DESC);

-- ============================================================================
-- 12. ai_analysis_reports
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_analysis_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    requested_by UUID NOT NULL,
    module TEXT NOT NULL,
    query_text TEXT NOT NULL,
    model_used TEXT NOT NULL,
    summary TEXT NOT NULL,
    structured_output JSONB NOT NULL DEFAULT '{}'::jsonb,
    confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
    token_usage JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_reports_company_created ON public.ai_analysis_reports(company_id, created_at DESC);

-- ============================================================================
-- 13. decision_recommendations
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.decision_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES public.ai_analysis_reports(id) ON DELETE CASCADE,
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    problem TEXT NOT NULL,
    supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
    suggested_action TEXT NOT NULL,
    expected_outcome TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    risks_and_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
    management_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (management_status IN ('pending_review', 'approved', 'deferred', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_decision_recs_company_created ON public.decision_recommendations(company_id, created_at DESC);

-- ============================================================================
-- 14. economic_indicators
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.economic_indicators (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    indicator_name TEXT NOT NULL,
    category TEXT NOT NULL,
    country TEXT NOT NULL,
    period_date DATE NOT NULL,
    value NUMERIC(18, 6) NOT NULL,
    unit TEXT NOT NULL,
    source_name TEXT NOT NULL,
    source_url TEXT,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_econ_ind_country_date ON public.economic_indicators(country, period_date DESC);

-- ============================================================================
-- 15. research_updates
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    relevance_to_garments TEXT NOT NULL DEFAULT '',
    source_name TEXT NOT NULL,
    source_url TEXT NOT NULL,
    published_at DATE NOT NULL,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_research_updates_published ON public.research_updates(published_at DESC);

-- ============================================================================
-- 16. grant_opportunities
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.grant_opportunities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    grant_name TEXT NOT NULL,
    funding_organisation TEXT NOT NULL,
    eligibility TEXT NOT NULL,
    sector TEXT NOT NULL,
    geographic_restrictions TEXT NOT NULL,
    funding_amount TEXT NOT NULL,
    application_deadline DATE,
    official_source_url TEXT NOT NULL,
    application_status TEXT NOT NULL DEFAULT 'open',
    is_sample_data BOOLEAN NOT NULL DEFAULT false,
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grants_deadline ON public.grant_opportunities(application_deadline ASC);

-- ============================================================================
-- 17. audit_logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    status TEXT NOT NULL DEFAULT 'success',
    ip_address TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_company_created ON public.audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON public.audit_logs(user_id, created_at DESC);

-- ============================================================================
-- Row-Level Security (RLS) for Organisation-Level Isolation
-- ============================================================================
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_datasets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_financial_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cross_border_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operational_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.turnaround_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_box_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hygiene_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_analysis_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decision_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.economic_indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grant_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Membership helper function
CREATE OR REPLACE FUNCTION public.is_company_member(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.company_members cm
        WHERE cm.company_id = target_company_id
          AND cm.user_id = auth.uid()
          AND cm.is_active = true
    );
$$;

CREATE POLICY companies_member_read ON public.companies
    FOR SELECT USING (public.is_company_member(id));

CREATE POLICY company_members_self_or_org_read ON public.company_members
    FOR SELECT USING (user_id = auth.uid() OR public.is_company_member(company_id));

CREATE POLICY org_isolation_uploaded_datasets ON public.uploaded_datasets
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_financial_transactions ON public.financial_transactions
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_weekly_summaries ON public.weekly_financial_summaries
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_cross_border ON public.cross_border_movements
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_operational_records ON public.operational_records
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_turnaround ON public.turnaround_records
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_time_box ON public.time_box_tasks
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_hygiene ON public.hygiene_inspections
    FOR ALL USING (public.is_company_member(company_id));

-- Worker feedback: submitters can insert, only management/HR/admins or submitter can read
CREATE POLICY org_isolation_worker_feedback_insert ON public.worker_feedback
    FOR INSERT WITH CHECK (public.is_company_member(company_id));

CREATE POLICY org_isolation_worker_feedback_read ON public.worker_feedback
    FOR SELECT USING (
        submitted_by_user_id = auth.uid()
        OR EXISTS (
            SELECT 1 FROM public.company_members cm
            WHERE cm.company_id = worker_feedback.company_id
              AND cm.user_id = auth.uid()
              AND cm.is_active = true
              AND cm.role IN ('owner', 'admin', 'manager')
        )
    );

CREATE POLICY org_isolation_ai_reports ON public.ai_analysis_reports
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_decision_recs ON public.decision_recommendations
    FOR ALL USING (public.is_company_member(company_id));

CREATE POLICY org_isolation_economic_indicators ON public.economic_indicators
    FOR SELECT USING (company_id IS NULL OR public.is_company_member(company_id));

CREATE POLICY org_isolation_research_updates ON public.research_updates
    FOR SELECT USING (company_id IS NULL OR public.is_company_member(company_id));

CREATE POLICY org_isolation_grant_opportunities ON public.grant_opportunities
    FOR SELECT USING (company_id IS NULL OR public.is_company_member(company_id));

CREATE POLICY org_isolation_audit_logs_read ON public.audit_logs
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.company_members cm
            WHERE cm.company_id = audit_logs.company_id
              AND cm.user_id = auth.uid()
              AND cm.is_active = true
              AND cm.role IN ('owner', 'admin')
        )
    );
