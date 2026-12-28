-- habit_streaks: one row per habit with its best run and its latest run of completed days (#812).
--
-- The dashboard, /habits and /weekly each fetched every completed habit row ever written to work
-- this out in the app, so the payload grew with every check-in. A streak is a run of consecutive
-- dates; consecutive dates minus their row number give the same value, which is what groups a run.
--
-- The view has no notion of today: the app compares last_date with the owner's date to decide
-- whether the latest run is still going (web/src/lib/streaks.ts).
--
-- APPLY BEFORE deploying the app version that reads it; without it every streak shows as 0.

create view public.habit_streaks with (security_invoker = true) as
with completed as (
  select user_id, habit_id, date,
         date - (row_number() over (partition by user_id, habit_id order by date))::int as run
    from public.habits
   where completed
),
runs as (
  select user_id, habit_id, count(*)::int as days, max(date) as last_date
    from completed
   group by user_id, habit_id, run
)
select user_id,
       habit_id,
       max(days) as best,
       (array_agg(days order by last_date desc))[1] as last_run,
       max(last_date) as last_date
  from runs
 group by user_id, habit_id;

comment on view public.habit_streaks is
  'Best and latest run of completed days per habit. security_invoker: habits RLS applies to the reader.';

revoke all on public.habit_streaks from anon, authenticated, service_role;
grant select on public.habit_streaks to authenticated, service_role;
