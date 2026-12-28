-- Made-up data for the throwaway browser-test account, so the pages render what they are for:
-- charts, rows, pills and badges. Every value is invented. Dates are relative to today.
-- Applied by smoke/stack.sh with -v uid=<the test user's id>.

select (now() at time zone 'America/Los_Angeles')::date as today \gset

insert into profile (user_id, key, value) values
  (:'uid', 'name', 'Sam Example'),
  (:'uid', 'weight_goal_lbs', '165'),
  (:'uid', 'weekly_workout_goal', '3'),
  (:'uid', 'waist_goal_in', '33');

insert into tasks (user_id, title, priority, status, due_date, category) values
  (:'uid', 'Renew library card', 'high', 'active', :'today'::date - 2, 'errands'),
  (:'uid', 'Book a table for four', 'medium', 'active', :'today', 'social'),
  (:'uid', 'Read chapter three', 'low', 'active', :'today'::date + 5, null),
  (:'uid', 'A task with a title long enough that it has to wrap on a narrow phone screen', null, 'active', null, null);
insert into tasks (user_id, title, status, completed_at) values
  (:'uid', 'Water the plants', 'completed', now() - interval '1 day');
-- Enough of them that the scrolling lists on /weekly and /dashboard really scroll.
insert into tasks (user_id, title, status, completed_at)
  select :'uid', 'Finished errand ' || n, 'completed', now() - n * interval '3 hours'
  from generate_series(1, 14) n;
insert into tasks (user_id, title, priority, status, due_date)
  select :'uid', 'Upcoming errand ' || n, 'medium', 'active', :'today'::date + n
  from generate_series(1, 10) n;
insert into tasks (user_id, title, status, parent_id)
  select user_id, 'Find the old card', 'active', id from tasks where title = 'Renew library card';

insert into habit_registry (user_id, name, category, active) values
  (:'uid', 'Stretch', 'health', true), (:'uid', 'Read', 'learning', true);
insert into habits (user_id, habit_id, date, completed)
  select :'uid', h.id, :'today'::date - d, d % 3 <> 0
  from habit_registry h, generate_series(1, 20) d;

insert into fitness_log (user_id, date, weight_lb, body_fat_pct, bmi, muscle_mass_lb, source)
  select :'uid', :'today'::date - d, 170 + d * 0.1, 20 + d * 0.05, 24, 130, 'manual'
  from generate_series(0, 40, 2) d;
insert into body_measurements (user_id, date, waist_in)
  select :'uid', :'today'::date - d, 34 + d * 0.05 from generate_series(5, 40, 7) d;
insert into recovery_metrics (user_id, date, bedtime, total_sleep_hrs, deep_hrs, rem_hrs, light_hrs,
    awake_hrs, avg_hrv, resting_hr, readiness, sleep_score, activity_score, active_cal, steps, source)
  select :'uid', :'today'::date - d, '23:10', 7 + (d % 3) * 0.4, 1.2, 1.6, 4.2, 0.4, 45 + d % 9,
    56 + d % 4, 70 + d % 20, 72 + d % 18, 75, 380 + d * 5, 7000 + d * 90, 'manual'
  from generate_series(0, 40) d;
insert into workout_sessions (user_id, date, start_time, activity, duration_mins, calories, avg_hr, source)
  select :'uid', :'today'::date - d, '07:30', case when d % 2 = 0 then 'Run' else 'Walk' end, 35, 300, 138, 'manual'
  from generate_series(1, 25, 3) d;

insert into workout_plans (user_id, date, name, status, warmup, workout, cooldown)
  select :'uid', :'today'::date + d, 'Full body', 'planned',
    '[{"exercise":"Arm circles","sets":1,"reps":"20","description":"Slow, both ways."}]',
    '[{"exercise":"Goblet squat","sets":3,"reps":"10","weight_lbs":35,"description":"Elbows inside the knees."},
      {"exercise":"Dumbbell row","sets":3,"reps":"12","weight_lbs":30,"description":"Flat back."}]',
    '[{"exercise":"Hamstring stretch","sets":1,"reps":"30s","description":"Easy."}]'
  from generate_series(0, 2, 2) d;
with s as (
  insert into strength_sessions (user_id, performed_on, started_at, completed_at, perceived_effort)
  values (:'uid', :'today'::date - 3, now() - interval '73 hours', now() - interval '72 hours', 7)
  returning id
)
insert into strength_session_sets (session_id, exercise_name, exercise_order, set_number, weight_kg, reps)
  select s.id, 'Goblet squat', 1, n, 15.9, 10 from s, generate_series(1, 3) n;
insert into exercise_prs (user_id, exercise_name, weight_pr_kg, rep_pr_reps, rep_pr_weight_kg, volume_pr_kg,
    weight_pr_achieved_at, rep_pr_achieved_at, volume_pr_achieved_at) values
  (:'uid', 'Goblet squat', 15.9, 10, 15.9, 477, now() - interval '3 days', now() - interval '3 days',
   now() - interval '3 days');

