-- ============================================================================
-- WEDDING PLANNER (BARRA & IMEL) - SUPABASE SCHEMA, RLS, REALTIME & SEED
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
    owner_id uuid references auth.users(id) on delete set null,
    max_members integer not null default 10 check (max_members between 1 and 20),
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
    wedding_role text not null default 'Tim',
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

create table if not exists public.wp_budget (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    is_default boolean not null default false,
    sort_order integer not null default 0,
    event text not null,
    category text not null,
    vendor text not null default '',
    contact text not null default '',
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

create table if not exists public.wp_tasks (
    id text primary key,
    workspace_id text not null references public.wp_workspaces(id) on delete cascade,
    title text not null,
    stage text not null default 'Umum',
    vendor text not null default '',
    target_date date,
    note text not null default '',
    done boolean not null default false,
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
    type text not null check (type in ('budget', 'task', 'guest', 'setting')),
    title text not null,
    message text not null,
    actor_id uuid references auth.users(id) on delete set null,
    actor_name text not null default '',
    ref_id text not null default '',
    created_at timestamptz not null default now()
);
