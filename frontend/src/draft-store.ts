export const DRAFT_PREFIX = 'lms_editor_draft:';
export const DRAFT_TTL = 24 * 60 * 60 * 1000;
export type DraftValues = Record<string, string>;
export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export function draftStorage(): DraftStorage | undefined {
  try { return window.sessionStorage; } catch { return undefined; }
}
export function draftKey(userId: string, context: string) {
  return DRAFT_PREFIX + encodeURIComponent(userId) + ':' + encodeURIComponent(context);
}
export function readDraft<T extends DraftValues>(storage: DraftStorage | undefined, key: string, initial: T, now = Date.now(), checkBase = true): { values: T; notice: string } {
  try {
    if (!storage) throw new Error('storage unavailable');
    const raw = storage.getItem(key);
    if (!raw) return { values: initial, notice: '' };
    const data = JSON.parse(raw);
    const valid = data.version === 1 && Number.isFinite(data.updatedAt) && now >= data.updatedAt && now - data.updatedAt < DRAFT_TTL
      && (!checkBase || data.base === JSON.stringify(initial)) && data.values && !Array.isArray(data.values)
      && Object.keys(initial).every(k => typeof data.values[k] === 'string' && data.values[k].length <= 100_000);
    if (!valid) {
      storage.removeItem(key);
      return { values: initial, notice: 'Bản nháp đã hết hạn hoặc nội dung gốc đã thay đổi. Form đang dùng dữ liệu hiện tại.' };
    }
    const values = Object.fromEntries(Object.keys(initial).map(k => [k, data.values[k]])) as T;
    return { values, notice: 'Đã khôi phục bản nháp trong tab này.' };
  } catch {
    return { values: initial, notice: 'Không đọc được bản nháp. Hãy giữ form mở cho đến khi lưu thành công.' };
  }
}
export function writeDraft(storage: DraftStorage | undefined, key: string, initial: DraftValues, values: DraftValues, now = Date.now()) {
  try {
    if (!storage) return false;
    // Only the editor's explicit fields are persisted; never accept arbitrary form fields.
    const fields = Object.fromEntries(Object.keys(initial).map(k => [k, values[k]]));
    if (JSON.stringify(fields) === JSON.stringify(initial)) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ version: 1, updatedAt: now, base: JSON.stringify(initial), values: fields }));
    return true;
  } catch { return false; }
}
export function removeDraft(storage: DraftStorage | undefined, key: string) {
  try { storage?.removeItem(key); } catch { /* A blocked storage must not prevent leaving the form. */ }
}
export function clearEditorDrafts(storage = draftStorage()) {
  try {
    if (!storage) return;
    for (let index = storage.length - 1; index >= 0; index--) {
      const key = storage.key(index);
      if (key?.startsWith(DRAFT_PREFIX)) storage.removeItem(key);
    }
  } catch { /* Logout still clears the in-memory session if browser storage is blocked. */ }
}
