import { useCallback, useEffect, useRef, useState } from 'react';
import { Gift, Lock, X, Sparkles, PackageOpen, Clock } from 'lucide-react';
import confetti from 'canvas-confetti';
import axios from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import LoadingButton from '../components/LoadingButton';
import LoadingSpinner from '../components/LoadingSpinner';
import WrappedPresent from '../components/WrappedPresent';
import { paperForGift, papersForGifts, unlockCountdown, formatGiftDate } from '../utils/virtualGifts';

function celebrate() {
    const colors = ['#dc2626', '#16a34a', '#facc15', '#ffffff', '#2563eb'];
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    confetti({ particleCount: 140, spread: 90, startVelocity: 45, origin: { y: 0.6 }, colors, zIndex: 9999 });
    setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors, zIndex: 9999 }), 180);
    setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors, zIndex: 9999 }), 300);
}

function Modal({ onClose, children, label }) {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
                <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 p-2 rounded-full bg-white/80 text-slate-400 hover:text-slate-700 hover:bg-white">
                    <X size={20} />
                </button>
                {children}
            </div>
        </div>
    );
}

function Reveal({ gift, onClose }) {
    return (
        <Modal onClose={onClose} label={`Gift: ${gift.title}`}>
            <div className="bg-gradient-to-br from-red-600 via-red-500 to-emerald-600 px-6 pt-8 pb-6 text-center text-white">
                <Sparkles className="mx-auto mb-2 text-yellow-200" size={28} />
                <p className="text-sm font-medium text-white/85">
                    From {gift.from ? gift.from.name : 'A Secret Elf 🧝'}
                </p>
                <h2 className="text-2xl font-extrabold mt-1 break-words">{gift.title}</h2>
            </div>
            <div className="p-6 space-y-4">
                {gift.imageData ? (
                    <img src={gift.imageData} alt={gift.title} className="w-full max-h-[50vh] object-contain rounded-2xl bg-slate-50 border border-slate-100" />
                ) : (
                    <div className="h-40 rounded-2xl bg-red-50 flex items-center justify-center">
                        <Gift size={56} className="text-red-400" />
                    </div>
                )}
                {gift.message && (
                    <p className="text-slate-700 whitespace-pre-wrap leading-relaxed bg-amber-50/60 border border-amber-100 rounded-2xl p-4">
                        {gift.message}
                    </p>
                )}
                <p className="text-xs text-slate-400 text-center">
                    Opened {formatGiftDate(gift.openedAt, { withYear: true })}
                </p>
            </div>
        </Modal>
    );
}

