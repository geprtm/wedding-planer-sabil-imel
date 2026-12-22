(function (global) {
    'use strict';

    const cfg = global.WPConfig;
    const ui = global.WPUi;

    const EVENT_COLORS = {
        LAMARAN: '#0EA5E9',
        AKAD: '#16A34A',
        RESEPSI: '#F59E0B',
        HONEYMOON: '#8B5CF6'
    };

    function buildDonutSvgCircles(segments, radius, strokeWidth, totalVal, center) {
        const circumference = 2 * Math.PI * radius;
        if (!totalVal || totalVal <= 0) return '';
        let offset = 0;
        const c = center || (radius === 48 ? 64 : 42);
        return segments
            .filter((s) => s.value > 0)
            .map((seg) => {
                const ratio = Math.min(1, seg.value / totalVal);
                const len = ratio * circumference;
                const dash = len.toFixed(2) + ' ' + circumference.toFixed(2);
                const dashOffset = (-offset).toFixed(2);
                offset += len;
                return (
                    '<circle class="wp-donut-seg" cx="' + c + '" cy="' + c + '" r="' + radius + '" ' +
                    'fill="none" stroke="' + ui.esc(seg.color) + '" stroke-width="' + strokeWidth + '" ' +
                    'stroke-dasharray="' + dash + '" stroke-dashoffset="' + dashOffset + '" stroke-linecap="butt"></circle>'
                );
            })
            .join('');
    }

    function createRenderer(store, filters) {
        function renderAll() {
            const state = store.getState();
            const sync = store.getSyncManager();
            const summary = sync.getStatusSummary();
            const canWrite = sync.canWrite();

            renderUserAndDrawer(state, summary);
            renderSyncBanner(summary);
            renderHome(state, summary);
            renderBudget(state, canWrite);
            renderTasks(state, canWrite);
            renderGuests(state, canWrite);
            renderSettings(state, summary);
            renderNotifications(state);
        }

        function renderUserAndDrawer(state, summary) {
            const mem = summary.membership;
            const displayName = (mem && mem.display_name) || 'Pengantin';
            const weddingRole = (mem && mem.wedding_role) || 'Mempelai Pria';
            const color = (mem && mem.avatar_color) || '#111318';
            const initials = ui.getInitials(displayName);

            const dAvatar = document.getElementById('drawer-user-avatar');
            if (dAvatar) {
                dAvatar.textContent = initials;
                dAvatar.style.background = color;
                dAvatar.style.color = '#FFFFFF';
            }
            const dName = document.getElementById('drawer-user-name');
            if (dName) dName.textContent = displayName;
            const dRole = document.getElementById('drawer-user-role');
            if (dRole) dRole.textContent = weddingRole;

            const hAvatar = document.getElementById('home-user-avatar');
            if (hAvatar) {
                hAvatar.textContent = initials;
                hAvatar.style.background = color;
                hAvatar.style.color = '#FFFFFF';
            }
            const hGreeting = document.getElementById('home-user-greeting');
            if (hGreeting) hGreeting.textContent = 'Halo, ' + displayName;
            const hRole = document.getElementById('home-user-role');
            if (hRole) hRole.textContent = weddingRole;

            const drawerBudgetBadge = document.getElementById('drawer-budget-count');
            if (drawerBudgetBadge) drawerBudgetBadge.textContent = state.budgetRows.length + ' Item';

            const unread = store.getUnreadNotifCount();
            const nBadge = document.getElementById('notif-unread-badge');
            if (nBadge) {
                nBadge.textContent = unread > 9 ? '9+' : String(unread);
                nBadge.classList.toggle('hidden', unread === 0);
            }

            const tBadge = document.getElementById('tab-tasks-badge');
            const openTasks = state.tasks.filter((t) => !t.done).length;
            if (tBadge) {
                tBadge.textContent = openTasks > 99 ? '99+' : String(openTasks);
                tBadge.classList.toggle('hidden', openTasks === 0);
            }
        }

        function renderSyncBanner(summary) {
            const banner = document.getElementById('sync-status-banner');
            const textEl = document.getElementById('sync-status-text');
            if (!banner || !textEl) return;

            let showBanner = false;
            let bannerMsg = '';

            if (!store.isOnline()) {
                showBanner = true;
                bannerMsg = 'Sedang offline. Perubahan disimpan sementara.';
            } else if (summary.overall === 'sync_failed') {
                showBanner = true;
                bannerMsg = 'Gagal menyimpan perubahan. Ketuk Coba Lagi.';
            }

            banner.classList.toggle('hidden', !showBanner);
            textEl.textContent = bannerMsg;
        }

        function renderHome(state) {
            const coupleEl = document.getElementById('dash-couple-name');
            const dateEl = document.getElementById('dash-date-text');
            const daysEl = document.getElementById('dash-countdown-days');

            if (coupleEl) coupleEl.textContent = state.coupleName || 'Sabil dan Imel';
            if (dateEl) dateEl.textContent = ui.formatDateIndo(state.weddingDate);

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const target = new Date(String(state.weddingDate || '2027-09-12').slice(0, 10) + 'T00:00:00');
            const days = isNaN(target.getTime()) ? 0 : Math.max(0, Math.ceil((target - today) / 86400000));
            if (daysEl) daysEl.textContent = days.toLocaleString('id-ID');

            const totalBudget = Number(state.totalBudget) || 0;
            const totalAktual = state.budgetRows.reduce((s, r) => s + (Number(r.aktual) || 0), 0);
            const totalDibayar = state.budgetRows.reduce((s, r) => s + (Number(r.dibayar) || 0), 0);
            const totalDebt = Math.max(0, totalAktual - totalDibayar);
            const remaining = totalBudget - totalAktual;

            const setText = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.textContent = val;
            };

            setText('dash-total-budget', ui.formatRp(totalBudget, true));
            setText('dash-total-actual', ui.formatRp(totalAktual, true));
            setText('dash-total-debt', ui.formatRp(totalDebt, true));
            setText('dash-total-paid', ui.formatRp(totalDibayar, true));

            const remEl = document.getElementById('dash-total-remaining');
            if (remEl) {
                remEl.textContent = ui.formatRp(remaining, true);
                remEl.className = 'tabular-nums text-[15px] font-extrabold mt-0.5 ' + (remaining < 0 ? 't-red' : 't-green');
            }

            const tTotal = state.tasks.length;
            const tDone = state.tasks.filter((t) => t.done).length;
            const tPct = tTotal ? Math.round((tDone / tTotal) * 100) : 0;

            const gTotal = state.guests.length;
            const gHadir = state.guests.filter((g) => g.status === 'Hadir').length;
            const gUnsent = state.guests.filter((g) => !g.sent).length;

            setText('home-stat-budget-sub', state.budgetRows.length + ' kategori · Dibayar ' + ui.formatRp(totalDibayar, true));
            setText('home-stat-tasks-sub', tDone + ' / ' + tTotal + ' selesai (' + tPct + '%)');
            setText('home-stat-guests-sub', gTotal + ' diundang · ' + gHadir + ' hadir · ' + gUnsent + ' belum kirim');

            const bar = document.getElementById('home-task-bar');
            if (bar) bar.style.width = tPct + '%';

            renderBudgetDonut(state, { totalBudget, totalAktual, totalDibayar, totalDebt, remaining });
        }

        function renderBudgetDonut(state, totals) {
            const mode = filters.donutMode || 'status';
            const subEl = document.getElementById('home-donut-subtitle');
            const segsEl = document.getElementById('home-donut-segments');
            const pctEl = document.getElementById('home-donut-pct');
            const centerLabelEl = document.getElementById('home-donut-center-label');
            const legendEl = document.getElementById('home-donut-legend');

            const isOverBudget = totals.totalBudget > 0 && totals.totalAktual > totals.totalBudget;
            const sisaAnggaran = Math.max(0, totals.totalBudget - totals.totalAktual);
            const statusBase = Math.max(totals.totalBudget, totals.totalAktual, totals.totalDibayar);

            const statusSegments = [
                { label: 'Sudah Dibayar', value: totals.totalDibayar, color: '#16A34A' },
                { label: 'Sisa Tanggungan', value: totals.totalDebt, color: '#F59E0B' }
            ];
            if (isOverBudget) {
                statusSegments.push({ label: 'Melebihi Anggaran', value: totals.totalAktual - totals.totalBudget, color: '#EF4444' });
            } else if (sisaAnggaran > 0) {
                statusSegments.push({ label: 'Sisa Anggaran', value: sisaAnggaran, color: '#71717A' });
            }

            // Compact Donut in Tab Budget (always payment status)
            const bSegs = document.getElementById('budget-donut-segments');
            const bPct = document.getElementById('budget-donut-pct');
            const bPills = document.getElementById('budget-donut-pills');
            if (bSegs && bPct) {
                const paidPct = totals.totalAktual > 0
                    ? Math.min(100, Math.round((totals.totalDibayar / totals.totalAktual) * 100))
                    : 0;
                bSegs.innerHTML = buildDonutSvgCircles(statusSegments, 32, 10, statusBase, 41);
                bPct.textContent = paidPct + '%';
            }
            if (bPills) {
                bPills.innerHTML = statusSegments.map((seg) => (
                    '<div class="rounded-xl bg-subtle px-2.5 py-2 min-w-0">' +
                    '<div class="flex items-center gap-1.5">' +
                    '<span class="w-2 h-2 rounded-full shrink-0" style="background:' + seg.color + '"></span>' +
                    '<span class="truncate text-[10.5px] font-semibold t-muted">' + ui.esc(seg.label) + '</span>' +
                    '</div>' +
                    '<p class="tabular-nums mt-0.5 text-[12px] font-bold t-primary truncate">' + ui.formatRp(seg.value, true) + '</p>' +
                    '</div>'
                )).join('');
            }

            if (!segsEl || !pctEl || !centerLabelEl || !legendEl) return;

            if (mode === 'event') {
                const dealByEvent = {};
                cfg.DEFAULT_EVENTS.forEach((ev) => { dealByEvent[ev] = 0; });
                state.budgetRows.forEach((r) => {
                    const key = cfg.DEFAULT_EVENTS.includes(r.event) ? r.event : 'RESEPSI';
                    dealByEvent[key] = (dealByEvent[key] || 0) + (Number(r.aktual) || 0);
                });
                const sumDeals = Object.values(dealByEvent).reduce((a, b) => a + b, 0);
                const useDeals = sumDeals > 0;
                const eventTotals = cfg.DEFAULT_EVENTS.map((ev) => ({
                    label: ev,
                    value: useDeals ? dealByEvent[ev] : (Number(state.eventBudgets[ev]) || 0),
                    color: EVENT_COLORS[ev] || '#52525B'
                }));
                const totalEv = eventTotals.reduce((a, b) => a + b.value, 0);

                if (subEl) subEl.textContent = useDeals ? 'Distribusi total deal per event' : 'Distribusi alokasi per event';
                segsEl.innerHTML = buildDonutSvgCircles(eventTotals, 44, 13, totalEv, 58);

                const topEv = eventTotals.slice().sort((a, b) => b.value - a.value)[0];
                const topPct = totalEv > 0 && topEv ? Math.round((topEv.value / totalEv) * 100) : 0;
                pctEl.textContent = totalEv > 0 ? topPct + '%' : '0%';
                centerLabelEl.textContent = totalEv > 0 && topEv ? topEv.label : 'Kosong';

                legendEl.innerHTML = eventTotals.map((seg) => {
                    const pct = totalEv > 0 ? Math.round((seg.value / totalEv) * 100) : 0;
                    return (
                        '<div class="min-w-0">' +
                        '<div class="flex items-center justify-between gap-2 text-[11px]">' +
                        '<span class="flex items-center gap-1.5 min-w-0">' +
                        '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + seg.color + '"></span>' +
                        '<span class="truncate font-semibold t-secondary">' + ui.esc(seg.label) + '</span>' +
                        '</span>' +
                        '<span class="tabular-nums text-[10.5px] font-semibold t-muted shrink-0">' + pct + '%</span>' +
                        '</div>' +
                        '<p class="tabular-nums pl-4 text-[12px] font-bold t-primary truncate">' + ui.formatRp(seg.value, true) + '</p>' +
                        '</div>'
                    );
                }).join('');
                return;
            }

            // Default Mode: Status Dana
            if (subEl) {
                subEl.textContent = isOverBudget
                    ? 'Total deal melebihi anggaran'
                    : 'Proporsi pembayaran terhadap anggaran';
            }
            segsEl.innerHTML = buildDonutSvgCircles(statusSegments, 44, 13, statusBase, 58);

            const denom = totals.totalBudget > 0 ? totals.totalBudget : totals.totalAktual;
            const centerPct = denom > 0 ? Math.round((totals.totalDibayar / denom) * 100) : 0;
            pctEl.textContent = centerPct + '%';
            centerLabelEl.textContent = denom > 0 ? 'Terbayar' : 'Kosong';

            legendEl.innerHTML = statusSegments.map((seg) => {
                const pct = statusBase > 0 ? Math.round((seg.value / statusBase) * 100) : 0;
                return (
                    '<div class="min-w-0">' +
                    '<div class="flex items-center justify-between gap-2 text-[11px]">' +
                    '<span class="flex items-center gap-1.5 min-w-0">' +
                    '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + seg.color + '"></span>' +
                    '<span class="truncate font-semibold t-secondary">' + ui.esc(seg.label) + '</span>' +
                    '</span>' +
                    '<span class="tabular-nums text-[10.5px] font-semibold t-muted shrink-0">' + pct + '%</span>' +
                    '</div>' +
                    '<p class="tabular-nums pl-4 text-[12px] font-bold t-primary truncate">' + ui.formatRp(seg.value, true) + '</p>' +
                    '</div>'
                );
            }).join('');
        }

        function renderBudget(state, canWrite) {
            const totalAktualAll = state.budgetRows.reduce((s, r) => s + (Number(r.aktual) || 0), 0);
            const totalPaidAll = state.budgetRows.reduce((s, r) => s + (Number(r.dibayar) || 0), 0);

            const totInput = document.getElementById('total-budget-input');
            if (totInput) {
                totInput.disabled = !canWrite;
                if (document.activeElement !== totInput) {
                    totInput.value = ui.formatDot(state.totalBudget);
                }
            }
            const sumActual = document.getElementById('budget-summary-actual');
            if (sumActual) {
                sumActual.textContent = 'Deal: ' + ui.formatRp(totalAktualAll, true) + ' · Dibayar: ' + ui.formatRp(totalPaidAll, true);
            }

            const addBtn = document.getElementById('add-budget-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const evContainer = document.getElementById('event-budgets-list');
            if (evContainer) {
                const activeEl = document.activeElement;
                const activeEv = activeEl && activeEl.dataset ? activeEl.dataset.evBudget : null;

                if (!evContainer.children.length) {
                    evContainer.innerHTML = cfg.DEFAULT_EVENTS.map((ev) => (
                        '<div class="rounded-2xl bg-subtle p-2.5 min-w-0">' +
                        '<label for="ev-budget-' + ev + '" class="block text-[10.5px] font-bold uppercase tracking-wide t-muted">' + ui.esc(ev) + '</label>' +
                        '<div class="relative mt-1.5">' +
                        '<span class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[12px] font-bold t-muted">Rp</span>' +
                        '<input id="ev-budget-' + ev + '" type="text" inputmode="numeric" data-ev-budget="' + ui.esc(ev) + '" ' +
                        'class="fp-input tabular-nums pl-8 pr-2.5 py-1.5 text-right font-bold" style="min-height:40px;" placeholder="0">' +
                        '</div>' +
                        '</div>'
                    )).join('');
                }

                cfg.DEFAULT_EVENTS.forEach((ev) => {
                    const inp = evContainer.querySelector('[data-ev-budget="' + ev + '"]');
                    if (!inp) return;
                    inp.disabled = !canWrite;
                    if (activeEv !== ev) {
                        inp.value = ui.formatDot(state.eventBudgets[ev] || 0);
                    }
                });
            }

            const filtered = filters.budget === 'ALL'
                ? state.budgetRows
                : state.budgetRows.filter((r) => r.event === filters.budget);

            const list = document.getElementById('budget-cards-list');
            if (!list) return;

            if (!filtered.length) {
                const evLabel = filters.budget === 'ALL' ? '' : ' ' + ui.esc(filters.budget);
                list.innerHTML =
                    '<div class="fp-glass-card p-6 text-center space-y-3">' +
                    '<p class="text-[13px] t-muted">Belum ada item budget untuk' + (evLabel || ' event ini') + '.</p>' +
                    (canWrite ? '<button type="button" data-quick-add-budget="1" class="fp-btn fp-btn-primary">+ Tambah Item' + evLabel + '</button>' : '') +
                    '</div>';
                return;
            }

            list.innerHTML = filtered.map((row) => {
                const disiapkan = Number(row.disiapkan) || 0;
                const aktual = Number(row.aktual) || 0;
                const dibayar = Number(row.dibayar) || 0;
                const tanggungan = Math.max(0, aktual - dibayar);
                const diff = dibayar - aktual;

                let badgeText = 'BELUM DIISI';
                let badgeClass = 'fp-badge-mono';
                if (aktual > 0 || dibayar > 0) {
                    if (diff < 0) { badgeText = 'KURANG'; badgeClass = 'fp-badge-red'; }
                    else if (diff > 0) { badgeText = 'KELEBIHAN'; badgeClass = 'fp-badge-amber'; }
                    else { badgeText = 'LUNAS'; badgeClass = 'fp-badge-green'; }
                }

                return (
                    '<button type="button" data-open-budget="' + ui.esc(row.id) + '" class="fp-glass-card fp-glass-card-interactive w-full p-3.5 text-left">' +
                    '<div class="flex items-start justify-between gap-2">' +
                    '<div class="min-w-0">' +
                    '<div class="flex items-center gap-1.5 flex-wrap">' +
                    '<span class="fp-badge fp-badge-mono">' + ui.esc(row.event) + '</span>' +
                    '<span class="fp-badge ' + badgeClass + '">' + badgeText + '</span>' +
                    '</div>' +
                    '<h3 class="mt-1.5 truncate text-[15px] font-bold uppercase tracking-wide t-primary">' + ui.esc(String(row.category || '').toUpperCase()) + '</h3>' +
                    '<p class="truncate text-[11.5px] t-muted">' + (row.vendor ? ui.esc(row.vendor) : 'Ketuk untuk isi vendor dan nominal') + '</p>' +
                    '</div>' +
                    '<svg class="mt-1 h-4 w-4 shrink-0 t-muted" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">' +
                    '<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/>' +
                    '</svg>' +
                    '</div>' +
                    '<div class="mt-3 grid grid-cols-3 gap-2 border-t border-soft pt-2.5 text-[11px]">' +
                    '<div class="min-w-0"><span class="block text-[10px] font-medium t-muted">Disiapkan</span><span class="block tabular-nums font-bold t-primary truncate mt-0.5">' + ui.formatRp(disiapkan, true) + '</span></div>' +
                    '<div class="min-w-0"><span class="block text-[10px] font-medium t-muted">Deal</span><span class="block tabular-nums font-bold t-primary truncate mt-0.5">' + ui.formatRp(aktual, true) + '</span></div>' +
                    '<div class="min-w-0 text-right"><span class="block text-[10px] font-medium t-muted">Dibayar</span><span class="block tabular-nums font-bold t-green truncate mt-0.5">' + ui.formatRp(dibayar, true) + '</span></div>' +
                    '</div>' +
                    '<div class="mt-2.5 flex items-center justify-between gap-2 border-t border-soft pt-2 text-[11px]">' +
                    '<span class="truncate t-muted">' + (row.updated_by_name ? 'Diubah: ' + ui.esc(row.updated_by_name) : 'Belum diubah') + '</span>' +
                    '<span class="tabular-nums shrink-0 font-bold t-amber">Sisa: ' + ui.formatRp(tanggungan, true) + '</span>' +
                    '</div>' +
                    '</button>'
                );
            }).join('');
        }

        function renderTasks(state, canWrite) {
            const total = state.tasks.length;
            const done = state.tasks.filter((t) => t.done).length;
            const pct = total ? Math.round((done / total) * 100) : 0;

            const progTxt = document.getElementById('task-progress-text');
            const progPct = document.getElementById('task-progress-pct');
            const progBar = document.getElementById('task-progress-bar');
            if (progTxt) progTxt.textContent = done + ' dari ' + total + ' tugas selesai';
            if (progPct) progPct.textContent = pct + '%';
            if (progBar) progBar.style.width = pct + '%';

            const addBtn = document.getElementById('add-task-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const filtered = state.tasks.filter((t) => {
                if (filters.task === 'OPEN') return !t.done;
                if (filters.task === 'DONE') return t.done;
                return true;
            });

            const list = document.getElementById('tasks-list');
            if (!list) return;

            if (!filtered.length) {
                list.innerHTML = '<div class="fp-glass-card p-6 text-center text-[13px] t-muted">Tidak ada tugas pada filter ini.</div>';
                return;
            }

            list.innerHTML = filtered.map((t) => (
                '<div class="fp-glass-card flex items-start gap-3 p-3.5">' +
                '<input type="checkbox" aria-label="Tandai selesai: ' + ui.esc(t.title) + '" data-toggle-task="' + ui.esc(t.id) + '" ' +
                (t.done ? 'checked ' : '') + (canWrite ? '' : 'disabled ') +
                'class="mt-1 h-5 w-5 shrink-0 rounded accent-emerald-600">' +
                '<button type="button" data-open-task="' + ui.esc(t.id) + '" class="min-w-0 flex-1 text-left">' +
                '<div class="flex items-center gap-1.5 flex-wrap">' +
                '<span class="fp-badge fp-badge-mono">' + ui.esc(t.stage || 'Umum') + '</span>' +
                (t.target_date ? '<span class="text-[10.5px] font-semibold t-muted">' + ui.esc(ui.formatDateIndo(t.target_date)) + '</span>' : '') +
                '</div>' +
                '<p class="mt-1 text-[14px] ' + (t.done ? 't-muted line-through' : 'font-bold t-primary') + '">' + ui.esc(t.title) + '</p>' +
                (t.vendor || t.note ? '<p class="mt-0.5 truncate text-[11.5px] t-muted">' + ui.esc(t.vendor) + (t.vendor && t.note ? ' · ' : '') + ui.esc(t.note) + '</p>' : '') +
                (t.updated_by_name ? '<p class="mt-1 text-[10px] t-muted">Diubah: ' + ui.esc(t.updated_by_name) + '</p>' : '') +
                '</button>' +
                '</div>'
            )).join('');
        }

        function renderGuests(state, canWrite) {
            const setNum = (id, n) => {
                const el = document.getElementById(id);
                if (el) el.textContent = String(n);
            };
            setNum('guest-stat-total', state.guests.length);
            setNum('guest-stat-hadir', state.guests.filter((g) => g.status === 'Hadir').length);
            setNum('guest-stat-ragu', state.guests.filter((g) => g.status === 'Ragu-ragu').length);
            setNum('guest-stat-unsent', state.guests.filter((g) => !g.sent).length);

            const addBtn = document.getElementById('add-guest-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const query = (filters.guestSearch || '').trim().toLowerCase();
            const filtered = state.guests.filter((g) => {
                const matchCat = filters.guest === 'ALL' || g.category === filters.guest;
                const matchQ = !query || (g.name || '').toLowerCase().includes(query) || (g.phone || '').toLowerCase().includes(query);
                return matchCat && matchQ;
            });

            const list = document.getElementById('guests-list');
            if (!list) return;

            if (!filtered.length) {
                list.innerHTML = '<div class="fp-glass-card p-6 text-center text-[13px] t-muted">' +
                    (state.guests.length === 0 ? 'Belum ada data tamu. Ketuk + Tamu untuk mulai mencatat.' : 'Tidak ada tamu yang cocok dengan pencarian.') +
                    '</div>';
                return;
            }

            list.innerHTML = filtered.map((g) => {
                let stClass = 'fp-badge-mono';
                if (g.status === 'Hadir') stClass = 'fp-badge-green';
                else if (g.status === 'Ragu-ragu') stClass = 'fp-badge-amber';
                else if (g.status === 'Tidak Hadir') stClass = 'fp-badge-red';

                const wa = ui.normalizeWaPhone(g.phone);

                return (
                    '<div class="fp-glass-card p-3.5 flex items-center justify-between gap-2.5">' +
                    '<button type="button" data-open-guest="' + ui.esc(g.id) + '" class="min-w-0 flex-1 text-left">' +
                    '<div class="flex items-center gap-1.5 flex-wrap">' +
                    '<span class="truncate text-[14px] font-bold t-primary">' + ui.esc(g.name) + '</span>' +
                    (g.sent ? '<span class="fp-badge fp-badge-green">TERKIRIM</span>' : '') +
                    '</div>' +
                    '<p class="mt-0.5 text-[11.5px] t-muted">' + ui.esc(g.category) + ' · ' + ui.esc(g.event) + (g.phone ? ' · ' + ui.esc(g.phone) : '') + '</p>' +
                    (g.updated_by_name ? '<p class="mt-1 text-[10px] t-muted">Diubah: ' + ui.esc(g.updated_by_name) + '</p>' : '') +
                    '</button>' +
                    '<div class="flex flex-col items-end gap-1.5 shrink-0">' +
                    '<span class="fp-badge ' + stClass + '">' + ui.esc(g.status) + '</span>' +
                    (wa ? '<a href="https://wa.me/' + ui.esc(wa) + '" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold t-green underline">Chat WA</a>' : '') +
                    '</div>' +
                    '</div>'
                );
            }).join('');
        }

        function renderSettings(state, summary) {
            const canWrite = summary.membership && ['owner', 'admin', 'member'].includes(summary.membership.role);
            const canManage = summary.membership && ['owner', 'admin'].includes(summary.membership.role);

            const coupleInput = document.getElementById('setting-couple-name');
            const dateInput = document.getElementById('setting-wedding-date');
            if (coupleInput) {
                coupleInput.disabled = !canWrite;
                if (document.activeElement !== coupleInput) coupleInput.value = state.coupleName || '';
            }
            if (dateInput) {
                dateInput.disabled = !canWrite;
                if (document.activeElement !== dateInput) dateInput.value = String(state.weddingDate || '').slice(0, 10);
            }

            const profileName = document.getElementById('setting-profile-name');
            const profileRole = document.getElementById('setting-profile-wrole');
            if (summary.membership) {
                if (profileName && document.activeElement !== profileName) profileName.value = summary.membership.display_name || '';
                if (profileRole && document.activeElement !== profileRole) {
                    const roleVal = summary.membership.wedding_role === 'Mempelai Wanita' ? 'Mempelai Wanita' : 'Mempelai Pria';
                    profileRole.value = roleVal;
                }
            }

            const membersList = document.getElementById('team-members-list');
            const membersCount = document.getElementById('team-members-count');
            const members = (summary.members || []).filter((m) => m.status === 'active');
            if (membersCount) membersCount.textContent = members.length + ' / 2';

            if (membersList) {
                if (!members.length) {
                    membersList.innerHTML = '<p class="text-[12px] t-muted text-center py-3">Belum ada akun terhubung.</p>';
                } else {
                    const myId = summary.membership ? summary.membership.id : '';
                    membersList.innerHTML = members.map((m) => {
                        const isSelf = m.id === myId;
                        return (
                            '<div class="rounded-2xl bg-subtle p-3 flex items-center justify-between gap-2.5">' +
                            '<div class="flex items-center gap-2.5 min-w-0">' +
                            '<span class="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-extrabold text-white shrink-0" style="background:' + ui.esc(m.avatar_color || '#111318') + '">' + ui.esc(ui.getInitials(m.display_name)) + '</span>' +
                            '<div class="min-w-0">' +
                            '<p class="truncate text-[13.5px] font-bold t-primary">' + ui.esc(m.display_name) + (isSelf ? ' (Anda)' : '') + '</p>' +
                            '<p class="truncate text-[11.5px] t-muted">' + ui.esc(m.wedding_role || 'Mempelai Pria') + '</p>' +
                            '</div>' +
                            '</div>' +
                            '<span class="fp-badge fp-badge-green shrink-0">Aktif</span>' +
                            '</div>'
                        );
                    }).join('');
                }
            }

            const resetBtn = document.getElementById('open-reset-btn');
            if (resetBtn) resetBtn.disabled = !canWrite;
        }

        function renderNotifications(state) {
            const list = document.getElementById('notif-list');
            if (!list) return;
            const items = state.notifications || [];
            if (!items.length) {
                list.innerHTML = '<div class="py-10 text-center text-[12.5px] t-muted">Belum ada aktivitas tercatat.</div>';
                return;
            }
            list.innerHTML = items.map((n) => (
                '<div class="rounded-2xl bg-subtle p-3 space-y-1">' +
                '<div class="flex items-center justify-between gap-2">' +
                '<span class="text-[12px] font-bold t-primary">' + ui.esc(n.title) + '</span>' +
                '<span class="text-[10px] t-muted shrink-0">' + ui.esc(ui.formatRelativeTime(n.created_at)) + '</span>' +
                '</div>' +
                '<p class="text-[11.5px] t-secondary leading-snug">' + ui.esc(n.message) + '</p>' +
                '</div>'
            )).join('');
        }

        return { renderAll };
    }

    global.WPRender = { createRenderer };
})(typeof window !== 'undefined' ? window : globalThis);
