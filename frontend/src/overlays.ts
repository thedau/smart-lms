import {useEffect,useRef,type RefObject} from 'react';
const layers:HTMLElement[]=[];
let locks=0,previousOverflow='';
const backgroundLocks=new Map<HTMLElement,{count:number;inert:boolean}>();
function focusable(root:HTMLElement){return [...root.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled):not([type="hidden"]),textarea:not(:disabled),select:not(:disabled),a[href],summary,[tabindex]:not([tabindex="-1"])')].filter(el=>el.tabIndex>=0&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[inert]'));}
export function useOverlay(ref:RefObject<HTMLElement|null>,enabled:boolean,onDismiss:()=>void,background?:()=>HTMLElement|null){
 const dismiss=useRef(onDismiss);dismiss.current=onDismiss;
 useEffect(()=>{const root=ref.current;if(!enabled||!root)return;const previous=document.activeElement as HTMLElement|null;
  if(locks++===0){previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
  const behind=background?.();if(behind){const state=backgroundLocks.get(behind)||{count:0,inert:behind.inert};state.count++;backgroundLocks.set(behind,state);behind.inert=true;}
  layers.push(root);
  const frame=requestAnimationFrame(()=>{const items=focusable(root),input=items.find(el=>el.matches('input,textarea,select'));(input||items[0]||root).focus({preventScroll:true});});
  const key=(event:KeyboardEvent)=>{if(layers.at(-1)!==root||event.defaultPrevented)return;if(event.key==='Escape'){event.preventDefault();dismiss.current();return;}if(event.key!=='Tab')return;const items=focusable(root),first=items[0],last=items.at(-1);if(!first){event.preventDefault();root.focus();return;}const active=document.activeElement as HTMLElement;if(!items.includes(active)||!event.shiftKey&&active===last){event.preventDefault();(event.shiftKey?last:first)?.focus();}else if(event.shiftKey&&active===first){event.preventDefault();last?.focus();}};
  document.addEventListener('keydown',key);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener('keydown',key);const index=layers.lastIndexOf(root);if(index>=0)layers.splice(index,1);if(behind){const state=backgroundLocks.get(behind);if(state&&--state.count===0){behind.inert=state.inert;backgroundLocks.delete(behind);}}
   if(--locks===0)document.body.style.overflow=previousOverflow;
   if(previous?.isConnected&&previous.getClientRects().length&&!previous.closest('[inert]'))previous.focus({preventScroll:true});else (previous?.closest('details')?.querySelector<HTMLElement>('summary')||layers.at(-1)||document.getElementById('main-content'))?.focus({preventScroll:true});
  };
 },[enabled,ref]);
}
