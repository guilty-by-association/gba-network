-- Preserve the existing single administrator. No existing users gain privileges.
alter table public.gba_profiles add column if not exists moderator boolean not null default false;

-- Server-only, atomic role and ban operations. Lock actor and target in a stable
-- order so a concurrent role assignment cannot authorize a moderator's ban.
create or replace function public.gba_manage_member(p_actor uuid,p_target uuid,p_action text,p_value boolean)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
 owner_id uuid;
 actor public.gba_profiles%rowtype;
 target public.gba_profiles%rowtype;
begin
 if p_actor is null or p_target is null or p_value is null or p_actor=p_target then return 'forbidden'; end if;
 select user_id into owner_id from public.gba_admin where slot=1;
 if owner_id is null or p_target=owner_id then return 'forbidden'; end if;
 perform id from public.gba_profiles where id in (p_actor,p_target) order by id for update;
 select * into actor from public.gba_profiles where id=p_actor;
 if not found or actor.banned or actor.password_reset_required then return 'forbidden'; end if;
 select * into target from public.gba_profiles where id=p_target;
 if not found then return 'missing'; end if;
 if p_action='role' then
   if p_actor<>owner_id or (p_value and target.banned) then return 'forbidden'; end if;
   update public.gba_profiles set moderator=p_value where id=p_target;
 elsif p_action='ban' then
   if p_actor<>owner_id and (not actor.moderator or target.moderator) then return 'forbidden'; end if;
   update public.gba_profiles set banned=p_value where id=p_target;
   if p_value then delete from public.gba_sessions where user_id=p_target; end if;
 else return 'forbidden';
 end if;
 return 'ok';
end;
$$;
revoke all on function public.gba_manage_member(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.gba_manage_member(uuid,uuid,text,boolean) to service_role;
