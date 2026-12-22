(function (global) {
    'use strict';

    const ui = global.WPUi;

    const filters = {
        budget: 'ALL',
        budgetSearch: '',
        task: 'ALL',
        guest: 'ALL',
        guestSearch: '',
        expense: 'ALL',
        kua: 'ALL',
        seserahan: 'ALL',
        donutMode: 'status'
    };

    let settingsDebounce = null;
    let eventBudgetTimers = {};

    const store = global.WPStore.createStore({
        onRender: () => renderer.renderAll(),
        onSyncChange: () => renderer.renderAll(),
        onLiveNotification: (row) => {
            ui.showLiveNotif(row.title || 'Pembaruan', row.message || '', () => {
                ui.openModal('notif-modal');
                store.markAllNotificationsRead();
            });
        },
        onAccessRevoked: (info) => {
            showAuthScreen(info && info.error ? info.error : 'Akses akun Anda sedang dinonaktifkan.');
        }
    });

    const renderer = global.WPRender.createRenderer(store, filters);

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
            showAuthScreen((boot && boot.error) || 'Gagal membuka aplikasi.');
            return false;
        }
        hideAuthScreen();
        renderer.renderAll();
        await store.pullAll();
        store.subscribeRealtime();
        return true;
    }

    function setFormDisabled(formSelector, disabled) {
        document.querySelectorAll(formSelector + ' input, ' + formSelector + ' select, ' + formSelector + ' textarea').forEach((el) => {
            if (el.type !== 'hidden') el.disabled = disabled;
        });
    }

    function setRupiahInput(id, hintId, value) {
        const inp = document.getElementById(id);
        if (inp) inp.value = ui.formatDot(value || 0);
        if (hintId) {
            const h = document.getElementById(hintId);
            if (h) h.textContent = ui.humanRupiah(value || 0);
        }
    }

    /* ---------------- Budget & Vendor Sheet ---------------- */
    function updateSheetLiveTanggungan() {
        const aktual = ui.parseRupiah(document.getElementById('edit-budget-aktual').value);
        const dibayar = ui.parseRupiah(document.getElementById('edit-budget-dibayar').value);
        const el = document.getElementById('sheet-live-tanggungan');
        if (el) el.textContent = ui.formatRp(Math.max(0, aktual - dibayar), false);
    }

    function openBudgetSheet(rowId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const row = rowId ? state.budgetRows.find((r) => r.id === rowId) : null;

        document.getElementById('budget-sheet-title').textContent = row ? 'Edit Budget & Vendor' : 'Tambah Kategori';
        document.getElementById('edit-budget-id').value = row ? row.id : '';
        document.getElementById('edit-budget-event').value = row ? row.event : (filters.budget === 'ALL' ? 'RESEPSI' : filters.budget);
        document.getElementById('edit-budget-category').value = row ? row.category : '';
        document.getElementById('edit-budget-vendor').value = row ? (row.vendor || '') : '';
        document.getElementById('edit-budget-contact').value = row ? (row.contact || '') : '';
        document.getElementById('edit-budget-package').value = row ? (row.package_name || '') : '';
        document.getElementById('edit-budget-tm').value = row ? (row.tm_schedule || '') : '';
        document.getElementById('edit-budget-vstatus').value = row ? (row.vendor_status || 'Belum Cari') : 'Belum Cari';
        document.getElementById('edit-budget-note').value = row ? (row.note || '') : '';

        setRupiahInput('edit-budget-disiapkan', 'hint-disiapkan', row ? row.disiapkan : 0);
        setRupiahInput('edit-budget-aktual', 'hint-aktual', row ? row.aktual : 0);
        setRupiahInput('edit-budget-dibayar', 'hint-dibayar', row ? row.dibayar : 0);
        updateSheetLiveTanggungan();

        const expShortcut = document.getElementById('budget-record-expense-btn');
        if (expShortcut) expShortcut.classList.toggle('hidden', !canWrite || !row);

        const waLink = document.getElementById('budget-vendor-wa-link');
        if (waLink) {
            const wa = row ? ui.normalizeWaPhone(row.contact) : '';
            if (wa && wa.length >= 9) {
                waLink.href = 'https://wa.me/' + wa;
                waLink.classList.remove('hidden');
            } else {
                waLink.classList.add('hidden');
            }
        }

        setFormDisabled('#budget-sheet-form', !canWrite);
        document.getElementById('save-budget-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-budget-sheet-btn').classList.toggle('hidden', !canWrite || !row);

        ui.openModal('budget-sheet');
    }

    /* ---------------- Expense Sheet ---------------- */
    function populateExpenseBudgetOptions(selectedId) {
        const select = document.getElementById('edit-expense-budget-id');
        if (!select) return;
        const rows = store.getState().budgetRows;
        select.innerHTML = '<option value="">Tidak ditautkan (Pengeluaran Umum)</option>' +
            rows.map((r) => (
                '<option value="' + ui.esc(r.id) + '"' + (r.id === selectedId ? ' selected' : '') + '>' +
                ui.esc(r.event + ' · ' + r.category + (r.vendor ? ' (' + r.vendor + ')' : '')) +
                '</option>'
            )).join('');
    }

    function openExpenseSheet(expId, presetBudgetId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const exp = expId ? state.expenses.find((x) => x.id === expId) : null;
        const linkedId = exp ? (exp.budget_id || '') : (presetBudgetId || '');
        const linkedRow = linkedId ? state.budgetRows.find((r) => r.id === linkedId) : null;

        populateExpenseBudgetOptions(linkedId);

        document.getElementById('expense-sheet-title').textContent = exp ? 'Edit Pengeluaran' : 'Catat Pengeluaran';
        document.getElementById('edit-expense-id').value = exp ? exp.id : '';
        document.getElementById('edit-expense-date').value = exp ? String(exp.tx_date || '').slice(0, 10) : new Date().toISOString().slice(0, 10);
        document.getElementById('edit-expense-item').value = exp ? exp.item_name : (linkedRow ? 'Pembayaran ' + linkedRow.category : '');
        document.getElementById('edit-expense-vendor').value = exp ? (exp.vendor_name || '') : (linkedRow ? (linkedRow.vendor || '') : '');
        document.getElementById('edit-expense-type').value = exp ? (exp.payment_type || 'DP') : 'DP';
        document.getElementById('edit-expense-method').value = exp ? (exp.payment_method || 'Transfer Bank') : 'Transfer Bank';
        document.getElementById('edit-expense-status').value = exp ? (exp.status || 'Lunas') : 'Lunas';
        document.getElementById('edit-expense-note').value = exp ? (exp.note || '') : '';
        document.getElementById('edit-expense-sync').checked = exp ? Boolean(exp.synced_to_budget) : true;
        setRupiahInput('edit-expense-amount', 'hint-expense-amount', exp ? exp.amount : 0);

        setFormDisabled('#expense-sheet-form', !canWrite);
        document.getElementById('save-expense-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-expense-sheet-btn').classList.toggle('hidden', !canWrite || !exp);

        ui.openModal('expense-sheet');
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
        document.getElementById('edit-task-status').value = task ? (task.status || (task.done ? 'Selesai' : 'Belum Mulai')) : 'Belum Mulai';
        document.getElementById('edit-task-date').value = task ? String(task.target_date || '').slice(0, 10) : '';
        document.getElementById('edit-task-vendor').value = task ? (task.vendor || '') : '';
        document.getElementById('edit-task-note').value = task ? (task.note || '') : '';
        document.getElementById('edit-task-done').checked = task ? Boolean(task.done) : false;

        setFormDisabled('#task-sheet-form', !canWrite);
        document.getElementById('save-task-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-task-sheet-btn').classList.toggle('hidden', !canWrite || !task);

        ui.openModal('task-sheet');
    }

    /* ---------------- KUA Sheet ---------------- */
    function openKuaSheet(docId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const doc = docId ? state.kuaDocs.find((d) => d.id === docId) : null;

        document.getElementById('kua-sheet-title').textContent = doc ? 'Edit Dokumen KUA' : 'Tambah Dokumen KUA';
        document.getElementById('edit-kua-id').value = doc ? doc.id : '';
        document.getElementById('edit-kua-name').value = doc ? doc.doc_name : '';
        document.getElementById('edit-kua-party').value = doc ? (doc.party || 'Berdua') : 'Berdua';
        document.getElementById('edit-kua-inst').value = doc ? (doc.institution || '') : '';
        document.getElementById('edit-kua-note').value = doc ? (doc.requirement_note || '') : '';
        document.getElementById('edit-kua-status').value = doc ? (doc.status || 'Belum Diurus') : 'Belum Diurus';
        document.getElementById('edit-kua-done').checked = doc ? Boolean(doc.done) : false;

        setFormDisabled('#kua-sheet-form', !canWrite);
        document.getElementById('save-kua-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-kua-sheet-btn').classList.toggle('hidden', !canWrite || !doc);

        ui.openModal('kua-sheet');
    }

    /* ---------------- Seserahan Sheet ---------------- */
    function openSeserahanSheet(itemId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const item = itemId ? state.seserahan.find((s) => s.id === itemId) : null;

        document.getElementById('seserahan-sheet-title').textContent = item ? 'Edit Seserahan / Mahar' : 'Tambah Seserahan / Mahar';
        document.getElementById('edit-ssr-id').value = item ? item.id : '';
        document.getElementById('edit-ssr-category').value = item ? (item.category || '') : '';
        document.getElementById('edit-ssr-name').value = item ? (item.item_name || '') : '';
        document.getElementById('edit-ssr-buyer').value = item ? (item.buyer || 'CPP') : 'CPP';
        document.getElementById('edit-ssr-status').value = item ? (item.status || 'Belum Beli') : 'Belum Beli';
        document.getElementById('edit-ssr-note').value = item ? (item.note || '') : '';
        document.getElementById('edit-ssr-done').checked = item ? Boolean(item.done) : false;
        setRupiahInput('edit-ssr-est', 'hint-ssr-est', item ? item.est_price : 0);
        setRupiahInput('edit-ssr-actual', 'hint-ssr-actual', item ? item.actual_price : 0);

        setFormDisabled('#seserahan-sheet-form', !canWrite);
        document.getElementById('save-seserahan-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-seserahan-sheet-btn').classList.toggle('hidden', !canWrite || !item);

        ui.openModal('seserahan-sheet');
    }

    /* ---------------- Rundown Sheet ---------------- */
    function openRundownSheet(itemId) {
        const state = store.getState();
        const canWrite = store.getSyncManager().canWrite();
        const item = itemId ? state.rundown.find((r) => r.id === itemId) : null;

        document.getElementById('rundown-sheet-title').textContent = item ? 'Edit Sesi Rundown' : 'Tambah Sesi Rundown';
        document.getElementById('edit-rnd-id').value = item ? item.id : '';
        document.getElementById('edit-rnd-start').value = item ? (item.start_time || '') : '';
        document.getElementById('edit-rnd-end').value = item ? (item.end_time || '') : '';
        document.getElementById('edit-rnd-duration').value = item ? (item.duration_label || '') : '';
        document.getElementById('edit-rnd-activity').value = item ? (item.activity || '') : '';
        document.getElementById('edit-rnd-location').value = item ? (item.location || '') : '';
        document.getElementById('edit-rnd-pic').value = item ? (item.pic || '') : '';
        document.getElementById('edit-rnd-vendors').value = item ? (item.vendors || '') : '';
        document.getElementById('edit-rnd-notes').value = item ? (item.notes || '') : '';

        setFormDisabled('#rundown-sheet-form', !canWrite);
        document.getElementById('save-rundown-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-rundown-sheet-btn').classList.toggle('hidden', !canWrite || !item);

        ui.openModal('rundown-sheet');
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

        setFormDisabled('#guest-sheet-form', !canWrite);
        document.getElementById('save-guest-sheet-btn').classList.toggle('hidden', !canWrite);
        document.getElementById('delete-guest-sheet-btn').classList.toggle('hidden', !canWrite || !guest);

        ui.openModal('guest-sheet');
    }

    function bindModalClose(modalId, closeBtnId) {
        const modal = document.getElementById(modalId);
        const btn = document.getElementById(closeBtnId);
        if (btn) btn.addEventListener('click', () => ui.closeModal(modalId));
        if (modal) modal.addEventListener('click', (e) => { if (e.target.id === modalId) ui.closeModal(modalId); });
    }

    function bindSettingsField(id, key) {
        const el = document.getElementById(id);
        if (!el) return;
        const save = () => {
            const patch = {};
            patch[key] = el.value;
            store.updateWorkspaceSettings(patch).catch((err) => ui.showToast(err.message, true));
        };
        el.addEventListener('input', () => {
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(save, 450);
        });
        el.addEventListener('blur', () => {
            clearTimeout(settingsDebounce);
            save();
        });
    }

    /* ---------------- Event Bindings ---------------- */
    function bindEvents() {
        // Login Form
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
                const rawMsg = (err && err.message) ? err.message : 'Gagal masuk.';
                let friendly = rawMsg;
                if (/invalid login credentials/i.test(rawMsg)) friendly = 'Email atau password salah.';
                else if (/email not confirmed/i.test(rawMsg)) friendly = 'Email belum dikonfirmasi. Hubungi admin.';
                showAuthFeedback(friendly, false);
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = prevLabel;
            }
        });

        // Home Donut Chart Mode Toggle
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

        // Navigation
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
        const backBtn = document.getElementById('btn-header-back');
        if (backBtn) {
            backBtn.addEventListener('click', () => ui.switchTab(backBtn.dataset.backTarget || 'planner'));
        }

        // Drawer
        document.getElementById('btn-open-drawer').addEventListener('click', ui.openDrawer);
        document.getElementById('btn-close-drawer').addEventListener('click', ui.closeDrawer);
        document.getElementById('nav-drawer-overlay').addEventListener('click', (e) => {
            if (e.target.id === 'nav-drawer-overlay') ui.closeDrawer();
        });

        // Theme & Privacy
        document.querySelectorAll('[data-theme-mode]').forEach((btn) => {
            btn.addEventListener('click', () => ui.applyTheme(btn.dataset.themeMode));
        });
        document.getElementById('btn-toggle-privacy').addEventListener('click', () => {
            ui.togglePrivacy();
            renderer.renderAll();
        });

        // Pull-to-Refresh & Retry
        const runRefresh = async () => {
            const res = await store.pullAll();
            if (res && res.ok) ui.showToast('Data diperbarui');
            else ui.showToast('Gagal memuat data. Cek koneksi internet.', true);
        };
        document.getElementById('btn-sync-retry').addEventListener('click', runRefresh);
        ui.bindPullToRefresh(runRefresh);

        // Notifications
        document.getElementById('btn-open-notif').addEventListener('click', () => {
            ui.openModal('notif-modal');
            store.markAllNotificationsRead();
        });
        bindModalClose('notif-modal', 'btn-close-notif');
        document.getElementById('btn-mark-all-read').addEventListener('click', () => {
            store.markAllNotificationsRead();
            ui.showToast('Semua notifikasi ditandai dibaca');
        });

        // Logout
        const doLogout = async () => {
            ui.closeDrawer();
            await store.signOut();
            document.getElementById('auth-password').value = '';
            showAuthScreen();
            ui.showToast('Anda telah keluar');
        };
        document.getElementById('btn-drawer-logout').addEventListener('click', doLogout);
        document.getElementById('setting-logout-btn').addEventListener('click', doLogout);

        // Rupiah Formatting & Quick Chips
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

        // Budget Inline Total & Events
        const totalBudgetEl = document.getElementById('total-budget-input');
        totalBudgetEl.addEventListener('input', (e) => {
            const val = ui.parseRupiah(e.target.value);
            e.target.value = ui.formatDot(val);
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(() => {
                store.updateWorkspaceSettings({ totalBudget: val }).catch((err) => ui.showToast(err.message, true));
            }, 350);
        });
        totalBudgetEl.addEventListener('blur', (e) => {
            clearTimeout(settingsDebounce);
            store.updateWorkspaceSettings({ totalBudget: ui.parseRupiah(e.target.value) }).catch((err) => ui.showToast(err.message, true));
        });

        const evListEl = document.getElementById('event-budgets-list');
        evListEl.addEventListener('input', (e) => {
            const ev = e.target.dataset.evBudget;
            if (!ev) return;
            const val = ui.parseRupiah(e.target.value);
            e.target.value = ui.formatDot(val);
            clearTimeout(eventBudgetTimers[ev]);
            eventBudgetTimers[ev] = setTimeout(() => {
                store.updateEventBudget(ev, val).catch((err) => ui.showToast(err.message, true));
            }, 350);
        });
        evListEl.addEventListener('focusout', (e) => {
            const ev = e.target.dataset.evBudget;
            if (!ev) return;
            clearTimeout(eventBudgetTimers[ev]);
            store.updateEventBudget(ev, ui.parseRupiah(e.target.value)).catch((err) => ui.showToast(err.message, true));
        });

        // Budget Filter, Search & Sheet
        document.getElementById('budget-search-input').addEventListener('input', (e) => {
            filters.budgetSearch = e.target.value;
            renderer.renderAll();
        });
        document.getElementById('budget-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-filter]');
            if (!btn) return;
            filters.budget = btn.dataset.filter;
            document.querySelectorAll('#budget-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });
        document.getElementById('add-budget-btn').addEventListener('click', () => openBudgetSheet(null));
        document.getElementById('budget-cards-list').addEventListener('click', (e) => {
            if (e.target.closest('[data-quick-add-budget]')) return openBudgetSheet(null);
            const btn = e.target.closest('[data-open-budget]');
            if (btn) openBudgetSheet(btn.dataset.openBudget);
        });
        document.getElementById('budget-record-expense-btn').addEventListener('click', () => {
            const bId = document.getElementById('edit-budget-id').value;
            ui.closeModal('budget-sheet');
            setTimeout(() => openExpenseSheet(null, bId), 120);
        });
        bindModalClose('budget-sheet', 'close-budget-sheet-btn');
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
                    package_name: document.getElementById('edit-budget-package').value.trim(),
                    tm_schedule: document.getElementById('edit-budget-tm').value.trim(),
                    vendor_status: document.getElementById('edit-budget-vstatus').value,
                    note: document.getElementById('edit-budget-note').value.trim(),
                    disiapkan: ui.parseRupiah(document.getElementById('edit-budget-disiapkan').value),
                    aktual: ui.parseRupiah(document.getElementById('edit-budget-aktual').value),
                    dibayar: ui.parseRupiah(document.getElementById('edit-budget-dibayar').value)
                });
                ui.closeModal('budget-sheet');
                ui.showToast('Budget & vendor disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan', true);
            }
        });
        document.getElementById('delete-budget-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-budget-id').value;
            if (!id) return;
            try {
                await store.deleteBudgetRow(id);
                ui.closeModal('budget-sheet');
                ui.showToast('Kategori dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus', true);
            }
        });

        // Expense Events
        document.getElementById('expense-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-xfilter]');
            if (!btn) return;
            filters.expense = btn.dataset.xfilter;
            document.querySelectorAll('#expense-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });
        document.getElementById('add-expense-btn').addEventListener('click', () => openExpenseSheet(null, ''));
        document.getElementById('expenses-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-expense]');
            if (btn) openExpenseSheet(btn.dataset.openExpense, '');
        });
        document.getElementById('edit-expense-budget-id').addEventListener('change', (e) => {
            const row = store.getState().budgetRows.find((r) => r.id === e.target.value);
            if (!row) return;
            const vInp = document.getElementById('edit-expense-vendor');
            if (vInp && !vInp.value.trim() && row.vendor) vInp.value = row.vendor;
            const itemInp = document.getElementById('edit-expense-item');
            if (itemInp && !itemInp.value.trim()) itemInp.value = 'Pembayaran ' + row.category;
        });
        bindModalClose('expense-sheet', 'close-expense-sheet-btn');
        document.getElementById('save-expense-sheet-btn').addEventListener('click', async () => {
            const itemName = document.getElementById('edit-expense-item').value.trim();
            const amount = ui.parseRupiah(document.getElementById('edit-expense-amount').value);
            if (!itemName || amount <= 0) return ui.showToast('Isi keperluan dan nominal lebih dari 0', true);
            try {
                await store.saveExpense({
                    id: document.getElementById('edit-expense-id').value,
                    tx_date: document.getElementById('edit-expense-date').value,
                    budget_id: document.getElementById('edit-expense-budget-id').value,
                    item_name: itemName,
                    vendor_name: document.getElementById('edit-expense-vendor').value.trim(),
                    payment_type: document.getElementById('edit-expense-type').value,
                    amount,
                    payment_method: document.getElementById('edit-expense-method').value,
                    status: document.getElementById('edit-expense-status').value,
                    note: document.getElementById('edit-expense-note').value.trim(),
                    syncBudget: document.getElementById('edit-expense-sync').checked
                });
                ui.closeModal('expense-sheet');
                ui.showToast('Pengeluaran disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan pengeluaran', true);
            }
        });
        document.getElementById('delete-expense-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-expense-id').value;
            if (!id) return;
            try {
                await store.deleteExpense(id);
                ui.closeModal('expense-sheet');
                ui.showToast('Pengeluaran dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus', true);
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
        document.getElementById('edit-task-status').addEventListener('change', (e) => {
            document.getElementById('edit-task-done').checked = e.target.value === 'Selesai';
        });
        document.getElementById('edit-task-done').addEventListener('change', (e) => {
            document.getElementById('edit-task-status').value = e.target.checked ? 'Selesai' : 'Belum Mulai';
        });
        bindModalClose('task-sheet', 'close-task-sheet-btn');
        document.getElementById('save-task-sheet-btn').addEventListener('click', async () => {
            const title = document.getElementById('edit-task-title').value.trim();
            if (!title) return ui.showToast('Nama tugas wajib diisi', true);
            try {
                await store.saveTask({
                    id: document.getElementById('edit-task-id').value,
                    title,
                    stage: document.getElementById('edit-task-stage').value,
                    status: document.getElementById('edit-task-status').value,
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

        // KUA Events
        document.getElementById('kua-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-kfilter]');
            if (!btn) return;
            filters.kua = btn.dataset.kfilter;
            document.querySelectorAll('#kua-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });
        document.getElementById('add-kua-btn').addEventListener('click', () => openKuaSheet(null));
        document.getElementById('kua-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-kua]');
            if (btn) openKuaSheet(btn.dataset.openKua);
        });
        document.getElementById('kua-list').addEventListener('change', (e) => {
            const id = e.target.dataset.toggleKua;
            if (id) store.toggleKuaDoc(id, e.target.checked).catch((err) => ui.showToast(err.message, true));
        });
        document.getElementById('edit-kua-status').addEventListener('change', (e) => {
            document.getElementById('edit-kua-done').checked = e.target.value === 'Selesai';
        });
        document.getElementById('edit-kua-done').addEventListener('change', (e) => {
            document.getElementById('edit-kua-status').value = e.target.checked ? 'Selesai' : 'Belum Diurus';
        });
        bindModalClose('kua-sheet', 'close-kua-sheet-btn');
        document.getElementById('save-kua-sheet-btn').addEventListener('click', async () => {
            const docName = document.getElementById('edit-kua-name').value.trim();
            if (!docName) return ui.showToast('Nama dokumen wajib diisi', true);
            try {
                await store.saveKuaDoc({
                    id: document.getElementById('edit-kua-id').value,
                    doc_name: docName,
                    party: document.getElementById('edit-kua-party').value,
                    institution: document.getElementById('edit-kua-inst').value.trim(),
                    requirement_note: document.getElementById('edit-kua-note').value.trim(),
                    status: document.getElementById('edit-kua-status').value,
                    done: document.getElementById('edit-kua-done').checked
                });
                ui.closeModal('kua-sheet');
                ui.showToast('Dokumen KUA disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan', true);
            }
        });
        document.getElementById('delete-kua-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-kua-id').value;
            if (!id) return;
            try {
                await store.deleteKuaDoc(id);
                ui.closeModal('kua-sheet');
                ui.showToast('Dokumen dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus', true);
            }
        });

        // Seserahan Events
        document.getElementById('seserahan-filter-pills').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-sfilter]');
            if (!btn) return;
            filters.seserahan = btn.dataset.sfilter;
            document.querySelectorAll('#seserahan-filter-pills .fp-chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
            renderer.renderAll();
        });
        document.getElementById('add-seserahan-btn').addEventListener('click', () => openSeserahanSheet(null));
        document.getElementById('seserahan-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-seserahan]');
            if (btn) openSeserahanSheet(btn.dataset.openSeserahan);
        });
        document.getElementById('seserahan-list').addEventListener('change', (e) => {
            const id = e.target.dataset.toggleSeserahan;
            if (id) store.toggleSeserahan(id, e.target.checked).catch((err) => ui.showToast(err.message, true));
        });
        document.getElementById('edit-ssr-status').addEventListener('change', (e) => {
            document.getElementById('edit-ssr-done').checked = e.target.value === 'Siap';
        });
        document.getElementById('edit-ssr-done').addEventListener('change', (e) => {
            document.getElementById('edit-ssr-status').value = e.target.checked ? 'Siap' : 'Belum Beli';
        });
        bindModalClose('seserahan-sheet', 'close-seserahan-sheet-btn');
        document.getElementById('save-seserahan-sheet-btn').addEventListener('click', async () => {
            const cat = document.getElementById('edit-ssr-category').value.trim();
            if (!cat) return ui.showToast('Kategori wajib diisi', true);
            try {
                await store.saveSeserahan({
                    id: document.getElementById('edit-ssr-id').value,
                    category: cat,
                    item_name: document.getElementById('edit-ssr-name').value.trim(),
                    buyer: document.getElementById('edit-ssr-buyer').value,
                    est_price: ui.parseRupiah(document.getElementById('edit-ssr-est').value),
                    actual_price: ui.parseRupiah(document.getElementById('edit-ssr-actual').value),
                    status: document.getElementById('edit-ssr-status').value,
                    note: document.getElementById('edit-ssr-note').value.trim(),
                    done: document.getElementById('edit-ssr-done').checked
                });
                ui.closeModal('seserahan-sheet');
                ui.showToast('Item seserahan disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan', true);
            }
        });
        document.getElementById('delete-seserahan-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-ssr-id').value;
            if (!id) return;
            try {
                await store.deleteSeserahan(id);
                ui.closeModal('seserahan-sheet');
                ui.showToast('Item dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus', true);
            }
        });

        // Rundown Events
        document.getElementById('add-rundown-btn').addEventListener('click', () => openRundownSheet(null));
        document.getElementById('rundown-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-rundown]');
            if (btn) openRundownSheet(btn.dataset.openRundown);
        });
        bindModalClose('rundown-sheet', 'close-rundown-sheet-btn');
        document.getElementById('save-rundown-sheet-btn').addEventListener('click', async () => {
            const activity = document.getElementById('edit-rnd-activity').value.trim();
            const startTime = document.getElementById('edit-rnd-start').value.trim();
            if (!activity || !startTime) return ui.showToast('Jam mulai dan kegiatan wajib diisi', true);
            try {
                await store.saveRundown({
                    id: document.getElementById('edit-rnd-id').value,
                    start_time: startTime,
                    end_time: document.getElementById('edit-rnd-end').value.trim(),
                    duration_label: document.getElementById('edit-rnd-duration').value.trim(),
                    activity,
                    location: document.getElementById('edit-rnd-location').value.trim(),
                    pic: document.getElementById('edit-rnd-pic').value.trim(),
                    vendors: document.getElementById('edit-rnd-vendors').value.trim(),
                    notes: document.getElementById('edit-rnd-notes').value.trim()
                });
                ui.closeModal('rundown-sheet');
                ui.showToast('Sesi rundown disimpan');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menyimpan', true);
            }
        });
        document.getElementById('delete-rundown-sheet-btn').addEventListener('click', async () => {
            const id = document.getElementById('edit-rnd-id').value;
            if (!id) return;
            try {
                await store.deleteRundown(id);
                ui.closeModal('rundown-sheet');
                ui.showToast('Sesi dihapus');
            } catch (err) {
                ui.showToast(err.message || 'Gagal menghapus', true);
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
        bindModalClose('guest-sheet', 'close-guest-sheet-btn');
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

        // Settings Profile Fields
        bindSettingsField('setting-couple-name', 'coupleName');
        bindSettingsField('setting-cpp-name', 'cppName');
        bindSettingsField('setting-cpp-phone', 'cppPhone');
        bindSettingsField('setting-cpw-name', 'cpwName');
        bindSettingsField('setting-cpw-phone', 'cpwPhone');
        bindSettingsField('setting-venue', 'venueLocation');
        bindSettingsField('setting-wo', 'woName');
        bindSettingsField('setting-target-guests', 'targetGuestsLabel');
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

        // Backup JSON
        document.getElementById('export-json-btn').addEventListener('click', () => {
            const state = store.getState();
            const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'wedding-planner-barra-imel-' + new Date().toISOString().slice(0, 10) + '.json';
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
                    ui.showToast('Backup JSON berhasil dipulihkan');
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
        bindModalClose('reset-modal', 'cancel-reset-btn');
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
