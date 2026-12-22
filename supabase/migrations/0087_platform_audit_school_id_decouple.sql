-- 0087_platform_audit_school_id_decouple.sql
-- Keeps immutable platform_audit_log append-only by storing historical school_id without ON DELETE SET NULL cascade updates.

begin;

alter table public.platform_audit_log
  drop constraint if exists platform_audit_log_school_id_fkey;

commit;
