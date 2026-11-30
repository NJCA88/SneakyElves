import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * A <button> that shows a spinner while its action is running.
 *
 * Use it for anything that saves, adds, updates or deletes data:
 *   - Give it an async `onClick`: it shows the spinner and stays disabled until
 *     the returned promise settles (so double-clicks can't submit twice).
 *   - Or control it with `loading` (e.g. a form's submit button, type="submit").
 *
 * `loadingText` replaces the label while busy ("Adding…"); icon-only buttons
 * can omit it and just show the spinner in place of the icon.
 */
export default function LoadingButton({
    onClick,
    loading,
    loadingText,
    disabled,
    children,
    className = '',
    type = 'button',
    spinnerSize = 16,
    ...rest
}) {
    const [pending, setPending] = useState(false);
    const mounted = useRef(true);
    useEffect(() => () => { mounted.current = false; }, []);

    const busy = !!loading || pending;

    const handleClick = async (e) => {
        if (busy || !onClick) return;
        const result = onClick(e);
        if (result && typeof result.then === 'function') {
            setPending(true);
            try {
                await result;
            } finally {
                if (mounted.current) setPending(false);
            }
        }
    };

    return (
        <button
            type={type}
            onClick={handleClick}
            disabled={disabled || busy}
            aria-busy={busy || undefined}
            className={`${className} ${busy ? 'cursor-wait' : ''}`.trim()}
            {...rest}
        >
            {busy ? (
                <span className="inline-flex items-center justify-center gap-2">
                    <Loader2 size={spinnerSize} className="animate-spin shrink-0" aria-hidden="true" />
                    {loadingText !== undefined ? loadingText : <span className="sr-only">Working…</span>}
                </span>
            ) : children}
        </button>
    );
}
