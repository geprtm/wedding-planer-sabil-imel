(function (global) {
    'use strict';

    const STORAGE_KEY_SYNC_QUEUE = 'wp_sync_queue_v1';

    const SYNC_STATUS = {
        LOCAL_ONLY: 'local_only',
        PENDING: 'pending_sync',
        SYNCED: 'synced',
        FAILED: 'sync_failed'
    };

    function safeJsonParse(raw, fallback) {
        try {
            return raw ? JSON.parse(raw) : fallback;
        } catch (err) {
            return fallback;
        }
    }

    function clone(obj) {
        return obj == null ? obj : JSON.parse(JSON.stringify(obj));
    }

    function createSyncManager(options) {
        const opts = options || {};
        const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        const onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : function () {};
        const onAccessRevoked = typeof opts.onAccessRevoked === 'function' ? opts.onAccessRevoked : function () {};

        let queue = [];
        let isFlushing = false;
        let lastSyncAt = null;
        let lastError = null;

        let workspace = null;
        let membership = null;
        let members = [];

        function loadPersisted() {
            if (!storage) return;
            const parsed = safeJsonParse(storage.getItem(STORAGE_KEY_SYNC_QUEUE), []);
            queue = Array.isArray(parsed) ? parsed : [];
        }

        function savePersisted() {
            if (!storage) return;
            try {
                storage.setItem(STORAGE_KEY_SYNC_QUEUE, JSON.stringify(queue));
            } catch (err) {
                lastError = 'Gagal menyimpan antrean lokal: ' + (err && err.message ? err.message : String(err));
            }
        }

        function emitState() {
            onStateChange(getStatusSummary());
        }

        function setWorkspaceContext(ws, mem, allMembers) {
            workspace = ws || null;
            membership = mem || null;
            members = Array.isArray(allMembers) ? allMembers : [];
            if (membership && membership.status === 'revoked') {
                onAccessRevoked(membership);
            }
            emitState();
        }

        function getRole() {
            if (!membership || membership.status !== 'active') return null;
            return membership.role || null;
        }

        function isOwner() { return getRole() === 'owner'; }
        function canManage() { const r = getRole(); return r === 'owner' || r === 'admin'; }
        function canWrite() { const r = getRole(); return r === 'owner' || r === 'admin' || r === 'member'; }

        function enqueue(entry) {
            if (!entry || !entry.table || !entry.recordId || !entry.op) {
                throw new Error('Enqueue membutuhkan table, recordId, dan op');
            }
            const op = entry.op;
            const nowISO = new Date().toISOString();
            const idx = queue.findIndex((q) => q.table === entry.table && q.recordId === entry.recordId);

            if (idx >= 0) {
                const existing = queue[idx];
                if (existing.op === 'insert' && op === 'delete') {
                    queue.splice(idx, 1);
                    savePersisted();
                    emitState();
                    return null;
                }
                if ((existing.op === 'insert' || existing.op === 'upsert') && op === 'update') {
                    existing.payload = Object.assign({}, existing.payload || {}, clone(entry.payload || {}));
                    existing.status = SYNC_STATUS.PENDING;
                    existing.updatedAt = nowISO;
                    existing.lastError = null;
                    savePersisted();
                    emitState();
                    return existing;
                }
                if (existing.op === 'update' && op === 'update') {
                    existing.payload = Object.assign({}, existing.payload || {}, clone(entry.payload || {}));
                    existing.status = SYNC_STATUS.PENDING;
                    existing.updatedAt = nowISO;
                    existing.lastError = null;
                    savePersisted();
                    emitState();
                    return existing;
                }
                existing.op = op;
                existing.payload = clone(entry.payload || {});
                existing.onConflict = entry.onConflict || existing.onConflict || 'id';
                existing.match = entry.match ? clone(entry.match) : existing.match;
                existing.status = SYNC_STATUS.PENDING;
                existing.updatedAt = nowISO;
                existing.lastError = null;
                savePersisted();
                emitState();
                return existing;
            }

            const item = {
                queueId: 'sq_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                table: entry.table,
                recordId: entry.recordId,
                op: op,
                onConflict: entry.onConflict || 'id',
                match: entry.match ? clone(entry.match) : null,
                payload: clone(entry.payload || {}),
                status: SYNC_STATUS.PENDING,
                retryCount: 0,
                lastError: null,
                createdAt: nowISO,
                updatedAt: nowISO
            };
            queue.push(item);
            savePersisted();
            emitState();
            return item;
        }

        function getPendingIdsForTable(table) {
            const set = new Set();
            queue.forEach((q) => {
                if (q.table === table) set.add(q.recordId);
            });
            return set;
        }

        function safeMergeRemoteList(table, localList, remoteList, idGetter) {
            const getId = idGetter || ((r) => r && r.id);
            const protectedIds = getPendingIdsForTable(table);
            const deletedLocalIds = new Set(
                queue.filter((q) => q.table === table && q.op === 'delete').map((q) => q.recordId)
            );

            const localMap = new Map();
            (localList || []).forEach((item) => {
                const id = getId(item);
                if (id) localMap.set(id, item);
            });

            const merged = [];
            const seen = new Set();

            (remoteList || []).forEach((remoteItem) => {
                const id = getId(remoteItem);
                if (!id || deletedLocalIds.has(id)) return;
                seen.add(id);
                if (protectedIds.has(id) && localMap.has(id)) {
                    merged.push(localMap.get(id));
                } else {
                    merged.push(remoteItem);
                }
            });

            (localList || []).forEach((localItem) => {
                const id = getId(localItem);
                if (!id || seen.has(id) || deletedLocalIds.has(id)) return;
                if (protectedIds.has(id)) {
                    merged.unshift(localItem);
                }
            });

            return merged;
        }

        async function flushQueue(supabaseClient) {
            if (isFlushing) return { skipped: true, flushed: 0, failed: 0 };
            if (!supabaseClient) return { skipped: true, reason: 'no_client', flushed: 0, failed: 0 };
            if (queue.length === 0) {
                lastSyncAt = new Date().toISOString();
                lastError = null;
                emitState();
                return { flushed: 0, failed: 0 };
            }

            isFlushing = true;
            let flushed = 0;
            let failed = 0;
            const remaining = [];

            try {
                for (let i = 0; i < queue.length; i++) {
                    const item = queue[i];
                    try {
                        let res;
                        if (item.op === 'upsert' || item.op === 'insert') {
                            res = await supabaseClient
                                .from(item.table)
                                .upsert(item.payload, { onConflict: item.onConflict || 'id' });
                        } else if (item.op === 'update') {
                            let query = supabaseClient.from(item.table).update(item.payload);
                            if (item.match && typeof item.match === 'object') {
                                Object.keys(item.match).forEach((k) => {
                                    query = query.eq(k, item.match[k]);
                                });
                            } else {
                                query = query.eq('id', item.recordId);
                            }
                            res = await query;
                        } else if (item.op === 'delete') {
                            let query = supabaseClient.from(item.table).delete();
                            if (item.match && typeof item.match === 'object') {
                                Object.keys(item.match).forEach((k) => {
                                    query = query.eq(k, item.match[k]);
                                });
                            } else {
                                query = query.eq('id', item.recordId);
                            }
                            res = await query;
                        }

                        if (res && res.error) {
                            item.status = SYNC_STATUS.FAILED;
                            item.retryCount = (item.retryCount || 0) + 1;
                            item.lastError = res.error.message || 'Gagal sinkronisasi';
                            item.updatedAt = new Date().toISOString();
                            lastError = item.lastError;
                            failed++;
                            remaining.push(item);
                            continue;
                        }
                        flushed++;
                    } catch (networkErr) {
                        item.status = SYNC_STATUS.FAILED;
                        item.retryCount = (item.retryCount || 0) + 1;
                        item.lastError = networkErr && networkErr.message ? networkErr.message : String(networkErr);
                        item.updatedAt = new Date().toISOString();
                        lastError = item.lastError;
                        failed++;
                        remaining.push(item);
                    }
                }

                queue = remaining;
                if (failed === 0) {
                    lastSyncAt = new Date().toISOString();
                    lastError = null;
                }
                savePersisted();
            } finally {
                isFlushing = false;
                emitState();
            }

            return { flushed, failed };
        }

        function getStatusSummary() {
            const pendingCount = queue.filter((q) => q.status === SYNC_STATUS.PENDING).length;
            const failedCount = queue.filter((q) => q.status === SYNC_STATUS.FAILED).length;

            let overall = SYNC_STATUS.SYNCED;
            if (!workspace) overall = SYNC_STATUS.LOCAL_ONLY;
            else if (failedCount > 0) overall = SYNC_STATUS.FAILED;
            else if (pendingCount > 0) overall = SYNC_STATUS.PENDING;

            return {
                overall,
                pendingCount,
                failedCount,
                isFlushing,
                lastSyncAt,
                lastError,
                workspace,
                membership,
                members
            };
        }

        function clearAll() {
            queue = [];
            lastError = null;
            savePersisted();
            emitState();
        }

        loadPersisted();

        return {
            SYNC_STATUS,
            setWorkspaceContext,
            getWorkspace: () => workspace,
            getMembership: () => membership,
            getMembers: () => members.slice(),
            getRole,
            isOwner,
            canManage,
            canWrite,
            enqueue,
            flushQueue,
            safeMergeRemoteList,
            getQueue: () => clone(queue),
            getStatusSummary,
            clearAll
        };
    }

    global.WPSync = {
        SYNC_STATUS,
        STORAGE_KEY_SYNC_QUEUE,
        createSyncManager
    };
})(typeof window !== 'undefined' ? window : globalThis);
