import deployment from '../deployment.config.json';
import { createHttpClient } from './http';
import { clearEditorDrafts } from './draft-store';
import { clearExamDrafts } from './exam-state';

export type Role = 'admin' | 'teacher' | 'student';
export interface User { id: string; email: string; full_name: string; role: Role; created_at?: string; }
export interface Course { archived_at?:string|null; lifecycle_version?:number; id: string; title: string; description: string; teacher_id: string; teacher?: User; teacher_name?: string; enrolled?: boolean; is_enrolled?: boolean; lesson_count?: number; student_count?: number; enrollment_count?: number; completed_lessons?: number; unread_announcements?: number; visibility?: 'public'|'private'; enrollment_open?: boolean; }
export interface Lesson { id: string; title: string; content: string; topic: string; order_no: number; completed?: boolean; }
export interface Material { id: string; filename: string; mime_type?: string; status: string; error?: string; error_message?: string; created_at: string; }
export type RubricCriterion={id:string;label:string;max_score:number};
export type CriterionScore={id:string;score:number};
export interface Question { rubric_criteria?:RubricCriterion[]; id: string; type: 'mcq' | 'essay'; topic: string; content: string; options?: Record<string, string> | string[]; correct_answer?: string; rubric?: string; explanation?: string; status?: string; points?: number; }
export interface Exam { shuffle_questions?:boolean; shuffle_options?:boolean; feedback_policy?:string; feedback_released_at?:string|null; revision?:number; publication_state?:string; id: string; title: string; duration_min: number; open_at?: string; close_at?: string; question_count?: number; questions?: Question[]; submission?: Submission; }
export interface Answer { criteria_scores?:CriterionScore[]; grade_revision?:number; id: string; question_id: string; answer_text: string; score?: number; feedback?: string; graded_by?: string; question?: Question; points?: number; }
export interface Submission { teacher_id?:string; feedback_available?:boolean; feedback_policy?:string; exam_close_at?:string; id: string; exam_id: string; student_id?: string; student?: User; student_name?: string; exam?: Exam; exam_title?: string; status?: string; draft_answers?: {question_id:string;answer_text:string}[]; draft_version?:number; draft_saved_at?:string|null; server_now?:string; started_at?: string; deadline_at?: string; submitted_at?: string; total_score?: number; max_score?: number; answers?: Answer[]; questions?: (Question & {question_id?:string})[]; }

const BASE = (import.meta.env.VITE_API_BASE?.trim() || (import.meta.env.PROD ? deployment.productionApiBase : '/api/v1')).replace(/\/+$/, '');
function storedToken(key: string) { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } }
let accessToken = storedToken('lms_access');
let refreshToken = storedToken('lms_refresh');
let sessionVersion = 0;
function storeTokens(access: string, refresh: string) {
  accessToken = access; refreshToken = refresh;
  try { sessionStorage.setItem('lms_access', access); sessionStorage.setItem('lms_refresh', refresh); } catch { /* Keep this page usable with an in-memory session. */ }
}
export function setTokens(access: string, refresh: string) { sessionVersion++; storeTokens(access, refresh); }
export function clearTokens() {
  sessionVersion++; accessToken = ''; refreshToken = ''; clearEditorDrafts(); clearExamDrafts();
  try { sessionStorage.removeItem('lms_access'); sessionStorage.removeItem('lms_refresh'); } catch { /* In-memory session is already cleared. */ }
}
export function hasSession() { return Boolean(accessToken); }
export function getRefreshToken() { return refreshToken; }

const client = createHttpClient({
  base: BASE, getTokens: () => ({ access: accessToken, refresh: refreshToken }), setTokens: storeTokens,
  sessionId: () => sessionVersion,
  expire: () => { clearTokens(); window.dispatchEvent(new Event('session-expired')); },
});
export const api = <T = any>(path: string, options: RequestInit = {}): Promise<T> => client.json<T>(path, options);
export const apiBlob = (path: string, signal?: AbortSignal, options?:RequestInit): Promise<Blob> => client.blob(path, signal,options);
export const post = <T = any>(path: string, data?: unknown) => api<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) });
export const put = <T = any>(path: string, data: unknown) => api<T>(path, { method: 'PUT', body: JSON.stringify(data) });
export const patch = <T = any>(path: string, data: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(data) });
export const remove = (path: string) => api(path, { method: 'DELETE' });
export const enrolled = (course: Course) => Boolean(course.enrolled ?? course.is_enrolled);
export const optionsOf = (question: Question): [string, string][] => Array.isArray(question.options) ? question.options.map((text, i) => [String.fromCharCode(65 + i), text]) : Object.entries(question.options || {});
