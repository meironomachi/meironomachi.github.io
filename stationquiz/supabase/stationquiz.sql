-- 역 이름 맞히기(meiro.kr/stationquiz/) 기기 연동. 한 사람에 한 줄, 진행과 최고 기록 전체를 한 덩어리로 둔다.
-- 일기장과 같은 Supabase 프로젝트에서 실행합니다. 여러 번 실행해도 괜찮습니다.
CREATE TABLE IF NOT EXISTS public.station_quiz (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  -- {s:{권역:{역:맞힌 때(ms), 지웠으면 음수}}, g:{'권역|노선':{n:새로 시작한 때, h:힌트, over:정답을 봄}}, best:{'one|권역|노선':개수}}
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object' AND octet_length(data::text) < 600000),
  rev integer NOT NULL DEFAULT 1, -- 두 기기가 동시에 저장할 때 덮어쓰지 않게 하는 번호
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.station_quiz ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.station_quiz FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.station_quiz TO authenticated;
GRANT ALL ON public.station_quiz TO service_role;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'station_quiz' AND policyname = 'own rows') THEN
    CREATE POLICY "own rows" ON public.station_quiz FOR ALL TO authenticated
      USING ((SELECT auth.uid()) = user_id AND public.is_approved((SELECT auth.uid())))
      WITH CHECK ((SELECT auth.uid()) = user_id AND public.is_approved((SELECT auth.uid())));
  END IF;
END $$;
