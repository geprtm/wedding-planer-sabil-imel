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
            package_name: '',
            tm_schedule: '',
            vendor_status: 'Belum Cari',
            note: '',
            disiapkan: 0,
            aktual: 0,
            dibayar: 0,
            updated_by_name: ''
        }));
    }

    function normalizeEventName(ev) {
        return ev === 'LAM' ? 'LAMARAN' : (ev || 'RESEPSI');
    }

    function deriveVendorStatus(row) {
        const aktual = Number(row.aktual) || 0;
        const dibayar = Number(row.dibayar) || 0;
        if (aktual > 0 && dibayar >= aktual) return 'Lunas';
        if (dibayar > 0) return 'DP';
        if (aktual > 0) return 'Deal / Kontrak';
        if (row.vendor) return 'Survey';
        return 'Belum Cari';
    }

    function createInitialState() {
        return {
            coupleName: 'Barra dan Imel',
            weddingDate: '2027-09-12',
            cppName: 'Salsabil Barra Ulhaq',
            cppPhone: '0812-3455-5282',
            cpwName: 'Imel Wahdaniah S.M',
            cpwPhone: '0821-4329-7010',
            venueLocation: '',
            woName: '',
            targetGuestsLabel: '350 Undangan (1.200 Pax)',
            totalBudget: 0,
            eventBudgets: { LAMARAN: 0, AKAD: 0, RESEPSI: 0, HONEYMOON: 0 },
            budgetRows: createDefaultBudgetRows(),
            expenses: [],
            tasks: cfg.DEFAULT_TASKS.map((t) => Object.assign({ workspace_id: cfg.WORKSPACE_ID }, t)),
            kuaDocs: [],
            seserahan: [],
            rundown: [],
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
                ? parsed.budgetRows.map((r) => Object.assign({
                    package_name: '',
                    tm_schedule: '',
                    vendor_status: deriveVendorStatus(r),
                    note: ''
                }, r, { event: normalizeEventName(r.event) }))
                : createDefaultBudgetRows();
            const guests = Array.isArray(parsed.guests)
                ? parsed.guests.map((g) => Object.assign({}, g, { event: normalizeEventName(g.event) }))
                : [];
            return Object.assign(createInitialState(), parsed, {
                eventBudgets: migratedEv,
                budgetRows: rows,
                expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
                tasks: Array.isArray(parsed.tasks) ? parsed.tasks : createInitialState().tasks,
                kuaDocs: Array.isArray(parsed.kuaDocs) ? parsed.kuaDocs : [],
                seserahan: Array.isArray(parsed.seserahan) ? parsed.seserahan : [],
                rundown: Array.isArray(parsed.rundown) ? parsed.rundown : [],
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
            if (!client) throw new Error('Koneksi belum siap. Periksa jaringan internet.');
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

        function applyWorkspaceFields(ws) {
            if (!ws) return;
            state.coupleName = ws.couple_name || state.coupleName;
            state.weddingDate = ws.wedding_date || state.weddingDate;
            state.cppName = ws.cpp_name != null ? ws.cpp_name : state.cppName;
            state.cppPhone = ws.cpp_phone != null ? ws.cpp_phone : state.cppPhone;
            state.cpwName = ws.cpw_name != null ? ws.cpw_name : state.cpwName;
            state.cpwPhone = ws.cpw_phone != null ? ws.cpw_phone : state.cpwPhone;
            state.venueLocation = ws.venue_location != null ? ws.venue_location : state.venueLocation;
            state.woName = ws.wo_name != null ? ws.wo_name : state.woName;
            state.targetGuestsLabel = ws.target_guests_label != null ? ws.target_guests_label : state.targetGuestsLabel;
            state.totalBudget = Number(ws.total_budget) || 0;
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
                return { ok: false, error: res.error.message || 'Gagal memuat data' };
            }

            const data = res.data || {};
            if (!data.ok) {
                if (data.revoked) onAccessRevoked(data);
                return data;
            }

            syncManager.setWorkspaceContext(data.workspace, data.membership, data.members || []);
            if (data.workspace) {
                applyWorkspaceFields(data.workspace);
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
                const [wsRes, memRes, evRes, budRes, expRes, tskRes, kuaRes, ssrRes, rndRes, gstRes, notifRes] = await Promise.all([
                    client.from('wp_workspaces').select('*').eq('id', wsId).maybeSingle(),
                    client.from('wp_members').select('*').eq('workspace_id', wsId).order('joined_at', { ascending: true }),
                    client.from('wp_events').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }),
                    client.from('wp_budget').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
                    client.from('wp_expenses').select('*').eq('workspace_id', wsId).order('tx_date', { ascending: false }).order('created_at', { ascending: false }),
                    client.from('wp_tasks').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
                    client.from('wp_kua_docs').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
                    client.from('wp_seserahan').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
                    client.from('wp_rundown').select('*').eq('workspace_id', wsId).order('sort_order', { ascending: true }).order('start_time', { ascending: true }),
                    client.from('wp_guests').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }),
                    client.from('wp_notifications').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }).limit(40)
                ]);

                if (wsRes.data) {
                    const pendingWs = syncManager.getQueue().some((q) => q.table === 'wp_workspaces');
                    if (!pendingWs) applyWorkspaceFields(wsRes.data);
                    const currentMem = (memRes.data || []).find((m) => m.user_id === getActorId()) || syncManager.getMembership();
                    syncManager.setWorkspaceContext(wsRes.data, currentMem, memRes.data || []);
                }

                if (Array.isArray(evRes.data) && evRes.data.length > 0) {
                    const pendingEvents = new Set(syncManager.getQueue().filter((q) => q.table === 'wp_events').map((q) => q.recordId));
                    evRes.data.forEach((row) => {
                        const key = normalizeEventName(row.name);
                        if (!pendingEvents.has(wsId + ':' + key)) {
                            state.eventBudgets[key] = Number(row.budget) || 0;
                        }
                    });
                }

                if (Array.isArray(budRes.data)) {
                    const normalizedRemote = budRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        is_default: Boolean(r.is_default),
                        sort_order: Number(r.sort_order) || 100,
                        event: normalizeEventName(r.event),
                        category: r.category,
                        vendor: r.vendor || '',
                        contact: r.contact || '',
                        package_name: r.package_name || '',
                        tm_schedule: r.tm_schedule || '',
                        vendor_status: r.vendor_status || deriveVendorStatus(r),
                        note: r.note || '',
                        disiapkan: Number(r.disiapkan) || 0,
                        aktual: Number(r.aktual) || 0,
                        dibayar: Number(r.dibayar) || 0,
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.budgetRows = syncManager.safeMergeRemoteList('wp_budget', state.budgetRows, normalizedRemote);
                }

                if (Array.isArray(expRes.data)) {
                    const normalizedExp = expRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        tx_date: r.tx_date || '',
                        event: normalizeEventName(r.event),
                        category: r.category || '',
                        budget_id: r.budget_id || null,
                        item_name: r.item_name || '',
                        vendor_name: r.vendor_name || '',
                        payment_type: r.payment_type || 'DP',
                        amount: Number(r.amount) || 0,
                        payment_method: r.payment_method || 'Transfer Bank',
                        status: r.status || 'Lunas',
                        note: r.note || '',
                        synced_to_budget: Boolean(r.synced_to_budget),
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.expenses = syncManager.safeMergeRemoteList('wp_expenses', state.expenses, normalizedExp);
                }

                if (Array.isArray(tskRes.data)) {
                    const normalizedTasks = tskRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        sort_order: Number(r.sort_order) || 100,
                        title: r.title,
                        stage: r.stage || 'Umum',
                        vendor: r.vendor || '',
                        target_date: r.target_date || '',
                        status: r.status || (r.done ? 'Selesai' : 'Belum Mulai'),
                        note: r.note || '',
                        done: Boolean(r.done),
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.tasks = syncManager.safeMergeRemoteList('wp_tasks', state.tasks, normalizedTasks);
                }

                if (Array.isArray(kuaRes.data)) {
                    const normalizedKua = kuaRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        sort_order: Number(r.sort_order) || 100,
                        doc_name: r.doc_name || '',
                        party: r.party || 'Berdua',
                        institution: r.institution || '',
                        requirement_note: r.requirement_note || '',
                        status: r.status || (r.done ? 'Selesai' : 'Belum Diurus'),
                        done: Boolean(r.done),
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.kuaDocs = syncManager.safeMergeRemoteList('wp_kua_docs', state.kuaDocs, normalizedKua);
                }

                if (Array.isArray(ssrRes.data)) {
                    const normalizedSsr = ssrRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        sort_order: Number(r.sort_order) || 100,
                        category: r.category || '',
                        item_name: r.item_name || '',
                        buyer: r.buyer || 'CPP',
                        est_price: Number(r.est_price) || 0,
                        actual_price: Number(r.actual_price) || 0,
                        status: r.status || 'Belum Beli',
                        note: r.note || '',
                        done: Boolean(r.done),
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.seserahan = syncManager.safeMergeRemoteList('wp_seserahan', state.seserahan, normalizedSsr);
                }

                if (Array.isArray(rndRes.data)) {
                    const normalizedRnd = rndRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        sort_order: Number(r.sort_order) || 100,
                        start_time: r.start_time || '',
                        end_time: r.end_time || '',
                        duration_label: r.duration_label || '',
                        activity: r.activity || '',
                        location: r.location || '',
                        pic: r.pic || '',
                        vendors: r.vendors || '',
                        notes: r.notes || '',
                        updated_by_name: r.updated_by_name || ''
                    }));
                    state.rundown = syncManager.safeMergeRemoteList('wp_rundown', state.rundown, normalizedRnd);
                }

                if (Array.isArray(gstRes.data)) {
                    const normalizedGuests = gstRes.data.map((r) => ({
                        id: r.id,
                        workspace_id: r.workspace_id,
                        name: r.name,
                        category: r.category || 'Keluarga Pria',
                        event: normalizeEventName(r.event),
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
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_expenses', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_tasks', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_kua_docs', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_seserahan', filter: wsFilter }, schedulePull)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'wp_rundown', filter: wsFilter }, schedulePull)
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

        function enqueueBudgetPaymentUpdate(row, stamp) {
            if (!row) return;
            row.vendor_status = deriveVendorStatus(row);
            row.updated_by_name = stamp;
            syncManager.enqueue({
                table: 'wp_budget',
                recordId: row.id,
                op: 'update',
                payload: {
                    dibayar: Math.max(0, Number(row.dibayar) || 0),
                    vendor: row.vendor || '',
                    vendor_status: row.vendor_status,
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
        }

        /* ---------------- Mutations ---------------- */
        async function updateWorkspaceSettings(patch) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            if (patch.coupleName !== undefined) state.coupleName = patch.coupleName;
            if (patch.weddingDate !== undefined) state.weddingDate = patch.weddingDate;
            if (patch.cppName !== undefined) state.cppName = patch.cppName;
            if (patch.cppPhone !== undefined) state.cppPhone = patch.cppPhone;
            if (patch.cpwName !== undefined) state.cpwName = patch.cpwName;
            if (patch.cpwPhone !== undefined) state.cpwPhone = patch.cpwPhone;
            if (patch.venueLocation !== undefined) state.venueLocation = patch.venueLocation;
            if (patch.woName !== undefined) state.woName = patch.woName;
            if (patch.targetGuestsLabel !== undefined) state.targetGuestsLabel = patch.targetGuestsLabel;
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
                    cpp_name: state.cppName,
                    cpp_phone: state.cppPhone,
                    cpw_name: state.cpwName,
                    cpw_phone: state.cpwPhone,
                    venue_location: state.venueLocation,
                    wo_name: state.woName,
                    target_guests_label: state.targetGuestsLabel,
                    total_budget: state.totalBudget,
                    updated_by: getActorId(),
                    updated_by_name: getActorStamp()
                }
            });
            await flushNow();
        }

        async function updateEventBudget(eventName, amount) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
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
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            const upperCategory = String(input.category || '').trim().toUpperCase();
            let row;

            const fields = {
                event: normalizeEventName(input.event),
                category: upperCategory,
                vendor: input.vendor || '',
                contact: input.contact || '',
                package_name: input.package_name || '',
                tm_schedule: input.tm_schedule || '',
                vendor_status: input.vendor_status || 'Belum Cari',
                note: input.note || '',
                disiapkan: Math.max(0, Number(input.disiapkan) || 0),
                aktual: Math.max(0, Number(input.aktual) || 0),
                dibayar: Math.max(0, Number(input.dibayar) || 0),
                updated_by_name: stamp
            };

            if (isEdit) {
                const idx = state.budgetRows.findIndex((r) => r.id === input.id);
                if (idx < 0) return;
                row = Object.assign({}, state.budgetRows[idx], fields);
                state.budgetRows[idx] = row;
            } else {
                row = Object.assign({
                    id: global.WPUi.uid('bud'),
                    workspace_id: cfg.WORKSPACE_ID,
                    is_default: false,
                    sort_order: state.budgetRows.length + 1
                }, fields);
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
                    package_name: row.package_name,
                    tm_schedule: row.tm_schedule,
                    vendor_status: row.vendor_status,
                    note: row.note,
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
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const target = state.budgetRows.find((r) => r.id === id);
            if (!target) return;
            state.budgetRows = state.budgetRows.filter((r) => r.id !== id);
            saveLocal();
            onRender();

            syncManager.enqueue({ table: 'wp_budget', recordId: id, op: 'delete' });
            await flushNow();
            await logActivity(
                'budget',
                'Kategori Budget Dihapus',
                getActorName() + ' menghapus ' + target.category + ' (' + target.event + ')',
                id
            );
        }

        async function saveExpense(input) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            const prevExp = isEdit ? state.expenses.find((x) => x.id === input.id) : null;
            const nextBudgetId = input.budget_id || null;
            const nextLinked = nextBudgetId ? state.budgetRows.find((r) => r.id === nextBudgetId) : null;
            const nextAmount = Math.max(0, Number(input.amount) || 0);
            const shouldSync = Boolean(input.syncBudget && nextLinked && nextAmount > 0);

            // Reverse previous synced amount if editing
            if (isEdit && prevExp && prevExp.synced_to_budget && prevExp.budget_id) {
                const prevRow = state.budgetRows.find((r) => r.id === prevExp.budget_id);
                if (prevRow) {
                    prevRow.dibayar = Math.max(0, (Number(prevRow.dibayar) || 0) - (Number(prevExp.amount) || 0));
                    enqueueBudgetPaymentUpdate(prevRow, stamp);
                }
            }

            const expFields = {
                tx_date: input.tx_date || new Date().toISOString().slice(0, 10),
                event: normalizeEventName(nextLinked ? nextLinked.event : input.event),
                category: nextLinked ? nextLinked.category : String(input.category || 'LAINNYA').trim().toUpperCase(),
                budget_id: nextBudgetId,
                item_name: input.item_name,
                vendor_name: input.vendor_name || (nextLinked ? nextLinked.vendor : ''),
                payment_type: input.payment_type || 'DP',
                amount: nextAmount,
                payment_method: input.payment_method || 'Transfer Bank',
                status: input.status || 'Lunas',
                note: input.note || '',
                synced_to_budget: shouldSync,
                updated_by_name: stamp
            };

            let exp;
            if (isEdit && prevExp) {
                exp = Object.assign({}, prevExp, expFields);
                const idx = state.expenses.findIndex((x) => x.id === input.id);
                if (idx >= 0) state.expenses[idx] = exp;
            } else {
                exp = Object.assign({
                    id: global.WPUi.uid('exp'),
                    workspace_id: cfg.WORKSPACE_ID
                }, expFields);
                state.expenses.unshift(exp);
            }

            // Apply new synced amount to linked budget row
            if (shouldSync && nextLinked) {
                nextLinked.dibayar = Math.max(0, (Number(nextLinked.dibayar) || 0) + nextAmount);
                if (!nextLinked.vendor && exp.vendor_name) nextLinked.vendor = exp.vendor_name;
                enqueueBudgetPaymentUpdate(nextLinked, stamp);
            }

            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_expenses',
                recordId: exp.id,
                op: 'upsert',
                payload: {
                    id: exp.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    tx_date: exp.tx_date,
                    event: exp.event,
                    category: exp.category,
                    budget_id: exp.budget_id,
                    item_name: exp.item_name,
                    vendor_name: exp.vendor_name,
                    payment_type: exp.payment_type,
                    amount: exp.amount,
                    payment_method: exp.payment_method,
                    status: exp.status,
                    note: exp.note,
                    synced_to_budget: exp.synced_to_budget,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
            await logActivity(
                'expense',
                isEdit ? 'Pengeluaran Diperbarui' : 'Pengeluaran Dicatat',
                getActorName() + ': ' + exp.item_name + ' (' + global.WPUi.formatRp(exp.amount, false) + ')',
                exp.id
            );
        }

        async function deleteExpense(id) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const target = state.expenses.find((x) => x.id === id);
            if (target && target.synced_to_budget && target.budget_id) {
                const row = state.budgetRows.find((r) => r.id === target.budget_id);
                if (row) {
                    row.dibayar = Math.max(0, (Number(row.dibayar) || 0) - (Number(target.amount) || 0));
                    enqueueBudgetPaymentUpdate(row, getActorStamp());
                }
            }
            state.expenses = state.expenses.filter((x) => x.id !== id);
            saveLocal();
            onRender();
            syncManager.enqueue({ table: 'wp_expenses', recordId: id, op: 'delete' });
            await flushNow();
        }

        async function saveTask(input) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            const status = input.done ? 'Selesai' : (input.status || 'Belum Mulai');
            const done = status === 'Selesai';
            let task;

            if (isEdit) {
                const idx = state.tasks.findIndex((t) => t.id === input.id);
                if (idx < 0) return;
                task = Object.assign({}, state.tasks[idx], {
                    title: input.title,
                    stage: input.stage,
                    vendor: input.vendor || '',
                    target_date: input.target_date || '',
                    status: status,
                    note: input.note || '',
                    done: done,
                    updated_by_name: stamp
                });
                state.tasks[idx] = task;
            } else {
                task = {
                    id: global.WPUi.uid('tsk'),
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: state.tasks.length + 1,
                    title: input.title,
                    stage: input.stage,
                    vendor: input.vendor || '',
                    target_date: input.target_date || '',
                    status: status,
                    note: input.note || '',
                    done: done,
                    updated_by_name: stamp
                };
                state.tasks.push(task);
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
                    sort_order: Number(task.sort_order) || 100,
                    title: task.title,
                    stage: task.stage,
                    vendor: task.vendor,
                    target_date: task.target_date || null,
                    status: task.status,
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
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const task = state.tasks.find((t) => t.id === id);
            if (!task) return;
            task.done = Boolean(done);
            task.status = task.done ? 'Selesai' : 'Belum Mulai';
            task.updated_by_name = getActorStamp();
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_tasks',
                recordId: task.id,
                op: 'update',
                payload: {
                    done: task.done,
                    status: task.status,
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
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            state.tasks = state.tasks.filter((t) => t.id !== id);
            saveLocal();
            onRender();
            syncManager.enqueue({ table: 'wp_tasks', recordId: id, op: 'delete' });
            await flushNow();
        }

        async function saveKuaDoc(input) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            const status = input.done ? 'Selesai' : (input.status || 'Belum Diurus');
            const done = status === 'Selesai';
            let doc;

            if (isEdit) {
                const idx = state.kuaDocs.findIndex((d) => d.id === input.id);
                if (idx < 0) return;
                doc = Object.assign({}, state.kuaDocs[idx], {
                    doc_name: input.doc_name,
                    party: input.party || 'Berdua',
                    institution: input.institution || '',
                    requirement_note: input.requirement_note || '',
                    status: status,
                    done: done,
                    updated_by_name: stamp
                });
                state.kuaDocs[idx] = doc;
            } else {
                doc = {
                    id: global.WPUi.uid('kua'),
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: state.kuaDocs.length + 1,
                    doc_name: input.doc_name,
                    party: input.party || 'Berdua',
                    institution: input.institution || '',
                    requirement_note: input.requirement_note || '',
                    status: status,
                    done: done,
                    updated_by_name: stamp
                };
                state.kuaDocs.push(doc);
            }

            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_kua_docs',
                recordId: doc.id,
                op: 'upsert',
                payload: {
                    id: doc.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: doc.sort_order,
                    doc_name: doc.doc_name,
                    party: doc.party,
                    institution: doc.institution,
                    requirement_note: doc.requirement_note,
                    status: doc.status,
                    done: doc.done,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
        }

        async function toggleKuaDoc(id, done) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const doc = state.kuaDocs.find((d) => d.id === id);
            if (!doc) return;
            doc.done = Boolean(done);
            doc.status = doc.done ? 'Selesai' : 'Belum Diurus';
            doc.updated_by_name = getActorStamp();
            saveLocal();
            onRender();
            syncManager.enqueue({
                table: 'wp_kua_docs',
                recordId: doc.id,
                op: 'update',
                payload: { done: doc.done, status: doc.status, updated_by: getActorId(), updated_by_name: doc.updated_by_name }
            });
            await flushNow();
            if (doc.done) await logActivity('kua', 'Syarat KUA Selesai', getActorName() + ': ' + doc.doc_name, doc.id);
        }

        async function deleteKuaDoc(id) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            state.kuaDocs = state.kuaDocs.filter((d) => d.id !== id);
            saveLocal();
            onRender();
            syncManager.enqueue({ table: 'wp_kua_docs', recordId: id, op: 'delete' });
            await flushNow();
        }

        async function saveSeserahan(input) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            const upperCat = String(input.category || '').trim().toUpperCase();
            const done = Boolean(input.done) || input.status === 'Siap';
            const status = done ? (input.status === 'Packing' ? 'Packing' : 'Siap') : (input.status || 'Belum Beli');
            let item;

            if (isEdit) {
                const idx = state.seserahan.findIndex((s) => s.id === input.id);
                if (idx < 0) return;
                item = Object.assign({}, state.seserahan[idx], {
                    category: upperCat,
                    item_name: input.item_name || '',
                    buyer: input.buyer || 'CPP',
                    est_price: Math.max(0, Number(input.est_price) || 0),
                    actual_price: Math.max(0, Number(input.actual_price) || 0),
                    status: status,
                    note: input.note || '',
                    done: done,
                    updated_by_name: stamp
                });
                state.seserahan[idx] = item;
            } else {
                item = {
                    id: global.WPUi.uid('ssr'),
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: state.seserahan.length + 1,
                    category: upperCat,
                    item_name: input.item_name || '',
                    buyer: input.buyer || 'CPP',
                    est_price: Math.max(0, Number(input.est_price) || 0),
                    actual_price: Math.max(0, Number(input.actual_price) || 0),
                    status: status,
                    note: input.note || '',
                    done: done,
                    updated_by_name: stamp
                };
                state.seserahan.push(item);
            }

            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_seserahan',
                recordId: item.id,
                op: 'upsert',
                payload: {
                    id: item.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: item.sort_order,
                    category: item.category,
                    item_name: item.item_name,
                    buyer: item.buyer,
                    est_price: item.est_price,
                    actual_price: item.actual_price,
                    status: item.status,
                    note: item.note,
                    done: item.done,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
        }

        async function toggleSeserahan(id, done) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const item = state.seserahan.find((s) => s.id === id);
            if (!item) return;
            item.done = Boolean(done);
            item.status = item.done ? 'Siap' : 'Belum Beli';
            item.updated_by_name = getActorStamp();
            saveLocal();
            onRender();
            syncManager.enqueue({
                table: 'wp_seserahan',
                recordId: item.id,
                op: 'update',
                payload: { done: item.done, status: item.status, updated_by: getActorId(), updated_by_name: item.updated_by_name }
            });
            await flushNow();
            if (item.done) await logActivity('seserahan', 'Seserahan Siap', getActorName() + ': ' + (item.item_name || item.category), item.id);
        }

        async function deleteSeserahan(id) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            state.seserahan = state.seserahan.filter((s) => s.id !== id);
            saveLocal();
            onRender();
            syncManager.enqueue({ table: 'wp_seserahan', recordId: id, op: 'delete' });
            await flushNow();
        }

        async function saveRundown(input) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            let item;

            if (isEdit) {
                const idx = state.rundown.findIndex((r) => r.id === input.id);
                if (idx < 0) return;
                item = Object.assign({}, state.rundown[idx], {
                    start_time: input.start_time,
                    end_time: input.end_time,
                    duration_label: input.duration_label || '',
                    activity: input.activity,
                    location: input.location || '',
                    pic: input.pic || '',
                    vendors: input.vendors || '',
                    notes: input.notes || '',
                    updated_by_name: stamp
                });
                state.rundown[idx] = item;
            } else {
                item = {
                    id: global.WPUi.uid('rnd'),
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: state.rundown.length + 1,
                    start_time: input.start_time,
                    end_time: input.end_time,
                    duration_label: input.duration_label || '',
                    activity: input.activity,
                    location: input.location || '',
                    pic: input.pic || '',
                    vendors: input.vendors || '',
                    notes: input.notes || '',
                    updated_by_name: stamp
                };
                state.rundown.push(item);
            }

            state.rundown.sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
            saveLocal();
            onRender();

            syncManager.enqueue({
                table: 'wp_rundown',
                recordId: item.id,
                op: 'upsert',
                payload: {
                    id: item.id,
                    workspace_id: cfg.WORKSPACE_ID,
                    sort_order: item.sort_order,
                    start_time: item.start_time,
                    end_time: item.end_time,
                    duration_label: item.duration_label,
                    activity: item.activity,
                    location: item.location,
                    pic: item.pic,
                    vendors: item.vendors,
                    notes: item.notes,
                    created_by: isEdit ? undefined : getActorId(),
                    updated_by: getActorId(),
                    updated_by_name: stamp
                }
            });
            await flushNow();
        }

        async function deleteRundown(id) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            state.rundown = state.rundown.filter((r) => r.id !== id);
            saveLocal();
            onRender();
            syncManager.enqueue({ table: 'wp_rundown', recordId: id, op: 'delete' });
            await flushNow();
        }

        async function saveGuest(input) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const isEdit = Boolean(input.id);
            const stamp = getActorStamp();
            let guest;

            if (isEdit) {
                const idx = state.guests.findIndex((g) => g.id === input.id);
                if (idx < 0) return;
                guest = Object.assign({}, state.guests[idx], {
                    name: input.name,
                    category: input.category,
                    event: normalizeEventName(input.event),
                    phone: input.phone || '',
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
                    event: normalizeEventName(input.event),
                    phone: input.phone || '',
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
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            state.guests = state.guests.filter((g) => g.id !== id);
            saveLocal();
            onRender();
            syncManager.enqueue({ table: 'wp_guests', recordId: id, op: 'delete' });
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

        async function resetAllValues() {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            const client = getClient();
            if (client && currentSession) {
                const res = await client.rpc('reset_wp_values', { p_workspace_id: cfg.WORKSPACE_ID });
                if (res.error) throw res.error;
                syncManager.clearAll();
                await pullAll();
                await logActivity('setting', 'Reset Value ke 0', getActorName() + ' mereset nilai anggaran, pengeluaran, tamu, dan progres', 'reset');
                return;
            }
            state.totalBudget = 0;
            state.eventBudgets = { LAMARAN: 0, AKAD: 0, RESEPSI: 0, HONEYMOON: 0 };
            state.budgetRows = createDefaultBudgetRows();
            state.expenses = [];
            state.tasks = state.tasks.map((t) => Object.assign({}, t, { vendor: '', target_date: '', note: '', status: 'Belum Mulai', done: false, updated_by_name: '' }));
            state.kuaDocs = state.kuaDocs.map((d) => Object.assign({}, d, { status: 'Belum Diurus', done: false, updated_by_name: '' }));
            state.seserahan = state.seserahan.map((s) => Object.assign({}, s, { est_price: 0, actual_price: 0, status: 'Belum Beli', note: '', done: false, updated_by_name: '' }));
            state.guests = [];
            saveLocal();
            onRender();
        }

        async function importBackup(imported) {
            if (!syncManager.canWrite()) throw new Error('Akses hanya untuk melihat data.');
            if (!imported || typeof imported !== 'object') throw new Error('Format JSON tidak valid.');

            state.coupleName = imported.coupleName || state.coupleName;
            state.weddingDate = imported.weddingDate || state.weddingDate;
            state.cppName = imported.cppName != null ? imported.cppName : state.cppName;
            state.cppPhone = imported.cppPhone != null ? imported.cppPhone : state.cppPhone;
            state.cpwName = imported.cpwName != null ? imported.cpwName : state.cpwName;
            state.cpwPhone = imported.cpwPhone != null ? imported.cpwPhone : state.cpwPhone;
            state.venueLocation = imported.venueLocation != null ? imported.venueLocation : state.venueLocation;
            state.woName = imported.woName != null ? imported.woName : state.woName;
            state.targetGuestsLabel = imported.targetGuestsLabel != null ? imported.targetGuestsLabel : state.targetGuestsLabel;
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
                    package_name: r.package_name || '',
                    tm_schedule: r.tm_schedule || '',
                    vendor_status: r.vendor_status || deriveVendorStatus(r),
                    note: r.note || '',
                    disiapkan: Number(r.disiapkan) || 0,
                    aktual: Number(r.aktual) || 0,
                    dibayar: Number(r.dibayar) || 0,
                    updated_by_name: r.updated_by_name || r.updated_by || getActorStamp()
                }));
            }

            if (Array.isArray(imported.expenses)) state.expenses = imported.expenses;
            if (Array.isArray(imported.tasks)) state.tasks = imported.tasks;
            if (Array.isArray(imported.kuaDocs)) state.kuaDocs = imported.kuaDocs;
            if (Array.isArray(imported.seserahan)) state.seserahan = imported.seserahan;
            if (Array.isArray(imported.rundown)) state.rundown = imported.rundown;
            if (Array.isArray(imported.guests)) state.guests = imported.guests;

            saveLocal();
            onRender();

            const client = getClient();
            if (client && currentSession) {
                await updateWorkspaceSettings({
                    coupleName: state.coupleName,
                    weddingDate: state.weddingDate,
                    cppName: state.cppName,
                    cppPhone: state.cppPhone,
                    cpwName: state.cpwName,
                    cpwPhone: state.cpwPhone,
                    venueLocation: state.venueLocation,
                    woName: state.woName,
                    targetGuestsLabel: state.targetGuestsLabel,
                    totalBudget: state.totalBudget
                });
                for (let i = 0; i < cfg.DEFAULT_EVENTS.length; i++) {
                    const ev = cfg.DEFAULT_EVENTS[i];
                    await updateEventBudget(ev, state.eventBudgets[ev] || 0);
                }
                const stamp = getActorStamp();
                const uidVal = getActorId();
                await client.from('wp_budget').upsert(state.budgetRows.map((r) => ({
                    id: r.id, workspace_id: cfg.WORKSPACE_ID, is_default: Boolean(r.is_default),
                    sort_order: r.sort_order, event: r.event, category: r.category,
                    vendor: r.vendor, contact: r.contact, package_name: r.package_name || '',
                    tm_schedule: r.tm_schedule || '', vendor_status: r.vendor_status || 'Belum Cari',
                    note: r.note || '', disiapkan: r.disiapkan, aktual: r.aktual, dibayar: r.dibayar,
                    updated_by: uidVal, updated_by_name: stamp
                })), { onConflict: 'id' });
                if (state.expenses.length) {
                    await client.from('wp_expenses').upsert(state.expenses.map((x) => ({
                        id: x.id, workspace_id: cfg.WORKSPACE_ID, tx_date: x.tx_date || new Date().toISOString().slice(0, 10),
                        event: normalizeEventName(x.event), category: x.category || 'LAINNYA',
                        budget_id: x.budget_id || null, item_name: x.item_name || 'Pengeluaran',
                        vendor_name: x.vendor_name || '', payment_type: x.payment_type || 'DP',
                        amount: Number(x.amount) || 0, payment_method: x.payment_method || 'Transfer Bank',
                        status: x.status || 'Lunas', note: x.note || '',
                        synced_to_budget: Boolean(x.synced_to_budget),
                        updated_by: uidVal, updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                if (state.tasks.length) {
                    await client.from('wp_tasks').upsert(state.tasks.map((t, idx) => ({
                        id: t.id, workspace_id: cfg.WORKSPACE_ID, sort_order: Number(t.sort_order) || idx + 1,
                        title: t.title, stage: t.stage || 'Umum', vendor: t.vendor || '',
                        target_date: t.target_date || null, status: t.status || (t.done ? 'Selesai' : 'Belum Mulai'),
                        note: t.note || '', done: Boolean(t.done), updated_by: uidVal, updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                if (state.kuaDocs.length) {
                    await client.from('wp_kua_docs').upsert(state.kuaDocs.map((d, idx) => ({
                        id: d.id, workspace_id: cfg.WORKSPACE_ID, sort_order: Number(d.sort_order) || idx + 1,
                        doc_name: d.doc_name, party: d.party || 'Berdua', institution: d.institution || '',
                        requirement_note: d.requirement_note || '', status: d.status || (d.done ? 'Selesai' : 'Belum Diurus'),
                        done: Boolean(d.done), updated_by: uidVal, updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                if (state.seserahan.length) {
                    await client.from('wp_seserahan').upsert(state.seserahan.map((s, idx) => ({
                        id: s.id, workspace_id: cfg.WORKSPACE_ID, sort_order: Number(s.sort_order) || idx + 1,
                        category: String(s.category || 'LAINNYA').toUpperCase(), item_name: s.item_name || '',
                        buyer: s.buyer || 'CPP', est_price: Number(s.est_price) || 0,
                        actual_price: Number(s.actual_price) || 0, status: s.status || 'Belum Beli',
                        note: s.note || '', done: Boolean(s.done), updated_by: uidVal, updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                if (state.rundown.length) {
                    await client.from('wp_rundown').upsert(state.rundown.map((r, idx) => ({
                        id: r.id, workspace_id: cfg.WORKSPACE_ID, sort_order: Number(r.sort_order) || idx + 1,
                        start_time: r.start_time, end_time: r.end_time, duration_label: r.duration_label || '',
                        activity: r.activity, location: r.location || '', pic: r.pic || '',
                        vendors: r.vendors || '', notes: r.notes || '', updated_by: uidVal, updated_by_name: stamp
                    })), { onConflict: 'id' });
                }
                if (state.guests.length) {
                    await client.from('wp_guests').upsert(state.guests.map((g) => ({
                        id: g.id, workspace_id: cfg.WORKSPACE_ID, name: g.name,
                        category: g.category || 'Keluarga Pria', event: normalizeEventName(g.event),
                        phone: g.phone || '', status: g.status || 'Belum Konfirmasi',
                        sent: Boolean(g.sent), updated_by: uidVal, updated_by_name: stamp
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
            saveExpense,
            deleteExpense,
            saveTask,
            toggleTaskDone,
            deleteTask,
            saveKuaDoc,
            toggleKuaDoc,
            deleteKuaDoc,
            saveSeserahan,
            toggleSeserahan,
            deleteSeserahan,
            saveRundown,
            deleteRundown,
            saveGuest,
            deleteGuest,
            updateMyProfile,
            resetAllValues,
            importBackup,
            getUnreadNotifCount,
            markAllNotificationsRead
        };
    }

    global.WPStore = { createStore };
})(typeof window !== 'undefined' ? window : globalThis);
