-- Browse-only CCX membership: preserve account/admission, safety, favorites and historical records.
BEGIN;
UPDATE public.product_feature_flags SET allowed_tiers=ARRAY['premium']::text[]
 WHERE key IN ('messages','connections','collaborations','contracts');

-- Apply the same active membership rule to REST and Realtime private chat reads.
-- Retain the existing durable admission and restriction checks; do not alter consent or RLS membership policies.
CREATE OR REPLACE FUNCTION ccx_internal.can_read_premium_chat() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT (SELECT auth.uid()) IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.member_admissions m WHERE m.user_id=(SELECT auth.uid()) AND m.admitted_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM public.account_security s WHERE s.user_id=(SELECT auth.uid()) AND NOT s.banned AND NOT s.suspended)
 AND (
  EXISTS(SELECT 1 FROM public.member_subscriptions s WHERE s.user_id=(SELECT auth.uid()) AND s.status IN('active','trial') AND(s.period_end IS NULL OR s.period_end>now()))
  OR EXISTS(SELECT 1 FROM public.account_security s WHERE s.user_id=(SELECT auth.uid()) AND s.admin AND NOT s.banned AND NOT s.suspended)
 );
$$;
REVOKE ALL ON FUNCTION ccx_internal.can_read_premium_chat() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION ccx_internal.can_read_premium_chat() TO authenticated;
COMMIT;
