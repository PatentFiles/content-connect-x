/** Server-side premium entitlement; never trust a browser-supplied tier. */
export async function hasActivePremium(db,actor){
 const [security,subscription]=await Promise.all([
  db.from('account_security').select('admin,banned,suspended').eq('user_id',actor).maybeSingle(),
  db.from('member_subscriptions').select('status,period_end').eq('user_id',actor).maybeSingle()
 ]);
 if(security.error||subscription.error)throw Error('MEMBERSHIP_UNAVAILABLE');
 const account=security.data,plan=subscription.data;
 return Boolean(account&&!account.banned&&!account.suspended&&(account.admin===true||(['active','trial'].includes(plan?.status)&&(!plan?.period_end||Date.parse(plan.period_end)>Date.now()))));
}
