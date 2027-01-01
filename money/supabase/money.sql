-- $TDL 가계부 데이터베이스
-- 일기장과 같은 Supabase 프로젝트에서 실행합니다. (일기장의 is_approved 함수를 함께 씁니다)
-- Supabase 대시보드 → SQL Editor → + New query 에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 괜찮습니다.
-- 계좌번호, 카드번호, 은행 비밀번호는 저장하지 않습니다.

-- 계좌 (카카오뱅크, 하나, 농협, 현금 …)
CREATE TABLE IF NOT EXISTS public.money_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  bank text NOT NULL DEFAULT 'etc' CHECK (bank IN ('kakao', 'hana', 'nh', 'sc', 'kakaopay', 'cash', 'etc')),
  opening_balance bigint NOT NULL DEFAULT 0,
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 분류 (식비, 카페 … / 용돈, 급여 … / 이체, 저축)
CREATE TABLE IF NOT EXISTS public.money_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('expense', 'income', 'transfer', 'saving')),
  color text NOT NULL DEFAULT '#868e96',
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 거래. amount는 들어오면 +, 나가면 −
CREATE TABLE IF NOT EXISTS public.money_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  account_id uuid NOT NULL REFERENCES public.money_accounts(id) ON DELETE CASCADE,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  amount bigint NOT NULL CHECK (amount <> 0),
  kind text NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense', 'income', 'transfer', 'saving', 'cancel')),
  category_id uuid REFERENCES public.money_categories(id) ON DELETE SET NULL,
  place text NOT NULL DEFAULT '',
  memo text NOT NULL DEFAULT '',
  tx_type text NOT NULL DEFAULT '',
  balance_after bigint,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'import')),
  import_key text,
  pair_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS money_tx_time ON public.money_transactions (user_id, occurred_at);
-- 같은 파일을 두 번 올려도 겹치지 않게
CREATE UNIQUE INDEX IF NOT EXISTS money_tx_import ON public.money_transactions (user_id, import_key) WHERE import_key IS NOT NULL;

-- 자동 분류 규칙: 이 곳(place)은 다음부터 이 분류
CREATE TABLE IF NOT EXISTS public.money_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  place text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('expense', 'income', 'transfer', 'saving')),
  category_id uuid REFERENCES public.money_categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, place)
);

