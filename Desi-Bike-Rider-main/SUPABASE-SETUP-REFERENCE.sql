-- DESI RIDER v5.2 — Supabase database setup
-- Run once in the NEW Desi Rider project SQL Editor.
-- This script does not delete existing tables and does not enable billing.
-- Game server integration follows after the schema is installed.
begin;

create table public.dr_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,50}$'),
  display_name text not null check (char_length(display_name) between 2 and 20),
  created_at timestamptz not null default now()
);
create table public.dr_wallets (
  user_id uuid primary key references public.dr_profiles(user_id) on delete cascade,
  cash bigint not null default 0 check (cash >= 0),
  lifetime_earned bigint not null default 0 check (lifetime_earned >= 0),
  updated_at timestamptz not null default now()
);
create table public.dr_bikes (
  id text primary key,
  name text not null,
  cost integer not null check (cost >= 0)
);
create table public.dr_skins (
  id text primary key,
  name text not null,
  color text not null,
  cost integer not null check (cost >= 0)
);
create table public.dr_player_bikes (
  user_id uuid references public.dr_profiles(user_id) on delete cascade,
  bike_id text references public.dr_bikes(id),
  purchased_at timestamptz not null default now(),
  primary key (user_id, bike_id)
);
create table public.dr_player_skins (
  user_id uuid references public.dr_profiles(user_id) on delete cascade,
  skin_id text references public.dr_skins(id),
  purchased_at timestamptz not null default now(),
  primary key (user_id, skin_id)
);
create table public.dr_settings (
  user_id uuid primary key references public.dr_profiles(user_id) on delete cascade,
  bike_id text not null default 'classic70',
  skin_id text not null default 'chai',
  city text not null default 'classic'
    check (city in ('classic','lahore','karachi','islamabad')),
  mode text not null default 'rush'
    check (mode in ('rush','race','hold','free')),
  graphics text not null default 'medium'
    check (graphics in ('low','medium','high')),
  traffic boolean not null default true,
  night boolean not null default false,
  foreign key (user_id,bike_id) references public.dr_player_bikes(user_id,bike_id) on delete cascade,
  foreign key (user_id,skin_id) references public.dr_player_skins(user_id,skin_id) on delete cascade
);
create table public.dr_race_history (
  user_id uuid references public.dr_profiles(user_id) on delete cascade,
  race_id uuid not null,
  city text not null check (city in ('classic','lahore','karachi','islamabad')),
  mode text not null check (mode in ('rush','race','hold','free')),
  deliveries integer not null check (deliveries >= 0),
  earnings bigint not null check (earnings >= 0),
  duration_ms integer not null check (duration_ms >= 0),
  position integer check (position between 1 and 10),
  finished_at timestamptz not null default now(),
  primary key (user_id,race_id)
);
create table public.dr_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.dr_profiles(user_id) on delete cascade,
  kind text not null check (kind in ('race_reward','bike_purchase','skin_purchase')),
  amount bigint not null,
  item_id text,
  race_id uuid,
  created_at timestamptz not null default now(),
  check (
    (kind='race_reward' and amount>0 and race_id is not null and item_id is null)
    or
    (kind in ('bike_purchase','skin_purchase') and amount<=0 and item_id is not null and race_id is null)
  ),
  foreign key (user_id,race_id) references public.dr_race_history(user_id,race_id) on delete cascade
);
create unique index dr_one_race_reward
  on public.dr_transactions(user_id,race_id) where kind='race_reward';
create unique index dr_one_item_purchase
  on public.dr_transactions(user_id,kind,item_id) where kind in ('bike_purchase','skin_purchase');
create index dr_transactions_user_time on public.dr_transactions(user_id,created_at desc);
create index dr_races_user_time on public.dr_race_history(user_id,finished_at desc);

-- Only game display identifiers and verified aggregate scores are published.
create table public.dr_leaderboard (
  user_id uuid primary key references public.dr_profiles(user_id) on delete cascade,
  username text not null,
  total_earned bigint not null default 0 check (total_earned>=0),
  deliveries bigint not null default 0 check (deliveries>=0),
  races bigint not null default 0 check (races>=0)
);
create index dr_leaderboard_rank on public.dr_leaderboard(total_earned desc, deliveries desc);

-- The IDs below match the actual game source.
insert into public.dr_bikes(id,name,cost) values
 ('classic70','Classic 70',0),
 ('street125','Street 125',0),
 ('trail150','Trail 150',0),
 ('cafe160','Café 160',250),
 ('roadster200','Roadster 200',450),
 ('scramble220','Scrambler 220',700),
 ('cruise300','Cruiser 300',1000),
 ('sport350','Sport 350',1400),
 ('rally450','Rally 450',1900),
 ('phantom600','Phantom 600',2600),
 ('thunder900','Thunder 900',3500);

