create type public.app_role as enum ('admin');
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  email text,
  role app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "own or admin read roles" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "admin insert roles" on public.user_roles for insert to authenticated
  with check (public.has_role(auth.uid(),'admin'));
create policy "admin delete roles" on public.user_roles for delete to authenticated
  using (public.has_role(auth.uid(),'admin') and user_id <> auth.uid());

create table public.app_users (
  user_id uuid primary key,
  email text not null,
  created_at timestamptz not null default now()
);
grant select on public.app_users to authenticated;
grant all on public.app_users to service_role;
alter table public.app_users enable row level security;
create policy "admin read users" on public.app_users for select to authenticated
  using (public.has_role(auth.uid(),'admin') or user_id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.app_users(user_id, email) values (new.id, coalesce(new.email,'')) on conflict do nothing;
  if lower(new.email) = 'chagassilva06@hotmail.com' then
    insert into public.user_roles(user_id, email, role) values (new.id, new.email, 'admin') on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  user_email text,
  total_rows int not null default 0,
  imported int not null default 0,
  created_count int not null default 0,
  updated_count int not null default 0,
  errors jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  numero_pedido text not null,
  data_geracao date,
  status_origem text,
  fornecedor text,
  comprador text,
  nome_no_pedido text,
  fab text,
  produto text not null default '',
  descricao text,
  cod_fabricante text not null default '',
  qtd_solicitada numeric not null default 0,
  qtd_recebida numeric not null default 0,
  finalizado boolean not null default false,
  finalizado_em timestamptz,
  import_id uuid references public.imports(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (numero_pedido, produto, cod_fabricante)
);
create index on public.orders(fornecedor);
create index on public.orders(comprador);

create table public.order_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  action text not null,
  detail text,
  user_email text,
  created_at timestamptz not null default now()
);
create index on public.order_history(order_id);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  codigo text,
  nome text not null unique,
  cnpj text,
  contato text,
  email text,
  telefone text,
  updated_at timestamptz not null default now()
);

create table public.app_settings (
  id int primary key default 1,
  logo_data text,
  updated_at timestamptz not null default now()
);
insert into public.app_settings(id) values (1);

grant select, insert, update, delete on public.imports, public.orders, public.order_history, public.suppliers, public.app_settings to authenticated;
grant all on public.imports, public.orders, public.order_history, public.suppliers, public.app_settings to service_role;

alter table public.imports enable row level security;
alter table public.orders enable row level security;
alter table public.order_history enable row level security;
alter table public.suppliers enable row level security;
alter table public.app_settings enable row level security;

create policy "admin all" on public.imports for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "admin all" on public.orders for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "admin all" on public.order_history for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "admin all" on public.suppliers for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "auth read settings" on public.app_settings for select to authenticated using (true);
create policy "admin update settings" on public.app_settings for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
