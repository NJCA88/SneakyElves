// Virtual Gifts: a user wraps a picture "present" for someone else, picks the
// day it unlocks, and the recipient opens it on their Gifts page.
//
// Kept separate from wishlist items and their purchased/claimed status.
//
// Privacy rules enforced here (never trust the page to hide things):
//   - The recipient gets no title, message, picture or sender for a gift until
//     it is unlocked AND they have opened it.
//   - An anonymous gift never reveals its sender to the recipient, even opened.
//   - Only the sender can see, edit or delete their gifts, and only until the
//     recipient opens them.

const NOTIFICATION_TYPE = 'GIFTS_WAITING';
const MAX_TITLE = 120;
const MAX_MESSAGE = 2000;
const MAX_IMAGE_CHARS = 3 * 1024 * 1024; // ~2.2 MB image once decoded
const MAX_GIFTS_PER_RECIPIENT = 50; // from one sender to one recipient

const toInt = (v) => {
    const n = parseInt(v, 10);
    return Number.isNaN(n) ? null : n;
};

class GiftError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function cleanFields(body, { partial }) {
    const data = {};

    if (!partial || body.title !== undefined) {
        const title = typeof body.title === 'string' ? body.title.trim() : '';
        if (!title) throw new GiftError(400, 'A gift title is required.');
        if (title.length > MAX_TITLE) throw new GiftError(400, `Title must be ${MAX_TITLE} characters or fewer.`);
        data.title = title;
    }

    if (!partial || body.message !== undefined) {
        const message = typeof body.message === 'string' ? body.message.trim() : '';
        if (message.length > MAX_MESSAGE) throw new GiftError(400, `Message must be ${MAX_MESSAGE} characters or fewer.`);
        data.message = message || null;
    }

    if (!partial || body.imageData !== undefined) {
        const img = body.imageData;
        if (img === null || img === '' || img === undefined) {
            data.imageData = null;
        } else if (typeof img !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(img)) {
            throw new GiftError(400, 'The picture must be a JPEG, PNG, WebP or GIF image.');
        } else if (img.length > MAX_IMAGE_CHARS) {
            throw new GiftError(400, 'That picture is too large. Please choose a smaller one.');
        } else {
            data.imageData = img;
        }
    }

    if (!partial || body.unlockAt !== undefined) {
        const when = new Date(body.unlockAt);
        if (!body.unlockAt || Number.isNaN(when.getTime())) throw new GiftError(400, 'Please choose an unlock date.');
        data.unlockAt = when;
    }

    if (!partial || body.anonymous !== undefined) {
        data.anonymous = Boolean(body.anonymous);
    }

    return data;
}

// Keeps one "gifts waiting" notification per recipient, with the current count
// of unopened gifts and nothing that could spoil them. `alert` marks it unread
// again (used when a new gift arrives); otherwise only the count changes.
async function syncGiftNotification(prisma, recipientId, { alert = false } = {}) {
    const count = await prisma.virtualGift.count({ where: { recipientId, openedAt: null } });
    const existing = await prisma.notification.findMany({
        where: { userId: recipientId, type: NOTIFICATION_TYPE },
        orderBy: { createdAt: 'desc' }
    });

    if (count === 0) {
        if (existing.length) {
            await prisma.notification.deleteMany({ where: { userId: recipientId, type: NOTIFICATION_TYPE } });
        }
        return;
    }

    const message = count === 1
        ? 'You have 1 gift waiting to open! 🎁'
        : `You have ${count} gifts waiting to open! 🎁`;

    if (alert || existing.length === 0) {
        // Fresh, unread notification at the top of the list.
        await prisma.$transaction([
            prisma.notification.deleteMany({ where: { userId: recipientId, type: NOTIFICATION_TYPE } }),
            prisma.notification.create({
                data: { userId: recipientId, type: NOTIFICATION_TYPE, message, link: '/gifts' }
            })
        ]);
        return;
    }

    // Update the count quietly; keep its read/unread state.
    const [latest, ...extra] = existing;
    await prisma.notification.update({ where: { id: latest.id }, data: { message, link: '/gifts' } });
    if (extra.length) {
        await prisma.notification.deleteMany({ where: { id: { in: extra.map(n => n.id) } } });
    }
}

