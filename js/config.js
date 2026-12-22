(function (global) {
    'use strict';

    const WPConfig = {
        APP_NAME: 'Wedding Planner',
        APP_VERSION: '1.0',
        WORKSPACE_ID: 'ws_sabil_imel',
        SUPABASE_URL: 'https://alsklibhowifvfkblxzg.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_dQuGPTYG2IaEjXsBLJes-w_lw7oQWyd',
        STORAGE_KEY_STATE: 'wp_sabil_imel_state_v3',
        STORAGE_KEY_THEME: 'wp_theme_mode_v1',
        STORAGE_KEY_PRIVACY: 'wp_privacy_mode_v1',
        STORAGE_KEY_NOTIF_READ: 'wp_notif_read_at_v1',
        DEFAULT_EVENTS: ['LAMARAN', 'AKAD', 'RESEPSI', 'HONEYMOON'],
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
            { id: 'default_17', sortOrder: 17, event: 'RESEPSI', category: 'CAKE' }
        ],
        DEFAULT_TASKS: [
            { id: 't1', title: 'Tentukan tanggal & lokasi lamaran', stage: 'Lamaran', vendor: '', target_date: '', note: '', done: false, updated_by_name: '' },
            { id: 't2', title: 'Daftar ke KUA & lengkapi berkas administrasi', stage: 'Akad', vendor: '', target_date: '', note: '', done: false, updated_by_name: '' },
            { id: 't3', title: 'Siapkan mahar & cincin nikah', stage: 'Akad', vendor: '', target_date: '', note: '', done: false, updated_by_name: '' },
            { id: 't4', title: 'Booking venue & catering utama', stage: 'Resepsi', vendor: '', target_date: '', note: '', done: false, updated_by_name: '' },
            { id: 't5', title: 'Finalisasi daftar tamu & sebar undangan digital', stage: 'Resepsi', vendor: '', target_date: '', note: '', done: false, updated_by_name: '' }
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
            budget: { title: 'Budget', badge: 'Anggaran', subtitle: '4 Event & Kategori' },
            tasks: { title: 'Tugas', badge: 'Checklist', subtitle: 'Progres Persiapan' },
            guests: { title: 'Tamu', badge: 'RSVP', subtitle: 'Daftar Undangan' },
            setting: { title: 'Setting', badge: 'Pengaturan', subtitle: 'Profil & Data' }
        }
    };

    global.WPConfig = WPConfig;
})(typeof window !== 'undefined' ? window : globalThis);
