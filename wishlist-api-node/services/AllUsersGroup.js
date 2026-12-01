// Every user belongs to one shared group, "All users group".
//
// - New users are added when their account is created (email signup or Google).
// - Existing users are added when they log in, and by a backfill that runs once
//   each time the server starts, so nobody is missed.
//
// To turn this off later: remove the calls to these functions in index.js.
// (Removing people from the group itself is a separate, manual step.)

const ALL_USERS_GROUP_NAME = 'All users group';
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

let cachedGroupId = null;

const randomInviteCode = () =>
    Array.from({ length: 6 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('');

async function getAllUsersGroupId(prisma) {
    if (cachedGroupId) return cachedGroupId;

    const existing = await prisma.group.findUnique({ where: { name: ALL_USERS_GROUP_NAME } });
    if (existing) return (cachedGroupId = existing.id);

    // Create it. Group name and invite code are both unique, so retry on a
    // collision; if another request created the group first, use that one.
    for (let attempt = 0; attempt < 5; attempt++) {
        try {
            const created = await prisma.group.create({
                data: { name: ALL_USERS_GROUP_NAME, inviteCode: randomInviteCode() },
            });
            console.log(`[AllUsersGroup] Created "${ALL_USERS_GROUP_NAME}" (id ${created.id})`);
            return (cachedGroupId = created.id);
        } catch (err) {
            if (err.code !== 'P2002') throw err; // unique constraint
            const raced = await prisma.group.findUnique({ where: { name: ALL_USERS_GROUP_NAME } });
            if (raced) return (cachedGroupId = raced.id);
        }
    }
    throw new Error(`Could not create "${ALL_USERS_GROUP_NAME}"`);
}

// Adds one user (no-op if already a member). Returns true if a membership was created.
async function addUserToAllUsersGroup(prisma, userId) {
    const groupId = await getAllUsersGroupId(prisma);
    const existing = await prisma.groupMembership.findUnique({
        where: { userId_groupId: { userId, groupId } },
        select: { id: true },
    });
    if (existing) return false;
    try {
        await prisma.groupMembership.create({ data: { userId, groupId, role: 'MEMBER' } });
        return true;
    } catch (err) {
        if (err.code === 'P2002') return false; // added concurrently
        throw err;
    }
}

// Adds every user who isn't a member yet. Safe to run repeatedly.
async function backfillAllUsersGroup(prisma) {
    const groupId = await getAllUsersGroupId(prisma);
    const missing = await prisma.user.findMany({
        where: { memberships: { none: { groupId } } },
        select: { id: true },
    });
    if (missing.length === 0) return 0;
    const result = await prisma.groupMembership.createMany({
        data: missing.map(u => ({ userId: u.id, groupId, role: 'MEMBER' })),
        skipDuplicates: true,
    });
    console.log(`[AllUsersGroup] Added ${result.count} existing user(s) to "${ALL_USERS_GROUP_NAME}"`);
    return result.count;
}

// Wraps the above so a problem here never breaks signup or login.
async function safely(label, fn) {
    try {
        return await fn();
    } catch (err) {
        console.error(`[AllUsersGroup] ${label} failed:`, err);
        return null;
    }
}

module.exports = {
    ALL_USERS_GROUP_NAME,
    addUserToAllUsersGroup: (prisma, userId) => safely('add user', () => addUserToAllUsersGroup(prisma, userId)),
    backfillAllUsersGroup: (prisma) => safely('backfill', () => backfillAllUsersGroup(prisma)),
};
