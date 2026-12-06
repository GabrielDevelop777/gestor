-- Execute no SQL Editor do projeto Supabase antes de criar os vínculos.
create table public.units (id uuid primary key default gen_random_uuid(), name text not null);
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, unit_id uuid not null references public.units(id), role text not null check(role in ('encarregado','colaborador')));
create table public.operational_records (id uuid primary key, unit_id uuid not null references public.units(id), kind text not null check(kind in ('tarefas','limpeza','avarias','jbs','inspecoes','descarte','validades','equipe','config')), payload jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), history jsonb not null default '[]');
create index on public.operational_records(unit_id,kind);
create unique index operational_discard_unique on public.operational_records(unit_id,(payload->>'nota'),(payload->>'codigo')) where kind='descarte';
create unique index operational_inspection_unique on public.operational_records(unit_id,(payload->>'projeto'),(payload->>'pallet'),(payload->>'caixa')) where kind='inspecoes';
create table public.audit_log (id bigint generated always as identity primary key, unit_id uuid not null references public.units(id), record_id uuid not null, actor uuid, action text not null, kind text not null, changed_at timestamptz not null default now());
alter table public.units enable row level security; alter table public.profiles enable row level security; alter table public.operational_records enable row level security; alter table public.audit_log enable row level security;
create function public.my_unit() returns uuid language sql stable security definer set search_path='' as $$select unit_id from public.profiles where id=auth.uid()$$;
create function public.is_manager() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select role='encarregado' from public.profiles where id=auth.uid()),false)$$;
revoke all on function public.my_unit() from public; revoke all on function public.is_manager() from public;
grant execute on function public.my_unit() to authenticated; grant execute on function public.is_manager() to authenticated;
create policy own_unit on public.units for select to authenticated using(id=public.my_unit());
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());
create policy records_read on public.operational_records for select to authenticated using(unit_id=public.my_unit() and (public.is_manager() or kind in ('tarefas','limpeza','jbs','inspecoes','validades')));
create policy records_insert on public.operational_records for insert to authenticated with check(unit_id=public.my_unit() and public.is_manager());
create policy records_update on public.operational_records for update to authenticated using(unit_id=public.my_unit() and (public.is_manager() or kind='tarefas')) with check(unit_id=public.my_unit() and (public.is_manager() or kind='tarefas'));
create policy records_delete on public.operational_records for delete to authenticated using(unit_id=public.my_unit() and public.is_manager());
create policy audit_read on public.audit_log for select to authenticated using(unit_id=public.my_unit() and public.is_manager());
create function public.audit_record() returns trigger language plpgsql security definer set search_path='' as $$begin
 if tg_op='DELETE' then insert into public.audit_log(unit_id,record_id,actor,action,kind) values(old.unit_id,old.id,auth.uid(),tg_op,old.kind);return old;end if;
 insert into public.audit_log(unit_id,record_id,actor,action,kind) values(new.unit_id,new.id,auth.uid(),tg_op,new.kind);return new;
end$$;
create trigger audit_records after insert or update or delete on public.operational_records for each row execute function public.audit_record();
-- Colaboradores podem alterar apenas conclusão/observações/evidência de tarefas. Não podem mudar metadados.
create function public.limit_collaborator_update() returns trigger language plpgsql set search_path='' as $$begin
 if auth.uid() is not null and not public.is_manager() then
 if new.kind<>old.kind or new.unit_id<>old.unit_id or new.id<>old.id or new.created_at<>old.created_at or (new.payload - array['status','conclusao','observacoes','evidencias']) is distinct from (old.payload - array['status','conclusao','observacoes','evidencias']) then raise exception 'Alteração reservada ao encarregado';end if;
 end if;return new;end$$;
create trigger restrict_collaborator before update on public.operational_records for each row execute function public.limit_collaborator_update();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('evidencias','evidencias',false,15728640,array['image/jpeg','image/png','image/webp','image/gif','application/pdf']) on conflict(id) do nothing;
create policy evidence_read on storage.objects for select to authenticated using(bucket_id='evidencias' and (storage.foldername(name))[1]=public.my_unit()::text and (public.is_manager() or exists(select 1 from public.operational_records r where r.id::text=(storage.foldername(name))[2] and r.kind in ('tarefas','limpeza','jbs','inspecoes','validades') and r.unit_id=public.my_unit())));
create policy evidence_insert on storage.objects for insert to authenticated with check(bucket_id='evidencias' and (storage.foldername(name))[1]=public.my_unit()::text and (public.is_manager() or exists(select 1 from public.operational_records r where r.id::text=(storage.foldername(name))[2] and r.kind='tarefas' and r.unit_id=public.my_unit())));
create policy evidence_delete on storage.objects for delete to authenticated using(bucket_id='evidencias' and (storage.foldername(name))[1]=public.my_unit()::text and public.is_manager());
