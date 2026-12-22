(function (global) {
    'use strict';

    let toastTimer = null;
    let liveNotifTimer = null;
    let liveNotifAction = null;
    let activeTab = 'home';

    function uid(prefix) {
        const p = prefix || 'id';
        return p + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    }

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function parseRupiah(val) {
        if (typeof val === 'number') return Math.max(0, Math.floor(val));
        const digits = String(val || '').replace(/[^\d]/g, '');
        return digits ? parseInt(digits, 10) : 0;
    }

    function formatDot(num) {
        const n = parseRupiah(num);
        return n ? n.toLocaleString('id-ID') : '0';
    }

    function formatRp(num, maskIfPrivate) {
        if (maskIfPrivate && isPrivacyEnabled()) return 'Rp •••••••';
        const val = Number(num) || 0;
        const formatted = Math.abs(val).toLocaleString('id-ID');
        return val < 0 ? '-Rp ' + formatted : 'Rp ' + formatted;
    }

    function humanRupiah(num) {
        const n = parseRupiah(num);
        if (n === 0) return 'Rp 0';
        if (n >= 1e9) return (n / 1e9).toFixed(n % 1e9 === 0 ? 0 : 2).replace('.', ',') + ' Miliar';
        if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 2).replace('.', ',') + ' Juta';
        if (n >= 1e3) return (n / 1e3).toFixed(n % 1e3 === 0 ? 0 : 1).replace('.', ',') + ' Ribu';
        return 'Rp ' + n;
    }

    function formatDateIndo(dateStr) {
        if (!dateStr) return '-';
        const clean = String(dateStr).slice(0, 10);
        const d = new Date(clean + 'T00:00:00');
        if (isNaN(d.getTime())) return dateStr;
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    function formatRelativeTime(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
        if (diffSec < 60) return 'Baru saja';
        if (diffSec < 3600) return Math.floor(diffSec / 60) + ' mnt lalu';
        if (diffSec < 86400) return Math.floor(diffSec / 3600) + ' jam lalu';
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    }

    function getInitials(name) {
        const parts = String(name || 'W').trim().split(/\s+/);
        return ((parts[0] && parts[0][0]) || 'W').toUpperCase() + (parts[1] && parts[1][0] ? parts[1][0].toUpperCase() : '');
    }

    function normalizeWaPhone(phone) {
        const digits = String(phone || '').replace(/[^\d]/g, '');
        if (!digits) return '';
        if (digits.startsWith('0')) return '62' + digits.slice(1);
        if (digits.startsWith('62')) return digits;
        return '62' + digits;
    }

    /* ---------------- Theme Engine (Sistem / Terang / Gelap) ---------------- */
    function getThemeMode() {
        try {
            return localStorage.getItem(global.WPConfig.STORAGE_KEY_THEME) || 'system';
        } catch (err) {
            return 'system';
        }
    }

    function applyTheme(mode) {
        const nextMode = mode || getThemeMode();
        try {
            localStorage.setItem(global.WPConfig.STORAGE_KEY_THEME, nextMode);
        } catch (err) {}

        const prefersDark = global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches;
        const resolved = nextMode === 'dark' || (nextMode === 'system' && prefersDark) ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', resolved);

        const meta = document.getElementById('meta-theme-color');
        if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0B0C10' : '#F5F6F8');

        const labels = { system: 'Ikuti HP', light: 'Terang', dark: 'Gelap' };
        document.querySelectorAll('[data-theme-mode]').forEach((btn) => {
            const active = btn.dataset.themeMode === nextMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        const hintEl = document.getElementById('drawer-theme-hint');
        if (hintEl) hintEl.textContent = labels[nextMode] || 'Ikuti HP';
    }

    /* ---------------- Privacy Masking ---------------- */
    function isPrivacyEnabled() {
        try {
            return localStorage.getItem(global.WPConfig.STORAGE_KEY_PRIVACY) === '1';
        } catch (err) {
            return false;
        }
    }

    function togglePrivacy() {
        const next = !isPrivacyEnabled();
        try {
            localStorage.setItem(global.WPConfig.STORAGE_KEY_PRIVACY, next ? '1' : '0');
        } catch (err) {}
        syncPrivacyButtonUI();
        return next;
    }

    function syncPrivacyButtonUI() {
        const hidden = isPrivacyEnabled();
        const openIcon = document.getElementById('icon-eye-open');
        const closedIcon = document.getElementById('icon-eye-closed');
        const btn = document.getElementById('btn-toggle-privacy');
        if (openIcon) openIcon.classList.toggle('hidden', hidden);
        if (closedIcon) closedIcon.classList.toggle('hidden', !hidden);
        if (btn) btn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
    }

    /* ---------------- Toast & Live Banner ---------------- */
    function showToast(msg, isError) {
        const wrap = document.getElementById('toast-notification');
        const txt = document.getElementById('toast-text');
        const dot = document.getElementById('toast-dot');
        if (!wrap || !txt) return;
        txt.textContent = msg;
        if (dot) {
            dot.style.background = isError ? '#EF4444' : '#22C55E';
        }
        wrap.classList.remove('opacity-0', '-translate-y-2');
        wrap.classList.add('opacity-100', 'translate-y-0');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            wrap.classList.remove('opacity-100', 'translate-y-0');
            wrap.classList.add('opacity-0', '-translate-y-2');
        }, 2300);
    }

    function showLiveNotif(title, body, onClick) {
        const banner = document.getElementById('live-notif-banner');
        const titleEl = document.getElementById('live-notif-title');
        const bodyEl = document.getElementById('live-notif-body');
        if (!banner || !titleEl || !bodyEl) return;
        titleEl.textContent = title;
        bodyEl.textContent = body;
        liveNotifAction = typeof onClick === 'function' ? onClick : null;
        banner.classList.add('show');
        clearTimeout(liveNotifTimer);
        liveNotifTimer = setTimeout(() => {
            banner.classList.remove('show');
        }, 4200);
    }

    /* ---------------- Drawer & Modals ---------------- */
    function openDrawer() {
        const overlay = document.getElementById('nav-drawer-overlay');
        if (!overlay) return;
        overlay.classList.add('open');
        overlay.setAttribute('aria-hidden', 'false');
    }

    function closeDrawer() {
        const overlay = document.getElementById('nav-drawer-overlay');
        if (!overlay) return;
        overlay.classList.remove('open');
        overlay.setAttribute('aria-hidden', 'true');
    }

    function openModal(modalId) {
        const el = typeof modalId === 'string' ? document.getElementById(modalId) : modalId;
        if (!el) return;
        el.classList.remove('hidden');
        requestAnimationFrame(() => {
            el.classList.add('is-open');
        });
    }

    function closeModal(modalId) {
        const el = typeof modalId === 'string' ? document.getElementById(modalId) : modalId;
        if (!el) return;
        el.classList.remove('is-open');
        setTimeout(() => {
            if (!el.classList.contains('is-open')) {
                el.classList.add('hidden');
            }
        }, 220);
    }

    function closeTopmostOverlay() {
        const drawer = document.getElementById('nav-drawer-overlay');
        if (drawer && drawer.classList.contains('open')) {
            closeDrawer();
            return true;
        }
        const modals = Array.from(document.querySelectorAll('.fp-modal-backdrop.is-open'));
        if (modals.length > 0) {
            closeModal(modals[modals.length - 1]);
            return true;
        }
        return false;
    }

    /* ---------------- Tab Switching & Compact Nav on Scroll ---------------- */
    function switchTab(tabId) {
        const meta = global.WPConfig.TAB_META[tabId] || global.WPConfig.TAB_META.home;
        const navKey = meta.parent || tabId;
        activeTab = tabId;

        document.querySelectorAll('.wp-screen').forEach((sec) => {
            sec.classList.toggle('hidden', sec.id !== 'view-' + tabId);
        });

        document.querySelectorAll('.ios-tab-item').forEach((btn) => {
            const isActive = btn.dataset.screen === navKey;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-current', isActive ? 'page' : 'false');
        });

        document.querySelectorAll('.drawer-nav-item').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.drawerScreen === tabId);
        });

        const titleEl = document.getElementById('main-header-title');
        const badgeEl = document.getElementById('main-header-badge');
        const subEl = document.getElementById('main-header-subtitle');
        if (titleEl) titleEl.textContent = meta.title;
        if (badgeEl) badgeEl.textContent = meta.badge;
        if (subEl) subEl.textContent = meta.subtitle;

        const menuBtn = document.getElementById('btn-open-drawer');
        const backBtn = document.getElementById('btn-header-back');
        const showBack = Boolean(meta.parent);
        if (menuBtn) menuBtn.classList.toggle('hidden', showBack);
        if (backBtn) {
            backBtn.classList.toggle('hidden', !showBack);
            backBtn.dataset.backTarget = meta.parent || 'home';
        }

        const activeScreen = document.getElementById('view-' + tabId);
        if (activeScreen) activeScreen.scrollTop = 0;
        resetCompactNav();
    }

    function resetCompactNav() {
        const top = document.getElementById('ios-top-header');
        const tabWrap = document.getElementById('ios-floating-tabbar-wrap');
        if (top) top.classList.remove('nav-compact');
        if (tabWrap) tabWrap.classList.remove('nav-compact');
    }

    function bindScrollCompact() {
        let lastTop = 0;
        document.querySelectorAll('.wp-screen').forEach((el) => {
            el.addEventListener('scroll', () => {
                const curr = el.scrollTop;
                const top = document.getElementById('ios-top-header');
                const tabWrap = document.getElementById('ios-floating-tabbar-wrap');
                const compact = curr > 40 && curr > lastTop;
                if (top) top.classList.toggle('nav-compact', curr > 18);
                if (tabWrap) tabWrap.classList.toggle('nav-compact', compact);
                lastTop = curr <= 0 ? 0 : curr;
            }, { passive: true });
        });
    }

    function startDesktopClock() {
        const el = document.getElementById('desktop-clock');
        if (!el) return;
        const tick = () => {
            const now = new Date();
            el.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        };
        tick();
        setInterval(tick, 15000);
    }

    function bindPullToRefresh(onRefresh) {
        const wrap = document.getElementById('wp-ptr-wrap');
        const icon = document.getElementById('wp-ptr-icon');
        const textEl = document.getElementById('wp-ptr-text');
        if (!wrap || !icon || !textEl || typeof onRefresh !== 'function') return;

        const TRIGGER_PX = 54;
        const MAX_PULL = 82;
        let isRefreshing = false;
        let dragging = false;
        let activeScroller = null;
        let startY = 0;
        let pullDist = 0;
        let rafPending = false;

        function paintPull() {
            rafPending = false;
            wrap.style.height = pullDist + 'px';
            wrap.style.opacity = String(Math.min(1, pullDist / 36));
            icon.style.transform = 'rotate(' + Math.round(pullDist * 4.5) + 'deg)';
            textEl.textContent = pullDist >= TRIGGER_PX ? 'Lepas untuk perbarui' : 'Tarik untuk perbarui';
        }

        function resetPull() {
            wrap.classList.remove('ptr-dragging', 'ptr-refreshing');
            wrap.style.height = '0px';
            wrap.style.opacity = '0';
            icon.style.transform = 'rotate(0deg)';
            pullDist = 0;
            activeScroller = null;
        }

        function startPull(scroller, clientY) {
            if (isRefreshing || scroller.scrollTop > 1) return;
            dragging = true;
            activeScroller = scroller;
            startY = clientY;
            pullDist = 0;
            wrap.classList.add('ptr-dragging');
        }

        function movePull(clientY) {
            if (!dragging || isRefreshing || !activeScroller) return;
            if (activeScroller.scrollTop > 1) {
                dragging = false;
                resetPull();
                return;
            }
            const delta = clientY - startY;
            if (delta <= 0) {
                if (pullDist !== 0) {
                    pullDist = 0;
                    if (!rafPending) { rafPending = true; requestAnimationFrame(paintPull); }
                }
                return;
            }
            pullDist = Math.min(MAX_PULL, delta * 0.45);
            if (!rafPending) { rafPending = true; requestAnimationFrame(paintPull); }
        }

        async function endPull() {
            if (!dragging) return;
            dragging = false;
            wrap.classList.remove('ptr-dragging');

            if (pullDist >= TRIGGER_PX && !isRefreshing) {
                isRefreshing = true;
                wrap.classList.add('ptr-refreshing');
                wrap.style.height = '48px';
                wrap.style.opacity = '1';
                textEl.textContent = 'Memperbarui...';
                const startTs = Date.now();
                try {
                    await onRefresh();
                    const elapsed = Date.now() - startTs;
                    if (elapsed < 420) {
                        await new Promise((r) => setTimeout(r, 420 - elapsed));
                    }
                } finally {
                    isRefreshing = false;
                    resetPull();
                }
            } else {
                resetPull();
            }
        }

        document.querySelectorAll('.wp-screen').forEach((scroller) => {
            scroller.addEventListener('touchstart', (e) => {
                if (e.touches && e.touches.length === 1) startPull(scroller, e.touches[0].clientY);
            }, { passive: true });
            scroller.addEventListener('touchmove', (e) => {
                if (dragging && e.touches && e.touches.length === 1) movePull(e.touches[0].clientY);
            }, { passive: true });
            scroller.addEventListener('touchend', endPull, { passive: true });
            scroller.addEventListener('touchcancel', endPull, { passive: true });

            scroller.addEventListener('mousedown', (e) => {
                if (e.button === 0 && !e.target.closest('button, input, select, textarea, a, label')) {
                    startPull(scroller, e.clientY);
                }
            });
        });

        window.addEventListener('mousemove', (e) => {
            if (dragging) movePull(e.clientY);
        });
        window.addEventListener('mouseup', () => {
            if (dragging) endPull();
        });
    }

    function bindGlobalUIEvents() {
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeTopmostOverlay();
        });

        const notifCard = document.getElementById('live-notif-card');
        if (notifCard) {
            notifCard.addEventListener('click', () => {
                const banner = document.getElementById('live-notif-banner');
                if (banner) banner.classList.remove('show');
                if (liveNotifAction) liveNotifAction();
            });
        }

        if (global.matchMedia) {
            const mq = global.matchMedia('(prefers-color-scheme: dark)');
            if (mq.addEventListener) {
                mq.addEventListener('change', () => {
                    if (getThemeMode() === 'system') applyTheme('system');
                });
            }
        }
    }

    global.WPUi = {
        uid,
        esc,
        parseRupiah,
        formatDot,
        formatRp,
        humanRupiah,
        formatDateIndo,
        formatRelativeTime,
        getInitials,
        normalizeWaPhone,
        getThemeMode,
        applyTheme,
        isPrivacyEnabled,
        togglePrivacy,
        syncPrivacyButtonUI,
        showToast,
        showLiveNotif,
        openDrawer,
        closeDrawer,
        openModal,
        closeModal,
        closeTopmostOverlay,
        switchTab,
        getActiveTab: () => activeTab,
        bindScrollCompact,
        bindPullToRefresh,
        startDesktopClock,
        bindGlobalUIEvents
    };
})(typeof window !== 'undefined' ? window : globalThis);