-- 예산: category_id가 비어 있으면 한 달 전체 지출 예산. 매달 같은 금액
CREATE TABLE IF NOT EXISTS public.money_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  category_id uuid REFERENCES public.money_categories(id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- 달마다 다른 예산을 둘 수 있다. month 가 비어 있으면 '기본'이라 모든 달에 적용되고,
-- '2026-12' 처럼 적힌 것이 있으면 그 달만 그 금액을 쓴다.
ALTER TABLE public.money_budgets ADD COLUMN IF NOT EXISTS month text
  CHECK (month IS NULL OR month ~ '^[0-9]{4}-[0-9]{2}$');
DROP INDEX IF EXISTS public.money_budget_one;
CREATE UNIQUE INDEX IF NOT EXISTS money_budget_one ON public.money_budgets
  (user_id, coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(month, ''));

-- 권한: 승인된 본인만
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['money_accounts', 'money_categories', 'money_transactions', 'money_rules', 'money_budgets'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "own rows" ON public.%I', t);
    EXECUTE format('CREATE POLICY "own rows" ON public.%I FOR ALL TO authenticated USING (auth.uid() = user_id AND public.is_approved(auth.uid())) WITH CHECK (auth.uid() = user_id AND public.is_approved(auth.uid()))', t);
  END LOOP;
END $$;

-- 거래는 내 계좌에만 넣을 수 있게
DROP POLICY IF EXISTS "own account only" ON public.money_transactions;
CREATE POLICY "own account only" ON public.money_transactions AS RESTRICTIVE FOR ALL TO authenticated
  USING (true)
  WITH CHECK (EXISTS (SELECT 1 FROM public.money_accounts a WHERE a.id = account_id AND a.user_id = auth.uid()));

-- 고정 수입·지출: 매월 day일에 내역을 자동으로 만듦. end_month가 비어 있으면 계속
CREATE TABLE IF NOT EXISTS public.money_recurring (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('income', 'expense', 'saving')),
  amount bigint NOT NULL CHECK (amount > 0),
  account_id uuid NOT NULL REFERENCES public.money_accounts(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.money_categories(id) ON DELETE SET NULL,
  day smallint NOT NULL CHECK (day BETWEEN 1 AND 31),
  start_month text NOT NULL CHECK (start_month ~ '^\d{4}-\d{2}$'),
  end_month text CHECK (end_month IS NULL OR (end_month ~ '^\d{4}-\d{2}$' AND end_month >= start_month)),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.money_recurring ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.money_recurring TO authenticated;
GRANT ALL ON public.money_recurring TO service_role;
DROP POLICY IF EXISTS "own rows" ON public.money_recurring;
CREATE POLICY "own rows" ON public.money_recurring FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.is_approved(auth.uid()))
  WITH CHECK (auth.uid() = user_id AND public.is_approved(auth.uid())
    AND EXISTS (SELECT 1 FROM public.money_accounts a WHERE a.id = account_id AND a.user_id = auth.uid()));
-- 고정 항목에서 만든 내역 표시 (같은 달에 두 번 만들지 않게)
ALTER TABLE public.money_transactions ADD COLUMN IF NOT EXISTS recurring_id uuid REFERENCES public.money_recurring(id) ON DELETE SET NULL;
ALTER TABLE public.money_transactions ADD COLUMN IF NOT EXISTS recurring_month text;
CREATE UNIQUE INDEX IF NOT EXISTS money_tx_recurring ON public.money_transactions (recurring_id, recurring_month) WHERE recurring_id IS NOT NULL;

-- 적금·예금 계좌: 다른 통장에서 이 이름으로 나간 저축 내역만큼 잔액이 늘어남 (비우면 일반 계좌)
ALTER TABLE public.money_accounts ADD COLUMN IF NOT EXISTS saving_match text;

-- 적금 계산 설정 {start 가입일, months 기간, monthly 월 납입액, rate 금리(%), match 기여금 비율(%)}
ALTER TABLE public.money_accounts ADD COLUMN IF NOT EXISTS saving_plan jsonb;

-- 예정 내역: 아직 실제로 오가지 않은 돈. 합계·잔액에 넣지 않고 표시만 함 (고쳐서 확정하거나 은행 파일을 가져오면 자동 확정)
ALTER TABLE public.money_transactions ADD COLUMN IF NOT EXISTS planned boolean NOT NULL DEFAULT false;

-- 은행 종류 추가: SC제일은행(sc), 카카오페이 머니(kakaopay)
ALTER TABLE public.money_accounts DROP CONSTRAINT IF EXISTS money_accounts_bank_check;
ALTER TABLE public.money_accounts ADD CONSTRAINT money_accounts_bank_check CHECK (bank IN ('kakao', 'hana', 'nh', 'sc', 'kakaopay', 'cash', 'etc'));

-- 부채(빌린 돈)와 상환 기록 – 상환을 계좌에 반영하면 tx_id로 그 내역(이체로 기록)과 이어짐
CREATE TABLE IF NOT EXISTS public.money_debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL, lender text NOT NULL DEFAULT '',
  principal bigint NOT NULL CHECK (principal > 0),
  started_on date, due_on date, rate numeric, memo text NOT NULL DEFAULT '',
  closed boolean NOT NULL DEFAULT false, sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- 거래내역의 곳 이름 조각. 이 말이 든 곳으로 나간 거래를 이 부채의 상환으로 본다.
-- 비어 있으면 손으로 적은 상환만 센다.
ALTER TABLE public.money_debts ADD COLUMN IF NOT EXISTS match text;
-- 자동으로 붙은 거래를 하나씩 넣고 빼기.
--   tx_out: 곳은 맞지만 이 부채의 상환이 아닌 거래
--   tx_in : 곳은 안 맞지만 이 부채의 상환인 거래
ALTER TABLE public.money_debts
  ADD COLUMN IF NOT EXISTS tx_out uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tx_in  uuid[] NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS public.money_debt_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  debt_id uuid NOT NULL REFERENCES public.money_debts(id) ON DELETE CASCADE,
  paid_on date NOT NULL, amount bigint NOT NULL CHECK (amount > 0),
  interest bigint NOT NULL DEFAULT 0 CHECK (interest >= 0),
  tx_id uuid REFERENCES public.money_transactions(id) ON DELETE SET NULL,
  memo text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
-- 권한은 위 가계부 표와 같음 (승인된 본인만), 상환은 내 부채에만 (Supabase 마이그레이션 money_debts 참고)

-- 전월 이월금: 그 달 장부가 혼자서 읽히도록 달마다 계좌별로 한 줄씩 적어 둔다.
-- 잔액·합계에는 안 들어간다 (앱의 isReal 에서 뺌).
ALTER TABLE public.money_transactions DROP CONSTRAINT IF EXISTS money_transactions_kind_check;
ALTER TABLE public.money_transactions ADD CONSTRAINT money_transactions_kind_check
  CHECK (kind IN ('expense', 'income', 'transfer', 'saving', 'cancel', 'carry'));
ALTER TABLE public.money_transactions ADD COLUMN IF NOT EXISTS carry_month text;
-- 계좌마다 한 달에 한 줄만
CREATE UNIQUE INDEX IF NOT EXISTS money_tx_carry
  ON public.money_transactions (user_id, account_id, carry_month) WHERE carry_month IS NOT NULL;

-- PAY에서 계산한 전월 급여를 넣은 줄: 어느 달 근무분인지 (한 달에 한 줄)
ALTER TABLE public.money_transactions ADD COLUMN IF NOT EXISTS pay_month text CHECK (pay_month IS NULL OR pay_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
CREATE UNIQUE INDEX IF NOT EXISTS money_tx_pay ON public.money_transactions (user_id, pay_month) WHERE pay_month IS NOT NULL;
