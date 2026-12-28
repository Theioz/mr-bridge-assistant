-- #805: the "not a future date" rule counted days in Pacific time, so in Asia or Europe a meal eaten
-- on the owner's own date could be refused as tomorrow's. It now uses `profile.timezone`, the zone
-- chosen in the app, and Pacific when there is none. The rest of the function is unchanged from
-- 20260910120000. `set search_path` is repeated because `create or replace` drops what
-- 20261228120000 set.

create or replace function public.meal_plans_check_eaten_evidence()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  today_local date;
  zone        text;
  evidence    int;
  macro_backed boolean;
begin
  if new.status is distinct from 'eaten' then
    return new;
  end if;

  select p.value into zone
    from public.profile p
    join pg_catalog.pg_timezone_names z on z.name = p.value
   where p.user_id = new.user_id and p.key = 'timezone';

  today_local := (now() at time zone coalesce(zone, 'America/Los_Angeles'))::date;

  -- R1. You cannot have eaten a meal that has not happened yet. This is the shape that produced
  -- the 2026-09-10 report and the 2026-07-23 row: a planning write dated forward.
  if new.date > today_local then
    raise exception
      'meal_plans %/%: cannot set status=''eaten'' on a FUTURE date (% is after %). A plan is created as ''planned'' and becomes ''eaten'' when the meal is actually logged. Marking it eaten in advance puts the row in its terminal state, so the app offers no "Ate this" button and meal_log is never written — the meal then logs nothing and the day''s macros stay flat.',
      new.date, new.meal_type, new.date, today_local;
  end if;

  -- R2. A row that ARRIVES eaten is a backfill, and a backfill must be backed by the log it
  -- claims. Match on (user_id, date, meal_type): on INSERT the plan has no id yet for a
  -- pre-existing meal_log row to reference, so meal_plan_id cannot be the test.
  if tg_op = 'INSERT' then
    select count(*) into evidence
      from public.meal_log ml
     where ml.user_id = new.user_id
       and ml.date = new.date
       and ml.meal_type is not distinct from new.meal_type;

    if evidence = 0 then
      raise exception
        'meal_plans %/%: inserted with status=''eaten'' but there is no meal_log row for that user, date and meal_type. Write the meal_log row FIRST, then the plan — a plan status is not evidence a meal was logged, and the two are separate rows on separate paths. If you meant to plan this meal, insert it as ''planned''.',
        new.date, new.meal_type;
    end if;
  end if;

  -- R3. A macro-backed plan flipping to 'eaten' must have produced a log row. Macro-less plans
  -- ("Eating out", an unresolved recipe) are exempt: KitchenPanel's status-only button is the
  -- designed path for them and logs nothing on purpose.
  if tg_op = 'UPDATE' and old.status is distinct from 'eaten' then
    macro_backed := new.cook_id is not null
      or exists (
        select 1 from public.recipes r
         where r.id = new.recipe_id
           and r.macros_computed_at is not null
      );

    if macro_backed then
      select count(*) into evidence
        from public.meal_log ml
       where ml.user_id = new.user_id
         and (
           ml.meal_plan_id = new.id
           or (ml.date = new.date and ml.meal_type is not distinct from new.meal_type)
         );

      if evidence = 0 then
        raise exception
          'meal_plans %/%: this plan is macro-backed (a cook, or a recipe with resolved macros) so eating it must write a meal_log row, and none exists. The app does this in one step — /api/meals/eat inserts the log, draws the cook down, then sets the status. Setting the status on its own records that it happened while logging no macros, which is the failure this rule exists to stop.',
          new.date, new.meal_type;
      end if;
    end if;
  end if;

  return new;
end;
$$;
