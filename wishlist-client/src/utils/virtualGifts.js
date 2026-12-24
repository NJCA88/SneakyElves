// Helpers for Virtual Gifts: picture resizing and unlock-date handling.

const MAX_SIDE = 1280;
const JPEG_QUALITY = 0.82;

// Reads an image file, shrinks it to at most MAX_SIDE px on its longest side,
// and returns a JPEG data: URL small enough to store with the gift.
export function resizeImageFile(file) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) {
            reject(new Error('Please choose an image file.'));
            return;
        }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
                const w = Math.max(1, Math.round(img.naturalWidth * scale));
                const h = Math.max(1, Math.round(img.naturalHeight * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                // White behind transparent PNGs, since JPEG has no transparency.
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
            } catch (err) {
                reject(err);
            } finally {
                URL.revokeObjectURL(url);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("That picture couldn't be read. Try a JPEG or PNG."));
        };
        img.src = url;
    });
}

const pad = (n) => String(n).padStart(2, '0');

// <input type="date"> value (YYYY-MM-DD) for a Date, in local time.
export function toDateInputValue(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Start of the chosen day in the sender's local time, as an ISO string.
export function dateInputToIso(value) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
}

// Christmas Day if it's still ahead this year, otherwise today.
export function defaultUnlockDate() {
    const now = new Date();
    const christmas = new Date(now.getFullYear(), 11, 25);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return toDateInputValue(christmas >= today ? christmas : today);
}

export function formatGiftDate(date, { withYear = false } = {}) {
    const d = new Date(date);
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        ...(withYear || !sameYear ? { year: 'numeric' } : {})
    });
}

// "Unlocks in 2 days", "Unlocks tomorrow", "Unlocks in 5 hours"...
export function unlockCountdown(unlockAt, now = Date.now()) {
    const target = new Date(unlockAt).getTime();
    const ms = target - now;
    if (ms <= 0) return 'Ready to open!';

    const minutes = Math.ceil(ms / 60000);
    if (minutes < 60) return `Unlocks in ${minutes} min`;

    const hours = Math.ceil(ms / 3600000);
    const startOf = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const days = Math.round((startOf(target) - startOf(now)) / 86400000);

    if (days <= 0) return `Unlocks in ${hours} hour${hours === 1 ? '' : 's'}`;
    if (days === 1) return hours < 24 ? `Unlocks in ${hours} hours` : 'Unlocks tomorrow';
    return `Unlocks in ${days} days`;
}

// Wrapping papers for presents, picked per gift so the page looks festive.
export const WRAPPING_PAPERS = [
    { // candy cane stripes
        paper: 'repeating-linear-gradient(45deg, #dc2626 0 14px, #fef2f2 14px 24px)',
        ribbon: '#15803d', bow: '#16a34a'
    },
    { // forest plaid
        paper: 'repeating-linear-gradient(0deg, rgba(220,38,38,.55) 0 6px, transparent 6px 26px), repeating-linear-gradient(90deg, rgba(220,38,38,.55) 0 6px, transparent 6px 26px), #166534',
        ribbon: '#facc15', bow: '#eab308'
    },
    { // gold dots on crimson
        paper: 'radial-gradient(circle at 50% 50%, #fcd34d 0 4px, transparent 5px) 0 0 / 22px 22px, #b91c1c',
        ribbon: '#fef3c7', bow: '#fde68a'
    },
    { // snowy night
        paper: 'radial-gradient(circle, #ffffff 0 2px, transparent 3px) 0 0 / 18px 18px, radial-gradient(circle, rgba(255,255,255,.7) 0 1.5px, transparent 2.5px) 9px 9px / 18px 18px, #1e3a8a',
        ribbon: '#e2e8f0', bow: '#f8fafc'
    },
    { // emerald zigzag
        paper: 'linear-gradient(135deg, #047857 25%, transparent 25%) -12px 0 / 24px 24px, linear-gradient(225deg, #047857 25%, transparent 25%) -12px 0 / 24px 24px, linear-gradient(315deg, #047857 25%, transparent 25%) 0 0 / 24px 24px, linear-gradient(45deg, #047857 25%, transparent 25%) 0 0 / 24px 24px, #10b981',
        ribbon: '#dc2626', bow: '#ef4444'
    },
    { // royal purple & silver stripes
        paper: 'repeating-linear-gradient(-45deg, #6d28d9 0 16px, #a78bfa 16px 20px, #6d28d9 20px 36px, #e2e8f0 36px 40px)',
        ribbon: '#f8fafc', bow: '#e2e8f0'
    },
    { // gingerbread checks
        paper: 'conic-gradient(#92400e 25%, #b45309 0 50%, #92400e 0 75%, #b45309 0) 0 0 / 28px 28px',
        ribbon: '#fef2f2', bow: '#fecaca'
    },
    { // holly berries on cream
        paper: 'radial-gradient(circle at 30% 30%, #dc2626 0 4px, transparent 5px) 0 0 / 30px 30px, radial-gradient(ellipse at 70% 70%, #15803d 0 5px, transparent 6px) 0 0 / 30px 30px, #fffbeb',
        ribbon: '#b91c1c', bow: '#dc2626'
    },
    { // icy teal stars
        paper: 'radial-gradient(circle, #ecfeff 0 2.5px, transparent 3.5px) 0 0 / 20px 20px, linear-gradient(160deg, #0e7490, #155e75)',
        ribbon: '#fbbf24', bow: '#f59e0b'
    }
];

// Stable "random" pick per gift, so a present keeps its paper between visits
// but neighbours look different. Pass `avoid` (a paper index) to skip one,
// e.g. the paper of the present right before it.
export function paperForGift(id, avoid = -1) {
    let h = (Number(id) || 0) * 2654435761;
    h = (h ^ (h >>> 15)) >>> 0;
    let index = h % WRAPPING_PAPERS.length;
    if (index === avoid) index = (index + 1 + ((h >>> 4) % (WRAPPING_PAPERS.length - 1))) % WRAPPING_PAPERS.length;
    if (index === avoid) index = (index + 1) % WRAPPING_PAPERS.length;
    const tilt = ((h >>> 8) % 7) - 3; // -3..3 degrees
    return { ...WRAPPING_PAPERS[index], index, tilt };
}

// Papers for a row of presents, never repeating the one just before.
export function papersForGifts(ids) {
    const out = [];
    let prev = -1;
    for (const id of ids) {
        const paper = paperForGift(id, prev);
        out.push(paper);
        prev = paper.index;
    }
    return out;
}
