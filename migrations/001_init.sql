-- =============================================================================
-- Hinglish AI Learning Assistant - initial schema
-- Target: Supabase PostgreSQL
-- Run via:  python scripts/apply_migrations.py   (or the Supabase SQL editor)
-- =============================================================================

-- UUID generation -----------------------------------------------------------
create extension if not exists "pgcrypto";

-- =============================================================================
-- users
-- =============================================================================
create table if not exists users (
    id          uuid primary key default gen_random_uuid(),
    email       text unique,
    created_at  timestamptz not null default now()
);

-- =============================================================================
-- conversations
-- =============================================================================
create table if not exists conversations (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references users(id) on delete cascade,
    title         text not null default 'New conversation',
    subject       text not null,
    student_level text not null,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);

create index if not exists ix_conversations_user_id on conversations (user_id);
create index if not exists ix_conversations_updated_at on conversations (updated_at desc);

-- =============================================================================
-- messages
-- =============================================================================
create table if not exists messages (
    id              uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references conversations(id) on delete cascade,
    role            text not null check (role in ('user', 'assistant')),
    content         text not null,
    model_mode      text not null default 'live',
    created_at      timestamptz not null default now()
);

create index if not exists ix_messages_conversation_id on messages (conversation_id);

-- =============================================================================
-- feedback  (one row per assistant message; rating can be changed via upsert)
-- =============================================================================
create table if not exists feedback (
    id            uuid primary key default gen_random_uuid(),
    message_id    uuid not null references messages(id) on delete cascade,
    rating        smallint not null default 0 check (rating in (-1, 0, 1)),
    feedback_type text,
    created_at    timestamptz not null default now(),
    constraint uq_feedback_message_id unique (message_id)
);

create index if not exists ix_feedback_message_id on feedback (message_id);

-- =============================================================================
-- model_logs  (latency / token / cost telemetry per answer)
-- =============================================================================
create table if not exists model_logs (
    id             uuid primary key default gen_random_uuid(),
    message_id     uuid not null references messages(id) on delete cascade,
    provider       text not null,
    model_name     text not null,
    latency_ms     integer not null default 0,
    token_usage    jsonb,
    estimated_cost numeric(12, 6),
    status         text not null default 'success',
    created_at     timestamptz not null default now(),
    constraint uq_model_logs_message_id unique (message_id)
);

create index if not exists ix_model_logs_message_id on model_logs (message_id);
create index if not exists ix_model_logs_created_at on model_logs (created_at desc);

-- =============================================================================
-- evaluation_results
-- =============================================================================
create table if not exists evaluation_results (
    id              uuid primary key default gen_random_uuid(),
    dataset_version text not null,
    model_version   text not null,
    metric_name     text not null,
    metric_value    numeric(12, 4) not null,
    evaluation_date timestamptz not null default now()
);

create index if not exists ix_eval_dataset_model
    on evaluation_results (dataset_version, model_version);

-- =============================================================================
-- saved_doubts  (personal revision list - stretch feature)
-- =============================================================================
create table if not exists saved_doubts (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references users(id) on delete cascade,
    message_id uuid not null references messages(id) on delete cascade,
    note       text,
    created_at timestamptz not null default now(),
    constraint uq_saved_doubt unique (user_id, message_id)
);

create index if not exists ix_saved_doubts_user_id on saved_doubts (user_id);

-- =============================================================================
-- updated_at maintenance for conversations
-- =============================================================================
create or replace function set_updated_at()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

drop trigger if exists trg_conversations_updated_at on conversations;
create trigger trg_conversations_updated_at
    before update on conversations
    for each row execute function set_updated_at();

-- =============================================================================
-- Row Level Security
-- -----------------------------------------------------------------------------
-- The FastAPI backend connects with a privileged role (service role) and
-- additionally enforces per-user isolation in application queries. RLS below
-- is defence-in-depth: it protects the tables from *direct* Supabase client
-- (PostgREST) access using the anon/authenticated keys.
--
-- Two access patterns are supported:
--   1. Supabase Auth: policies key off auth.uid().
--   2. Anonymous MVP backend: the API sets the session GUC
--      `app.current_user_id` per request; policies key off that value.
-- =============================================================================

alter table conversations     enable row level security;
alter table messages          enable row level security;
alter table feedback          enable row level security;
alter table model_logs        enable row level security;
alter table saved_doubts      enable row level security;
alter table evaluation_results enable row level security;

-- Helper: resolve the effective user id for the current request.
create or replace function current_app_user_id()
returns uuid as $$
begin
    return nullif(current_setting('app.current_user_id', true), '')::uuid;
exception when others then
    return null;
end;
$$ language plpgsql stable;

-- conversations -------------------------------------------------------------
drop policy if exists conversations_owner_select on conversations;
create policy conversations_owner_select on conversations
    for select using (
        user_id = coalesce(auth.uid(), current_app_user_id())
    );

drop policy if exists conversations_owner_insert on conversations;
create policy conversations_owner_insert on conversations
    for insert with check (
        user_id = coalesce(auth.uid(), current_app_user_id())
    );

drop policy if exists conversations_owner_update on conversations;
create policy conversations_owner_update on conversations
    for update using (
        user_id = coalesce(auth.uid(), current_app_user_id())
    );

drop policy if exists conversations_owner_delete on conversations;
create policy conversations_owner_delete on conversations
    for delete using (
        user_id = coalesce(auth.uid(), current_app_user_id())
    );

-- messages (isolated via the owning conversation) ---------------------------
drop policy if exists messages_owner_all on messages;
create policy messages_owner_all on messages
    for all using (
        exists (
            select 1 from conversations c
            where c.id = messages.conversation_id
              and c.user_id = coalesce(auth.uid(), current_app_user_id())
        )
    )
    with check (
        exists (
            select 1 from conversations c
            where c.id = messages.conversation_id
              and c.user_id = coalesce(auth.uid(), current_app_user_id())
        )
    );

-- feedback (isolated via the owning message) --------------------------------
drop policy if exists feedback_owner_all on feedback;
create policy feedback_owner_all on feedback
    for all using (
        exists (
            select 1 from messages m
            join conversations c on c.id = m.conversation_id
            where m.id = feedback.message_id
              and c.user_id = coalesce(auth.uid(), current_app_user_id())
        )
    )
    with check (
        exists (
            select 1 from messages m
            join conversations c on c.id = m.conversation_id
            where m.id = feedback.message_id
              and c.user_id = coalesce(auth.uid(), current_app_user_id())
        )
    );

-- model_logs (read allowed via owning message; writes are backend-only) ------
drop policy if exists model_logs_owner_select on model_logs;
create policy model_logs_owner_select on model_logs
    for select using (
        exists (
            select 1 from messages m
            join conversations c on c.id = m.conversation_id
            where m.id = model_logs.message_id
              and c.user_id = coalesce(auth.uid(), current_app_user_id())
        )
    );

-- saved_doubts --------------------------------------------------------------
drop policy if exists saved_doubts_owner_all on saved_doubts;
create policy saved_doubts_owner_all on saved_doubts
    for all using (
        user_id = coalesce(auth.uid(), current_app_user_id())
    )
    with check (
        user_id = coalesce(auth.uid(), current_app_user_id())
    );

-- evaluation_results (read-only for everyone; writes are backend-only) ------
drop policy if exists evaluation_results_read on evaluation_results;
create policy evaluation_results_read on evaluation_results
    for select using (true);