insert into public.dr_skins(id,name,color,cost) values
 ('chai','Chai Express','#fcaf46',0),
 ('rocket','Rocket Rider','#e45646',0),
 ('mint','Mint Courier','#47b8a8',0),
 ('blue','Blue Dispatch','#5c86ef',0),
 ('plum','Gully Rush','#9a61c7',0),
 ('gold','Dawat Drop','#dca740',0),
 ('forest','Green Route','#638b46',0),
 ('coral','Parcel Point','#ea856e',0),
 ('neon','Night Runner','#baff36',120),
 ('chrome','Silver Bullet','#a6bccd',250),
 ('royal','Royal Courier','#eabd42',400);

-- RLS and explicit grants. No browser can write wallet, rewards, prices, or ownership.
do $$
declare t text;
begin
  foreach t in array array['dr_profiles','dr_wallets','dr_bikes','dr_skins',
    'dr_player_bikes','dr_player_skins','dr_settings','dr_race_history',
    'dr_transactions','dr_leaderboard']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated',t);
    execute format('grant select, insert, update, delete on table public.%I to service_role',t);
  end loop;
  foreach t in array array['dr_profiles','dr_wallets','dr_player_bikes','dr_player_skins',
    'dr_settings','dr_race_history','dr_transactions']
  loop
    execute format('grant select on table public.%I to authenticated',t);
    execute format('create policy dr_read_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)',t);
  end loop;
end $$;

grant select on public.dr_bikes, public.dr_skins to anon, authenticated;
create policy dr_bikes_catalog on public.dr_bikes for select to anon,authenticated using (true);
create policy dr_skins_catalog on public.dr_skins for select to anon,authenticated using (true);
-- Do not give public clients the user's UUID in leaderboard queries.
grant select (username,total_earned,deliveries,races) on public.dr_leaderboard to authenticated;
create policy dr_leaderboard_read on public.dr_leaderboard for select to authenticated using (true);

-- Preferences may be changed by owners; owning the selected bike/skin is enforced by FKs.
grant update(bike_id,skin_id,city,mode,graphics,traffic,night) on public.dr_settings to authenticated;
create policy dr_settings_update on public.dr_settings for update to authenticated
  using ((select auth.uid())=user_id)
  with check ((select auth.uid())=user_id);

