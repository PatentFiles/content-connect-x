/** Browser capability detection, not authorization. Installation never carries a token. */
export function installedMode(win=globalThis.window,nav=globalThis.navigator){
 return Boolean(win?.matchMedia?.('(display-mode: standalone)').matches||(nav&&'standalone' in nav&&nav.standalone===true));
}
export function installInstructions(nav=globalThis.navigator){
 const ua=nav?.userAgent||'';
 const apple=/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&(nav?.maxTouchPoints||0)>1);
 return apple
  ?'Open this site in Safari. Choose Share, Add to Home Screen, then Add. Enable Open as Web App when that option is available.'
  :'Open your browser menu and choose Install app or Add to Home screen. If neither appears, open this page in a supported browser such as Chrome.';
}
let pending=null,initialized=false;
const listeners=new Set();
const notify=()=>listeners.forEach(fn=>fn());
export function initializeInstallPrompt(win=globalThis.window){
 if(initialized||!win?.addEventListener)return;
 initialized=true;
 win.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pending=event;notify();});
 win.addEventListener('appinstalled',()=>{pending=null;notify();});
}
export const canPromptInstall=()=>Boolean(pending);
export function subscribeInstall(listener){listeners.add(listener);return()=>{listeners.delete(listener);};}
export async function requestAppInstall(){
 const event=pending;
 if(!event)return 'instructions';
 pending=null;notify();
 // prompt() must remain directly connected to a user's click; never auto-prompt.
 await event.prompt();
 const result=await event.userChoice;
 return result?.outcome==='accepted'?'accepted':'dismissed';
}
