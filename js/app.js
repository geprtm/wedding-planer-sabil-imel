(function (global) {
    'use strict';

    const cfg = global.WPConfig;
    const ui = global.WPUi;

    const filters = {
        budget: 'ALL',
        task: 'ALL',
        guest: 'ALL',
        guestSearch: '',
        donutMode: 'status'
    };

    let settingsDebounce = null;
    let eventBudgetTimers = {};

    const store = global.WPStore.createStore({
        onRender: () => renderer.renderAll(),
        onSyncChange: () => renderer.renderAll(),
        onLiveNotification: (row) => {
            ui.showLiveNotif(row.title || 'Pembaruan Tim', row.message || '', () => {
                ui.openModal('notif-modal');
                store.markAllNotificationsRead();
            });
        },
        onAccessRevoked: (info) => {
            showAuthScreen(info && info.error ? info.error : 'Akses akun Anda telah dinonaktifkan oleh Owner.');
        }
    });

    const renderer = global.WPRender.createRenderer(store, filters);

    /* ---------------- Auth Screen (Email & Password Only) ---------------- */
    function showAuthFeedback(msg, isSuccess) {
        const box = document.getElementById('auth-error-msg');
        if (!box) return;
        box.textContent = msg;
        box.classList.remove('hidden');
        if (isSuccess) {
            box.style.background = 'var(--fp-green-soft)';
            box.style.borderColor = 'var(--fp-green-border)';
            box.style.color = 'var(--fp-green-text)';
        } else {
            box.style.background = 'var(--fp-red-soft)';
            box.style.borderColor = 'var(--fp-red-border)';
            box.style.color = 'var(--fp-red-text)';
        }
    }

    function clearAuthFeedback() {
        const box = document.getElementById('auth-error-msg');
        if (box) {
            box.textContent = '';
            box.classList.add('hidden');
        }
    }

    function showAuthScreen(errorMsg) {
        const overlay = document.getElementById('auth-overlay');
        if (!overlay) return;
        overlay.classList.remove('hidden', 'auth-closing');
        if (errorMsg) showAuthFeedback(errorMsg, false);
        else clearAuthFeedback();
    }

    function hideAuthScreen() {
        const overlay = document.getElementById('auth-overlay');
        if (!overlay) return;
        overlay.classList.add('auth-closing');
        setTimeout(() => {
            overlay.classList.add('hidden');
            overlay.classList.remove('auth-closing');
        }, 320);
    }

    async function completeAuthenticatedBoot(profileOverride) {
        const boot = await store.bootstrapWorkspace(profileOverride);
        if (!boot || !boot.ok) {
            await store.signOut();
            showAuthScreen((boot && boot.error) || 'Gagal membuka workspace Wedding Planner.');
            return false;
        }
        hideAuthScreen();
        renderer.renderAll();
        await store.pullAll();
        store.subscribeRealtime();
        return true;
    }

    /* ---------------- Budget Sheet ---------------- */
    function updateSheetLiveTanggungan() {
        const aktual = ui.parseRupiah(document.getElementById('edit-budget-aktual').value);
        const dibayar = ui.parseRupiah(document.getElementById('edit-budget-dibayar').value);
        document.getElementById('sheet-live-tanggungan').textContent = ui.formatRp(Math.max(0, aktual - dibayar), false);
    }

    function openBudgetSheet(rowId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const row = rowId ? state.budgetRows.find((r) => r.id === rowId) : null;

        document.getElementById('budget-sheet-title').textContent = row ? 'Edit Item Budget' : 'Tambah Kategori Budget';
        document.getElementById('edit-budget-id').value = row ? row.id : '';
        document.getElementById('edit-budget-event').value = row ? row.event : (filters.budget === 'ALL' ? 'RESEPSI' : filters.budget);
        document.getElementById('edit-budget-category').value = row ? row.category : '';
        document.getElementById('edit-budget-vendor').value = row ? row.vendor : '';
        document.getElementById('edit-budget-contact').value = row ? row.contact : '';

        const dVal = row ? row.disiapkan : 0;
        const aVal = row ? row.aktual : 0;
        const bVal = row ? row.dibayar : 0;
        document.getElementById('edit-budget-disiapkan').value = ui.formatDot(dVal);
        document.getElementById('edit-budget-aktual').value = ui.formatDot(aVal);
        document.getElementById('edit-budget-dibayar').value = ui.formatDot(bVal);
        document.getElementById('hint-disiapkan').textContent = ui.humanRupiah(dVal);
        document.getElementById('hint-aktual').textContent = ui.humanRupiah(aVal);
        document.getElementById('hint-dibayar').textContent = ui.humanRupiah(bVal);
        updateSheetLiveTanggungan();

        document.querySelectorAll('#budget-sheet-form input, #budget-sheet-form select').forEach((el) => {
            if (el.type !== 'hidden') el.disabled = !canWrite;
        });
        document.getElementById('save-budget-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-budget-sheet-btn').classList.toggle('hidden', !canWrite || !row || Boolean(row.is_default));

        ui.openModal('budget-sheet');
    }

    /* ---------------- Task Sheet ---------------- */
    function openTaskSheet(taskId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const task = taskId ? state.tasks.find((t) => t.id === taskId) : null;

        document.getElementById('task-sheet-title').textContent = task ? 'Edit Tugas' : 'Tambah Tugas';
        document.getElementById('edit-task-id').value = task ? task.id : '';
        document.getElementById('edit-task-title').value = task ? task.title : '';
        document.getElementById('edit-task-stage').value = task ? (task.stage || 'Umum') : 'Resepsi';
        document.getElementById('edit-task-date').value = task ? String(task.target_date || '').slice(0, 10) : '';
        document.getElementById('edit-task-vendor').value = task ? (task.vendor || '') : '';
        document.getElementById('edit-task-note').value = task ? (task.note || '') : '';
        document.getElementById('edit-task-done').checked = task ? Boolean(task.done) : false;

        document.querySelectorAll('#task-sheet-form input, #task-sheet-form select, #task-sheet-form textarea').forEach((el) => {
            if (el.type !== 'hidden') el.disabled = !canWrite;
        });
        document.getElementById('save-task-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-task-sheet-btn').classList.toggle('hidden', !canWrite || !task);

        ui.openModal('task-sheet');
    }

    /* ---------------- Guest Sheet ---------------- */
    function openGuestSheet(guestId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const guest = guestId ? state.guests.find((g) => g.id === guestId) : null;

        document.getElementById('guest-sheet-title').textContent = guest ? 'Edit Tamu' : 'Tambah Tamu';
        document.getElementById('edit-guest-id').value = guest ? guest.id : '';
        document.getElementById('edit-guest-name').value = guest ? guest.name : '';
        document.getElementById('edit-guest-category').value = guest ? guest.category : 'Keluarga Pria';
        document.getElementById('edit-guest-event').value = guest ? guest.event : 'RESEPSI';
        document.getElementById('edit-guest-phone').value = guest ? (guest.phone || '') : '';
        document.getElementById('edit-guest-status').value = guest ? guest.status : 'Belum Konfirmasi';
        document.getElementById('edit-guest-sent').checked = guest ? Boolean(guest.sent) : false;

        document.querySelectorAll('#guest-sheet-form input, #guest-sheet-form select').forEach((el) => {
            if (el.type !== 'hidden') el.disabled = !canWrite;
        });
        document.getElementById('save-guest-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-guest-sheet-btn').classList.toggle('hidden', !canWrite || !guest);

        ui.openModal('guest-sheet');
    }

    /* ---------------- Event Bindings ---------------- */
    function bindEvents() {
        // Login Form (Email & Password Only)
        document.getElementById('auth-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            clearAuthFeedback();
            const submitBtn = document.getElementById('btn-auth-submit');
            const email = document.getElementById('auth-email').value.trim();
            const password = document.getElementById('auth-password').value;

            if (!email || password.length < 6) {
                showAuthFeedback('Masukkan email valid dan password minimal 6 karakter.', false);
                return;
            }

            submitBtn.disabled = true;
            const prevLabel = submitBtn.textContent;
            submitBtn.textContent = 'Memeriksa...';

            try {
                await store.signIn(email, password);
                const ok = await completeAuthenticatedBoot();
                if (ok) ui.showToast('Berhasil masuk ke Wedding Planner');
            } catch (err) {
                const rawMsg = (err && err.message) ? err.message : 'Gagal autentikasi.';
                let friendly = rawMsg;
                if (/invalid login credentials/i.test(rawMsg)) friendly = 'Email atau password salah.';
                else if (/email not confirmed/i.test(rawMsg)) friendly = 'Email belum dikonfirmasi. Hubungi admin.';
                showAuthFeedback(friendly, false);
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = prevLabel;
            }
        });

        // Home Donut Chart Mode Toggle (Status Dana / Per Event)
        document.getElementById('home-donut-mode').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-donut-mode]');
            if (!btn) return;
            filters.donutMode = btn.dataset.donutMode;
            document.querySelectorAll('#home-donut-mode [data-donut-mode]').forEach((b) => {
                const active = b === btn;
                b.classList.toggle('active', active);
                b.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            renderer.renderAll();
        });

        // Navigation: Bottom Bar, Drawer, Quick Links
        document.querySelectorAll('.ios-tab-item').forEach((btn) => {
            btn.addEventListener('click', () => ui.switchTab(btn.dataset.screen));
        });
        document.querySelectorAll('.drawer-nav-item').forEach((btn) => {
            btn.addEventListener('click', () => {
                ui.switchTab(btn.dataset.drawerScreen);
                ui.closeDrawer();
            });
        });
        document.querySelectorAll('[data-goto]').forEach((btn) => {
            btn.addEventListener('click', () => ui.switchTab(btn.dataset.goto));
        });

        // Drawer Open / Close
        document.getElementById('btn-open-drawer').addEventListener('click', ui.openDrawer);
        document.getElementById('btn-close-drawer').addEventListener('click', ui.closeDrawer);
        document.getElementById('nav-drawer-overlay').addEventListener('click', (e) => {
            if (e.target.id === 'nav-drawer-overlay') ui.closeDrawer();
        });

        // Theme Toggles (Drawer & Setting)
        document.querySelectorAll('[data-theme-mode]').forEach((btn) => {
            btn.addEventListener('click', () => ui.applyTheme(btn.dataset.themeMode));
        });

        // Privacy Toggle
        document.getElementById('btn-toggle-privacy').addEventListener('click', () => {
            ui.togglePrivacy();
            renderer.renderAll();
        });

        // Manual Sync / Retry
        const runManualSync = async () => {
            ui.showToast('Menyinkronkan data...');
            const res = await store.pullAll();
            if (res && res.ok) ui.showToast('Data tersinkronisasi');
            else ui.showToast('Gagal sinkron. Cek koneksi internet.', true);
        };
        document.getElementById('btn-sync-retry').addEventListener('click', runManualSync);
        document.getElementById('btn-drawer-sync').addEventListener('click', () => {
            ui.closeDrawer();
            runManualSync();
        });
        document.getElementById('btn-home-sync').addEventListener('click', runManualSync);

        // Notifications Modal
        document.getElementById('btn-open-notif').addEventListener('click', () => {
            ui.openModal('notif-modal');
            store.markAllNotificationsRead();
        });
        document.getElementById('btn-close-notif').addEventListener('click', () => ui.closeModal('notif-modal'));
        document.getElementById('btn-mark-all-read').addEventListener('click', () => {
            store.markAllNotificationsRead();
            ui.showToast('Semua notifikasi ditandai dibaca');
        });
        document.getElementById('notif-modal').addEventListener('click', (e) => {
            if (e.target.id === 'notif-modal') ui.closeModal('notif-modal');
        });

        // Logout Buttons
        const doLogout = async () => {
            ui.closeDrawer();
            await store.signOut();
            document.getElementById('auth-password').value = '';
            showAuthScreen();
            ui.showToast('Anda telah keluar');
        };
        document.getElementById('btn-drawer-logout').addEventListener('click', doLogout);
        document.getElementById('setting-logout-btn').addEventListener('click', doLogout);

        // Budget Inline Total & Event Budgets
        document.getElementById('total-budget-input').addEventListener('input', (e) => {
            const val = ui.parseRupiah(e.target.value);
            e.target.value = ui.formatDot(val);
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(() => {
                store.updateWorkspaceSettings({ totalBudget: val }).catch((err) => ui.showToast(err.message, true));
            }, 350);
        });

        document.getElementById('event-budgets-list').addEventListener('input', (e) => {
            const ev = e.target.dataset.evBudget;
            if (!ev) return;
            const val = ui.parseRupiah(e.target.value);
            e.target.value = ui.formatDot(val);
            clearTimeout(eventBudgetTimers[ev]);
            eventBudgetTimers[ev] = setTimeout(() => {
                store.updateEventBudget(ev, val).catch((err) => ui.showToast(err.message, true));
            }, 350);
        });

        // Budget Filter Pills & Cards
        document.getElementById('budget-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-filter]');
            if (!btn) return;
            filters.budget = btn.dataset.filter;
            document.querySelectorAll('#budget-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });

        document.getElementById('add-budget-btn').addEventListener('click', () => openBudgetSheet(null));
        document.getElementById('budget-cards-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-budget]');
            if (btn) openBudgetSheet(btn.dataset.openBudget);
        });

        // Budget Sheet Rupiah Format & Quick Chips
        document.querySelectorAll('[data-rupiah]').forEach((input) => {
            input.addEventListener('input', () => {
                const val = ui.parseRupiah(input.value);
                input.value = ui.formatDot(val);
                const hint = document.getElementById(input.dataset.rupiah);
                if (hint) hint.textContent = ui.humanRupiah(val);
                updateSheetLiveTanggungan();
            });
        });

        document.querySelectorAll('[data-quick-target]').forEach((group) => {
            group.addEventListener('click', (e) => {
                const btn = e.target.closest('button');
                if (!btn) return;
                const target = document.getElementById(group.dataset.quickTarget);
                if (!target || target.disabled) return;
                let current = ui.parseRupiah(target.value);
                if (btn.dataset.add) current += parseInt(btn.dataset.add, 10);
                else if (btn.dataset.set !== undefined) current = parseInt(btn.dataset.set, 10);
                target.value = ui.formatDot(current);
                const hint = document.getElementById(target.dataset.rupiah);
                if (hint) hint.textContent = ui.humanRupiah(current);
                updateSheetLiveTanggungan();
            });
        });

        document.getElementById('close-budget-sheet-btn').addEventListener('click', () => ui.closeModal('budget-sheet'));
        document.getElementById('budget-sheet').addEventListener('click', (e) => {
            if (e.target.id === 'budget-sheet') ui.closeModal('budget-sheet');
        });
        document.getElementById('save-budget-sheet-btn').addEventListener('click', async () => {
            const category = document.getElementById('edit-budget-category').value.trim();
            if (!category) return ui.showToast('Nama kategori wajib diisi', true);
            try {
                await store.saveBudgetRow({
                    id: document.getElementById('edit-budget-id').value,
                    event: document.getElementById('edit-budget-event').value,
                    category,
                    vendor: document.getElementById('edit-budget-vendor').value.trim(),
                    contact: document.getElementById('edit-budget-contact').value.trim(),
                    disiapkan: ui.parseRupiah(document.getElementById('edit-budget-disiapkan').value),
                    aktual: ui.parseRupiah(document.getElementById('edit-budget-aktual').value),
                    dibayar: ui.parseRupiah(document.getElementById('edit-budget-dibayar').value)
                });
                ui.closeModal('budget-sheet');
                ui.showToast('Item budget disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan budget', true);
            }
        });
        document.getElementById('delete-budget-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-budget-id').value;
            if (!id) return;
            try {
                await store.deleteBudgetRow(id);
                ui.closeModal('budget-sheet');
                ui.showToast('Item budget dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus item', true);
            }
        });

        // Tasks Events
        document.getElementById('task-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-tfilter]');
            if (!btn) return;
            filters.task = btn.dataset.tfilter;
            document.querySelectorAll('#task-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });
        document.getElementById('add-task-btn').addEventListener('click', () => openTaskSheet(null));
        document.getElementById('tasks-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-task]');
            if (btn) openTaskSheet(btn.dataset.openTask);
        });
        document.getElementById('tasks-list').addEventListener('change', (e) => {
            const id = e.target.dataset.toggleTask;
            if (id) store.toggleTaskDone(id, e.target.checked).catch((err) => ui.showToast(err.message, true));
        });
        document.getElementById('close-task-sheet-btn').addEventListener('click', () => ui.closeModal('task-sheet'));
        document.getElementById('task-sheet').addEventListener('click', (e) => {
            if (e.target.id === 'task-sheet') ui.closeModal('task-sheet');
        });
        document.getElementById('save-task-sheet-btn').addEventListener('click', async () => {
            const title = document.getElementById('edit-task-title').value.trim();
            if (!title) return ui.showToast('Nama tugas wajib diisi', true);
            try {
                await store.saveTask({
                    id: document.getElementById('edit-task-id').value,
                    title,
                    stage: document.getElementById('edit-task-stage').value,
                    target_date: document.getElementById('edit-task-date').value,
                    vendor: document.getElementById('edit-task-vendor').value.trim(),
                    note: document.getElementById('edit-task-note').value.trim(),
                    done: document.getElementById('edit-task-done').checked
                });
                ui.closeModal('task-sheet');
                ui.showToast('Tugas disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan tugas', true);
            }
        });
        document.getElementById('delete-task-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-task-id').value;
            if (!id) return;
            try {
                await store.deleteTask(id);
                ui.closeModal('task-sheet');
                ui.showToast('Tugas dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus tugas', true);
            }
        });

        // Guests Events
        document.getElementById('guest-search-input').addEventListener('input', (e) => {
            filters.guestSearch = e.target.value;
            renderer.renderAll();
        });
        document.getElementById('guest-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-gfilter]');
            if (!btn) return;
            filters.guest = btn.dataset.gfilter;
            document.querySelectorAll('#guest-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });
        document.getElementById('add-guest-btn').addEventListener('click', () => openGuestSheet(null));
        document.getElementById('guests-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-guest]');
            if (btn) openGuestSheet(btn.dataset.openGuest);
        });
        document.getElementById('close-guest-sheet-btn').addEventListener('click', () => ui.closeModal('guest-sheet'));
        document.getElementById('guest-sheet').addEventListener('click', (e) => {
            if (e.target.id === 'guest-sheet') ui.closeModal('guest-sheet');
        });
        document.getElementById('save-guest-sheet-btn').addEventListener('click', async () => {
            const name = document.getElementById('edit-guest-name').value.trim();
            if (!name) return ui.showToast('Nama tamu wajib diisi', true);
            try {
                await store.saveGuest({
                    id: document.getElementById('edit-guest-id').value,
                    name,
                    category: document.getElementById('edit-guest-category').value,
                    event: document.getElementById('edit-guest-event').value,
                    phone: document.getElementById('edit-guest-phone').value.trim(),
                    status: document.getElementById('edit-guest-status').value,
                    sent: document.getElementById('edit-guest-sent').checked
                });
                ui.closeModal('guest-sheet');
                ui.showToast('Data tamu disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan tamu', true);
            }
        });
        document.getElementById('delete-guest-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-guest-id').value;
            if (!id) return;
            try {
                await store.deleteGuest(id);
                ui.closeModal('guest-sheet');
                ui.showToast('Tamu dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus tamu', true);
            }
        });

        // Settings: Couple Name, Date, Profile, Team Role Management
        document.getElementById('setting-couple-name').addEventListener('input', (e) => {
            const val = e.target.value;
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(() => {
                store.updateWorkspaceSettings({ coupleName: val }).catch((err) => ui.showToast(err.message, true));
            }, 400);
        });
        document.getElementById('setting-wedding-date').addEventListener('change', (e) => {
            store.updateWorkspaceSettings({ weddingDate: e.target.value }).catch((err) => ui.showToast(err.message, true));
        });

        document.getElementById('save-profile-btn').addEventListener('click', async () => {
            const name = document.getElementById('setting-profile-name').value.trim();
            const wrole = document.getElementById('setting-profile-wrole').value;
            if (!name) return ui.showToast('Nama tampilan tidak boleh kosong', true);
            try {
                await store.updateMyProfile(name, wrole);
                ui.showToast('Profil Anda diperbarui');
            } catch (err) {
                ui.showToast(err.message || 'Gagal memperbarui profil', true);
            }
        });

        document.getElementById('team-members-list').addEventListener('change', async (e) => {
            const memberId = e.target.dataset.memberRole;
            if (!memberId) return;
            try {
                await store.updateMemberAccess(memberId, { role: e.target.value });
                ui.showToast('Role anggota diperbarui');
            } catch (err) {
                ui.showToast(err.message || 'Gagal mengubah role', true);
                renderer.renderAll();
            }
        });

        document.getElementById('team-members-list').addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-member-status]');
            if (!btn) return;
            try {
                await store.updateMemberAccess(btn.dataset.memberStatus, { status: btn.dataset.nextStatus });
                ui.showToast('Status anggota diperbarui');
            } catch (err) {
                ui.showToast(err.message || 'Gagal mengubah status', true);
            }
        });

        // Backup Export / Import JSON
        document.getElementById('export-json-btn').addEventListener('click', () => {
            const state = store.getState();
            const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'wedding-planner-sabil-imel-' + new Date().toISOString().slice(0, 10) + '.json';
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            ui.showToast('Backup JSON berhasil diunduh');
        });

        document.getElementById('import-json-input').addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async () => {
                try {
                    const parsed = JSON.parse(String(reader.result));
                    await store.importBackup(parsed);
                    ui.showToast('Backup JSON berhasil dipulihkan ke Supabase');
                } catch (err) {
                    ui.showToast((err && err.message) || 'File JSON tidak valid', true);
                } finally {
                    e.target.value = '';
                }
            };
            reader.readAsText(file);
        });

        // Reset Modal
        document.getElementById('open-reset-btn').addEventListener('click', () => ui.openModal('reset-modal'));
        document.getElementById('cancel-reset-btn').addEventListener('click', () => ui.closeModal('reset-modal'));
        document.getElementById('reset-modal').addEventListener('click', (e) => {
            if (e.target.id === 'reset-modal') ui.closeModal('reset-modal');
        });
        document.getElementById('confirm-reset-btn').addEventListener('click', async () => {
            try {
                await store.resetAllValues();
                ui.closeModal('reset-modal');
                ui.showToast('Semua value berhasil direset ke 0');
            } catch (err) {
                ui.showToast((err && err.message) || 'Gagal mereset data', true);
            }
        });
    }

    async function boot() {
        ui.applyTheme(ui.getThemeMode());
        ui.syncPrivacyButtonUI();
        ui.startDesktopClock();
        ui.bindScrollCompact();
        ui.bindGlobalUIEvents();
        bindEvents();
        ui.switchTab('home');

        try {
            const session = await store.restoreSession();
            if (session) {
                await completeAuthenticatedBoot();
                return;
            }
        } catch (err) {
            console.error('Session restore failed:', err);
        }

        showAuthScreen();
    }

    boot();
})(typeof window !== 'undefined' ? window : globalThis);
