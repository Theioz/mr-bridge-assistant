-- Pin search_path on the four trigger functions that lacked it (#796).
--
-- Without it a function resolves names through its caller's search_path. None of the four runs as
-- its owner, so this was hygiene rather than a hole, but supabase/invariants.sql now requires it of
-- every function. Their bodies use only public.-qualified tables and built-ins, so nothing changes.
--
-- The app does not depend on this: apply it before or after a deploy.

alter function public.meal_plans_check_eaten_evidence() set search_path = '';
alter function public.recipes_check_invariants() set search_path = '';
alter function public.set_completed_at() set search_path = '';
alter function public.set_updated_at() set search_path = '';