export default function Gifts() {
    const { user } = useAuth();
    const { refreshNotifications } = useNotifications();
    const toast = useToast();

    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const clockOffset = useRef(0); // server time minus local time

    const [prompt, setPrompt] = useState(null);   // unlocked gift awaiting Open / Save for Later
    const [tooEarly, setTooEarly] = useState(null); // locked gift that was clicked
    const [revealed, setRevealed] = useState(null); // full contents of an opened gift

    const load = useCallback(async () => {
        try {
            const res = await axios.get('/api/gifts/received', { params: { userId: user.id } });
            clockOffset.current = new Date(res.data.serverTime).getTime() - Date.now();
            setNow(Date.now() + clockOffset.current);
            setData(res.data);
            setError(false);
        } catch (err) {
            console.error('Failed to load gifts', err);
            setError(true);
        }
    }, [user.id]);

    useEffect(() => { load(); }, [load]);

    // Tick so countdowns update and presents unlock without a reload.
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now() + clockOffset.current), 30000);
        return () => clearInterval(t);
    }, []);

    const isUnlocked = (g) => new Date(g.unlockAt).getTime() <= now;

    const handlePresentClick = (gift) => {
        if (isUnlocked(gift)) setPrompt(gift);
        else setTooEarly(gift);
    };

    const handleOpen = async () => {
        const gift = prompt;
        try {
            const res = await axios.post(`/api/gifts/${gift.id}/open`, { userId: user.id });
            setPrompt(null);
            celebrate();
            setRevealed(res.data);
            setData(prev => ({
                ...prev,
                unopened: prev.unopened.filter(g => g.id !== gift.id),
                opened: [{ id: res.data.id, title: res.data.title, openedAt: res.data.openedAt, from: res.data.from }, ...prev.opened]
            }));
            refreshNotifications?.();
        } catch (err) {
            setPrompt(null);
            if (err.response?.status === 403) {
                setTooEarly(gift);
            } else if (err.response?.status === 404) {
                toast.error('That gift is no longer here.');
                load();
            } else {
                toast.error("Couldn't open the gift. Please try again.");
            }
        }
    };

    const viewOpened = async (gift) => {
        try {
            const res = await axios.get(`/api/gifts/${gift.id}`, { params: { userId: user.id } });
            setRevealed(res.data);
        } catch {
            toast.error("Couldn't load that gift. Please try again.");
        }
    };

    if (error && !data) {
        return (
            <div className="max-w-md mx-auto text-center py-20">
                <p className="text-slate-600 mb-4">We couldn't load your gifts.</p>
                <button onClick={load} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">Try again</button>
            </div>
        );
    }
    if (!data) return <LoadingSpinner />;

    const { unopened, opened } = data;
    const papers = papersForGifts(unopened.map(g => g.id));
    const paperById = Object.fromEntries(unopened.map((g, i) => [g.id, papers[i]]));
    const nothingYet = unopened.length === 0 && opened.length === 0;

    return (
        <div className="max-w-5xl mx-auto">
            {/* Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-red-700 via-red-600 to-emerald-700 text-white px-6 py-8 sm:px-10 sm:py-10 mb-8 shadow-lg">
                <div className="absolute inset-0 opacity-30 pointer-events-none" style={{ background: 'radial-gradient(circle, #fff 0 1.5px, transparent 2.5px) 0 0 / 28px 28px, radial-gradient(circle, #fff 0 1px, transparent 2px) 14px 14px / 28px 28px' }} />
                <div className="relative">
                    <h1 className="text-3xl sm:text-4xl font-extrabold flex items-center gap-3">
                        <Gift size={34} className="text-yellow-200" /> Your Gifts
                    </h1>
                    <p className="mt-2 text-white/85">
                        {unopened.length > 0
                            ? `${unopened.length} present${unopened.length === 1 ? '' : 's'} under your tree. No peeking until they unlock!`
                            : 'Presents from friends and family land here.'}
                    </p>
                </div>
            </div>

            {nothingYet && (
                <div className="text-center bg-white rounded-3xl border border-slate-200 shadow-sm px-6 py-16">
                    <div className="text-6xl mb-4" aria-hidden="true">🎄</div>
                    <h2 className="text-xl font-bold text-slate-800">Your tree is waiting for presents</h2>
                    <p className="text-slate-500 mt-2 max-w-sm mx-auto">
                        Grab some cocoa and get cozy. When someone wraps a virtual gift for you, it'll appear right here, ready for the big day.
                    </p>
                </div>
            )}

            {/* Unopened presents */}
            {unopened.length > 0 && (
                <section aria-labelledby="unopened-heading">
                    <h2 id="unopened-heading" className="sr-only">Unopened gifts</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6">
                        {unopened.map(gift => {
                            const paper = paperById[gift.id];
                            const ready = isUnlocked(gift);
                            return (
                                <button
                                    key={gift.id}
                                    onClick={() => handlePresentClick(gift)}
                                    aria-label={ready ? 'Wrapped gift, ready to open' : `Wrapped gift, ${unlockCountdown(gift.unlockAt, now).toLowerCase()}`}
                                    className="group flex flex-col items-center text-center focus:outline-none"
                                >
                                    <div
                                        className={`w-full max-w-[200px] ${ready ? 'gift-ready' : ''}`}
                                        style={{ '--tilt': `${paper.tilt}deg`, transform: `rotate(${paper.tilt}deg)` }}
                                    >
                                        <div className={`gift-inner rounded-xl group-focus-visible:ring-4 group-focus-visible:ring-indigo-300 ${ready ? '' : 'opacity-95'}`}>
                                            <WrappedPresent paper={paper} />
                                        </div>
                                    </div>
                                    {ready ? (
                                        <span className="mt-3 inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-emerald-600 text-white shadow-sm">
                                            <Sparkles size={14} /> Ready to open!
                                        </span>
                                    ) : (
                                        <>
                                            <span className="mt-3 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold px-3 py-1 rounded-full bg-slate-800 text-white shadow-sm">
                                                <Lock size={13} /> {unlockCountdown(gift.unlockAt, now)}
                                            </span>
                                            <span className="mt-1 text-xs text-slate-500">Available {formatGiftDate(gift.unlockAt)}</span>
                                        </>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </section>
            )}

            {unopened.length === 0 && opened.length > 0 && (
                <div className="text-center bg-white rounded-3xl border border-slate-200 shadow-sm px-6 py-10">
                    <div className="text-5xl mb-3" aria-hidden="true">⛄</div>
                    <p className="font-semibold text-slate-700">All your presents are unwrapped!</p>
                    <p className="text-sm text-slate-500 mt-1">New gifts will show up here when they arrive.</p>
                </div>
            )}

            {/* Opened gifts */}
            {opened.length > 0 && (
                <section aria-labelledby="opened-heading" className="mt-12">
                    <h2 id="opened-heading" className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
                        <PackageOpen size={20} className="text-emerald-600" /> Opened Gifts
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {opened.map(gift => (
                            <button
                                key={gift.id}
                                onClick={() => viewOpened(gift)}
                                className="flex items-center gap-3 p-3 bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all text-left"
                            >
                                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-100 to-emerald-100 flex items-center justify-center shrink-0">
                                    <PackageOpen size={22} className="text-red-600" />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-semibold text-slate-800 truncate">{gift.title}</p>
                                    <p className="text-xs text-slate-500 truncate">
                                        From {gift.from ? gift.from.name : 'A Secret Elf'} · {formatGiftDate(gift.openedAt)}
                                    </p>
                                </div>
                            </button>
                        ))}
                    </div>
                </section>
            )}

            {/* Open or save for later */}
            {prompt && (
                <Modal onClose={() => setPrompt(null)} label="Open this gift?">
                    <div className="p-6 pt-8 text-center">
                        <div className="w-40 mx-auto gift-ready">
                            <div className="gift-inner"><WrappedPresent paper={paperById[prompt.id] || paperForGift(prompt.id)} /></div>
                        </div>
                        <h2 className="text-2xl font-extrabold text-slate-900 mt-4">This one's ready! 🎄</h2>
                        <p className="text-slate-500 mt-1">Open it now, or leave it wrapped a little longer.</p>
                        <div className="mt-6 flex flex-col-reverse sm:flex-row gap-2 sm:justify-center">
                            <button onClick={() => setPrompt(null)} className="px-5 py-2.5 rounded-xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">
                                Save for Later
                            </button>
                            <LoadingButton onClick={handleOpen} loadingText="Unwrapping…" className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-bold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors">
                                <Gift size={18} /> Open Gift
                            </LoadingButton>
                        </div>
                    </div>
                </Modal>
            )}

            {/* Too early */}
            {tooEarly && (
                <Modal onClose={() => setTooEarly(null)} label="Not time yet">
                    <div className="p-6 pt-8 text-center">
                        <div className="text-5xl mb-3" aria-hidden="true">🎅</div>
                        <h2 className="text-xl font-extrabold text-slate-900">Not yet! No peeking</h2>
                        <p className="text-slate-600 mt-2">
                            This present is wrapped up tight until <strong>{formatGiftDate(tooEarly.unlockAt, { withYear: true })}</strong>.
                        </p>
                        <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-slate-500">
                            <Clock size={14} /> {unlockCountdown(tooEarly.unlockAt, now)}
                        </p>
                        <div className="mt-6">
                            <button onClick={() => setTooEarly(null)} className="px-6 py-2.5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-colors">
                                I'll wait
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {revealed && <Reveal gift={revealed} onClose={() => setRevealed(null)} />}
        </div>
    );
}
