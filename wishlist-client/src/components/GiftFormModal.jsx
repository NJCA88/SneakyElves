import { useEffect, useRef, useState } from 'react';
import { X, Gift, ImagePlus, Trash2, VenetianMask } from 'lucide-react';
import LoadingButton from './LoadingButton';
import { resizeImageFile, toDateInputValue, dateInputToIso, defaultUnlockDate } from '../utils/virtualGifts';

// Create or edit a virtual gift. `gift` is set when editing.
export default function GiftFormModal({ isOpen, onClose, onSave, recipientName, gift }) {
    const [imageData, setImageData] = useState(null);
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [unlockDate, setUnlockDate] = useState(defaultUnlockDate());
    const [anonymous, setAnonymous] = useState(false);
    const [imageError, setImageError] = useState('');
    const [processingImage, setProcessingImage] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileInput = useRef(null);

    useEffect(() => {
        if (!isOpen) return;
        setImageData(gift?.imageData || null);
        setTitle(gift?.title || '');
        setMessage(gift?.message || '');
        setUnlockDate(gift ? toDateInputValue(gift.unlockAt) : defaultUnlockDate());
        setAnonymous(gift?.anonymous || false);
        setImageError('');
    }, [isOpen, gift]);

    if (!isOpen) return null;

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setImageError('');
        setProcessingImage(true);
        try {
            setImageData(await resizeImageFile(file));
        } catch (err) {
            setImageError(err.message || "That picture couldn't be used.");
        } finally {
            setProcessingImage(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim() || !unlockDate) return;
        setSaving(true);
        try {
            await onSave({
                title: title.trim(),
                message: message.trim(),
                imageData,
                unlockAt: dateInputToIso(unlockDate),
                anonymous
            });
        } finally {
            setSaving(false);
        }
    };

    const today = toDateInputValue(new Date());

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-red-50 to-emerald-50 shrink-0">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Gift size={20} className="text-red-600" />
                        {gift ? 'Edit Virtual Gift' : `Virtual Gift for ${recipientName}`}
                    </h3>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-600 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto">
                    {/* Picture */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">Picture of the gift</label>
                        <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={handleFile} />
                        {imageData ? (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                                <img src={imageData} alt="Gift preview" className="w-full max-h-64 object-contain" />
                                <div className="absolute top-2 right-2 flex gap-2">
                                    <button type="button" onClick={() => fileInput.current?.click()} className="px-3 py-1.5 bg-white/90 hover:bg-white text-slate-700 text-xs font-bold rounded-lg shadow">
                                        Change
                                    </button>
                                    <button type="button" onClick={() => setImageData(null)} aria-label="Remove picture" className="p-1.5 bg-white/90 hover:bg-white text-red-600 rounded-lg shadow">
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInput.current?.click()}
                                disabled={processingImage}
                                className="w-full h-36 rounded-xl border-2 border-dashed border-slate-300 hover:border-red-400 hover:bg-red-50/40 transition-colors flex flex-col items-center justify-center gap-2 text-slate-500"
                            >
                                <ImagePlus size={28} className="text-red-500" />
                                <span className="text-sm font-medium">{processingImage ? 'Preparing picture…' : 'Upload a picture'}</span>
                            </button>
                        )}
                        {imageError && <p className="text-xs text-red-600 mt-1.5">{imageError}</p>}
                    </div>

                    {/* Title */}
                    <div>
                        <label htmlFor="gift-title" className="block text-sm font-medium text-slate-700 mb-1.5">
                            Gift title <span className="text-red-500">*</span>
                        </label>
                        <input
                            id="gift-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                            maxLength={120}
                            placeholder="e.g. A cozy weekend in Tahoe"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-indigo-500 focus:ring focus:ring-indigo-100 outline-none transition-all"
                        />
                    </div>

                    {/* Message */}
                    <div>
                        <label htmlFor="gift-message" className="block text-sm font-medium text-slate-700 mb-1.5">
                            Message <span className="text-slate-400 font-normal">(optional)</span>
                        </label>
                        <textarea
                            id="gift-message"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={2000}
                            placeholder="Merry Christmas! ..."
                            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm min-h-[90px] focus:border-indigo-500 focus:ring focus:ring-indigo-100 outline-none transition-all"
                        />
                    </div>

                    {/* Unlock date */}
                    <div>
                        <label htmlFor="gift-unlock" className="block text-sm font-medium text-slate-700 mb-1.5">
                            Can be opened on
                        </label>
                        <input
                            id="gift-unlock"
                            type="date"
                            value={unlockDate}
                            min={gift ? undefined : today}
                            onChange={(e) => setUnlockDate(e.target.value)}
                            required
                            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-indigo-500 focus:ring focus:ring-indigo-100 outline-none transition-all"
                        />
                        <p className="text-xs text-slate-500 mt-1">It stays wrapped until then.</p>
                    </div>

                    {/* Anonymous toggle */}
                    <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                        <input
                            type="checkbox"
                            role="switch"
                            checked={anonymous}
                            onChange={(e) => setAnonymous(e.target.checked)}
                            className="sr-only peer"
                        />
                        <span className="relative mt-0.5 w-10 h-6 shrink-0 rounded-full bg-slate-300 peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-300 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:bg-white after:rounded-full after:shadow after:transition-transform peer-checked:after:translate-x-4" />
                        <span className="text-sm">
                            <span className="font-medium text-slate-800 flex items-center gap-1.5">
                                <VenetianMask size={15} className="text-emerald-700" /> Send anonymously (Secret Santa)
                            </span>
                            <span className="block text-xs text-slate-500 mt-0.5">
                                They'll see it's from "A Secret Elf", never your name.
                            </span>
                        </span>
                    </label>

                    <div className="flex justify-end gap-2 pt-1">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-50 rounded-lg transition-colors">
                            Cancel
                        </button>
                        <LoadingButton
                            type="submit"
                            loading={saving}
                            disabled={processingImage || !title.trim()}
                            loadingText={gift ? 'Saving…' : 'Wrapping…'}
                            className="inline-flex items-center gap-2 px-5 py-2 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors shadow-sm disabled:opacity-50"
                        >
                            <Gift size={16} /> {gift ? 'Save Changes' : 'Wrap & Send'}
                        </LoadingButton>
                    </div>
                </form>
            </div>
        </div>
    );
}
