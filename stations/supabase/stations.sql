-- 가본 역(meiro.kr/stations/) 기기 연동. 한 사람에 한 줄, 기록 전체를 한 덩어리로 둔다.
-- 일기장과 같은 Supabase 프로젝트에서 실행합니다. 여러 번 실행해도 괜찮습니다.
CREATE TABLE IF NOT EXISTS public.station_visits (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  -- {f:{'권역|s|역':1 지나감|2 가봄, '권역|e|노선|역|역':1}, t:{같은 열쇠: 고친 때(ms), 지운 것도 남김}}
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object' AND octet_length(data::text) < 600000),
  rev integer NOT NULL DEFAULT 1, -- 두 기기가 동시에 저장할 때 덮어쓰지 않게 하는 번호
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.station_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.station_visits FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.station_visits TO authenticated;
GRANT ALL ON public.station_visits TO service_role;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station_visits' AND policyname = 'own rows') THEN
    CREATE POLICY "own rows" ON public.station_visits FOR ALL TO authenticated
      USING ((SELECT auth.uid()) = user_id AND public.is_approved((SELECT auth.uid())))
      WITH CHECK ((SELECT auth.uid()) = user_id AND public.is_approved((SELECT auth.uid())));
  END IF;
END $$;
