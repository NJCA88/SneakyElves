import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Check, AlertCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

const DURATION_MS = 3500;

// Small confirmation messages in the bottom-right corner.
//   const toast = useToast();
//   toast.success('Added "Board game"');
//   toast.error('Could not save. Please try again.');
export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(1);

    const dismiss = useCallback((id) => {
        setToasts(list => list.filter(t => t.id !== id));
    }, []);

    const show = useCallback((message, type = 'success') => {
        const id = nextId.current++;
        setToasts(list => [...list.slice(-2), { id, message, type }]); // keep at most 3
        setTimeout(() => dismiss(id), DURATION_MS);
    }, [dismiss]);

    const api = useMemo(() => ({
        success: (message) => show(message, 'success'),
        error: (message) => show(message, 'error'),
    }), [show]);

    return (
        <ToastContext.Provider value={api}>
            {children}
            <div className="fixed bottom-6 right-6 z-[70] flex flex-col items-end gap-2 pointer-events-none" aria-live="polite">
                {toasts.map(t => (
                    <div
                        key={t.id}
                        role="status"
                        className={`pointer-events-auto flex items-center gap-2 rounded-xl px-4 py-3 shadow-lg text-white max-w-sm animate-[toast-in_200ms_ease-out]
                            ${t.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'}`}
                    >
                        {t.type === 'error' ? <AlertCircle size={18} className="shrink-0" /> : <Check size={18} className="shrink-0" />}
                        <span className="font-medium">{t.message}</span>
                        <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="ml-1 -mr-1 p-1 rounded-md text-white/80 hover:text-white hover:bg-white/15">
                            <X size={14} />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export const useToast = () => useContext(ToastContext);
