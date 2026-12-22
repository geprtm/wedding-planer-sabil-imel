(function (global) {
    'use strict';

    const cfg = global.WPConfig;

    function createDefaultBudgetRows() {
        return cfg.DEFAULT_BUDGET_CATEGORIES.map((item) => ({
            id: item.id,
            workspace_id: cfg.WORKSPACE_ID,
            is_default: true,
            sort_order: item.sortOrder,
            event: item.event,
            category: item.category,
            vendor: '',
            contact: '',
            disiapkan: 0,
            aktual: 0,
            dibayar: 0,
            updated_by_name: ''
        }));
    }

    function normalizeEventName(ev) {
        return ev === 'LAM' ? 'LAMARAN' : (ev || 'RESEPSI');
    }

    function createInitialState() {
        return {
            coupleName: 'Sabil dan Imel',
            weddingDate: '2027-09-12',
            totalBudget: 0,
            eventBudgets: { LAMARAN: 0, AKAD: 0, RESEPSI: 0, HONEYMOON: 0 },
            budgetRows: createDefaultBudgetRows(),
            tasks: cfg.DEFAULT_TASKS.map((t) => Object.assign({ workspace_id: cfg.WORKSPACE_ID }, t)),
            guests: [],
            notifications: [],
            updatedAt: new Date().toISOString()
        };
    }

    function loadLocalState() {
        try {
            const raw = localStorage.getItem(cfg.STORAGE_KEY_STATE);
            if (!raw) return createInitialState();
            const parsed = JSON.parse(raw);
            const rawEv = parsed.eventBudgets || {};
            const migratedEv = {
                LAMARAN: Number(rawEv.LAMARAN != null ? rawEv.LAMARAN : rawEv.LAM) || 0,
                AKAD: Number(rawEv.AKAD) || 0,
                RESEPSI: Number(rawEv.RESEPSI) || 0,
                HONEYMOON: Number(rawEv.HONEYMOON) || 0
            };
            const rows = Array.isArray(parsed.budgetRows) && parsed.budgetRows.length
                ? parsed.budgetRows.map((r) => Object.assign({}, r, { event: normalizeEventName(r.event) }))
                : createDefaultBudgetRows();
            const guests = Array.isArray(parsed.guests)
                ? parsed.guests.map((g) => Object.assign({}, g, { event: normalizeEventName(g.event) }))
                : [];
            return Object.assign(createInitialState(), parsed, {
                eventBudgets: migratedEv,
                budgetRows: rows,
                tasks: Array.isArray(parsed.tasks) ? parsed.tasks : createInitialState().tasks,
                guests: guests,
                notifications: Array.isArray(parsed.notifications) ? parsed.notifications : []
            });
        } catch (err) {
            return createInitialState();
        }
    }

    function createStore(callbacks) {
        const cb = callbacks || {};
        const onRender = typeof cb.onRender === 'function' ? cb.onRender : function () {};
        const onSyncChange = typeof cb.onSyncChange === 'function' ? cb.onSyncChange : function () {};
        const onLiveNotification = typeof cb.onLiveNotification === 'function' ? cb.onLiveNotification : function () {};
        const onAccessRevoked = typeof cb.onAccessRevoked === 'function' ? cb.onAccessRevoked : function () {};

        let state = loadLocalState();
        let sbClient = null;
        let currentSession = null;
        let realtimeChannel = null;
        let pullDebounce = null;
        let isPulling = false;
        let isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

        const syncManager = global.WPSync.createSyncManager({
            onStateChange: onSyncChange,
            onAccessRevoked: onAccessRevoked
        });

        function saveLocal() {
            try {
                state.updatedAt = new Date().toISOString();
                localStorage.setItem(cfg.STORAGE_KEY_STATE, JSON.stringify(state));
            } catch (err) {
                console.error('Local save failed:', err);
            }
        }

        function getClient() {
            if (!sbClient && global.supabase) {
                sbClient = global.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
                    auth: {
                        persistSession: true,
                        autoRefreshToken: true,
                        detectSessionInUrl: true
                    }
                });
            }
            return sbClient;
        }

        function getActorStamp() {
            const mem = syncManager.getMembership();
            const name = (mem && mem.display_name) || 'Pengantin';
            const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            return name + ' · ' + time;
        }

        function getActorName() {
            const mem = syncManager.getMembership();
            return (mem && mem.display_name) || 'Pengantin';
        }

        function getActorId() {
            return (currentSession && currentSession.user && currentSession.user.id) || null;
        }

        async function restoreSession() {
            const client = getClient();
            if (!client) return null;
            const res = await client.auth.getSession();
            currentSession = (res && res.data && res.data.session) || null;
            return currentSession;
        }

        async function signIn(email, password) {
            const client = getClient();
            if (!client) throw new Error('Supabase SDK belum siap. Periksa koneksi internet.');
            const res = await client.auth.signInWithPassword({
                email: String(email || '').trim().toLowerCase(),
                password: String(password || '')
            });
            if (res.error) throw res.error;
            currentSession = res.data.session;
            return currentSession;
        }

        async function signOut() {
            unsubscribeRealtime();
            const client = getClient();
            if (client) {
                try { await client.auth.signOut(); } catch (err) {}
            }
            currentSession = null;
            syncManager.setWorkspaceContext(null, null, []);
        }

        async function bootstrapWorkspace(profileOverride) {
            const client = getClient();
            if (!client || !currentSession) return { ok: false, error: 'Belum login' };
            const override = profileOverride || {};
            const meta = (currentSession.user && currentSession.user.user_metadata) || {};

            const res = await client.rpc('bootstrap_wedding_workspace', {
                p_display_name: override.displayName || meta.display_name || '',
                p_wedding_role: override.weddingRole || meta.wedding_role || '',
                p_avatar_color: override.avatarColor || meta.avatar_color || '#111318'
            });

            if (res.error) {
                return { ok: false, error: res.error.message || 'Gagal memuat workspace' };
            }

            const data = res.data || {};
            if (!data.ok) {
                if (data.revoked) onAccessRevoked(data);
                return data;
            }

            syncManager.setWorkspaceContext(data.workspace, data.membership, data.members || []);
            if (data.workspace) {
                state.coupleName = data.workspace.couple_name || state.coupleName;
                state.weddingDate = data.workspace.wedding_date || state.weddingDate;
                state.totalBudget = Number(data.workspace.total_budget) || 0;
                saveLocal();
            }
            return data;
        }

        async function pullAll() {
            const client = getClient();
            if (!client || !currentSession || isPulling) return { ok: false };
            isPulling = true;

            try {
                await syncManager.flushQueue(client);

                const wsId = cfg.WORKSPACE_ID;
                const [wsRes, memRes, evRes, budRes, tskRes, gstRes, notifRes] = await Promise.all([
                    client.from('wp_workspaces').select('*').eq('id', wsId).maybeSingle(),
                    client.from('wp_members').select('*').eq('workspace_id', wsId).order('joined_at', { ascending: true }),
                    client.from('wp_events').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }),
                    client.from('wp_budget').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
                    client.from('wp_tasks').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }),
                    client.from('wp_guests').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }),
                    client.from('wp_notifications').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }).limit(40)
                ]);

                if (wsRes.data) {
                    const pendingWs = syncManager.getQueue().some((q) => q.table === 'wp_workspaces');
                    if (!pendingWs) {
                        state.coupleName = wsRes.data.couple_name || state.coupleName;
                        state.weddingDate = wsRes.data.wedding_date || state.weddingDate;
                        state.totalBudget = Number(wsRes.data.total_budget) || 0;
                    }
                    const currentMem = (memRes.data || []).find((m) => m.user_id === getActorId()) || syncManager.getMembership();
                    syncManager.setWorkspaceContext(wsRes.data, currentMem, memRes.data || []);
                }

                if (Array.isArray(evRes.data) && evRes.data.length > 0) {
                    const pendingEvents = new Set(syncManager.getQueue().filter((q) => q.table === 'wp_events').map((q) => q.recordId));
                    evRes.data.forEach((row) => {
                        if (!pendingEvents.has(wsId + ':' + row.name)) {
                            state.eventBudgets[row.name] = Number(row.budget) || 0;
                        }
                    });
                }

                if (Array.isArray(budRes.data)) {
                    const normalizedRemote = budRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        is_default: Boolean(r.is_default),
                        sort_order: Number(r.sort_order) || 100,
                        event: r.event,
                        category: r.category,
                        vendor: r.vendor || '',
                        contact: r.contact || '',
                        disiapkan: Number(r.disiapkan) || 0,
                        aktual: Number(r.aktual) || 0,
                        dibayar: Number(r.dibayar) || 0,
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.budgetRows = syncManager.safeMergeRemoteList('wp_budget', state.budgetRows, normalizedRemote);
                }

                if (Array.isArray(tskRes.data)) {
                    const normalizedTasks = tskRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        title: r.title,
                        stage: r.stage || 'Umum',
                        vendor: r.vendor || '',
                        target_date: r.target_date || '',
                        note: r.note || '',
                        done: Boolean(r.done),
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.tasks = syncManager.safeMergeRemoteList('wp_tasks', state.tasks, normalizedTasks);
                }

                if (Array.isArray(gstRes.data)) {
                    const normalizedGuests = gstRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        name: r.name,
                        category: r.category || 'Keluarga Pria',
                        event: r.event || 'RESEPSI',
                        phone: r.phone || '',
                        status: r.status || 'Belum Konfirmasi',
                        sent: Boolean(r.sent),
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.guests = syncManager.safeMergeRemoteList('wp_guests', state.guests, normalizedGuests);
                }

                if (Array.isArray(notifRes.data)) {
                    state.notifications = notifRes.data;
                }

                saveLocal();
                onRender();
                return { ok: true };
            } catch (err) {
                console.error('Pull failed:', err);
                return { ok: false, error: err && err.message ? err.message : String(err) };
            } finally {
                isPulling = false;
            }
        }

        function schedulePull() {
            clearTimeout(pullDebounce);
            pullDebounce = setTimeout(() => {
                pullAll();
            }, 350);
        }

        function subscribeRealtime() {
            const client = getClient();
            if (!client || !currentSession) return;
            unsubscribeRealtime();

            const wsFilter = 'workspace_id=eq.' + cfg.WORKSPACE_ID;
            realtimeChannel = client
                .channel('wp-realtime-' + cfg.WORKSPACE_ID)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_workspaces', filter: 'id=eq.' + cfg.WORKSPACE_ID }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_members', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_events', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_budget', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_tasks', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_guests', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wp_notifications', filter: wsFilter }, (payload) => {
                    const row = payload && payload.new;
                    if (row) {
                        state.notifications = [row].concat(state.notifications.filter((n) => n.id !== row.id)).slice(0, 40);
                        saveLocal();
                        onRender();
                        if (row.actor_id !== getActorId()) {
                            onLiveNotification(row);
                        }
                    }
                })
                .subscribe();
        }

        function unsubscribeRealtime() {
            if (realtimeChannel && sbClient) {
                try { sbClient.removeChannel(realtimeChannel); } catch (err) {}
            }
            realtimeChannel = null;
        }

        async function flushNow() {
            const client = getClient();
            if (!client || !currentSession) return { flushed: 0, failed: 0 };
            return syncManager.flushQueue(client);
        }

        async function logActivity(type, title, message, refId) {
            const client = getClient();
            if (!client || !currentSession || !syncManager.canWrite()) return;
            const entry = {
                id: global.WPUi.uid('ntf'),
                workspace_id: cfg.WORKSPACE_ID,
                type: type,
                title: title,
                message: message,
                actor_id: getActorId(),
                actor_name: getActorName(),
                ref_id: refId || '',
                created_at: new Date().toISOString()
            };
            state.notifications = [entry].concat(state.notifications).slice(0, 40);
            saveLocal();
            syncManager.enqueue({
                table: 'wp_notifications',
                recordId: entry.id,
                op: 'insert',
                payload: entry
            });
            await flushNow();
        }

        /* ---------------- Mutations ---------------- */
        async function updateWorkspaceSettings(patch) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            if (patch.coupleName !== undefined) state.coupleName = patch.coupleName;
            if (patch.weddingDate !== undefined) state.weddingDate = patch.weddingDate;
            if (patch.totalBudget !== undefined) state.totalBudget = Math.max(0, Number(patch.totalBudget) || 0);
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_workspaces',
                recordId: cfg.WORKSPACE_ID,
                op: 'update',
                payload: {
                    couple_name: state.coupleName,
                    wedding_date: state.weddingDate,
                    total_budget: state.totalBudget,
                    updated_by: getActorId(),
                    updated_by_name: getActorStamp()
                }
            });
            await flushNow();
        }

        async function updateEventBudget(eventName, amount) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            const val = Math.max(0, Number(amount) || 0);
            state.eventBudgets[eventName] = val;
            saveLocal();
            onRender();

            const sortIndex = cfg.DEFAULT_EVENTS.indexOf(eventName) + 1;
            syncManager.enqueue({
                table: 'wp_events',
                recordId: cfg.WORKSPACE_ID + ':' + eventName,
                op: 'upsert',
                onConflict: 'workspace_id,name',
                payload: {
                    workspace_id: cfg.WORKSPACE_ID,
                    name: eventName,
                    budget: val,
                    sort_order: sortIndex > 0 ? sortIndex : 10,
                    updated_by: getActorId(),
                    updated_by_name: getActorStamp()
                }
            });
            await flushNow();
        }

        async function saveBudgetRow(input) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            let row;

            const upperCategory = String(input.category || '').trim().toUpperCase();
            if (isEdit) {
                const idx = state.budgetRows.findIndex((r) => r.id === input.id);
                if (idx < 0) return;
                row = Object.assign({}, state.budgetRows[idx], {
                    event: input.event,
                    category: upperCategory,
                    vendor: input.vendor,
                    contact: input.contact,
                    disiapkan: input.disiapkan,
                    aktual: input.aktual,
                    dibayar: input.dibayar,
                    updated_by_name: stamp
                });
                state.budgetRows[idx] = row;
            } else {
                row = {
                    id: global.WPUi.uid('bud'),
                    workspace_id: cfg.WORKSPACE_ID,
                    is_default: false,
                    sort_order: state.budgetRows.length + 1,
                    event: input.event,
                    category: upperCategory,
                    vendor: input.vendor,
                    contact: input.contact,
                    disiapkan: input.disiapkan,
                    aktual: input.aktual,
                    dibayar: input.dibayar,
                    updated_by_name: stamp
                };
                state.budgetRows.push(row);
            }

            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_budget',
                recordId: row.id,
                op: 'upsert',
                payload: {
                    id: row.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    is_default: Boolean(row.is_default),
                    sort_order: Number(row.sort_order) || 100,
                    event: row.event,
                    category: row.category,
                    vendor: row.vendor,
                    contact: row.contact,
                    disiapkan: row.disiapkan,
                    aktual: row.aktual,
                    dibayar: row.dibayar,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
            await logActivity(
                'budget',
                isEdit ? 'Budget Diperbarui' : 'Kategori Budget Baru',
                getActorName() + ' menyimpan ' + row.category + ' (' + row.event + ')',
                row.id
            );
        }

        async function deleteBudgetRow(id) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            const target = state.budgetRows.find((r) => r.id === id);
            if (!target) return;
            state.budgetRows = state.budgetRows.filter((r) => r.id !== id);
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_budget',
                recordId: id,
                op: 'delete'
            });
            await flushNow();
            await logActivity(
                'budget',
                'Kategori Budget Dihapus',
                getActorName() + ' menghapus ' + target.category + ' (' + target.event + ')',
                id
            );
        }

        async function saveTask(input) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            let task;

            if (isEdit) {
                const idx = state.tasks.findIndex((t) => t.id === input.id);
                if (idx < 0) return;
                task = Object.assign({}, state.tasks[idx], {
                    title: input.title,
                    stage: input.stage,
                    vendor: input.vendor,
                    target_date: input.target_date || '',
                    note: input.note,
                    done: Boolean(input.done),
                    updated_by_name: stamp
                });
                state.tasks[idx] = task;
            } else {
                task = {
                    id: global.WPUi.uid('tsk'),
                    workspace_id: cfg.WORKSPACE_ID,
                    title: input.title,
                    stage: input.stage,
                    vendor: input.vendor,
                    target_date: input.target_date || '',
                    note: input.note,
                    done: Boolean(input.done),
                    updated_by_name: stamp
                };
                state.tasks.unshift(task);
            }

            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_tasks',
                recordId: task.id,
                op: 'upsert',
                payload: {
                    id: task.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    title: task.title,
                    stage: task.stage,
                    vendor: task.vendor,
                    target_date: task.target_date || null,
                    note: task.note,
                    done: task.done,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
            await logActivity(
                'task',
                isEdit ? 'Tugas Diperbarui' : 'Tugas Baru Ditambahkan',
                getActorName() + ': ' + task.title,
                task.id
            );
        }

        async function toggleTaskDone(id, done) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            const task = state.tasks.find((t) => t.id === id);
            if (!task) return;
            task.done = Boolean(done);
            task.updated_by_name = getActorStamp();
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_tasks',
                recordId: task.id,
                op: 'update',
                payload: {
                    done: task.done,
                    updated_by: getActorId(),
                    updated_by_name: task.updated_by_name
                }
            });
            await flushNow();
            if (task.done) {
                await logActivity('task', 'Tugas Selesai', getActorName() + ' menyelesaikan: ' + task.title, task.id);
            }
        }

        async function deleteTask(id) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            state.tasks = state.tasks.filter((t) => t.id !== id);
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_tasks',
                recordId: id,
                op: 'delete'
            });
            await flushNow();
        }

        async function saveGuest(input) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            let guest;

            if (isEdit) {
                const idx = state.guests.findIndex((g) => g.id === input.id);
                if (idx < 0) return;
                guest = Object.assign({}, state.guests[idx], {
                    name: input.name,
                    category: input.category,
                    event: input.event,
                    phone: input.phone,
                    status: input.status,
                    sent: Boolean(input.sent),
                    updated_by_name: stamp
                });
                state.guests[idx] = guest;
            } else {
                guest = {
                    id: global.WPUi.uid('gst'),
                    workspace_id: cfg.WORKSPACE_ID,
                    name: input.name,
                    category: input.category,
                    event: input.event,
                    phone: input.phone,
                    status: input.status,
                    sent: Boolean(input.sent),
                    updated_by_name: stamp
                };
                state.guests.unshift(guest);
            }

            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_guests',
                recordId: guest.id,
                op: 'upsert',
                payload: {
                    id: guest.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    name: guest.name,
                    category: guest.category,
                    event: guest.event,
                    phone: guest.phone,
                    status: guest.status,
                    sent: guest.sent,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
            await logActivity(
                'guest',
                isEdit ? 'Data Tamu Diperbarui' : 'Tamu Baru Ditambahkan',
                getActorName() + ': ' + guest.name + ' (' + guest.status + ')',
                guest.id
            );
        }

        async function deleteGuest(id) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer hanya dapat melihat data.');
            state.guests = state.guests.filter((g) => g.id !== id);
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_guests',
                recordId: id,
                op: 'delete'
            });
            await flushNow();
        }

        async function updateMyProfile(displayName, weddingRole) {
            const mem = syncManager.getMembership();
            const client = getClient();
            if (!mem || !client) return;
            const res = await client
                .from('wp_members')
                .update({
                    display_name: String(displayName || '').trim() || mem.display_name,
                    wedding_role: String(weddingRole || '').trim() || mem.wedding_role
                })
                .eq('id', mem.id)
                .select()
                .single();
            if (res.error) throw res.error;
            await pullAll();
        }

        async function updateMemberAccess(memberId, patch) {
            if (!syncManager.canManage()) throw new Error('Hanya Owner atau Admin yang dapat mengatur anggota tim.');
            const client = getClient();
            if (!client) throw new Error('Koneksi Supabase tidak tersedia.');
            const res = await client
                .from('wp_members')
                .update(patch)
                .eq('id', memberId)
                .select()
                .single();
            if (res.error) throw res.error;
            await pullAll();
        }

        async function resetAllValues() {
            if (!syncManager.canWrite()) throw new Error('Role Viewer tidak dapat mereset data.');
            const client = getClient();
            if (client && currentSession) {
                const res = await client.rpc('reset_wp_values', { p_workspace_id: cfg.WORKSPACE_ID });
                if (res.error) throw res.error;
                syncManager.clearAll();
                await pullAll();
                await logActivity('setting', 'Reset Value ke 0', getActorName() + ' mereset semua nilai anggaran, tamu, dan progres tugas', 'reset');
                return;
            }
            state.totalBudget = 0;
            state.eventBudgets = { LAMARAN: 0, AKAD: 0, RESEPSI: 0, HONEYMOON: 0 };
            state.budgetRows = createDefaultBudgetRows();
            state.tasks = state.tasks.map((t) => Object.assign({}, t, { vendor: '', target_date: '', note: '', done: false, updated_by_name: '' }));
            state.guests = [];
            saveLocal();
            onRender();
        }

        async function importBackup(imported) {
            if (!syncManager.canWrite()) throw new Error('Role Viewer tidak dapat mengimpor data.');
            if (!imported || typeof imported !== 'object') throw new Error('Format JSON tidak valid.');

            state.coupleName = imported.coupleName || state.coupleName;
            state.weddingDate = imported.weddingDate || state.weddingDate;
            state.totalBudget = Number(imported.totalBudget) || 0;
            const impEv = imported.eventBudgets || {};
            state.eventBudgets = {
                LAMARAN: Number(impEv.LAMARAN != null ? impEv.LAMARAN : impEv.LAM) || 0,
                AKAD: Number(impEv.AKAD) || 0,
                RESEPSI: Number(impEv.RESEPSI) || 0,
                HONEYMOON: Number(impEv.HONEYMOON) || 0
            };

            if (Array.isArray(imported.budgetRows) && imported.budgetRows.length) {
                state.budgetRows = imported.budgetRows.map((r, idx) => ({
                    id: r.id || global.WPUi.uid('bud'),
                    workspace_id: cfg.WORKSPACE_ID,
                    is_default: Boolean(r.is_default != null ? r.is_default : r.isDefault),
                    sort_order: Number(r.sort_order) || idx + 1,
                    event: normalizeEventName(r.event),
                    category: String(r.category || 'LAINNYA').trim().toUpperCase(),
                    vendor: r.vendor || '',
                    contact: r.contact || '',
                    disiapkan: Number(r.disiapkan) || 0,
                    aktual: Number(r.aktual) || 0,
                    dibayar: Number(r.dibayar) || 0,
                    updated_by_name: r.updated_by_name || r.updated_by || getActorStamp()
                }));
            }

            if (Array.isArray(imported.tasks)) {
                state.tasks = imported.tasks.map((t) => ({
                    id: t.id || global.WPUi.uid('tsk'),
                    workspace_id: cfg.WORKSPACE_ID,
                    title: t.title || 'Tugas',
                    stage: t.stage || 'Umum',
                    vendor: t.vendor || '',
                    target_date: t.target_date || '',
                    note: t.note || '',
                    done: Boolean(t.done),
                    updated_by_name: t.updated_by_name || t.updated_by || getActorStamp()
                }));
            }

            if (Array.isArray(imported.guests)) {
                state.guests = imported.guests.map((g) => ({
                    id: g.id || global.WPUi.uid('gst'),
                    workspace_id: cfg.WORKSPACE_ID,
                    name: g.name || 'Tamu',
                    category: g.category || 'Keluarga Pria',
                    event: g.event || 'RESEPSI',
                    phone: g.phone || '',
                    status: g.status || 'Belum Konfirmasi',
                    sent: Boolean(g.sent),
                    updated_by_name: g.updated_by_name || g.updated_by || getActorStamp()
                }));
            }

            saveLocal();
            onRender();

            const client = getClient();
            if (client && currentSession) {
                await updateWorkspaceSettings({
                    coupleName: state.coupleName,
                    weddingDate: state.weddingDate,
                    totalBudget: state.totalBudget
                });
                for (let i = 0; i < cfg.DEFAULT_EVENTS.length; i++) {
                    const ev = cfg.DEFAULT_EVENTS[i];
                    await updateEventBudget(ev, state.eventBudgets[ev] || 0);
                }
                const stamp = getActorStamp();
                const uidVal = getActorId();
                await client.from('wp_budget').upsert(state.budgetRows.map((r) => ({
                    id: r.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    is_default: Boolean(r.is_default),
                    sort_order: r.sort_order,
                    event: r.event,
                    category: r.category,
                    vendor: r.vendor,
                    contact: r.contact,
                    disiapkan: r.disiapkan,
                    aktual: r.aktual,
                    dibayar: r.dibayar,
                    updated_by: uidVal,
                    updated_by_name: stamp
                })), { onConflict: 'id' });
                if (state.tasks.length) {
                    await client.from('wp_tasks').upsert(state.tasks.map((t) => ({
                        id: t.id,
                        workspace_id: cfg.WORKSPACE_ID,
                        title: t.title,
                        stage: t.stage,
                        vendor: t.vendor,
                        target_date: t.target_date || null,
                        note: t.note,
                        done: t.done,
                        updated_by: uidVal,
                        updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                if (state.guests.length) {
                    await client.from('wp_guests').upsert(state.guests.map((g) => ({
                        id: g.id,
                        workspace_id: cfg.WORKSPACE_ID,
                        name: g.name,
                        category: g.category,
                        event: g.event,
                        phone: g.phone,
                        status: g.status,
                        sent: g.sent,
                        updated_by: uidVal,
                        updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                await pullAll();
            }
        }

        function getUnreadNotifCount() {
            let lastRead = '';
            try {
                lastRead = localStorage.getItem(cfg.STORAGE_KEY_NOTIF_READ) || '';
            } catch (err) {}
            const lastReadMs = lastRead ? new Date(lastRead).getTime() : 0;
            const myId = getActorId();
            return state.notifications.filter((n) => {
                if (myId && n.actor_id === myId) return false;
                const t = new Date(n.created_at).getTime();
                return !isNaN(t) && t > lastReadMs;
            }).length;
        }

        function markAllNotificationsRead() {
            try {
                localStorage.setItem(cfg.STORAGE_KEY_NOTIF_READ, new Date().toISOString());
            } catch (err) {}
            onRender();
        }

        if (typeof global.addEventListener === 'function') {
            global.addEventListener('online', () => {
                isOnline = true;
                pullAll();
            });
            global.addEventListener('offline', () => {
                isOnline = false;
                onSyncChange(syncManager.getStatusSummary());
            });
        }

        return {
            getState: () => state,
            getSession: () => currentSession,
            getSyncManager: () => syncManager,
            isOnline: () => isOnline,
            restoreSession,
            signIn,
            signOut,
            bootstrapWorkspace,
            pullAll,
            flushNow,
            subscribeRealtime,
            unsubscribeRealtime,
            updateWorkspaceSettings,
            updateEventBudget,
            saveBudgetRow,
            deleteBudgetRow,
            saveTask,
            toggleTaskDone,
            deleteTask,
            saveGuest,
            deleteGuest,
            updateMyProfile,
            updateMemberAccess,
            resetAllValues,
            importBackup,
            getUnreadNotifCount,
            markAllNotificationsRead
        };
    }

    global.WPStore = { createStore };
})(typeof window !== 'undefined' ? window : globalThis);
