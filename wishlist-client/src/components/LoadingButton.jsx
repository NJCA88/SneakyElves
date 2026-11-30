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

    // The normal label and the loading label are both always rendered, stacked
    // in the same grid cell with only one visible, so the button is always
    // sized to fit the larger of the two: it never changes size (and nothing
    // around it shifts) when it starts or stops loading.
    // [gap:inherit] keeps the spacing the button's own classes give its
    // contents (e.g. "gap-2" between an icon and its label).
    const layer = 'col-start-1 row-start-1 inline-flex items-center justify-center whitespace-nowrap';

    return (
        <button
            type={type}
            onClick={handleClick}
            disabled={disabled || busy}
            aria-busy={busy || undefined}
            className={`${className} ${busy ? 'cursor-wait' : ''}`.trim()}
            {...rest}
        >
            <span className="inline-grid items-center justify-items-center [gap:inherit]">
                <span className={`${layer} [gap:inherit] ${busy ? 'invisible' : ''}`} aria-hidden={busy || undefined}>
                    {children}
                </span>
                <span className={`${layer} gap-2 ${busy ? '' : 'invisible'}`} aria-hidden={!busy || undefined}>
                    <Loader2 size={spinnerSize} className={`shrink-0 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {loadingText !== undefined ? loadingText : <span className="sr-only">Working…</span>}
                </span>
            </span>
        </button>
    );
}
