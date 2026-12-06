-- Requer TOTP verificado (AAL2) no servidor para ler/escrever dados da unidade.
-- O perfil próprio permanece legível em AAL1 para permitir que o usuário configure MFA.
create function public.has_mfa() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
$$;
revoke all on function public.has_mfa() from public;
grant execute on function public.has_mfa() to authenticated;

drop policy if exists own_unit on public.units;
create policy own_unit on public.units for select to authenticated
  using (id = public.my_unit() and public.has_mfa());

drop policy if exists records_read on public.operational_records;
create policy records_read on public.operational_records for select to authenticated
  using (unit_id = public.my_unit() and public.has_mfa()
    and (public.is_manager() or kind in ('tarefas','limpeza','jbs','inspecoes','validades')));
drop policy if exists records_insert on public.operational_records;
create policy records_insert on public.operational_records for insert to authenticated
  with check (unit_id = public.my_unit() and public.is_manager() and public.has_mfa());
drop policy if exists records_update on public.operational_records;
create policy records_update on public.operational_records for update to authenticated
  using (unit_id = public.my_unit() and public.has_mfa() and (public.is_manager() or kind = 'tarefas'))
  with check (unit_id = public.my_unit() and public.has_mfa() and (public.is_manager() or kind = 'tarefas'));
drop policy if exists records_delete on public.operational_records;
create policy records_delete on public.operational_records for delete to authenticated
  using (unit_id = public.my_unit() and public.is_manager() and public.has_mfa());

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated
  using (unit_id = public.my_unit() and public.is_manager() and public.has_mfa());

drop policy if exists access_request_read on public.access_requests;
create policy access_request_read on public.access_requests for select to authenticated
  using (user_id = auth.uid() or (unit_id = public.my_unit() and public.is_manager() and public.has_mfa()));

drop policy if exists evidence_read on storage.objects;
create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'evidencias' and public.has_mfa()
    and (storage.foldername(name))[1] = public.my_unit()::text
    and (public.is_manager() or exists(select 1 from public.operational_records r
      where r.id::text = (storage.foldername(name))[2] and r.kind in ('tarefas','limpeza','jbs','inspecoes','validades') and r.unit_id = public.my_unit())));
drop policy if exists evidence_insert on storage.objects;
create policy evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias' and public.has_mfa()
    and (storage.foldername(name))[1] = public.my_unit()::text
    and (public.is_manager() or exists(select 1 from public.operational_records r
      where r.id::text = (storage.foldername(name))[2] and r.kind = 'tarefas' and r.unit_id = public.my_unit())));
drop policy if exists evidence_delete on storage.objects;
create policy evidence_delete on storage.objects for delete to authenticated
  using (bucket_id = 'evidencias' and public.has_mfa()
    and (storage.foldername(name))[1] = public.my_unit()::text and public.is_manager());

create or replace function public.approve_access_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare request public.access_requests%rowtype;
begin
  if not public.has_mfa() then raise exception 'Verificação em duas etapas obrigatória'; end if;
  select * into request from public.access_requests where id = request_id for update;
  if request.id is null or request.status <> 'pending' then raise exception 'Solicitação indisponível'; end if;
  if not public.is_manager() or request.unit_id <> public.my_unit() then raise exception 'Ação não autorizada'; end if;
  insert into public.profiles(id, unit_id, role) values(request.user_id, request.unit_id, 'colaborador') on conflict(id) do nothing;
  update public.access_requests set status = 'approved', decided_at = now(), decided_by = auth.uid() where id = request.id;
end;
$$;
create or replace function public.reject_access_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare request public.access_requests%rowtype;
begin
  if not public.has_mfa() then raise exception 'Verificação em duas etapas obrigatória'; end if;
  select * into request from public.access_requests where id = request_id for update;
  if request.id is null or request.status <> 'pending' then raise exception 'Solicitação indisponível'; end if;
  if not public.is_manager() or request.unit_id <> public.my_unit() then raise exception 'Ação não autorizada'; end if;
  update public.access_requests set status = 'rejected', decided_at = now(), decided_by = auth.uid() where id = request.id;
end;
$$;
