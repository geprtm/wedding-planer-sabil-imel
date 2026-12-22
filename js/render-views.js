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

    function setText(id, val) {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    }

    function setBar(id, pct) {
        const el = document.getElementById(id);
        if (el) el.style.width = Math.max(0, Math.min(100, pct)) + '%';
    }

    function statusBadgeClass(status) {
        if (status === 'Lunas' || status === 'Selesai' || status === 'Siap' || status === 'Hadir') return 'fp-badge-green';
        if (status === 'DP' || status === 'Deal / Kontrak' || status === 'Proses' || status === 'Packing' || status === 'Sudah Beli' || status === 'Ragu-ragu' || status === 'Pending') return 'fp-badge-amber';
        if (status === 'Tidak Hadir') return 'fp-badge-red';
        return 'fp-badge-mono';
    }

    function createRenderer(store, filters) {
        function renderAll() {
            const state = store.getState();
            const sync = store.getSyncManager();
            const summary = sync.getStatusSummary();
            const canWrite = sync.canWrite();

            renderUserAndDrawer(state, summary);
            renderSyncBanner(summary);
            renderHome(state);
            renderBudget(state, canWrite);
            renderTasks(state, canWrite);
            renderGuests(state, canWrite);
            renderPlannerHub(state);
            renderExpenses(state, canWrite);
            renderKuaDocs(state, canWrite);
            renderSeserahan(state, canWrite);
            renderRundown(state, canWrite);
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
            setText('drawer-user-name', displayName);
            setText('drawer-user-role', weddingRole);

            const hAvatar = document.getElementById('home-user-avatar');
            if (hAvatar) {
                hAvatar.textContent = initials;
                hAvatar.style.background = color;
                hAvatar.style.color = '#FFFFFF';
            }
            setText('home-user-greeting', 'Halo, ' + displayName);
            setText('home-user-role', weddingRole);

            setText('drawer-budget-count', state.budgetRows.length + ' Pos');
            setText('drawer-expense-count', state.expenses.length + ' Catatan');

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
            setText('dash-couple-name', state.coupleName || 'Barra dan Imel');
            setText('dash-date-text', ui.formatDateIndo(state.weddingDate));

            const venueLine = [
                state.venueLocation ? state.venueLocation : '',
                state.woName ? 'WO: ' + state.woName : ''
            ].filter(Boolean).join(' · ');
            const metaEl = document.getElementById('dash-venue-meta');
            if (metaEl) {
                metaEl.textContent = venueLine || (state.targetGuestsLabel || 'Atur lokasi & WO di Setting');
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const target = new Date(String(state.weddingDate || '2027-09-12').slice(0, 10) + 'T00:00:00');
            const days = isNaN(target.getTime()) ? 0 : Math.max(0, Math.ceil((target - today) / 86400000));
            setText('dash-countdown-days', days.toLocaleString('id-ID'));

            const totalBudget = Number(state.totalBudget) || 0;
            const totalAktual = state.budgetRows.reduce((s, r) => s + (Number(r.aktual) || 0), 0);
            const totalDibayar = state.budgetRows.reduce((s, r) => s + (Number(r.dibayar) || 0), 0);
            const totalDebt = Math.max(0, totalAktual - totalDibayar);
            const remaining = totalBudget - totalAktual;

            setText('dash-total-budget', ui.formatRp(totalBudget, true));
            setText('dash-total-actual', ui.formatRp(totalAktual, true));
            setText('dash-total-debt', ui.formatRp(totalDebt, true));
            setText('dash-total-paid', ui.formatRp(totalDibayar, true));

            const remEl = document.getElementById('dash-total-remaining');
            if (remEl) {
                remEl.textContent = ui.formatRp(remaining, true);
                remEl.className = 'tabular-nums text-[14.5px] font-extrabold shrink-0 ' + (remaining < 0 ? 't-red' : 't-green');
            }

            // Progress bars from Excel Dashboard
            const tTotal = state.tasks.length;
            const tDone = state.tasks.filter((t) => t.done).length;
            const tPct = tTotal ? Math.round((tDone / tTotal) * 100) : 0;

            const kTotal = state.kuaDocs.length;
            const kDone = state.kuaDocs.filter((k) => k.done).length;
            const kPct = kTotal ? Math.round((kDone / kTotal) * 100) : 0;

            const sTotal = state.seserahan.length;
            const sDone = state.seserahan.filter((s) => s.done).length;
            const sPct = sTotal ? Math.round((sDone / sTotal) * 100) : 0;

            const vTotal = state.budgetRows.length;
            const vDone = state.budgetRows.filter((b) => ['DP', 'Deal / Kontrak', 'Lunas'].includes(b.vendor_status) || Number(b.aktual) > 0 || Number(b.dibayar) > 0).length;
            const vPct = vTotal ? Math.round((vDone / vTotal) * 100) : 0;

            const gTotal = state.guests.length;
            const gHadir = state.guests.filter((g) => g.status === 'Hadir').length;
            const gUnsent = state.guests.filter((g) => !g.sent).length;

            setText('home-stat-tasks-sub', tDone + ' / ' + tTotal + ' tugas (' + tPct + '%)');
            setBar('home-task-bar', tPct);

            setText('home-stat-kua-sub', kDone + ' / ' + kTotal + ' syarat (' + kPct + '%)');
            setBar('home-kua-bar', kPct);

            setText('home-stat-seserahan-sub', sDone + ' / ' + sTotal + ' item (' + sPct + '%)');
            setBar('home-seserahan-bar', sPct);

            setText('home-stat-vendor-sub', vDone + ' / ' + vTotal + ' deal/DP (' + vPct + '%)');
            setBar('home-vendor-bar', vPct);

            setText('home-stat-guests-sub', gTotal + ' diundang · ' + gHadir + ' hadir · ' + gUnsent + ' belum kirim');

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

            // Compact Donut in Tab Budget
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
            setText('budget-summary-actual', 'Deal: ' + ui.formatRp(totalAktualAll, true) + ' · Dibayar: ' + ui.formatRp(totalPaidAll, true));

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

            const q = (filters.budgetSearch || '').trim().toLowerCase();
            const filtered = state.budgetRows.filter((r) => {
                const matchEv = filters.budget === 'ALL' || r.event === filters.budget;
                const matchQ = !q ||
                    String(r.category || '').toLowerCase().includes(q) ||
                    String(r.vendor || '').toLowerCase().includes(q) ||
                    String(r.package_name || '').toLowerCase().includes(q);
                return matchEv && matchQ;
            });

            const list = document.getElementById('budget-cards-list');
            if (!list) return;

            const evLabel = filters.budget === 'ALL' ? '' : ' ' + ui.esc(filters.budget);

            if (!filtered.length) {
                list.innerHTML =
                    '<div class="fp-glass-card p-6 text-center space-y-3">' +
                    '<p class="text-[13px] t-muted">Belum ada item budget untuk' + (evLabel || ' filter ini') + '.</p>' +
                    (canWrite ? '<button type="button" data-quick-add-budget="1" class="fp-btn fp-btn-primary">+ Tambah Kategori' + evLabel + '</button>' : '') +
                    '</div>';
                return;
            }

            const quickAddBar = canWrite
                ? '<button type="button" data-quick-add-budget="1" class="fp-btn fp-btn-glass w-full justify-center">+ Tambah Kategori' + evLabel + '</button>'
                : '';

            list.innerHTML = quickAddBar + filtered.map((row) => {
                const disiapkan = Number(row.disiapkan) || 0;
                const aktual = Number(row.aktual) || 0;
                const dibayar = Number(row.dibayar) || 0;
                const tanggungan = Math.max(0, aktual - dibayar);
                const diff = dibayar - aktual;

                let payLabel = 'BELUM DIISI';
                let payClass = 'fp-badge-mono';
                if (aktual > 0 || dibayar > 0) {
                    if (diff < 0) { payLabel = 'KURANG'; payClass = 'fp-badge-red'; }
                    else if (diff > 0) { payLabel = 'KELEBIHAN'; payClass = 'fp-badge-amber'; }
                    else { payLabel = 'LUNAS'; payClass = 'fp-badge-green'; }
                }

                const vStatus = row.vendor_status || 'Belum Cari';
                const vBadge = (vStatus && vStatus !== 'Belum Cari')
                    ? '<span class="fp-badge ' + statusBadgeClass(vStatus) + '">' + ui.esc(vStatus) + '</span>'
                    : '';

                const vendorMeta = [
                    row.vendor ? row.vendor : '',
                    row.package_name ? row.package_name : ''
                ].filter(Boolean).join(' · ');

                const extraInfo = [
                    row.tm_schedule ? 'TM: ' + row.tm_schedule : '',
                    row.contact ? row.contact : ''
                ].filter(Boolean).join(' · ');

                return (
                    '<button type="button" data-open-budget="' + ui.esc(row.id) + '" class="fp-glass-card fp-glass-card-interactive w-full p-3.5 text-left">' +
                    '<div class="flex items-start justify-between gap-2">' +
                    '<div class="min-w-0 flex-1">' +
                    '<div class="flex items-center gap-1.5 flex-wrap">' +
                    '<span class="fp-badge fp-badge-mono">' + ui.esc(row.event) + '</span>' +
                    '<span class="fp-badge ' + payClass + '">' + payLabel + '</span>' +
                    vBadge +
                    '</div>' +
                    '<h3 class="mt-1.5 truncate text-[15px] font-bold uppercase tracking-wide t-primary">' + ui.esc(String(row.category || '').toUpperCase()) + '</h3>' +
                    '<p class="truncate text-[12px] font-medium t-secondary">' + (vendorMeta ? ui.esc(vendorMeta) : 'Ketuk untuk isi data vendor & nominal') + '</p>' +
                    (extraInfo ? '<p class="truncate text-[11px] t-muted mt-0.5">' + ui.esc(extraInfo) + '</p>' : '') +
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

            setText('task-progress-text', done + ' dari ' + total + ' tugas selesai');
            setText('task-progress-pct', pct + '%');
            setBar('task-progress-bar', pct);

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

            list.innerHTML = filtered.map((t) => {
                const st = t.status || (t.done ? 'Selesai' : 'Belum Mulai');
                return (
                    '<div class="fp-glass-card flex items-start gap-3 p-3.5">' +
                    '<input type="checkbox" aria-label="Tandai selesai: ' + ui.esc(t.title) + '" data-toggle-task="' + ui.esc(t.id) + '" ' +
                    (t.done ? 'checked ' : '') + (canWrite ? '' : 'disabled ') +
                    'class="mt-1 h-5 w-5 shrink-0 rounded accent-emerald-600">' +
                    '<button type="button" data-open-task="' + ui.esc(t.id) + '" class="min-w-0 flex-1 text-left">' +
                    '<div class="flex items-center gap-1.5 flex-wrap">' +
                    '<span class="fp-badge fp-badge-mono">' + ui.esc(t.stage || 'Umum') + '</span>' +
                    '<span class="fp-badge ' + statusBadgeClass(st) + '">' + ui.esc(st) + '</span>' +
                    (t.target_date ? '<span class="text-[10.5px] font-semibold t-muted">' + ui.esc(ui.formatDateIndo(t.target_date)) + '</span>' : '') +
                    '</div>' +
                    '<p class="mt-1.5 text-[14px] ' + (t.done ? 't-muted line-through' : 'font-bold t-primary') + '">' + ui.esc(t.title) + '</p>' +
                    (t.vendor || t.note ? '<p class="mt-0.5 text-[11.5px] t-muted leading-snug">' + ui.esc(t.vendor) + (t.vendor && t.note ? ' · ' : '') + ui.esc(t.note) + '</p>' : '') +
                    (t.updated_by_name ? '<p class="mt-1 text-[10px] t-muted">Diubah: ' + ui.esc(t.updated_by_name) + '</p>' : '') +
                    '</button>' +
                    '</div>'
                );
            }).join('');
        }

        function renderGuests(state, canWrite) {
            setText('guest-target-banner', state.targetGuestsLabel || '350 Undangan');
            setText('guest-stat-total', String(state.guests.length));
            setText('guest-stat-hadir', String(state.guests.filter((g) => g.status === 'Hadir').length));
            setText('guest-stat-ragu', String(state.guests.filter((g) => g.status === 'Ragu-ragu').length));
            setText('guest-stat-unsent', String(state.guests.filter((g) => !g.sent).length));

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
                    '<span class="fp-badge ' + statusBadgeClass(g.status) + '">' + ui.esc(g.status) + '</span>' +
                    (wa ? '<a href="https://wa.me/' + ui.esc(wa) + '" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold t-green underline">Chat WA</a>' : '') +
                    '</div>' +
                    '</div>'
                );
            }).join('');
        }

        function renderPlannerHub(state) {
            const expTotal = state.expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
            setText('hub-exp-sub', state.expenses.length + ' transaksi · ' + ui.formatRp(expTotal, true));

            const kTotal = state.kuaDocs.length;
            const kDone = state.kuaDocs.filter((k) => k.done).length;
            setText('hub-kua-sub', kDone + ' / ' + kTotal + ' dokumen selesai');
            setBar('hub-kua-bar', kTotal ? Math.round((kDone / kTotal) * 100) : 0);

            const sTotal = state.seserahan.length;
            const sDone = state.seserahan.filter((s) => s.done).length;
            const sActual = state.seserahan.reduce((sum, s) => sum + (Number(s.actual_price) || 0), 0);
            setText('hub-seserahan-sub', sDone + ' / ' + sTotal + ' siap · ' + ui.formatRp(sActual, true));
            setBar('hub-seserahan-bar', sTotal ? Math.round((sDone / sTotal) * 100) : 0);

            setText('hub-rundown-sub', state.rundown.length + ' sesi acara terjadwal');

            setText('hub-couple-cpp', (state.cppName || '-') + (state.cppPhone ? ' · ' + state.cppPhone : ''));
            setText('hub-couple-cpw', (state.cpwName || '-') + (state.cpwPhone ? ' · ' + state.cpwPhone : ''));
            setText('hub-couple-venue', state.venueLocation || 'Belum ditentukan');
            setText('hub-couple-wo', state.woName || 'Belum ditentukan');
        }

        function renderExpenses(state, canWrite) {
            const totalAll = state.expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
            const totalBudgetPaid = state.budgetRows.reduce((s, r) => s + (Number(r.dibayar) || 0), 0);
            setText('expense-total-amount', ui.formatRp(totalAll, true));
            setText('expense-total-count', state.expenses.length + ' transaksi · Total Dibayar Budget: ' + ui.formatRp(totalBudgetPaid, true));

            const addBtn = document.getElementById('add-expense-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const filtered = state.expenses.filter((x) => {
                if (filters.expense === 'ALL') return true;
                return x.payment_type === filters.expense || x.event === filters.expense;
            });

            const list = document.getElementById('expenses-list');
            if (!list) return;

            if (!filtered.length) {
                list.innerHTML = '<div class="fp-glass-card p-6 text-center text-[13px] t-muted">Belum ada catatan pengeluaran. Ketuk + Catat untuk menambahkan DP atau pembayaran.</div>';
                return;
            }

            list.innerHTML = filtered.map((x) => (
                '<button type="button" data-open-expense="' + ui.esc(x.id) + '" class="fp-glass-card fp-glass-card-interactive w-full p-3.5 text-left">' +
                '<div class="flex items-start justify-between gap-2.5">' +
                '<div class="min-w-0 flex-1">' +
                '<div class="flex items-center gap-1.5 flex-wrap">' +
                '<span class="fp-badge fp-badge-mono">' + ui.esc(x.event || 'RESEPSI') + '</span>' +
                '<span class="fp-badge ' + statusBadgeClass(x.status) + '">' + ui.esc(x.payment_type || 'DP') + '</span>' +
                (x.synced_to_budget ? '<span class="fp-badge fp-badge-green">Masuk Budget</span>' : '') +
                '</div>' +
                '<p class="mt-1.5 text-[14px] font-bold t-primary truncate">' + ui.esc(x.item_name) + '</p>' +
                '<p class="text-[11.5px] t-muted truncate">' + ui.esc(x.category || 'LAINNYA') + (x.vendor_name ? ' · ' + ui.esc(x.vendor_name) : '') + '</p>' +
                '<p class="text-[10.5px] t-muted mt-0.5">' + ui.esc(ui.formatDateIndo(x.tx_date)) + ' · ' + ui.esc(x.payment_method || 'Transfer Bank') + '</p>' +
                '</div>' +
                '<div class="text-right shrink-0">' +
                '<p class="tabular-nums text-[14px] font-extrabold t-green">' + ui.formatRp(x.amount, true) + '</p>' +
                '<p class="text-[10px] font-semibold t-muted mt-0.5">' + ui.esc(x.status || 'Lunas') + '</p>' +
                '</div>' +
                '</div>' +
                '</button>'
            )).join('');
        }

        function renderKuaDocs(state, canWrite) {
            const total = state.kuaDocs.length;
            const done = state.kuaDocs.filter((d) => d.done).length;
            const pct = total ? Math.round((done / total) * 100) : 0;

            setText('kua-progress-text', done + ' dari ' + total + ' dokumen selesai');
            setText('kua-progress-pct', pct + '%');
            setBar('kua-progress-bar', pct);

            const addBtn = document.getElementById('add-kua-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const filtered = state.kuaDocs.filter((d) => {
                if (filters.kua === 'OPEN') return !d.done;
                if (filters.kua === 'DONE') return d.done;
                return true;
            });

            const list = document.getElementById('kua-list');
            if (!list) return;

            if (!filtered.length) {
                list.innerHTML = '<div class="fp-glass-card p-6 text-center text-[13px] t-muted">Tidak ada dokumen pada filter ini.</div>';
                return;
            }

            list.innerHTML = filtered.map((d) => {
                const st = d.status || (d.done ? 'Selesai' : 'Belum Diurus');
                return (
                    '<div class="fp-glass-card flex items-start gap-3 p-3.5">' +
                    '<input type="checkbox" aria-label="Tandai selesai: ' + ui.esc(d.doc_name) + '" data-toggle-kua="' + ui.esc(d.id) + '" ' +
                    (d.done ? 'checked ' : '') + (canWrite ? '' : 'disabled ') +
                    'class="mt-1 h-5 w-5 shrink-0 rounded accent-emerald-600">' +
                    '<button type="button" data-open-kua="' + ui.esc(d.id) + '" class="min-w-0 flex-1 text-left">' +
                    '<div class="flex items-center gap-1.5 flex-wrap">' +
                    '<span class="fp-badge fp-badge-mono">' + ui.esc(d.party || 'Berdua') + '</span>' +
                    '<span class="fp-badge ' + statusBadgeClass(st) + '">' + ui.esc(st) + '</span>' +
                    '</div>' +
                    '<p class="mt-1.5 text-[14px] ' + (d.done ? 't-muted line-through' : 'font-bold t-primary') + '">' + ui.esc(d.doc_name) + '</p>' +
                    (d.institution ? '<p class="mt-0.5 text-[11.5px] font-medium t-secondary">' + ui.esc(d.institution) + '</p>' : '') +
                    (d.requirement_note ? '<p class="mt-0.5 text-[11px] t-muted leading-snug">' + ui.esc(d.requirement_note) + '</p>' : '') +
                    '</button>' +
                    '</div>'
                );
            }).join('');
        }

        function renderSeserahan(state, canWrite) {
            const total = state.seserahan.length;
            const done = state.seserahan.filter((s) => s.done).length;
            const estTotal = state.seserahan.reduce((sum, s) => sum + (Number(s.est_price) || 0), 0);
            const actTotal = state.seserahan.reduce((sum, s) => sum + (Number(s.actual_price) || 0), 0);

            setText('seserahan-stat-count', done + ' / ' + total + ' Siap');
            setText('seserahan-stat-est', ui.formatRp(estTotal, true));
            setText('seserahan-stat-actual', ui.formatRp(actTotal, true));

            const addBtn = document.getElementById('add-seserahan-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const filtered = state.seserahan.filter((s) => {
                if (filters.seserahan === 'OPEN') return !s.done;
                if (filters.seserahan === 'DONE') return s.done;
                return true;
            });

            const list = document.getElementById('seserahan-list');
            if (!list) return;

            if (!filtered.length) {
                list.innerHTML = '<div class="fp-glass-card p-6 text-center text-[13px] t-muted">Tidak ada item seserahan pada filter ini.</div>';
                return;
            }

            list.innerHTML = filtered.map((s) => (
                '<div class="fp-glass-card flex items-start gap-3 p-3.5">' +
                '<input type="checkbox" aria-label="Tandai siap: ' + ui.esc(s.item_name || s.category) + '" data-toggle-seserahan="' + ui.esc(s.id) + '" ' +
                (s.done ? 'checked ' : '') + (canWrite ? '' : 'disabled ') +
                'class="mt-1 h-5 w-5 shrink-0 rounded accent-emerald-600">' +
                '<button type="button" data-open-seserahan="' + ui.esc(s.id) + '" class="min-w-0 flex-1 text-left">' +
                '<div class="flex items-center gap-1.5 flex-wrap">' +
                '<span class="fp-badge fp-badge-mono">' + ui.esc(String(s.category || '').toUpperCase()) + '</span>' +
                '<span class="fp-badge ' + statusBadgeClass(s.status) + '">' + ui.esc(s.status || 'Belum Beli') + '</span>' +
                '<span class="text-[10.5px] font-semibold t-muted">' + ui.esc(s.buyer || 'CPP') + '</span>' +
                '</div>' +
                '<p class="mt-1.5 text-[14px] ' + (s.done ? 't-muted line-through' : 'font-bold t-primary') + '">' + ui.esc(s.item_name || s.category) + '</p>' +
                '<div class="mt-1.5 flex items-center justify-between gap-2 text-[11px]">' +
                '<span class="t-muted">Est: <strong class="tabular-nums t-secondary">' + ui.formatRp(s.est_price, true) + '</strong></span>' +
                '<span class="t-muted">Aktual: <strong class="tabular-nums t-green">' + ui.formatRp(s.actual_price, true) + '</strong></span>' +
                '</div>' +
                (s.note ? '<p class="mt-1 text-[11px] t-muted">' + ui.esc(s.note) + '</p>' : '') +
                '</button>' +
                '</div>'
            )).join('');
        }

        function renderRundown(state, canWrite) {
            setText('rundown-date-label', ui.formatDateIndo(state.weddingDate));
            setText('rundown-venue-label', [state.venueLocation, state.woName ? 'WO: ' + state.woName : ''].filter(Boolean).join(' · ') || 'Atur gedung & WO di Setting');

            const addBtn = document.getElementById('add-rundown-btn');
            if (addBtn) addBtn.classList.toggle('hidden', !canWrite);

            const list = document.getElementById('rundown-list');
            if (!list) return;

            if (!state.rundown.length) {
                list.innerHTML = '<div class="fp-glass-card p-6 text-center text-[13px] t-muted">Belum ada sesi rundown. Ketuk + Sesi untuk menambah jadwal.</div>';
                return;
            }

            list.innerHTML = state.rundown.map((r) => (
                '<button type="button" data-open-rundown="' + ui.esc(r.id) + '" class="fp-glass-card fp-glass-card-interactive w-full p-3.5 text-left flex gap-3">' +
                '<div class="w-[62px] shrink-0 text-center rounded-xl bg-subtle py-2 px-1 flex flex-col justify-center">' +
                '<span class="tabular-nums text-[12px] font-extrabold t-primary leading-tight">' + ui.esc(r.start_time || '--:--') + '</span>' +
                '<span class="text-[9.5px] t-muted leading-none my-0.5">s/d</span>' +
                '<span class="tabular-nums text-[11px] font-semibold t-secondary leading-tight">' + ui.esc(r.end_time || '--:--') + '</span>' +
                '</div>' +
                '<div class="min-w-0 flex-1">' +
                '<div class="flex items-center gap-1.5 flex-wrap">' +
                (r.duration_label ? '<span class="fp-badge fp-badge-mono">' + ui.esc(r.duration_label) + '</span>' : '') +
                (r.location ? '<span class="text-[10.5px] font-semibold t-muted truncate">' + ui.esc(r.location) + '</span>' : '') +
                '</div>' +
                '<p class="mt-1 text-[13.5px] font-bold t-primary leading-snug">' + ui.esc(r.activity) + '</p>' +
                (r.pic || r.vendors ? '<p class="mt-0.5 text-[11px] font-medium t-secondary">' + ui.esc([r.pic ? 'PIC: ' + r.pic : '', r.vendors].filter(Boolean).join(' · ')) + '</p>' : '') +
                (r.notes ? '<p class="mt-0.5 text-[11px] t-muted leading-snug">' + ui.esc(r.notes) + '</p>' : '') +
                '</div>' +
                '</button>'
            )).join('');
        }

        function renderSettings(state, summary) {
            const canWrite = summary.membership && ['owner', 'admin', 'member'].includes(summary.membership.role);
            const setVal = (id, val) => {
                const el = document.getElementById(id);
                if (!el) return;
                el.disabled = !canWrite;
                if (document.activeElement !== el) el.value = val;
            };

            setVal('setting-couple-name', state.coupleName || '');
            setVal('setting-wedding-date', String(state.weddingDate || '').slice(0, 10));
            setVal('setting-cpp-name', state.cppName || '');
            setVal('setting-cpp-phone', state.cppPhone || '');
            setVal('setting-cpw-name', state.cpwName || '');
            setVal('setting-cpw-phone', state.cpwPhone || '');
            setVal('setting-venue', state.venueLocation || '');
            setVal('setting-wo', state.woName || '');
            setVal('setting-target-guests', state.targetGuestsLabel || '');

            const profileName = document.getElementById('setting-profile-name');
            const profileRole = document.getElementById('setting-profile-wrole');
            if (summary.membership) {
                if (profileName && document.activeElement !== profileName) profileName.value = summary.membership.display_name || '';
                if (profileRole && document.activeElement !== profileRole) {
                    profileRole.value = summary.membership.wedding_role === 'Mempelai Wanita' ? 'Mempelai Wanita' : 'Mempelai Pria';
                }
            }

            const membersList = document.getElementById('team-members-list');
            const members = (summary.members || []).filter((m) => m.status === 'active');
            setText('team-members-count', members.length + ' / 2');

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
