import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Search, Users } from 'lucide-react';
import axios from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import LoadingButton from '../components/LoadingButton';

const EVERYONE_GROUP = 'All users group';

// Shown once, right after a new account is created: pick which groups to join.
export default function ChooseGroups() {
    const { user, login } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [groups, setGroups] = useState(null); // null = loading
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(() => new Set());
    const [query, setQuery] = useState('');

    const joinedIds = useMemo(
        () => new Set((user?.memberships || []).map(m => m.groupId ?? m.group?.id)),
        [user]
    );

    useEffect(() => {
        axios.get('/api/groups/directory')
            .then(res => setGroups(res.data))
            .catch(() => {
                setGroups([]);
                setError("Couldn't load the list of groups.");
            });
    }, []);

    const visible = useMemo(() => {
        if (!groups) return [];
        const q = query.trim().toLowerCase();
        const list = q ? groups.filter(g => g.name.toLowerCase().includes(q)) : groups;
        // Groups you can still join first, then the ones you're already in.
        return [...list].sort((a, b) => Number(joinedIds.has(a.id)) - Number(joinedIds.has(b.id)));
    }, [groups, query, joinedIds]);

    const toggle = (id) => {
        setSelected(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    };

    const finish = () => navigate('/', { replace: true });

    const joinSelected = async () => {
        if (selected.size === 0) return finish();
        try {
            const res = await axios.post(`/api/users/${user.id}/groups`, { groupIds: [...selected] });
            login(res.data.user);
            toast.success(selected.size === 1
                ? `Joined ${groups.find(g => g.id === [...selected][0])?.name}`
                : `Joined ${selected.size} groups`);
            finish();
        } catch {
            toast.error("Couldn't join those groups. Please try again.");
        }
    };

    const joinableCount = groups ? groups.filter(g => !joinedIds.has(g.id)).length : 0;

    return (
        <div className="max-w-xl mx-auto mt-10 sm:mt-14">
            <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-100">
                <div className="text-center mb-6">
                    <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
                        <Users size={28} />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-900">Pick your groups</h1>
                    <p className="text-slate-500 mt-2">
                        Join the groups you belong to. You&apos;ll see the wishlists of everyone in your groups.
                    </p>
                </div>

                {error && (
                    <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm text-center border border-red-100">{error}</div>
                )}

                {groups && groups.length > 8 && (
                    <div className="relative mb-3">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            placeholder="Search groups"
                            aria-label="Search groups"
                            className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                        />
                    </div>
                )}

                <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1" aria-label="Groups">
                    {groups === null && [0, 1, 2].map(i => (
                        <li key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                    ))}
                    {groups !== null && visible.length === 0 && !error && (
                        <li className="text-center text-slate-500 py-6">{query ? 'No groups match your search.' : 'There are no groups yet.'}</li>
                    )}
                    {visible.map(g => {
                        const joined = joinedIds.has(g.id);
                        const checked = joined || selected.has(g.id);
                        return (
                            <li key={g.id}>
                                <label
                                    className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors
                                        ${joined ? 'bg-slate-50 border-slate-200 cursor-default'
                                            : checked ? 'bg-indigo-50 border-indigo-300 cursor-pointer'
                                                : 'bg-white border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/40 cursor-pointer'}`}
                                >
                                    <input
                                        type="checkbox"
                                        className="sr-only peer"
                                        checked={checked}
                                        disabled={joined}
                                        onChange={() => toggle(g.id)}
                                    />
                                    <span
                                        aria-hidden="true"
                                        className={`w-5 h-5 shrink-0 rounded-md border flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500
                                            ${checked ? (joined ? 'bg-slate-400 border-slate-400' : 'bg-indigo-600 border-indigo-600') : 'border-slate-300 bg-white'}`}
                                    >
                                        {checked && <Check size={14} className="text-white" strokeWidth={3} />}
                                    </span>
                                    <span className="flex-1 min-w-0">
                                        <span className="block font-medium text-slate-900 truncate">{g.name}</span>
                                        <span className="block text-xs text-slate-500">
                                            {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                                            {joined && g.name === EVERYONE_GROUP && ' · everyone is in this one'}
                                        </span>
                                    </span>
                                    {joined && <span className="text-xs font-medium text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-full">Joined</span>}
                                </label>
                            </li>
                        );
                    })}
                </ul>

                <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                    <button
                        type="button"
                        onClick={finish}
                        className="text-sm text-slate-500 hover:text-slate-700 hover:underline underline-offset-4 py-2"
                    >
                        Skip for now
                    </button>
                    <LoadingButton
                        onClick={joinSelected}
                        loadingText="Joining…"
                        disabled={groups === null || (selected.size === 0 && joinableCount > 0)}
                        className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-indigo-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {selected.size === 0
                            ? (joinableCount > 0 ? 'Select groups to join' : 'Continue')
                            : `Join ${selected.size} ${selected.size === 1 ? 'group' : 'groups'}`}
                    </LoadingButton>
                </div>
                <p className="mt-4 text-xs text-center text-slate-400">You can join more groups later with an invite link.</p>
            </div>
        </div>
    );
}
