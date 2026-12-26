import {useEffect} from 'react';

/** Preserve keyboard continuity for existing non-native dialogs. Native dialogs retain their browser focus trap.
 * @param {import('react').RefObject<HTMLElement>} ref
 * @param {boolean} open */
export default function useInteractionDialogFocus(ref,open){
 useEffect(()=>{
  if(!open||!ref.current)return;
  const dialog=ref.current,previous=document.activeElement;
  const focusable=()=>Array.from(dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),summary,[tabindex]:not([tabindex="-1"])')).filter(el=>el instanceof HTMLElement&&el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
  const first=focusable()[0];if(first instanceof HTMLElement)first.focus({preventScroll:true});
  const trap=event=>{
   if(event.key!=='Tab')return;
   const elements=focusable(),first=elements[0],last=elements.at(-1);
   if(!(first instanceof HTMLElement)||!(last instanceof HTMLElement))return;
   if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
  };
  document.addEventListener('keydown',trap);
  return()=>{document.removeEventListener('keydown',trap);if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[ref,open]);
}
