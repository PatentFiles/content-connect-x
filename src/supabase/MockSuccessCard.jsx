/** Display-only fictional result. Never used to grant admission or clearance. */
import React from 'react';
import {CheckCircle2,Check} from 'lucide-react';
export default function MockSuccessCard({title,subtitle,completedAt,checks=[],footnote,kind='identity',children=null}){
 const date=new Date(completedAt);
 const formatted=Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeStyle:'short',timeZone:'America/Los_Angeles'}).format(date)+' PT':'Sample date unavailable';
 return <section className="ccx-surface mx-auto w-full max-w-2xl rounded-3xl p-6 text-center shadow-sm sm:p-9" data-mock-success={kind} aria-label={title+' (mock data)'}>
  <p className="mx-auto mb-5 inline-flex rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-900">Mock data · Sample result</p>
  <CheckCircle2 size={82} strokeWidth={1.65} className="mx-auto mb-4 text-emerald-600" aria-hidden="true"/>
  <h2 className="text-2xl font-bold text-emerald-800 sm:text-3xl">{title}</h2>
  {subtitle&&<p className="mt-2 text-base font-semibold">{subtitle}</p>}
  <p className="mt-2 text-sm text-[var(--cc-text-secondary)]">Completed <time dateTime={completedAt}>{formatted}</time></p>
  {checks.length>0&&<ul className="mx-auto mt-6 grid max-w-md list-none gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left text-sm text-emerald-900" aria-label="Fictional passed checks">
   {checks.map(check=><li key={check} className="mx-auto flex w-full max-w-xs items-center gap-3 font-medium" data-mock-passed-check={check}><Check size={19} className="shrink-0 text-emerald-700" aria-hidden="true"/><span>{check}</span><span className="ml-auto text-xs font-semibold">Passed</span></li>)}
  </ul>}
  {children}
  <p className="mx-auto mt-5 max-w-lg text-xs leading-relaxed text-[var(--cc-text-secondary)]">{footnote}</p>
 </section>;
}