-- Server-only first-login initialization. The Node server must verify a user's
-- Supabase access token before passing the authenticated UUID into this function.
-- No SECURITY DEFINER needed: trusted service_role calls use its existing privileges.
create function public.dr_init_player(p_user uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  insert into public.dr_profiles(user_id,username,display_name)
  values(p_user,'rider_'||replace(p_user::text,'-',''),'Rider')
  on conflict(user_id) do nothing;
  insert into public.dr_wallets(user_id) values(p_user) on conflict do nothing;
  insert into public.dr_player_bikes(user_id,bike_id)
    select p_user,id from public.dr_bikes where cost=0 on conflict do nothing;
  insert into public.dr_player_skins(user_id,skin_id)
    select p_user,id from public.dr_skins where cost=0 on conflict do nothing;
  insert into public.dr_settings(user_id) values(p_user) on conflict do nothing;
end $$;

-- Server-only username update. User must be authenticated and token verified.
create function public.dr_set_profile(p_user uuid,p_username text,p_display_name text)
returns void language plpgsql security invoker set search_path='' as $$
begin
  perform public.dr_init_player(p_user);
  update public.dr_profiles
    set username=lower(trim(p_username)),display_name=trim(p_display_name)
    where user_id=p_user;
  update public.dr_leaderboard set username=lower(trim(p_username)) where user_id=p_user;
end $$;

-- Atomic purchase: lock wallet, use database price, prevent duplicates and overdraft.
create function public.dr_purchase(p_user uuid,p_kind text,p_item_id text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_cost integer; v_cash bigint; v_owned boolean;
begin
  perform public.dr_init_player(p_user);
  select cash into v_cash from public.dr_wallets where user_id=p_user for update;
  case p_kind
    when 'bike' then
      select cost into v_cost from public.dr_bikes where id=p_item_id;
      select exists(select 1 from public.dr_player_bikes where user_id=p_user and bike_id=p_item_id) into v_owned;
    when 'skin' then
      select cost into v_cost from public.dr_skins where id=p_item_id;
      select exists(select 1 from public.dr_player_skins where user_id=p_user and skin_id=p_item_id) into v_owned;
    else
      raise exception 'INVALID_ITEM_TYPE';
  end case;
  if v_cost is null then raise exception 'ITEM_NOT_FOUND'; end if;
  if v_owned then return jsonb_build_object('ok',true,'already_owned',true,'cash',v_cash); end if;
  if v_cash<v_cost then return jsonb_build_object('ok',false,'error','INSUFFICIENT_CASH','cash',v_cash); end if;
  update public.dr_wallets set cash=cash-v_cost,updated_at=now() where user_id=p_user returning cash into v_cash;
  if p_kind='bike' then
    insert into public.dr_player_bikes(user_id,bike_id) values(p_user,p_item_id);
  else
    insert into public.dr_player_skins(user_id,skin_id) values(p_user,p_item_id);
  end if;
  insert into public.dr_transactions(user_id,kind,amount,item_id)
    values(p_user,p_kind||'_purchase',-v_cost,p_item_id);
  return jsonb_build_object('ok',true,'already_owned',false,'cash',v_cash);
end $$;

-- Server-only race settlement. p_race_id must be a server-generated ID.
-- The future authoritative game server must compute ALL result values itself.
-- Never accept client-reported cash, race IDs, or results for settlement.
create function public.dr_record_race(
  p_user uuid,p_race_id uuid,p_city text,p_mode text,
  p_deliveries integer,p_earnings bigint,p_duration_ms integer,p_position integer
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_cash bigint; v_total bigint; v_count integer; v_username text;
begin
  perform public.dr_init_player(p_user);
  select cash,lifetime_earned into v_cash,v_total from public.dr_wallets
    where user_id=p_user for update;
  insert into public.dr_race_history(user_id,race_id,city,mode,deliveries,earnings,duration_ms,position)
    values(p_user,p_race_id,p_city,p_mode,p_deliveries,p_earnings,p_duration_ms,p_position)
    on conflict(user_id,race_id) do nothing;
  get diagnostics v_count = row_count;
  if v_count=0 then
    return jsonb_build_object('ok',true,'already_recorded',true,'cash',v_cash,'lifetime_earned',v_total);
  end if;
  update public.dr_wallets set cash=cash+p_earnings,lifetime_earned=lifetime_earned+p_earnings,updated_at=now()
    where user_id=p_user returning cash,lifetime_earned into v_cash,v_total;
  if p_earnings>0 then
    insert into public.dr_transactions(user_id,kind,amount,race_id)
      values(p_user,'race_reward',p_earnings,p_race_id);
  end if;
  select username into v_username from public.dr_profiles where user_id=p_user;
  insert into public.dr_leaderboard(user_id,username,total_earned,deliveries,races)
    values(p_user,v_username,v_total,p_deliveries,1)
    on conflict(user_id) do update set
      username=excluded.username,total_earned=excluded.total_earned,
      deliveries=dr_leaderboard.deliveries+excluded.deliveries,
      races=dr_leaderboard.races+1;
  return jsonb_build_object('ok',true,'already_recorded',false,'cash',v_cash,'lifetime_earned',v_total);
end $$;

-- PostgreSQL grants EXECUTE to PUBLIC by default; explicitly remove it.
revoke all on function public.dr_init_player(uuid) from public,anon,authenticated;
revoke all on function public.dr_set_profile(uuid,text,text) from public,anon,authenticated;
revoke all on function public.dr_purchase(uuid,text,text) from public,anon,authenticated;
revoke all on function public.dr_record_race(uuid,uuid,text,text,integer,bigint,integer,integer) from public,anon,authenticated;
grant execute on function public.dr_init_player(uuid) to service_role;
grant execute on function public.dr_set_profile(uuid,text,text) to service_role;
grant execute on function public.dr_purchase(uuid,text,text) to service_role;
grant execute on function public.dr_record_race(uuid,uuid,text,text,integer,bigint,integer,integer) to service_role;

-- Installation assertions; a failed assertion rolls back setup instead of leaving partial tables.
do $$
begin
  if (select count(*) from public.dr_bikes where cost=0) <> 3
    or (select count(*) from public.dr_bikes where cost>0) <> 8 then
    raise exception 'Bike catalog verification failed';
  end if;
  if (select count(*) from public.dr_skins) <> 11 then
    raise exception 'Livery catalog verification failed';
  end if;
  if has_function_privilege('authenticated','public.dr_purchase(uuid,text,text)','execute')
    or has_function_privilege('anon','public.dr_purchase(uuid,text,text)','execute')
    or has_function_privilege('authenticated','public.dr_record_race(uuid,uuid,text,text,integer,bigint,integer,integer)','execute')
    or has_function_privilege('anon','public.dr_record_race(uuid,uuid,text,text,integer,bigint,integer,integer)','execute')
    or has_table_privilege('authenticated','public.dr_wallets','update')
    or has_table_privilege('anon','public.dr_wallets','update') then
    raise exception 'Economy permissions verification failed';
  end if;
end $$;
commit;

-- This result must show: 11 total bikes, 3 free, 8 paid, 11 skins.
select 'DESI RIDER DATABASE CREATED' as status,
  (select count(*) from public.dr_bikes) as total_bikes,
  (select count(*) from public.dr_bikes where cost=0) as free_bikes,
  (select count(*) from public.dr_bikes where cost>0) as paid_bikes,
  (select count(*) from public.dr_skins) as skins;
