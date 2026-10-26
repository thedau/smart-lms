import deployment from '../deployment.config.json';

export type Role = 'admin' | 'teacher' | 'student';
export interface User { id: string; email: string; full_name: string; role: Role; created_at?: string; }
export interface Course { id: string; title: string; description: string; teacher_id: string; teacher?: User; teacher_name?: string; enrolled?: boolean; is_enrolled?: boolean; lesson_count?: number; student_count?: number; enrollment_count?: number; completed_lessons?: number; }
export interface Lesson { id: string; title: string; content: string; topic: string; order_no: number; completed?: boolean; }
export interface Material { id: string; filename: string; mime_type?: string; status: string; error?: string; error_message?: string; created_at: string; }
export interface Question { id: string; type: 'mcq' | 'essay'; topic: string; content: string; options?: Record<string, string> | string[]; correct_answer?: string; rubric?: string; explanation?: string; status?: string; ai_generated?: boolean; points?: number; }
export interface Exam { id: string; title: string; duration_min: number; open_at?: string; close_at?: string; question_count?: number; questions?: Question[]; submission?: Submission; }
export interface Answer { id: string; question_id: string; answer_text: string; score?: number; feedback?: string; ai_feedback?: string; graded_by?: string; question?: Question; points?: number; ai_suggestion?: {score:number;feedback:string;provider:string}; }
export interface Submission { id: string; exam_id: string; student_id?: string; student?: User; student_name?: string; exam?: Exam; exam_title?: string; status?: string; draft_answers?: {question_id:string;answer_text:string}[]; started_at?: string; deadline_at?: string; submitted_at?: string; total_score?: number; max_score?: number; answers?: Answer[]; questions?: (Question & {question_id?:string})[]; }
export interface Job { id?: string; job_id?: string; status: string; error?: string; error_message?: string; result?: unknown; }

const BASE = (import.meta.env.VITE_API_BASE?.trim() || (import.meta.env.PROD ? deployment.productionApiBase : '/api/v1')).replace(/\/+$/, '');
let accessToken = sessionStorage.getItem('lms_access') || '';
let refreshToken = sessionStorage.getItem('lms_refresh') || '';
let refreshing: Promise<boolean> | null = null;
export function setTokens(access: string, refresh: string) { accessToken = access; refreshToken = refresh; sessionStorage.setItem('lms_access', access); sessionStorage.setItem('lms_refresh', refresh); }
export function clearTokens() { accessToken = ''; refreshToken = ''; sessionStorage.removeItem('lms_access'); sessionStorage.removeItem('lms_refresh'); }
export function hasSession() { return Boolean(accessToken); }
export function getRefreshToken() { return refreshToken; }

async function request(path: string, options: RequestInit = {}, retry = true): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  let response: Response;
  try { response = await fetch(`${BASE}${path}`, { ...options, headers }); }
  catch { throw new Error('Không kết nối được máy chủ. Vui lòng kiểm tra kết nối và thử lại.'); }
  if (response.status === 401 && retry && refreshToken && !path.startsWith('/auth/')) {
    if (!refreshing) refreshing = fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: refreshToken }) }).then(async res => {
      if (!res.ok) return false;
      const data = await res.json(); setTokens(data.access_token, data.refresh_token); return true;
    }).catch(() => false).finally(() => { refreshing = null; });
    if (await refreshing) return request(path, options, false);
    clearTokens(); window.dispatchEvent(new Event('session-expired'));
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = data?.error?.message || data?.message || `Yêu cầu thất bại (${response.status}).`;
    throw new Error(Array.isArray(message) ? message.join(' · ') : message);
  }
  return response;
}
export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const response=await request(path,options);
  return response.status===204 ? undefined as T : response.json();
}
export async function apiBlob(path:string,signal?:AbortSignal):Promise<Blob> { return (await request(path,{signal})).blob(); }
export const post = <T = any>(path: string, data?: unknown) => api<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) });
export const put = <T = any>(path: string, data: unknown) => api<T>(path, { method: 'PUT', body: JSON.stringify(data) });
export const patch = <T = any>(path: string, data: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(data) });
export const remove = (path: string) => api(path, { method: 'DELETE' });
export const enrolled = (course: Course) => Boolean(course.enrolled ?? course.is_enrolled);
export const optionsOf = (question: Question): [string, string][] => Array.isArray(question.options) ? question.options.map((text, i) => [String.fromCharCode(65 + i), text]) : Object.entries(question.options || {});
