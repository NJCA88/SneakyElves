// End-to-end checks for Virtual Gifts against a LOCAL dev API.
//   1. ./dev.sh setup (creates the dev.alice / dev.ben / dev.carmen users)
//   2. start the API (npm run dev)
//   3. node scripts/test-virtual-gifts.js
// Creates and cleans up its own gifts. Refuses to run against production.
require('./check-dev-env');
const { PrismaClient } = require('@prisma/client');

const API = process.env.API_URL || 'http://localhost:3000';
const prisma = new PrismaClient();
let failures = 0;

const check = (cond, label) => {
    console.log(`${cond ? '✅' : '❌'} ${label}`);
    if (!cond) failures++;
};

async function call(method, path, body) {
    const res = await fetch(API + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
    });
    let json = null;
    try { json = await res.json(); } catch { /* empty */ }
    return { status: res.status, json };
}

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const day = 86400000;

(async () => {
    const [alice, ben, carmen] = await Promise.all(
        ['dev.alice@example.com', 'dev.ben@example.com', 'dev.carmen@example.com']
            .map(email => prisma.user.findUnique({ where: { email } }))
    );
    if (!alice || !ben || !carmen) throw new Error('Run ./dev.sh setup first (dev users missing).');

    // Clean slate for these users.
    await prisma.virtualGift.deleteMany({ where: { OR: [{ recipientId: ben.id }, { senderId: ben.id }] } });
    await prisma.notification.deleteMany({ where: { userId: ben.id, type: 'GIFTS_WAITING' } });

    const waitingNote = async () => prisma.notification.findMany({ where: { userId: ben.id, type: 'GIFTS_WAITING' } });

    // --- Sending ---
    const ready = await call('POST', '/api/gifts', {
        senderId: alice.id, recipientId: ben.id, title: 'SECRET-TITLE-READY', message: 'SECRET-MESSAGE',
        imageData: TINY_PNG, unlockAt: new Date(Date.now() - day).toISOString(), anonymous: true
    });
    check(ready.status === 201, 'send an anonymous, already-unlocked gift');

    const later = await call('POST', '/api/gifts', {
        senderId: alice.id, recipientId: ben.id, title: 'SECRET-TITLE-LATER',
        unlockAt: new Date(Date.now() + 3 * day).toISOString(), anonymous: false
    });
    check(later.status === 201, 'send a future gift with no picture or message');

    check((await call('POST', '/api/gifts', { senderId: ben.id, recipientId: ben.id, title: 'x', unlockAt: new Date().toISOString() })).status === 400, "can't send a gift to yourself");
    check((await call('POST', '/api/gifts', { senderId: alice.id, recipientId: ben.id, title: '   ', unlockAt: new Date().toISOString() })).status === 400, 'title is required');
    check((await call('POST', '/api/gifts', { senderId: alice.id, recipientId: ben.id, title: 'x', unlockAt: new Date().toISOString(), imageData: 'javascript:alert(1)' })).status === 400, 'rejects a non-image picture');

    // --- Notification ---
    let notes = await waitingNote();
    check(notes.length === 1, 'recipient has exactly one gifts-waiting notification');
    check(notes[0]?.message === 'You have 2 gifts waiting to open! 🎁' && !notes[0].read && notes[0].link === '/gifts', 'notification shows the count, is unread, links to /gifts');
    check(!/SECRET|Alice/.test(JSON.stringify(notes)), 'notification spoils nothing');

    // --- Recipient can't peek ---
    const received = await call('GET', `/api/gifts/received?userId=${ben.id}`);
    check(received.status === 200 && received.json.unopened.length === 2, 'recipient sees 2 wrapped gifts');
    check(!/SECRET|Alice|base64/.test(JSON.stringify(received.json)), 'wrapped gifts carry no title, message, picture or sender');
    check(received.json.unopened.find(g => g.id === ready.json.id)?.unlocked === true, 'unlocked flag set on the ready gift');
    check((await call('GET', `/api/gifts/${ready.json.id}?userId=${ben.id}`)).status === 403, "recipient can't fetch an unopened gift's contents");
    const early = await call('POST', `/api/gifts/${later.json.id}/open`, { userId: ben.id });
    check(early.status === 403 && !/SECRET/.test(JSON.stringify(early.json)), "can't open before the unlock date, and nothing leaks");
    check((await call('GET', `/api/gifts/sent?senderId=${ben.id}&recipientId=${ben.id}`)).json.length === 0, "recipient can't list the gifts as sender");

    // --- Only the sender can edit/delete ---
    check((await call('PUT', `/api/gifts/${later.json.id}`, { senderId: carmen.id, title: 'hacked' })).status === 404, "someone else can't edit the gift");
    check((await call('DELETE', `/api/gifts/${later.json.id}?senderId=${carmen.id}`)).status === 404, "someone else can't delete the gift");
    check((await call('POST', `/api/gifts/${ready.json.id}/open`, { userId: carmen.id })).status === 404, "someone else can't open the gift");

    const sent = await call('GET', `/api/gifts/sent?senderId=${alice.id}&recipientId=${ben.id}`);
    check(sent.json.length === 2 && sent.json.some(g => g.imageData === TINY_PNG), "sender's private list shows both gifts with pictures");

    const edited = await call('PUT', `/api/gifts/${later.json.id}`, { senderId: alice.id, title: 'SECRET-TITLE-EDITED', anonymous: true });
    check(edited.status === 200 && edited.json.title === 'SECRET-TITLE-EDITED' && edited.json.anonymous === true, 'sender can edit an unopened gift');
    notes = await waitingNote();
    check(notes.length === 1 && notes[0].message.includes('2 gifts'), 'editing keeps the count right');

    // Mark read, then delete: count updates without re-alerting.
    await prisma.notification.updateMany({ where: { userId: ben.id, type: 'GIFTS_WAITING' }, data: { read: true } });
    check((await call('DELETE', `/api/gifts/${later.json.id}?senderId=${alice.id}`)).status === 200, 'sender can delete an unopened gift');
    notes = await waitingNote();
    check(notes.length === 1 && notes[0].message === 'You have 1 gift waiting to open! 🎁', 'deleting updates the count');

    // --- Opening ---
    const opened = await call('POST', `/api/gifts/${ready.json.id}/open`, { userId: ben.id });
    check(opened.status === 200 && opened.json.title === 'SECRET-TITLE-READY' && opened.json.imageData === TINY_PNG && opened.json.message === 'SECRET-MESSAGE', 'opening reveals title, picture and message');
    check(opened.json.from === null && !/Alice/.test(JSON.stringify(opened.json)), 'anonymous gift hides the sender after opening');
    check((await waitingNote()).length === 0, 'notification removed when nothing is left to open');

    const again = await call('GET', `/api/gifts/${ready.json.id}?userId=${ben.id}`);
    check(again.status === 200 && again.json.from === null, 'recipient can look back at an opened gift; still anonymous');
    const after = await call('GET', `/api/gifts/received?userId=${ben.id}`);
    check(after.json.unopened.length === 0 && after.json.opened.length === 1 && after.json.opened[0].from === null, 'opened gift moves to the opened list, still anonymous');

    check((await call('PUT', `/api/gifts/${ready.json.id}`, { senderId: alice.id, title: 'too late' })).status === 409, "sender can't edit after it's opened");
    check((await call('DELETE', `/api/gifts/${ready.json.id}?senderId=${alice.id}`)).status === 409, "sender can't delete after it's opened");
    const lockedList = await call('GET', `/api/gifts/sent?senderId=${alice.id}&recipientId=${ben.id}`);
    check(lockedList.json[0]?.locked === true, "sender's list shows it as opened/locked");

    // Named gift shows who it's from.
    const named = await call('POST', '/api/gifts', {
        senderId: carmen.id, recipientId: ben.id, title: 'From Carmen', unlockAt: new Date(Date.now() - 1000).toISOString(), anonymous: false
    });
    const namedOpen = await call('POST', `/api/gifts/${named.json.id}/open`, { userId: ben.id });
    check(namedOpen.json.from?.name === 'Carmen Dev', 'non-anonymous gift shows the sender');

    await prisma.virtualGift.deleteMany({ where: { recipientId: ben.id } });
    await prisma.$disconnect();
    console.log(failures ? `\n${failures} check(s) failed` : '\nAll virtual gift checks passed');
    process.exit(failures ? 1 : 0);
})().catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
});
