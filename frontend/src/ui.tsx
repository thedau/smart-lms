import { cloneElement,isValidElement,useId,createContext, useContext, useEffect, useRef, useState, type ReactElement,type FormEvent, type ReactNode } from 'react';
import { AlertCircle, ArrowRight, BookOpen, Check, LoaderCircle, X } from 'lucide-react';
import { api, type User } from './api';

export const SessionContext = createContext<{ user: User; reloadUser: () => void }>({ user: {} as User, reloadUser: () => {} });
export const ToastContext = createContext<(message: string, error?: boolean) => void>(() => {});
export const useSession = () => useContext(SessionContext);
export const useToast = () => useContext(ToastContext);
export const go = (path: string) => { window.location.hash = path; window.scrollTo(0, 0); };
export const date = (value?: string) => value ? new Date(value).toLocaleDateString('vi-VN') : 'Không giới hạn';
export const datetime = (value?: string) => value ? new Date(value).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : 'Không giới hạn';
export const roleLabels = { admin: 'Quản trị viên', teacher: 'Giảng viên', student: 'Sinh viên' };
export const errorMessage = (err: unknown) => err instanceof Error ? err.message : 'Có lỗi xảy ra. Vui lòng thử lại.';
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [version, setVersion] = useState(0);
  const reload = () => setVersion(v => v + 1);
  useEffect(() => { let active = true; const controller = new AbortController(); setError(''); if (!path) { setLoading(false); setData(null); return; } setLoading(true); api<T>(path,{signal:controller.signal}).then(d => { if (active) setData(d); }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; controller.abort(); }; }, [path, version]);
  return { data, loading, error, reload, setData };
}
export function Loading({ text = 'Đang tải không gian học tập…' }: { text?: string }) { return <div className="loading" role="status"><LoaderCircle className="spin" size={24} /><span>{text}</span></div>; }
export function ErrorNotice({ message, retry }: { message: string; retry?: () => void }) { return <div className="error-notice" role="alert"><AlertCircle size={19} /><span>{message}</span>{retry && <button className="text-button" onClick={retry}>Thử lại</button>}</div>; }
export function Empty({ title = 'Chưa có nội dung', children, action }: { title?: string; children?: ReactNode; action?: ReactNode }) { return <div className="empty-state"><span className="empty-icon"><BookOpen size={28} /></span><h3>{title}</h3><p>{children || 'Nội dung mới sẽ xuất hiện ở đây.'}</p>{action}</div>; }
export function PageHeading({ eyebrow, title, children, action }: { eyebrow?: string; title: string; children?: ReactNode; action?: ReactNode }) { return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{children && <p>{children}</p>}</div>{action}</div>; }
export function Badge({ children, tone = '' }: { children: ReactNode; tone?: string }) { return <span className={`badge ${tone}`}>{children}</span>; }
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) { const name=useId();const control=isValidElement<any>(children)&&typeof children.type==='string'&&['input','textarea','select'].includes(children.type)&&!(children as ReactElement<any>).props['aria-label']&&!(children as ReactElement<any>).props['aria-labelledby']?cloneElement(children as ReactElement<any>,{'aria-labelledby':name,...(hint?{'aria-describedby':name+'-hint'}:{})}):children;return <label className="field"><span id={name}>{label}</span>{control}{hint && <small id={name+'-hint'}>{hint}</small>}</label>; }
export function SubmitButton({ busy, children = 'Lưu thay đổi' }: { busy: boolean; children?: ReactNode }) { return <button className="button primary" type="submit" disabled={busy}>{busy ? <LoaderCircle size={17} className="spin" /> : <Check size={17} />}{children}</button>; }
export function Modal({ title, children, onClose, wide = false, className = '' }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; className?:string }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => { const previous = document.activeElement as HTMLElement; const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; ref.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus(); const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); if (e.key === 'Tab') { const nodes = ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]'); if (!nodes?.length) return; const first = nodes[0], last = nodes[nodes.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } }; document.addEventListener('keydown', handler); return () => { document.removeEventListener('keydown', handler); document.body.style.overflow = overflow; previous?.focus(); }; }, []);
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div ref={ref} className={`modal ${wide ? 'wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><h2>{title}</h2><button className="icon-button" aria-label="Đóng" onClick={onClose}><X size={21} /></button></div>{children}</div></div>;
}
export function Form({ onSubmit, children, className = '', busyText, slowText, retryLabel }: { onSubmit: (data: FormData) => Promise<void>; children: (busy: boolean) => ReactNode; className?: string; busyText?:string; slowText?:string; retryLabel?:string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [slow,setSlow] = useState(false), sending = useRef(false);
  useEffect(()=>{setSlow(false);if(!busy||!slowText)return;const timer=setTimeout(()=>setSlow(true),5000);return()=>clearTimeout(timer);},[busy,slowText]);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (sending.current) return; const data = new FormData(e.currentTarget); sending.current=true; setBusy(true); setError(''); try { await onSubmit(data); } catch (e) { setError(errorMessage(e)); } finally { sending.current=false; setBusy(false); } };
  return <form className={`form ${className}`} onSubmit={submit} aria-busy={busy}>{children(busy)}{busy&&busyText&&<p className="form-waiting" role="status">{slow&&slowText?slowText:busyText}</p>}{error&&<div><ErrorNotice message={error}/>{retryLabel&&<button type="submit" className="button secondary form-retry" disabled={busy}>{retryLabel}</button>}</div>}</form>;
}
export function LinkButton({ children, to, secondary = false }: { children: ReactNode; to: string; secondary?: boolean }) { return <button className={`button ${secondary ? 'secondary' : 'primary'}`} onClick={() => go(to)}>{children}<ArrowRight size={17} /></button>; }
