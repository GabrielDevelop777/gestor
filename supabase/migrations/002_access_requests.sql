-- Fluxo de cadastro com aprovação. Esta migração é versionada; não foi aplicada a nenhum projeto.
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete cascade,
  full_name text not null check (length(full_name) between 1 and 120),
  email text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id)
);

alter table public.access_requests enable row level security;
create policy access_request_read on public.access_requests for select to authenticated
  using (user_id = auth.uid() or (unit_id = public.my_unit() and public.is_manager()));
grant select on public.access_requests to authenticated;

create function public.capture_access_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare requested_unit uuid;
begin
  if new.raw_user_meta_data ->> 'access_request' = 'true' then
    begin requested_unit := (new.raw_user_meta_data ->> 'requested_unit_id')::uuid;
    exception when invalid_text_representation then raise exception 'Unidade de cadastro inválida'; end;
    if requested_unit is null or not exists (select 1 from public.units where id = requested_unit) then
      raise exception 'Unidade de cadastro não encontrada';
    end if;
    insert into public.access_requests(user_id, unit_id, full_name, email)
    values(new.id, requested_unit,
      left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Novo colaborador'), 120),
      lower(new.email))
    on conflict(user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.capture_access_request() from public;
create trigger capture_access_request_after_signup after insert on auth.users
  for each row execute function public.capture_access_request();

create function public.approve_access_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare request public.access_requests%rowtype;
begin
  select * into request from public.access_requests where id = request_id for update;
  if request.id is null or request.status <> 'pending' then raise exception 'Solicitação indisponível'; end if;
  if not public.is_manager() or request.unit_id <> public.my_unit() then raise exception 'Ação não autorizada'; end if;
  insert into public.profiles(id, unit_id, role) values(request.user_id, request.unit_id, 'colaborador')
    on conflict(id) do nothing;
  update public.access_requests set status='approved', decided_at=now(), decided_by=auth.uid() where id=request.id;
end;
$$;

create function public.reject_access_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare request public.access_requests%rowtype;
begin
  select * into request from public.access_requests where id = request_id for update;
  if request.id is null or request.status <> 'pending' then raise exception 'Solicitação indisponível'; end if;
  if not public.is_manager() or request.unit_id <> public.my_unit() then raise exception 'Ação não autorizada'; end if;
  update public.access_requests set status='rejected', decided_at=now(), decided_by=auth.uid() where id=request.id;
end;
$$;
revoke all on function public.approve_access_request(uuid) from public;
revoke all on function public.reject_access_request(uuid) from public;
grant execute on function public.approve_access_request(uuid) to authenticated;
grant execute on function public.reject_access_request(uuid) to authenticated;
