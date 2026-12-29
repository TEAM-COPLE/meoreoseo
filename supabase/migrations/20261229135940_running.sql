-- 러닝을 더 자세히 기록하기
--
-- workouts 에 run 칸을 더한다. 러닝(activity = 'running')일 때만 채우고, 다른 운동이면 null 이다.
--   예: {"seconds": 1656, "kind": "tempo", "place": "outdoor",
--        "splits": [{"km": 1, "seconds": 331}, {"km": 1, "seconds": 326}],
--        "avgHr": 152, "maxHr": 171, "cadence": 174, "climb": 38, "shoe": "페가수스 41"}
--   칸마다의 뜻은 앱의 src/lib/database.types.ts (RunJson) 에 적어 두었다.
-- 거리는 지금처럼 distance_km 에, 반올림한 시간(분)은 duration_minutes 에 함께 남긴다.
-- 그래서 이 칸을 모르는 예전 앱에서도 러닝 기록이 그대로 보인다.

alter table public.workouts
  add column run jsonb,
  add constraint workouts_run_check check (
    run is null
    -- 모양이 다른 값을 숫자로 바꾸다 오류가 나지 않도록, 위에서부터 차례로 확인한다.
    or case
      when jsonb_typeof(run) is distinct from 'object' then false
      when octet_length(run::text) > 16384 then false
      when jsonb_typeof(run -> 'seconds') is distinct from 'number' then false
      when (run ->> 'seconds')::numeric not between 1 and 86400 then false
      when run ? 'splits' and jsonb_typeof(run -> 'splits') is distinct from 'array' then false
      when run ? 'splits' and jsonb_array_length(run -> 'splits') > 100 then false
      else true
    end
  );
