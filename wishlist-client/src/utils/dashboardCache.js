// Remembers the last dashboard each user saw, so the page can show it
// instantly on the next visit and refresh it in the background.
const PREFIX = 'sneakyelves:dashboard:';

export function readDashboardCache(userId) {
    if (!userId) return null;
    try {
        return JSON.parse(localStorage.getItem(PREFIX + userId)) || null;
    } catch {
        return null;
    }
}

export function writeDashboardCache(userId, patch) {
    if (!userId) return;
    try {
        const current = readDashboardCache(userId) || {};
        localStorage.setItem(PREFIX + userId, JSON.stringify({ ...current, ...patch, savedAt: Date.now() }));
    } catch {
        // Storage full or unavailable: the page just loads normally.
    }
}

export function clearDashboardCaches() {
    try {
        Object.keys(localStorage)
            .filter(k => k.startsWith(PREFIX))
            .forEach(k => localStorage.removeItem(k));
    } catch {
        // ignore
    }
}