// What the sender sees in their private list.
const senderView = (g) => ({
    id: g.id,
    recipientId: g.recipientId,
    title: g.title,
    message: g.message,
    imageData: g.imageData,
    unlockAt: g.unlockAt,
    anonymous: g.anonymous,
    openedAt: g.openedAt,
    createdAt: g.createdAt,
    locked: Boolean(g.openedAt)
});

// What the recipient sees of an opened gift.
const revealView = (g) => ({
    id: g.id,
    title: g.title,
    message: g.message,
    imageData: g.imageData,
    openedAt: g.openedAt,
    unlockAt: g.unlockAt,
    anonymous: g.anonymous,
    from: g.anonymous ? null : (g.sender ? { name: g.sender.name, profilePictureUrl: g.sender.profilePictureUrl } : null)
});

function registerVirtualGiftRoutes(app, prisma) {
    const handle = (fn) => async (req, res) => {
        try {
            await fn(req, res);
        } catch (error) {
            if (error instanceof GiftError) return res.status(error.status).json({ error: error.message });
            console.error('Virtual gifts error:', error);
            res.status(500).json({ error: 'Something went wrong with that gift. Please try again.' });
        }
    };

    const loadSendersGift = async (giftId, senderId) => {
        const gift = await prisma.virtualGift.findUnique({ where: { id: giftId } });
        // Same answer whether it doesn't exist or isn't theirs.
        if (!gift || gift.senderId !== senderId) throw new GiftError(404, 'Gift not found.');
        return gift;
    };

    // Send a gift.
    app.post('/api/gifts', handle(async (req, res) => {
        const senderId = toInt(req.body.senderId);
        const recipientId = toInt(req.body.recipientId);
        if (!senderId || !recipientId) throw new GiftError(400, 'Sender and recipient are required.');
        if (senderId === recipientId) throw new GiftError(400, "You can't send a virtual gift to yourself.");

        const [sender, recipient] = await Promise.all([
            prisma.user.findUnique({ where: { id: senderId }, select: { id: true } }),
            prisma.user.findUnique({ where: { id: recipientId }, select: { id: true } })
        ]);
        if (!sender || !recipient) throw new GiftError(404, 'User not found.');

        const already = await prisma.virtualGift.count({ where: { senderId, recipientId } });
        if (already >= MAX_GIFTS_PER_RECIPIENT) {
            throw new GiftError(400, `You've sent the maximum of ${MAX_GIFTS_PER_RECIPIENT} gifts to this person.`);
        }

        const data = cleanFields(req.body, { partial: false });
        const gift = await prisma.virtualGift.create({ data: { ...data, senderId, recipientId } });
        await syncGiftNotification(prisma, recipientId, { alert: true });
        res.status(201).json(senderView(gift));
    }));

    // The sender's private list of gifts they sent one person.
    app.get('/api/gifts/sent', handle(async (req, res) => {
        const senderId = toInt(req.query.senderId);
        const recipientId = toInt(req.query.recipientId);
        if (!senderId || !recipientId) throw new GiftError(400, 'Sender and recipient are required.');
        const gifts = await prisma.virtualGift.findMany({
            where: { senderId, recipientId },
            orderBy: { createdAt: 'desc' }
        });
        res.json(gifts.map(senderView));
    }));

    // Edit a gift (sender only, before it is opened).
    app.put('/api/gifts/:id', handle(async (req, res) => {
        const giftId = toInt(req.params.id);
        const senderId = toInt(req.body.senderId);
        if (!giftId || !senderId) throw new GiftError(400, 'Gift and sender are required.');
        const gift = await loadSendersGift(giftId, senderId);
        if (gift.openedAt) throw new GiftError(409, "This gift has already been opened, so it can't be changed.");

        const data = cleanFields(req.body, { partial: true });
        // Only update if still unopened, in case it was opened a moment ago.
        const { count } = await prisma.virtualGift.updateMany({ where: { id: giftId, openedAt: null }, data });
        if (count === 0) throw new GiftError(409, "This gift has already been opened, so it can't be changed.");

        await syncGiftNotification(prisma, gift.recipientId);
        const updated = await prisma.virtualGift.findUnique({ where: { id: giftId } });
        res.json(senderView(updated));
    }));

    // Delete a gift (sender only, before it is opened).
    app.delete('/api/gifts/:id', handle(async (req, res) => {
        const giftId = toInt(req.params.id);
        const senderId = toInt(req.query.senderId ?? req.body?.senderId);
        if (!giftId || !senderId) throw new GiftError(400, 'Gift and sender are required.');
        const gift = await loadSendersGift(giftId, senderId);
        if (gift.openedAt) throw new GiftError(409, "This gift has already been opened, so it can't be deleted.");

        const { count } = await prisma.virtualGift.deleteMany({ where: { id: giftId, openedAt: null } });
        if (count === 0) throw new GiftError(409, "This gift has already been opened, so it can't be deleted.");

        await syncGiftNotification(prisma, gift.recipientId);
        res.json({ success: true });
    }));

    // The recipient's Gifts page. Unopened gifts carry no contents at all.
    app.get('/api/gifts/received', handle(async (req, res) => {
        const userId = toInt(req.query.userId);
        if (!userId) throw new GiftError(400, 'User ID required.');
        const now = new Date();

        const [unopened, opened] = await Promise.all([
            prisma.virtualGift.findMany({
                where: { recipientId: userId, openedAt: null },
                select: { id: true, unlockAt: true, createdAt: true },
                orderBy: [{ unlockAt: 'asc' }, { id: 'asc' }]
            }),
            prisma.virtualGift.findMany({
                where: { recipientId: userId, openedAt: { not: null } },
                select: {
                    id: true, title: true, anonymous: true, openedAt: true,
                    sender: { select: { name: true } }
                },
                orderBy: { openedAt: 'desc' }
            })
        ]);

        res.json({
            serverTime: now,
            unopened: unopened.map(g => ({
                id: g.id,
                unlockAt: g.unlockAt,
                unlocked: g.unlockAt <= now
            })),
            opened: opened.map(g => ({
                id: g.id,
                title: g.title,
                openedAt: g.openedAt,
                from: g.anonymous ? null : (g.sender ? { name: g.sender.name } : null)
            }))
        });
    }));

    // Look back at a gift the recipient already opened.
    app.get('/api/gifts/:id', handle(async (req, res) => {
        const giftId = toInt(req.params.id);
        const userId = toInt(req.query.userId);
        if (!giftId || !userId) throw new GiftError(400, 'Gift and user are required.');
        const gift = await prisma.virtualGift.findUnique({
            where: { id: giftId },
            include: { sender: { select: { name: true, profilePictureUrl: true } } }
        });
        if (!gift || gift.recipientId !== userId) throw new GiftError(404, 'Gift not found.');
        if (!gift.openedAt) throw new GiftError(403, "This gift hasn't been opened yet.");
        res.json(revealView(gift));
    }));

    // Open a gift (recipient only, on or after its unlock date).
    app.post('/api/gifts/:id/open', handle(async (req, res) => {
        const giftId = toInt(req.params.id);
        const userId = toInt(req.body.userId);
        if (!giftId || !userId) throw new GiftError(400, 'Gift and user are required.');

        const gift = await prisma.virtualGift.findUnique({ where: { id: giftId } });
        if (!gift || gift.recipientId !== userId) throw new GiftError(404, 'Gift not found.');

        if (!gift.openedAt) {
            if (gift.unlockAt > new Date()) {
                return res.status(403).json({ error: "It's not time yet! This gift is still wrapped tight.", unlockAt: gift.unlockAt });
            }
            await prisma.virtualGift.updateMany({ where: { id: giftId, openedAt: null }, data: { openedAt: new Date() } });
            await syncGiftNotification(prisma, userId);
        }

        const opened = await prisma.virtualGift.findUnique({
            where: { id: giftId },
            include: { sender: { select: { name: true, profilePictureUrl: true } } }
        });
        res.json(revealView(opened));
    }));
}

module.exports = { registerVirtualGiftRoutes, syncGiftNotification };
