-- CRM: etiqueta «Perro» y acceso anticipado. Pegar en Supabase → SQL Editor → Run (después de 0003).

-- Desde cuándo un producto lo puede comprar cualquiera (antes, solo los «Perros»).
alter table videos add column if not exists public_at timestamptz;

-- Último estado conocido de cada fan (para detectar cuándo gana, pierde o está por vencer).
create table if not exists crm_status (
  email text primary key,
  activo boolean not null default false,
  via text,
  desde timestamptz,
  vence timestamptz,
  updated_at timestamptz not null default now()
);

-- Mensajes enviados: cada aviso sale una sola vez por fan, tipo y referencia.
create table if not exists crm_messages (
  email text not null,
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (email, kind, ref)
);
create index if not exists crm_messages_sent_idx on crm_messages (sent_at desc);

-- Fans que pidieron no recibir avisos.
create table if not exists crm_optout (
  email text primary key,
  created_at timestamptz not null default now()
);

create index if not exists orders_paid_idx on orders (status, paid_at);

alter table crm_status enable row level security;
alter table crm_messages enable row level security;
alter table crm_optout enable row level security;
