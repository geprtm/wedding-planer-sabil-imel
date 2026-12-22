-- ============================================================================
-- WEDDING PLANNER (BARRA & IMEL) v2.0 - SUPABASE SCHEMA, RLS & REALTIME
-- Sudah diterapkan ke proyek Supabase: Wedding Planner (alsklibhowifvfkblxzg)
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.wp_workspaces (
    id text primary key,
    couple_name text not null default 'Barra dan Imel',
    wedding_date date not null default '2027-09-12',
    total_budget bigint not null default 0 check (total_budget >= 0),
    cpp_name text not null default 'Salsabil Barra Ulhaq',
    cpp_phone text not null default '0812-3455-5282',
    cpw_name text not null default 'Imel Wahdaniah S.M',
    cpw_phone text not null default '0821-4329-7010',
    venue_location text not null default '',
    wo_name text not null default '',
    target_guests_label text not null default '350 Undangan (1.200 Pax)',
    owner_id uuid references auth.users(id) on delete set null,
    max_members integer not null default 2 check (max_members between 1 and 20),
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create table if not exists public.wp_members (
    id uuid primary key default gen_random_uuid(),
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    email text not null default '',
    display_name text not null default '',
    role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
    wedding_role text not null default 'Pengantin',
    avatar_color text not null default '#111318',
    status text not null default 'active' check (status in ('active', 'revoked')),
    joined_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (workspace_id, user_id)
);

create table if not exists public.wp_events (
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    name text not null,
    budget bigint not null default 0 check (budget >= 0),
    sort_order integer not null default 0,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1),
    primary key (workspace_id, name)
);

-- Unified Budget + Vendor card
create table if not exists public.wp_budget (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    is_default boolean not null default false,
    sort_order integer not null default 0,
    event text not null,
    category text not null,
    vendor text not null default '',
    package_name text not null default '',
    contact text not null default '',
    tm_schedule text not null default '',
    vendor_status text not null default 'Belum Cari'
        check (vendor_status in ('Belum Cari', 'Survey', 'DP', 'Deal / Kontrak', 'Lunas')),
    note text not null default '',
    disiapkan bigint not null default 0 check (disiapkan >= 0),
    aktual bigint not null default 0 check (aktual >= 0),
    dibayar bigint not null default 0 check (dibayar >= 0),
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

-- Transaction ledger; synced_to_budget tracks whether amount is added into wp_budget.dibayar
create table if not exists public.wp_expenses (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    tx_date date not null default current_date,
    event text not null default 'RESEPSI',
    category text not null default '',
    budget_id text references public.wp_budget(id) on delete set null,
    item_name text not null,
    vendor_name text not null default '',
    payment_type text not null default 'DP'
        check (payment_type in ('DP', 'Cicilan', 'Pelunasan', 'Tunai')),
    amount bigint not null default 0 check (amount >= 0),
    payment_method text not null default '',
    status text not null default 'Lunas'
        check (status in ('Lunas', 'Pending')),
    synced_to_budget boolean not null default false,
    note text not null default '',
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create index if not exists idx_wp_expenses_budget_id on public.wp_expenses(budget_id);

create table if not exists public.wp_tasks (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    title text not null,
    stage text not null default 'Umum',
    vendor text not null default '',
    target_date date,
    status text not null default 'Belum Mulai',
    sort_order integer not null default 0,
    note text not null default '',
    done boolean not null default false,
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create table if not exists public.wp_kua_docs (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    sort_order integer not null default 0,
    doc_name text not null,
    party text not null default 'Keduanya',
    institution text not null default '',
    requirement_note text not null default '',
    status text not null default 'Belum Diurus',
    done boolean not null default false,
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create table if not exists public.wp_seserahan (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    sort_order integer not null default 0,
    category text not null default 'Seserahan',
    item_name text not null,
    buyer text not null default 'Pihak Pria',
    est_price bigint not null default 0 check (est_price >= 0),
    actual_price bigint not null default 0 check (actual_price >= 0),
    status text not null default 'Belum Dibeli',
    note text not null default '',
    done boolean not null default false,
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create table if not exists public.wp_rundown (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    sort_order integer not null default 0,
    start_time text not null default '',
    end_time text not null default '',
    duration_label text not null default '',
    activity text not null,
    location text not null default '',
    pic text not null default '',
    vendors text not null default '',
    notes text not null default '',
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create table if not exists public.wp_guests (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    name text not null,
    category text not null default 'Keluarga Pria',
    event text not null default 'RESEPSI',
    phone text not null default '',
    status text not null default 'Belum Konfirmasi' check (status in ('Belum Konfirmasi', 'Hadir', 'Ragu-ragu', 'Tidak Hadir')),
    sent boolean not null default false,
    created_by uuid references auth.users(id) on delete set null,
    updated_by uuid references auth.users(id) on delete set null,
    updated_by_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    version integer not null default 1 check (version >= 1)
);

create table if not exists public.wp_notifications (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    type text not null check (type in ('budget', 'expense', 'vendor', 'task', 'kua', 'seserahan', 'rundown', 'guest', 'setting')),
    title text not null,
    message text not null,
    actor_id uuid references auth.users(id) on delete set null,
    actor_name text not null default '',
    ref_id text not null default '',
    created_at timestamptz not null default now()
);

-- Catatan:
-- - Seluruh tabel di atas memakai Row Level Security (RLS) berbasis anggota workspace aktif (`private.is_wp_member`).
-- - Semua tabel terdaftar di publication `supabase_realtime`.
-- - RPC `public.bootstrap_wedding_workspace` menangani inisialisasi akun pengantin (maks 2 anggota).
-- - RPC `public.reset_wp_values` mereset nominal anggaran/vendor, menghapus pengeluaran & tamu, serta mereset progres tugas/KUA/seserahan.
