(function (global) {
    'use strict';

    const WPConfig = {
        APP_NAME: 'Wedding Planner',
        APP_VERSION: '2.0',
        WORKSPACE_ID: 'ws_sabil_imel',
        SUPABASE_URL: 'https://alsklibhowifvfkblxzg.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_dQuGPTYG2IaEjXsBLJes-w_lw7oQWyd',
        STORAGE_KEY_STATE: 'wp_sabil_imel_state_v4',
        STORAGE_KEY_THEME: 'wp_theme_mode_v1',
        STORAGE_KEY_PRIVACY: 'wp_privacy_mode_v1',
        STORAGE_KEY_NOTIF_READ: 'wp_notif_read_at_v1',
        DEFAULT_EVENTS: ['LAMARAN', 'AKAD', 'RESEPSI', 'HONEYMOON'],
        VENDOR_STATUSES: ['Belum Cari', 'Survey', 'DP', 'Deal / Kontrak', 'Lunas'],
        TASK_STATUSES: ['Belum Mulai', 'Proses', 'Selesai'],
        KUA_STATUSES: ['Belum Diurus', 'Proses', 'Selesai'],
        SESERAHAN_STATUSES: ['Belum Beli', 'Sudah Beli', 'Packing', 'Siap'],
        PAYMENT_TYPES: ['DP', 'Cicilan', 'Pelunasan', 'Tunai'],
        PAYMENT_METHODS: ['Transfer Bank', 'E-Wallet', 'QRIS', 'Tunai', 'Kartu Debit/Kredit'],
        DEFAULT_BUDGET_CATEGORIES: [
            { id: 'default_1', sortOrder: 1, event: 'RESEPSI', category: 'MAKE UP' },
            { id: 'default_2', sortOrder: 2, event: 'RESEPSI', category: 'MC + WO' },
            { id: 'default_3', sortOrder: 3, event: 'AKAD', category: 'PENGHULU' },
            { id: 'default_4', sortOrder: 4, event: 'RESEPSI', category: 'VENUE' },
            { id: 'default_5', sortOrder: 5, event: 'RESEPSI', category: 'DEKOR' },
            { id: 'default_6', sortOrder: 6, event: 'RESEPSI', category: 'FG PREWED + RESEPSI' },
            { id: 'default_7', sortOrder: 7, event: 'RESEPSI', category: 'CATERING' },
            { id: 'default_8', sortOrder: 8, event: 'RESEPSI', category: 'BAND' },
            { id: 'default_9', sortOrder: 9, event: 'AKAD', category: 'CINCIN' },
            { id: 'default_10', sortOrder: 10, event: 'RESEPSI', category: 'SOVENIR' },
            { id: 'default_11', sortOrder: 11, event: 'AKAD', category: 'HANTARAN' },
            { id: 'default_12', sortOrder: 12, event: 'RESEPSI', category: 'PENGINAPAN' },
            { id: 'default_13', sortOrder: 13, event: 'RESEPSI', category: 'KENDARAAN' },
            { id: 'default_14', sortOrder: 14, event: 'AKAD', category: 'MAHAR' },
            { id: 'default_15', sortOrder: 15, event: 'RESEPSI', category: 'UNDANGAN DIGITAL' },
            { id: 'default_16', sortOrder: 16, event: 'RESEPSI', category: 'HENNA' },
            { id: 'default_17', sortOrder: 17, event: 'RESEPSI', category: 'CAKE' },
            { id: 'default_18', sortOrder: 18, event: 'RESEPSI', category: 'SOUND SYSTEM' },
            { id: 'default_19', sortOrder: 19, event: 'AKAD', category: 'ADMINISTRASI KUA' },
            { id: 'default_20', sortOrder: 20, event: 'RESEPSI', category: 'DANA DARURAT' }
        ],
        DEFAULT_TASKS: [
            { id: 'tl_01', sort_order: 1, title: 'Pertemuan kedua keluarga besar', stage: 'Lamaran', vendor: 'Berdua & Keluarga', status: 'Selesai', target_date: '', note: 'Menentukan tanggal perkiraan & kesepakatan adat', done: true, updated_by_name: '' },
            { id: 'tl_02', sort_order: 2, title: 'Menentukan target anggaran total & estimasi tamu', stage: 'Umum', vendor: 'Berdua', status: 'Proses', target_date: '', note: 'Budget Rp 100 Juta, 350 Undangan', done: false, updated_by_name: '' },
            { id: 'tl_03', sort_order: 3, title: 'Booking Venue / Gedung & Katering', stage: 'Resepsi', vendor: 'Berdua', status: 'Belum Mulai', target_date: '', note: '', done: false, updated_by_name: '' },
            { id: 'tl_04', sort_order: 4, title: 'Memilih & Booking Wedding Organizer (WO)', stage: 'Resepsi', vendor: 'Berdua', status: 'Belum Mulai', target_date: '', note: '', done: false, updated_by_name: '' },
            { id: 'tl_05', sort_order: 5, title: 'Booking MUA & Fitting Busana Awal Pengantin', stage: 'Resepsi', vendor: 'Wanita', status: 'Belum Mulai', target_date: '', note: '', done: false, updated_by_name: '' }
        ],
        WEDDING_ROLES: [
            'Mempelai Pria',
            'Mempelai Wanita'
        ],
        AVATAR_COLORS: [
            '#111318',
            '#16A34A',
            '#D97706',
            '#DC2626',
            '#2563EB',
            '#7C3AED'
        ],
        TAB_META: {
            home: { title: 'Barra & Imel', badge: 'Beranda', subtitle: 'Wedding Planner' },
            budget: { title: 'Budget & Vendor', badge: 'Anggaran', subtitle: '4 Event & Data Vendor' },
            tasks: { title: 'Tugas', badge: 'Timeline', subtitle: 'Checklist Persiapan' },
            guests: { title: 'Tamu', badge: 'RSVP', subtitle: 'Daftar Undangan' },
            planner: { title: 'Planner', badge: 'Modul', subtitle: 'Pengeluaran, KUA, Seserahan & Rundown' },
            expenses: { title: 'Pengeluaran', badge: 'Transaksi', subtitle: 'Otomatis terhitung ke Budget', parent: 'planner' },
            kua: { title: 'Syarat Nikah', badge: 'KUA', subtitle: 'Dokumen CPP & CPW', parent: 'planner' },
            seserahan: { title: 'Seserahan', badge: 'Mahar', subtitle: 'Daftar Belanja & Packing', parent: 'planner' },
            rundown: { title: 'Rundown', badge: 'Hari H', subtitle: 'Susunan Acara Menit per Menit', parent: 'planner' },
            setting: { title: 'Setting', badge: 'Profil', subtitle: 'Data Pernikahan & Akun' }
        }
    };

    global.WPConfig = WPConfig;
})(typeof window !== 'undefined' ? window : globalThis);
