-- The database outgrew the Free plan (29 Nov 2026), and it must not again.
--
-- Nothing was wrong with our own data: all public tables together were 6 MB.
-- The database was 778 MB against a 500 MB limit because of two platform
-- tables that grow on their own:
--
--   cron.job_run_details  358 MB  pg_cron writes a row per job run (about
--                                 6,000 a day from the per-minute jobs) and
--                                 never deletes one. 651,453 rows since June.
--   net._http_response    396 MB  pg_net deletes each response after six
--                                 hours, but autovacuum last visited this
--                                 table on 5 Aug, so the freed space was
--                                 never reused: 721 live rows in 396 MB.
--
-- HQ cleaned both once on Yves's yes (truncate, delete older than 14 days,
-- vacuum full): 778 MB -> 55 MB. This migration keeps it there.
--
-- Correcting the 24 Sep note in 20260924_admin_pulse_cron_health.sql: both
-- tables belong to supabase_admin, so no index is possible, but `postgres`
-- DOES hold DELETE, TRUNCATE and MAINTAIN on them. A retention purge and a
-- plain VACUUM are ours to run.
--
-- Three nightly jobs, after purge-technical-logs (04:00), never touching an
-- existing schedule:
--   04:10 prune-scheduler-history   delete runs older than 14 days
--   04:20 vacuum-scheduler-history  plain VACUUM (ANALYZE) of that table
--   04:25 vacuum-http-responses     plain VACUUM (ANALYZE) of pg_net's table
-- PLAIN vacuum only: it makes freed space reusable without a lock the
-- per-minute jobs would queue behind. VACUUM FULL (exclusive lock) and
-- TRUNCATE stay manual, one-off operations.
--
-- The 14-day window stays far clear of app_refresh_cron_health(), which only
-- reads the last 100 runids (minutes, not days), and is not touched here.

create or replace function public.app_prune_scheduler_history()
returns bigint
language sql
set search_path = ''
as $$
  -- start_time, not end_time: a run that crashed has no end_time and would
  -- otherwise never be pruned.
  with gone as (
    delete from cron.job_run_details
     where start_time < now() - interval '14 days'
    returning 1
  )
  select count(*) from gone;
$$;

-- A system job: pg_cron runs it as postgres. Nobody else calls it.
revoke all on function public.app_prune_scheduler_history() from public, anon, authenticated;

comment on function public.app_prune_scheduler_history() is
  'Deletes pg_cron run history older than 14 days; returns rows deleted. Nightly via prune-scheduler-history (29 Nov 2026, after the database outgrew the Free plan).';

-- VACUUM cannot run inside a function, so those two jobs carry the statement
-- itself (pg_cron runs each command outside a transaction block).
select cron.schedule('prune-scheduler-history', '10 4 * * *',
                     $$select public.app_prune_scheduler_history()$$);
select cron.schedule('vacuum-scheduler-history', '20 4 * * *',
                     $$vacuum (analyze) cron.job_run_details$$);
select cron.schedule('vacuum-http-responses', '25 4 * * *',
                     $$vacuum (analyze) net._http_response$$);

-- ── A job that has not run yet is not a silent job ─────────────────────
-- The pulse called a job stale when it had no completed run at all, so every
-- new daily job showed red "never ran · STALE" until its first run, up to a
-- day away. A job now gets a registration row (end_time null, updated_at =
-- when it was scheduled), and it counts as silent only once it misses its
-- own window measured from that moment: the same 2x + 10 min rule every job
-- already lives by. The refresher overwrites the row on the first completed
-- run (last_runid 0 always loses), so the row is a starting point, not data.
insert into public.app_cron_health (jobid, status, end_time, last_runid, updated_at)
select j.jobid, null, null, 0, now()
  from cron.job j
 where j.jobname in ('prune-scheduler-history', 'vacuum-scheduler-history', 'vacuum-http-responses')
    on conflict (jobid) do nothing;

comment on table public.app_cron_health is
  'One row per pg_cron job: its latest COMPLETED run. Refreshed every minute from cron.job_run_details by an incremental runid read (24 Sep 2026). end_time null = scheduled, not yet run; updated_at is then when it was registered and starts its staleness clock (29 Nov 2026).';

-- ── admin_pulse: staleness from registration + database size ───────────
-- Surgical, like 20260924_admin_pulse_cron_health.sql: admin_pulse carries
-- eighteen checks and retyping invites drift. Each fragment must match once.
do $patch$
declare
  fn  regprocedure;
  def text;
  edits text[][] := array[
    -- minutes since registration, for a job with no completed run yet
    array[
      E'end as mins,',
      E'end as mins,\n'
      || E'            case when d.end_time is null and d.updated_at is not null\n'
      || E'                 then (extract(epoch from (now() - d.updated_at)) / 60)::int end as mins_registered,'
    ],
    -- stale = silent past the window, counted from the last run or, failing
    -- that, from registration; a job with neither is stale as before
    array[
      E'''is_stale'', c.active and (c.mins is null or c.mins > c.period * 2 + 10)',
      E'''is_stale'', c.active and (coalesce(c.mins, c.mins_registered) is null\n'
      || E'                                   or coalesce(c.mins, c.mins_registered) > c.period * 2 + 10)'
    ],
    -- database size for the board's one-line storage gauge
    array[
      E'''cron'', v_cron,',
      E'''storage'', jsonb_build_object(\n'
      || E'            ''db_bytes'', pg_database_size(current_database()),\n'
      || E'            ''cron_history_bytes'', pg_total_relation_size(''cron.job_run_details''),\n'
      || E'            ''http_responses_bytes'', pg_total_relation_size(''net._http_response'')\n'
      || E'        ),\n'
      || E'        ''cron'', v_cron,'
    ]
  ];
  i int;
  n int;
begin
  select p.oid::regprocedure into fn
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.proname = 'admin_pulse';

  def := pg_get_functiondef(fn);
  for i in 1 .. array_length(edits, 1) loop
    n := (length(def) - length(replace(def, edits[i][1], ''))) / length(edits[i][1]);
    if n <> 1 then
      raise exception 'admin_pulse patch %: fragment found % times, expected 1', i, n;
    end if;
    def := replace(def, edits[i][1], edits[i][2]);
  end loop;

  execute def;
end
$patch$;
