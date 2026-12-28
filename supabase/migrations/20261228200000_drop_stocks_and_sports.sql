-- Remove the stocks watchlist and the sports card (#807).
--
-- APPLY AFTER deploying the app version without them. The previous version reads both tables on
-- every dashboard load.
--
-- Both tables are caches of Polygon.io and ESPN data. The two profile rows hold the list of
-- tickers and the list of teams.
--
-- estimate_user_storage() counted rows in both tables for a Settings panel that no longer exists.
-- Nothing calls it, and it would fail once the tables are gone.

begin;

drop function if exists public.estimate_user_storage(uuid);
drop table if exists public.stocks_cache;
drop table if exists public.sports_cache;
delete from public.profile where key in ('stock_watchlist', 'sports_favorites');

commit;
