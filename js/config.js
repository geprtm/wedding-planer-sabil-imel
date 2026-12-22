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
        DEFAULT_EVENTS: ['LAM', 'AKAD', 'RESEPSI', 'HONEYMOON'],
        DEFAULT_BUDGET_CATEGORIES: [
            { id: 'default_1', sortOrder: 1, event: 'RESEPSI', category: 'Make Up' },
            { id: 'default_2', sortOrder: 2, event: 'RESEPSI', category: 'MC + WO' },
            { id: 'default_3', sortOrder: 3, event: 'AKAD', category: 'Penghulu' },
            { id: 'default_4', sortOrder: 4, event: 'RESEPSI', category: 'venue' },
            { id: 'default_5', sortOrder: 5, event: 'RESEPSI', category: 'dekor' },
            { id: 'default_6', sortOrder: 6, event: 'RESEPSI', category: 'fg prewed + resepsi' },
            { id: 'default_7', sortOrder: 7, event: 'RESEPSI', category: 'catering' },
            { id: 'default_8', sortOrder: 8, event: 'RESEPSI', category: 'band' },
            { id: 'default_9', sortOrder: 9, event: 'AKAD', category: 'cincin' },
            { id: 'default_10', sortOrder: 10, event: 'RESEPSI', category: 'sovenir' },
            { id: 'default_11', sortOrder: 11, event: 'AKAD', category: 'hantaran' },
            { id: 'default_12', sortOrder: 12, event: 'RESEPSI', category: 'penginapan' },
            { id: 'default_13', sortOrder: 13, event: 'RESEPSI', category: 'kendaraan' },
            { id: 'default_14', sortOrder: 14, event: 'AKAD', category: 'Mahar' },
            { id: 'default_15', sortOrder: 15, event: 'RESEPSI', category: 'Undangan Digital' },
            { id: 'default_16', sortOrder: 16, event: 'RESEPSI', category: 'Henna' },
            { id: 'default_17', sortOrder: 17, event: 'RESEPSI', category: 'cake' }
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
            'Mempelai Wanita',
            'Keluarga Pria',
            'Keluarga Wanita',
            'WO / Panitia'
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
            home: { title: 'SABIL & IMEL', badge: 'BERANDA', subtitle: 'Wedding Planner' },
            budget: { title: 'BUDGET', badge: 'ANGGARAN', subtitle: '4 Event & 17 Kategori' },
            tasks: { title: 'TUGAS', badge: 'CHECKLIST', subtitle: 'Progres Persiapan' },
            guests: { title: 'TAMU', badge: 'RSVP', subtitle: 'Daftar Undangan' },
            setting: { title: 'SETTING', badge: 'TIM & CLOUD', subtitle: 'Pengaturan Workspace' }
        }
    };

    global.WPConfig = WPConfig;
})(typeof window !== 'undefined' ? window : globalThis);
