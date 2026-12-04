import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="modal-card ken-dialog" ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="chrome-btn" aria-label="关闭" onClick={close}>
          <X size={15} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
