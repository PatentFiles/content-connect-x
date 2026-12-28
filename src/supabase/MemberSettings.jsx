import InstallApp from './InstallApp';
/** Member settings grouped by real working account services (not decorative toggles).
 * Supabase Auth manages passwords and TOTP; production-manager authorizes choices.
 */
import React,{useEffect,useState} from 'react';
import {Bell,LockKeyhole,ShieldCheck,UserRound,SlidersHorizontal,CreditCard,LifeBuoy,Eye,Save} from 'lucide-react';
import {supabase} from '@/api/supabaseClient';
import {productionAction} from './productionApi';
import SecurityCenter from './SecurityCenter';
import FeedPreferencesSettings from './FeedPreferencesSettings';
import {FriendSettings} from './FriendMessaging';
const panel='ccx-surface min-w-0 rounded-2xl p-5';
const primary='ccx-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm disabled:opacity-50';
const secondary='ccx-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm';
const defaultPrefs={email_digest:false,booking_reminders:true,message_alerts:true,transactional_email:false};
export default function MemberSettings({user,onNavigate=tab=>{void tab;}}){
 const [prefs,setPrefs]=useState(defaultPrefs),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [securityOpen,setSecurityOpen]=useState(false),[passwordOpen,setPasswordOpen]=useState(false),[password,setPassword]=useState(''),[passwordConfirm,setPasswordConfirm]=useState('');
 useEffect(()=>{let live=true;productionAction('notification_preferences').then(data=>{if(live)setPrefs(data.item||defaultPrefs);}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[]);
 const savePrefs=async()=>{setBusy(true);setError('');setNotice('');try{await productionAction('set_notification_preferences',prefs);setNotice('Notification preferences saved.');}catch(e){setError(e.message);}finally{setBusy(false);}};
 const changePassword=async e=>{e.preventDefault();if(password.length<12||password!==passwordConfirm){setError('Use at least 12 characters and ensure the passwords match.');return;}setBusy(true);setError('');setNotice('');try{const {error:failure}=await supabase.auth.updateUser({password});if(failure)throw failure;setNotice('Password updated. Other security requirements may require a new sign-in.');setPasswordOpen(false);setPassword('');setPasswordConfirm('');}catch(e){setError(e.message);}finally{setBusy(false);}};
 const go=(label,tab)=><button type="button" onClick={()=>onNavigate(tab)} className={secondary}>{label}</button>;
 return <section className="space-y-5" data-member-settings="true">
  <header><h1 className="text-2xl font-bold">Settings</h1><p className="mt-2 text-sm text-[var(--cc-text-secondary)]">Your profile, security, notifications, consent and privacy controls in one place.</p></header>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
  <div className="grid min-w-0 gap-4 lg:grid-cols-2">
   <InstallApp/>
   <FeedPreferencesSettings userId={user?.id}/>
   <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><UserRound size={20} className="text-[var(--cc-link)]"/><h2 className="font-semibold">Profile and discoverability</h2></div><p className="text-sm text-[var(--cc-text-secondary)]">Edit your display name, photo, city and voluntary professional preferences. Private legal identity evidence is never a public profile field.</p>{go('Edit my profile','profile')}{go('Discovery and visibility','directory')}</section>
   <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><Bell size={20} className="text-[var(--cc-link)]"/><h2 className="font-semibold">Notifications</h2></div>{[['email_digest','Email summaries'],['booking_reminders','Booking reminders'],['message_alerts','Message alerts'],['transactional_email','Email individual private account notifications']].map(([key,label])=><label key={key} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[var(--cc-border)] bg-[var(--cc-surface-subtle)] px-3 py-4 text-sm"><span>{label}</span><input type="checkbox" checked={prefs[key]===true} disabled={busy||loading} onChange={e=>setPrefs(prev=>({...prev,[key]:e.target.checked}))}/></label>)}<button type="button" className={primary} onClick={()=>void savePrefs()} disabled={loading||busy}><Save size={16}/>Save notification preferences</button></section>
   <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><LockKeyhole size={20} className="text-[var(--cc-link)]"/><h2 className="font-semibold">Sign-in security</h2></div><p className="text-sm text-[var(--cc-text-secondary)]">Protect your account with an authenticator and a unique password.</p><p className="break-all text-xs text-[var(--cc-text-secondary)]">Signed in as {user?.email||'Member'}</p><button type="button" className={secondary} aria-expanded={securityOpen} onClick={()=>setSecurityOpen(v=>!v)}>{securityOpen?'Hide authenticator settings':'Manage authenticator (2FA)'}</button>{securityOpen&&<div className="rounded-xl border border-[var(--cc-border)] p-3"><SecurityCenter/></div>}
    <button type="button" className={secondary} aria-expanded={passwordOpen} onClick={()=>setPasswordOpen(v=>!v)}>{passwordOpen?'Cancel password update':'Change password'}</button>{passwordOpen&&<form className="space-y-3" onSubmit={changePassword}><label className="block text-sm">New password<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--cc-border)] px-3"/></label><label className="block text-sm">Confirm new password<input type="password" autoComplete="new-password" minLength={12} required value={passwordConfirm} onChange={e=>setPasswordConfirm(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--cc-border)] px-3"/></label><button type="submit" disabled={busy} className={primary}>Update password</button></form>}</section>
   <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><ShieldCheck size={20} className="text-[var(--cc-link)]"/><h2 className="font-semibold">Safety and consent</h2></div><p className="text-sm text-[var(--cc-text-secondary)]">Review collaboration boundaries, manage consent and contact safety support. A platform account or verified ID does not guarantee another person's behavior.</p><div className="flex flex-wrap gap-2">{go('Consent controls','consent')}{go('Safety and reports','safety')}{go('Friends and blocked contacts','connections')}</div></section>
   <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><SlidersHorizontal size={20} className="text-[var(--cc-link)]"/><h2 className="font-semibold">Privacy, cookies and account data</h2></div><p className="text-sm text-[var(--cc-text-secondary)]">See what information is visible, control optional browser services, and request an account data export or removal through Support.</p><div className="flex flex-wrap gap-2"><a className={secondary} href="/trust/cookies"><Eye size={16}/>Cookie preferences</a><a className={secondary} href="/trust/privacy">Privacy notice</a><a className={secondary} href="/trust/support"><LifeBuoy size={16}/>Contact support</a></div></section>
   <FriendSettings/>
   <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><CreditCard size={20} className="text-[var(--cc-link)]"/><h2 className="font-semibold">Membership</h2></div><p className="text-sm text-[var(--cc-text-secondary)]">Review your active plan, premium benefits, charges and cancellation options.</p>{go('Membership and billing','membership')}</section>
  </div>
 </section>;
}