insert into recipes (user_id, name, cuisine, ingredients, instructions, tags, calories, protein_g, carbs_g, fat_g, fiber_g, macros_computed_at)
  values (:'uid', 'Lentil soup', 'Example', '1 cup lentils', 'Simmer until soft.', '{soup}', 420, 22, 60, 9, 15, now());
insert into meal_log (user_id, date, meal_type, notes, calories, protein_g, carbs_g, fat_g, fiber_g, source)
  select :'uid', :'today'::date - d, m.t, m.n, m.c, 25, 50, 12, 8, 'manual'
  from generate_series(0, 6) d,
    (values ('breakfast', 'Porridge with berries', 380), ('dinner', 'Lentil soup', 620)) m(t, n, c);
-- Older than the week Meals opens with, after a gap.
insert into meal_log (user_id, date, meal_type, notes, calories, protein_g, carbs_g, fat_g, source)
  values (:'uid', :'today'::date - 25, 'lunch', 'Leek and potato pie', 700, 20, 80, 30, 'manual');
insert into cooks (user_id, recipe_id, name, cooked_on, portions, portions_remaining, calories, protein_g, carbs_g, fat_g)
  select user_id, id, name, :'today'::date - 1, 4, 3, 420, 22, 60, 9 from recipes;
insert into meal_plans (user_id, date, meal_type, cook_id, status)
  select user_id, :'today'::date + 1, 'lunch', id, 'planned' from cooks;
-- For the grocery list: peas are in the kitchen (below), tomatoes are not.
with r as (
  insert into recipes (user_id, name, instructions, typical_portions, ingredients_json)
  values (:'uid', 'Tomato pea stew', 'Simmer together.', 1,
    '[{"item":"Tomatoes","quantity":400,"unit":"g"},{"item":"Peas","quantity":100,"unit":"g"}]')
  returning id
)
insert into meal_plans (user_id, date, meal_type, recipe_id, status)
  select :'uid', :'today'::date + 3, 'dinner', id, 'planned' from r;
insert into inventory_items (user_id, name, quantity, unit, location, category, expires_on) values
  (:'uid', 'Milk', 1, 'l', 'fridge', 'dairy', :'today'::date + 1),
  (:'uid', 'Spinach', 200, 'g', 'fridge', 'produce', :'today'::date - 1),
  (:'uid', 'Rice', 2, 'kg', 'pantry', 'grains', null),
  (:'uid', 'Peas', 500, 'g', 'freezer', 'produce', null);

insert into journal_entries (user_id, date, free_write)
  values (:'uid', :'today'::date - 1, 'A quiet day. Finished the book.');

insert into backlog_items (user_id, media_type, title, creator, status, priority, rating, release_date, metadata) values
  (:'uid', 'book', 'An Invented Novel', 'A. Writer', 'active', 1, null, '2019-05-01', '{"genres":["Fiction"]}'),
  (:'uid', 'movie', 'A Film That Does Not Exist', 'B. Director', 'backlog', 2, null, '2021-01-01', '{"genres":["Drama"]}'),
  (:'uid', 'game', 'Imaginary Quest', 'C. Studio', 'finished', 3, 8.5, '2015-01-01', '{"genres":["Puzzle"]}');

insert into jobs (user_id, company, title, location, pay, source, stage, reason, score, status, date_applied, fit, url) values
  (:'uid', 'Example Corp', 'Analyst', 'Remote', '$100k', 'job_scout', 'recommended', 'Matches the brief.', 8, null, null, null, 'https://example.com/1'),
  (:'uid', 'Sample Ltd', 'Engineer', 'Remote', null, 'job_scout', 'title_triage', 'Wrong level.', 3, null, null, null, 'https://example.com/2'),
  (:'uid', 'Placeholder Inc', 'Planner', 'Anywhere', null, 'manual', null, null, null, 'applied', :'today', 'high', 'https://example.com/3'),
  (:'uid', 'Test & Co', 'Editor', 'Anywhere', null, 'manual', null, null, null, 'interviewing', :'today'::date - 9, 'medium', 'https://example.com/4');
insert into jobs (user_id, company, title, source, status, date_applied, fit)
  select :'uid', 'Invented ' || s, 'Role', 'manual', s, :'today'::date - 20, 'low'
  from unnest('{watching,to_apply,recruiter_screen,offer,rejected,withdrawn,closed}'::text[]) s;
insert into job_scout_reports (user_id, date, markdown) values
  (:'uid', :'today', E'# Job Scout\n\n## Recommended\n\n- **Example Corp**: Analyst\n');

insert into notifications (user_id, type, title, body) values
  (:'uid', 'hrv_alert', 'HRV is lower than usual', 'An example notification.');
