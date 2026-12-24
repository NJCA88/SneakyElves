import { useCallback, useEffect, useState } from 'react';
import { Gift, Lock, Pencil, Trash2, Upload, VenetianMask, EyeOff, PartyPopper } from 'lucide-react';
import axios from '../api/axios';
import { useToast } from '../context/ToastContext';
import LoadingButton from './LoadingButton';
import GiftFormModal from './GiftFormModal';
import { formatGiftDate } from '../utils/virtualGifts';

// Shown on someone else's wishlist: send them a virtual gift, and see/edit the
// gifts you've already sent them. Only the sender ever sees this list.
export default function VirtualGiftsSender({ user, recipient }) {
    const toast = useToast();
    const [gifts, setGifts] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);

    const load = useCallback(async () => {
        try {
            const res = await axios.get('/api/gifts/sent', { params: { senderId: user.id, recipientId: recipient.id } });
            setGifts(res.data);
        } catch (err) {
            console.error('Failed to load sent gifts', err);
        } finally {
            setLoaded(true);
        }
    }, [user.id, recipient.id]);

    useEffect(() => { load(); }, [load]);

    const openNew = () => { setEditing(null); setFormOpen(true); };
    const openEdit = (gift) => { setEditing(gift); setFormOpen(true); };

    const handleSave = async (fields) => {
        try {
            if (editing) {
                const res = await axios.put(`/api/gifts/${editing.id}`, { ...fields, senderId: user.id });
                setGifts(prev => prev.map(g => g.id === editing.id ? res.data : g));
                toast.success('Gift updated');
            } else {
                const res = await axios.post('/api/gifts', { ...fields, senderId: user.id, recipientId: recipient.id });
                setGifts(prev => [res.data, ...prev]);
                toast.success(`Gift wrapped for ${recipient.name}! 🎁`);
            }
            setFormOpen(false);
        } catch (err) {
            toast.error(err.response?.data?.error || "Couldn't save the gift. Please try again.");
            if (err.response?.status === 409) { setFormOpen(false); load(); }
        }
    };

    const handleDelete = async (gift) => {
        if (!window.confirm(`Delete "${gift.title}"? ${recipient.name} will never see it.`)) return;
        try {
            await axios.delete(`/api/gifts/${gift.id}`, { params: { senderId: user.id } });
            setGifts(prev => prev.filter(g => g.id !== gift.id));
            toast.success('Gift deleted');
        } catch (err) {
            toast.error(err.response?.data?.error || "Couldn't delete the gift. Please try again.");
            if (err.response?.status === 409) load();
        }
    };

    const firstName = recipient.name?.split(' ')[0] || recipient.name;

    return (
        <div className="bg-gradient-to-br from-red-50/70 via-white to-emerald-50/70 border-b border-slate-100 p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Gift size={18} className="text-red-600" /> Virtual Gifts
                    </h3>
                    <p className="text-sm text-slate-500 mt-0.5">
                        Wrap a picture gift for {firstName} to unwrap on the day you choose.
                    </p>
                </div>
                <button
                    onClick={openNew}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-bold hover:bg-red-700 transition-colors shadow-sm shrink-0"
                >
                    <Upload size={16} /> Upload Virtual Gift
                </button>
            </div>

            {loaded && gifts.length > 0 && (
                <div className="mt-5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                        <EyeOff size={12} /> Gifts you've sent {firstName} · only you can see this
                    </h4>
                    <ul className="space-y-2">
                        {gifts.map(gift => (
                            <li key={gift.id} className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-slate-200 shadow-sm">
                                <div className="w-14 h-14 rounded-lg bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                                    {gift.imageData
                                        ? <img src={gift.imageData} alt="" className="w-full h-full object-cover" />
                                        : <Gift size={22} className="text-slate-400" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-slate-800 text-sm truncate">{gift.title}</p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                        {gift.locked ? (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                                <PartyPopper size={11} /> Opened {formatGiftDate(gift.openedAt)}
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                                                <Gift size={11} /> Wrapped · opens {formatGiftDate(gift.unlockAt)}
                                            </span>
                                        )}
                                        {gift.anonymous && (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                                <VenetianMask size={11} /> Secret Elf
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {gift.locked ? (
                                    <span title="Opened gifts can't be changed" className="p-2 text-slate-300 shrink-0">
                                        <Lock size={16} />
                                    </span>
                                ) : (
                                    <div className="flex items-center shrink-0">
                                        <button onClick={() => openEdit(gift)} aria-label={`Edit ${gift.title}`} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                                            <Pencil size={16} />
                                        </button>
                                        <LoadingButton onClick={() => handleDelete(gift)} aria-label={`Delete ${gift.title}`} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                                            <Trash2 size={16} />
                                        </LoadingButton>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <GiftFormModal
                isOpen={formOpen}
                onClose={() => setFormOpen(false)}
                onSave={handleSave}
                recipientName={firstName}
                gift={editing}
            />
        </div>
    );
}
