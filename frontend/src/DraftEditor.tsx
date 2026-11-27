import { useEffect, useRef, useState, type ReactNode } from 'react';
import { draftKey, draftStorage, readDraft, removeDraft, writeDraft, type DraftValues } from './draft-store';
import { Form, Modal, SubmitButton, useSession } from './ui';
import './editor.css';

type Props<T extends DraftValues> = {
  title: string;
  context: string;
  initialValues: T;
  isNew?: boolean;
  submitLabel?:string;
  onNext?:()=>void|Promise<void>;
  onClose: () => void;
  onSubmit: (values: T) => Promise<void>;
  children: (values: T, change: (field: keyof T, value: string) => void) => ReactNode;
};

export function DraftEditor<T extends DraftValues>({ title, context, initialValues, isNew = false, submitLabel, onNext, onClose, onSubmit, children }: Props<T>) {
  const { user } = useSession();
  const [initial] = useState(initialValues);
  const [storage] = useState(draftStorage);
  const key = draftKey(user.id, context);
  const [restored] = useState(() => readDraft(storage, key, initial, Date.now(), !isNew));
  const [values, setValues] = useState(restored.values);
  const [notice, setNotice] = useState(restored.notice);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  const persist = (next: T) => {
    const success = writeDraft(storage, key, initial, next);
    setSaved(success);
    if (!success) setNotice('Không lưu được bản nháp trong trình duyệt. Hãy giữ form mở và lưu lên máy chủ trước khi rời đi.');
    return success;
  };
  const change = (field: keyof T, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    setConfirmClose(false);
    persist(next);
  };
  const requestClose = () => {
    if (busy) return;
    if (dirty) setConfirmClose(true);
    else { removeDraft(storage, key); onClose(); }
  };
  useEffect(() => {
    if (confirmClose) confirmRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [confirmClose]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return <Modal title={title} onClose={requestClose} wide>
    <p className="draft-policy">Bản nháp giữ trong tab này, theo tài khoản và form, tối đa 24 giờ.</p>
    {notice && <p className="draft-notice" role="status">{notice}</p>}
    {dirty && saved && <p className="draft-status" role="status">Đã lưu bản nháp trong tab này.</p>}
    <Form onSubmit={async data => {
      setBusy(true);
      try {
        await onSubmit(values);
        removeDraft(storage, key);
        setSaved(false);
        onClose();
        if(data.get('_next')==='yes')await onNext?.();
      } finally { setBusy(false); }
    }}>
      {submitting => <>
        <fieldset className="editor-fields" disabled={submitting || confirmClose}>
          {children(values, change)}
          <div className="form-actions">
            <button type="button" className="button secondary" onClick={requestClose}>Đóng</button>
            <SubmitButton busy={submitting}>{submitLabel}</SubmitButton>
            {onNext&&<button className="button primary" type="submit" name="_next" value="yes" disabled={submitting}>Lưu và chấm tiếp</button>}
          </div>
        </fieldset>
        {confirmClose && <div className="draft-confirm" ref={confirmRef} role="group" aria-label="Form có thay đổi chưa lưu lên máy chủ">
          <strong>Nội dung chưa được lưu lên máy chủ.</strong>
          <p>Tiếp tục nhập, giữ bản nháp để mở lại, hoặc bỏ các thay đổi của form này.</p>
          <div className="button-group">
            <button type="button" className="button primary" onClick={() => setConfirmClose(false)}>Tiếp tục nhập</button>
            <button type="button" className="button secondary" onClick={() => { if (persist(values)) onClose(); }}>Giữ nháp và đóng</button>
            <button type="button" className="button secondary danger" onClick={() => { removeDraft(storage, key); onClose(); }}>Bỏ thay đổi và đóng</button>
          </div>
        </div>}
      </>}
    </Form>
  </Modal>;
}
