-- =====================================================================
-- GGym — Supabase schema
-- Chạy 1 lần trong Supabase → SQL Editor. Chạy lại cũng an toàn (idempotent),
-- KHÔNG xoá hay ghi đè dữ liệu đã có.
--
-- Thiết kế: app offline-first. Từ bản này dữ liệu nằm trong ggym_items:
-- mỗi buổi tập / lần đo / routine / bài tập / mục đã xoá là 1 dòng, nên mỗi lần
-- đồng bộ app chỉ gửi và tải những dòng thay đổi, không gửi lại toàn bộ.
-- ggym_docs (1 dòng jsonb / tài khoản) là cách lưu cũ: giữ lại để app tự chuyển
-- dữ liệu cũ sang và để máy chưa cập nhật app vẫn gửi được; không xoá.
-- Các view ggym_workouts / ggym_sets / ggym_body bung dữ liệu ra bảng phẳng
-- để query SQL hoặc nối Power BI.
-- =====================================================================

create table if not exists public.ggym_docs (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  doc        jsonb       not null,
  rev        bigint      not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.ggym_docs enable row level security;

drop policy if exists ggym_docs_select on public.ggym_docs;
drop policy if exists ggym_docs_insert on public.ggym_docs;
drop policy if exists ggym_docs_update on public.ggym_docs;

create policy ggym_docs_select on public.ggym_docs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy ggym_docs_insert on public.ggym_docs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ggym_docs_update on public.ggym_docs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Không có policy DELETE: app không bao giờ xoá dòng dữ liệu trên server.

create or replace function public.ggym_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists ggym_docs_touch on public.ggym_docs;
create trigger ggym_docs_touch before update on public.ggym_docs
  for each row execute function public.ggym_touch();

-- ---------------------------------------------------------------------
-- ggym_items: mỗi mục 1 dòng
--   kind = workouts | body | exercises | routines : data = nguyên mục (jsonb)
--   kind = del  : mục có id này đã bị xoá (u = lúc xoá), data = null
--   kind = meta : id = 'doc', data = cài đặt, thời gian nghỉ, buổi đang tập
--   u          = thời điểm sửa trên máy (ms); bản có u lớn hơn thắng
--   updated_at = giờ server, app dùng làm mốc để chỉ tải dòng mới
-- ---------------------------------------------------------------------
create table if not exists public.ggym_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('workouts', 'body', 'exercises', 'routines', 'del', 'meta')),
  id         text        not null,
  data       jsonb,
  u          bigint      not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index if not exists ggym_items_user_updated on public.ggym_items (user_id, updated_at);

alter table public.ggym_items enable row level security;

drop policy if exists ggym_items_select on public.ggym_items;
drop policy if exists ggym_items_insert on public.ggym_items;
drop policy if exists ggym_items_update on public.ggym_items;

create policy ggym_items_select on public.ggym_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy ggym_items_insert on public.ggym_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ggym_items_update on public.ggym_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Không có policy DELETE, như ggym_docs.

-- Giới hạn kích thước mỗi dòng: publishable key là công khai và ai cũng tự đăng ký được,
-- nên chặn việc nhét dữ liệu khổng lồ vào database. 1 buổi tập chỉ vài KB.
-- NOT VALID: không kiểm tra lại dòng cũ, chỉ áp dụng cho dòng ghi mới.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ggym_items_size') then
    alter table public.ggym_items add constraint ggym_items_size
      check (length(id) <= 100 and (data is null or octet_length(data::text) <= 262144)) not valid;
  end if;
end $$;

-- Ghi đè chỉ khi bản gửi lên mới hơn (u lớn hơn hoặc bằng): hai máy gửi cùng lúc
-- thì bản sửa sau thắng, bản cũ bị bỏ qua thay vì đè lên.
create or replace function public.ggym_items_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.u < old.u then
    return null;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists ggym_items_write on public.ggym_items;
create trigger ggym_items_write before insert or update on public.ggym_items
  for each row execute function public.ggym_items_write();

-- Chuyển dữ liệu cũ từ ggym_docs sang ggym_items. Chạy lại không sao:
-- dòng đã có trong ggym_items được giữ nguyên (on conflict do nothing).
insert into public.ggym_items (user_id, kind, id, data, u)
select d.user_id, k.kind, x ->> 'id', x, coalesce((x ->> 'u')::numeric, 0)::bigint
from public.ggym_docs d
cross join (values ('workouts'), ('body'), ('exercises'), ('routines')) as k(kind)
cross join lateral jsonb_array_elements(coalesce(d.doc -> k.kind, '[]'::jsonb)) as x
where x ->> 'id' is not null
on conflict (user_id, kind, id) do nothing;

insert into public.ggym_items (user_id, kind, id, data, u)
select d.user_id, 'del', t.key, null, coalesce((t.value #>> '{}')::numeric, 0)::bigint
from public.ggym_docs d
cross join lateral jsonb_each(coalesce(d.doc -> 'del', '{}'::jsonb)) as t
on conflict (user_id, kind, id) do nothing;

insert into public.ggym_items (user_id, kind, id, data, u)
select d.user_id, 'meta', 'doc',
       jsonb_build_object('settings', d.doc -> 'settings', 'restBy', d.doc -> 'restBy',
                          'active', d.doc -> 'active', 'mt', d.doc -> 'mt'),
       coalesce((d.doc ->> 'mt')::numeric, 0)::bigint
from public.ggym_docs d
on conflict (user_id, kind, id) do nothing;

-- Người chưa đăng nhập (role anon) không cần quyền gì trên dữ liệu: RLS đã chặn,
-- thu hồi luôn quyền bảng cho chắc (app chỉ gọi bằng token đăng nhập).
revoke all on public.ggym_docs, public.ggym_items from anon;

-- ---------------------------------------------------------------------
-- Views phân tích (security_invoker: người dùng app chỉ thấy dữ liệu của mình;
-- kết nối bằng user postgres trong Power BI sẽ thấy tất cả tài khoản).
-- Thời gian quy đổi sang giờ Việt Nam.
-- ---------------------------------------------------------------------
-- các mục còn hiệu lực: có dữ liệu và chưa bị xoá
create or replace view public.ggym_live with (security_invoker = on) as
select i.user_id, i.kind, i.id, i.data
from public.ggym_items i
where i.data is not null
  and i.kind in ('workouts', 'body', 'exercises', 'routines')
  and not exists (
    select 1 from public.ggym_items x
    where x.user_id = i.user_id and x.kind = 'del' and x.id = i.id
  );

create or replace view public.ggym_workouts with (security_invoker = on) as
select
  d.user_id,
  w ->> 'id'   as workout_id,
  w ->> 'name' as workout_name,
  (to_timestamp((w ->> 'start')::double precision / 1000) at time zone 'Asia/Ho_Chi_Minh') as started_at,
  (to_timestamp((w ->> 'end')::double precision / 1000)   at time zone 'Asia/Ho_Chi_Minh') as ended_at,
  round((((w ->> 'end')::numeric - (w ->> 'start')::numeric) / 60000), 1)                  as duration_min,
  jsonb_array_length(coalesce(w -> 'prs', '[]'::jsonb))                                    as pr_count
from public.ggym_live d
cross join lateral (select d.data) as wk(w)
where d.kind = 'workouts';

create or replace view public.ggym_sets with (security_invoker = on) as
select
  d.user_id,
  w ->> 'id' as workout_id,
  (to_timestamp((w ->> 'start')::double precision / 1000) at time zone 'Asia/Ho_Chi_Minh') as started_at,
  e.ord      as exercise_order,
  e.x ->> 'exId' as exercise_id,
  coalesce(ex.x ->> 'name', e.x ->> 'exId') as exercise_name,
  ex.x ->> 'group' as muscle_group,
  s.ord      as set_order,
  coalesce(s.x ->> 't', 'n') = 'w' as is_warmup,
  (s.x ->> 'w')::numeric as weight_kg,
  (s.x ->> 'r')::integer as reps,
  (s.x ->> 'w')::numeric * (s.x ->> 'r')::integer as volume_kg,
  case when (s.x ->> 'r')::integer = 1 then (s.x ->> 'w')::numeric
       else round((s.x ->> 'w')::numeric * (1 + (s.x ->> 'r')::numeric / 30), 1) end as est_1rm_kg,
  -- bài thời gian / quãng đường (Plank, Treadmill…): tm = giây, km = quãng đường
  (s.x ->> 'tm')::integer as duration_sec,
  (s.x ->> 'km')::numeric as distance_km
from public.ggym_live d
cross join lateral (select d.data) as wk(w)
cross join lateral jsonb_array_elements(coalesce(w -> 'exercises', '[]'::jsonb)) with ordinality as e(x, ord)
cross join lateral jsonb_array_elements(coalesce(e.x -> 'sets', '[]'::jsonb)) with ordinality as s(x, ord)
left join lateral (
  select xe.data as x from public.ggym_live xe
  where xe.user_id = d.user_id and xe.kind = 'exercises' and xe.id = e.x ->> 'exId' limit 1
) as ex on true
where d.kind = 'workouts';

create or replace view public.ggym_body with (security_invoker = on) as
select
  d.user_id,
  b ->> 'id' as entry_id,
  (to_timestamp((b ->> 'd')::double precision / 1000) at time zone 'Asia/Ho_Chi_Minh')::date as measured_on,
  (b ->> 'kg')::numeric as weight_kg,
  nullif((b ->> 'bf')::numeric, 0) as body_fat_pct,
  nullif((b ->> 'smm')::numeric, 0) as skeletal_muscle_kg,
  nullif((b ->> 'fm')::numeric, 0) as body_fat_mass_kg,
  nullif((b ->> 'vf')::numeric, 0) as visceral_fat_level,
  nullif((b ->> 'tbw')::numeric, 0) as total_body_water_kg,
  nullif((b ->> 'bmr')::numeric, 0) as bmr_kcal,
  nullif((b ->> 'sc')::numeric, 0) as inbody_score,
  nullif((b ->> 'prot')::numeric, 0) as protein_kg,
  nullif((b ->> 'mnr')::numeric, 0) as minerals_kg,
  nullif((b ->> 'ffm')::numeric, 0) as fat_free_mass_kg,
  nullif((b ->> 'bmi')::numeric, 0) as bmi,
  nullif((b ->> 'whr')::numeric, 0) as waist_hip_ratio,
  nullif((b ->> 'ln_la')::numeric, 0) as lean_left_arm_kg,
  nullif((b ->> 'ln_la_p')::numeric, 0) as lean_left_arm_pct,
  nullif((b ->> 'ln_ra')::numeric, 0) as lean_right_arm_kg,
  nullif((b ->> 'ln_ra_p')::numeric, 0) as lean_right_arm_pct,
  nullif((b ->> 'ln_tr')::numeric, 0) as lean_trunk_kg,
  nullif((b ->> 'ln_tr_p')::numeric, 0) as lean_trunk_pct,
  nullif((b ->> 'ln_ll')::numeric, 0) as lean_left_leg_kg,
  nullif((b ->> 'ln_ll_p')::numeric, 0) as lean_left_leg_pct,
  nullif((b ->> 'ln_rl')::numeric, 0) as lean_right_leg_kg,
  nullif((b ->> 'ln_rl_p')::numeric, 0) as lean_right_leg_pct,
  nullif((b ->> 'ft_la')::numeric, 0) as fat_left_arm_kg,
  nullif((b ->> 'ft_la_p')::numeric, 0) as fat_left_arm_pct,
  nullif((b ->> 'ft_ra')::numeric, 0) as fat_right_arm_kg,
  nullif((b ->> 'ft_ra_p')::numeric, 0) as fat_right_arm_pct,
  nullif((b ->> 'ft_tr')::numeric, 0) as fat_trunk_kg,
  nullif((b ->> 'ft_tr_p')::numeric, 0) as fat_trunk_pct,
  nullif((b ->> 'ft_ll')::numeric, 0) as fat_left_leg_kg,
  nullif((b ->> 'ft_ll_p')::numeric, 0) as fat_left_leg_pct,
  nullif((b ->> 'ft_rl')::numeric, 0) as fat_right_leg_kg,
  nullif((b ->> 'ft_rl_p')::numeric, 0) as fat_right_leg_pct,
  nullif((b ->> 'c_waist')::numeric, 0) as waist_cm,
  nullif((b ->> 'c_hip')::numeric, 0) as hip_cm,
  nullif((b ->> 'c_chest')::numeric, 0) as chest_cm,
  nullif((b ->> 'c_shld')::numeric, 0) as shoulders_cm,
  nullif((b ->> 'c_thigh')::numeric, 0) as thigh_cm,
  nullif((b ->> 'c_arm')::numeric, 0) as upper_arm_cm,
  nullif((b ->> 'c_thigh_l')::numeric, 0) as thigh_left_cm,
  nullif((b ->> 'c_thigh_r')::numeric, 0) as thigh_right_cm,
  nullif((b ->> 'c_arm_l')::numeric, 0) as upper_arm_left_cm,
  nullif((b ->> 'c_arm_r')::numeric, 0) as upper_arm_right_cm
from public.ggym_live d
cross join lateral (select d.data) as bb(b)
where d.kind = 'body';

revoke all on public.ggym_live, public.ggym_workouts, public.ggym_sets, public.ggym_body from anon;

-- =====================================================================
-- Tab Nhóm: vài người bạn cùng theo dõi tuần tập của nhau.
--
-- Dữ liệu gốc (ggym_items) KHÔNG mở cho ai khác. App chỉ gửi bản tóm tắt buổi tập
-- (tên buổi, giờ, số phút, số set, kỷ lục) sang ggym_posts; cân nặng, số đo và
-- từng set không bao giờ nằm trong các bảng này.
--
-- Cả 4 bảng bật RLS, không có policy và thu hồi hết quyền bảng: app chỉ đi qua các hàm
-- ggym_group_* bên dưới. Các hàm là SECURITY DEFINER nên hàm nào cũng tự kiểm tra
-- auth.uid() và nhóm của người gọi; chỉ người đã đăng nhập được gọi.
-- (Supabase Advisor sẽ nhắc "signed-in users can execute SECURITY DEFINER function":
--  đây là chủ ý, vì các hàm này chính là API của tab Nhóm.)
-- =====================================================================
create table if not exists public.ggym_groups (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null check (char_length(name) between 1 and 40),
  code       text        not null unique check (code ~ '^[A-Z2-9]{8}$'),
  owner      uuid        references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ggym_groups_owner on public.ggym_groups (owner);

-- mỗi người ở tối đa 1 nhóm (khoá chính là user_id)
create table if not exists public.ggym_members (
  user_id   uuid        primary key references auth.users (id) on delete cascade,
  group_id  uuid        not null references public.ggym_groups (id) on delete cascade,
  name      text        not null check (char_length(name) between 1 and 20),
  goal      smallint    not null default 3 check (goal between 1 and 7),
  joined_at timestamptz not null default now()
);
create index if not exists ggym_members_group on public.ggym_members (group_id);

-- tóm tắt buổi tập; rời nhóm thì xoá theo. day = ngày theo giờ trên máy người tập
create table if not exists public.ggym_posts (
  user_id  uuid        not null references public.ggym_members (user_id) on delete cascade,
  id       text        not null check (length(id) between 1 and 100),
  u        bigint      not null default 0,
  name     text        not null default '',
  day      date        not null,
  start_at timestamptz not null,
  mins     integer     not null default 0,
  sets     integer     not null default 0,
  npr      integer     not null default 0,
  prs      jsonb       not null default '[]'::jsonb,
  primary key (user_id, id)
);
create index if not exists ggym_posts_user_day on public.ggym_posts (user_id, day);

-- cụng tạ: from_id cụng tạ cho buổi (user_id, post_id)
create table if not exists public.ggym_kudos (
  user_id    uuid        not null,
  post_id    text        not null,
  from_id    uuid        not null references public.ggym_members (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id, from_id),
  foreign key (user_id, post_id) references public.ggym_posts (user_id, id) on delete cascade
);
create index if not exists ggym_kudos_from on public.ggym_kudos (from_id);

alter table public.ggym_groups  enable row level security;
alter table public.ggym_members enable row level security;
alter table public.ggym_posts   enable row level security;
alter table public.ggym_kudos   enable row level security;
revoke all on public.ggym_groups, public.ggym_members, public.ggym_posts, public.ggym_kudos
  from public, anon, authenticated;

-- Một người rời nhóm / bị mời ra / xoá tài khoản: nhóm hết người thì xoá nhóm,
-- trưởng nhóm đi thì người vào sớm nhất lên thay.
create or replace function public.ggym_members_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.ggym_members m where m.group_id = old.group_id) then
    delete from public.ggym_groups g where g.id = old.group_id;
  else
    update public.ggym_groups g
    set owner = (select m.user_id from public.ggym_members m
                 where m.group_id = g.id order by m.joined_at, m.user_id limit 1)
    where g.id = old.group_id
      and not exists (select 1 from public.ggym_members m where m.group_id = g.id and m.user_id = g.owner);
  end if;
  return null;
end $$;

drop trigger if exists ggym_members_gone on public.ggym_members;
create trigger ggym_members_gone after delete on public.ggym_members
  for each row execute function public.ggym_members_gone();

-- Mã mời 8 ký tự, 32 chữ số dễ đọc (không có 0, 1, I, O) = 40 bit ngẫu nhiên, không đoán mò được.
-- Lấy từ gen_random_uuid(); bỏ byte 6 và 8 vì hai byte đó có bit cố định.
create or replace function public.ggym_new_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(r.b, i) % 32 + 1, 1), '' order by i)
  from (select uuid_send(gen_random_uuid()) as b) r, unnest(array[0, 1, 2, 3, 4, 5, 9, 10]) as i
$$;

-- Mọi thứ tab Nhóm cần, trong 1 lần gọi. since = ngày sớm nhất cần xem buổi tập (tối đa 21 ngày trước).
--   weeks = số ngày tập theo tuần (thứ Hai) của từng người, để tính chuỗi tuần
--   mine  = các buổi của mình đang có trên server (id → u), app so với máy để biết cần gửi gì
create or replace function public.ggym_group_get(since date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  g  public.ggym_groups;
  d0 date := greatest(coalesce(since, current_date - 14), current_date - 21);
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  select gr.* into g from public.ggym_groups gr
  join public.ggym_members m on m.group_id = gr.id where m.user_id = me;
  if not found then return jsonb_build_object('group', null); end if;

  return jsonb_build_object(
    'me', me,
    'group', jsonb_build_object('name', g.name, 'code', g.code, 'owner', g.owner),
    'members', (
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'goal', m.goal,
                                          'joined', floor(extract(epoch from m.joined_at) * 1000),
                                          -- email: chỉ trưởng nhóm thấy của mọi người, người khác chỉ thấy của mình
                                          'email', case when g.owner = me or m.user_id = me then
                                            (select u.email from auth.users u where u.id = m.user_id) end)
                       order by m.joined_at, m.user_id)
      from public.ggym_members m where m.group_id = g.id),
    'posts', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'by', p.user_id, 'id', p.id, 'name', p.name, 'day', p.day,
               'start', floor(extract(epoch from p.start_at) * 1000),
               'mins', p.mins, 'sets', p.sets, 'npr', p.npr, 'prs', p.prs,
               'kudos', (select coalesce(jsonb_agg(k.from_id order by k.created_at), '[]'::jsonb)
                         from public.ggym_kudos k where k.user_id = p.user_id and k.post_id = p.id))
             order by p.start_at desc), '[]'::jsonb)
      from (select po.* from public.ggym_posts po
            join public.ggym_members m on m.user_id = po.user_id
            where m.group_id = g.id and po.day >= d0
            order by po.start_at desc limit 200) p),
    'weeks', (
      select coalesce(jsonb_agg(jsonb_build_object('by', w.user_id, 'wk', w.wk, 'n', w.n)), '[]'::jsonb)
      from (select po.user_id, date_trunc('week', po.day)::date as wk, count(distinct po.day) as n
            from public.ggym_posts po join public.ggym_members m on m.user_id = po.user_id
            where m.group_id = g.id and po.day >= current_date - 371
            group by 1, 2) w),
    'mine', (
      select coalesce(jsonb_object_agg(po.id, po.u), '{}'::jsonb)
      from public.ggym_posts po where po.user_id = me)
  );
end $$;

create or replace function public.ggym_group_create(group_name text, my_name text, my_goal integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); gid uuid;
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  if exists (select 1 from public.ggym_members m where m.user_id = me) then
    raise exception 'Bạn đang ở trong một nhóm rồi, rời nhóm đó trước đã';
  end if;
  insert into public.ggym_groups (name, code, owner)
  values (left(btrim(group_name), 40), public.ggym_new_code(), me) returning id into gid;
  insert into public.ggym_members (user_id, group_id, name, goal)
  values (me, gid, left(btrim(my_name), 20), my_goal);
end $$;

create or replace function public.ggym_group_join(invite text, my_name text, my_goal integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); gid uuid;
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  if exists (select 1 from public.ggym_members m where m.user_id = me) then
    raise exception 'Bạn đang ở trong một nhóm rồi, rời nhóm đó trước đã';
  end if;
  -- khoá dòng nhóm để hai người vào cùng lúc không vượt giới hạn
  select g.id into gid from public.ggym_groups g
  where g.code = upper(regexp_replace(invite, '[^A-Za-z0-9]', '', 'g')) for update;
  if gid is null then raise exception 'Mã mời không đúng hoặc đã đổi'; end if;
  if (select count(*) from public.ggym_members m where m.group_id = gid) >= 10 then
    raise exception 'Nhóm đã đủ 10 người';
  end if;
  insert into public.ggym_members (user_id, group_id, name, goal)
  values (me, gid, left(btrim(my_name), 20), my_goal);
end $$;

-- đổi tên / mục tiêu của mình; group_name chỉ có tác dụng với trưởng nhóm
create or replace function public.ggym_group_save(my_name text, my_goal integer, group_name text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  update public.ggym_members m set name = left(btrim(my_name), 20), goal = my_goal where m.user_id = me;
  if not found then raise exception 'Bạn không còn ở trong nhóm'; end if;
  if group_name is not null then
    update public.ggym_groups g set name = left(btrim(group_name), 40) where g.owner = me;
  end if;
end $$;

-- rời nhóm: các buổi đã chia sẻ và lượt cụng tạ của mình bị xoá theo (on delete cascade)
create or replace function public.ggym_group_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  delete from public.ggym_members m where m.user_id = me;
end $$;

-- trưởng nhóm: đổi mã mời; có member thì mời người đó ra (mã cũng đổi để không vào lại bằng mã cũ)
create or replace function public.ggym_group_recode(member uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); gid uuid;
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  select g.id into gid from public.ggym_groups g
  join public.ggym_members m on m.group_id = g.id and m.user_id = me where g.owner = me;
  if gid is null then raise exception 'Chỉ trưởng nhóm làm được việc này'; end if;
  if member = me then raise exception 'Muốn ra khỏi nhóm thì bấm Rời nhóm'; end if;
  update public.ggym_groups g set code = public.ggym_new_code() where g.id = gid;
  delete from public.ggym_members m where m.user_id = member and m.group_id = gid;
end $$;

-- gửi tóm tắt buổi tập của chính mình; gone = id các buổi đã xoá.
-- Chỉ nhận buổi từ tuần vào nhóm trở đi, bản gửi lên cũ hơn bản đang có thì bỏ qua.
create or replace function public.ggym_group_post(items jsonb, gone text[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); since timestamptz;
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  select m.joined_at - interval '8 days' into since from public.ggym_members m where m.user_id = me;
  if since is null then raise exception 'Bạn không còn ở trong nhóm'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 200 then
    raise exception 'Dữ liệu buổi tập không hợp lệ';
  end if;
  delete from public.ggym_posts p where p.user_id = me and p.id = any (gone);
  insert into public.ggym_posts as p (user_id, id, u, name, day, start_at, mins, sets, npr, prs)
  select me, x ->> 'id', (x ->> 'u')::bigint, left(coalesce(x ->> 'name', ''), 60),
         (x ->> 'day')::date, to_timestamp((x ->> 'start')::double precision / 1000),
         least(greatest((x ->> 'mins')::integer, 0), 1440), least(greatest((x ->> 'sets')::integer, 0), 999),
         least(greatest((x ->> 'npr')::integer, 0), 999),
         (select coalesce(jsonb_agg(jsonb_build_object('n', left(q.r ->> 'n', 80), 'v', left(q.r ->> 'v', 30))), '[]'::jsonb)
          from (select r from jsonb_array_elements(
                  case when jsonb_typeof(x -> 'prs') = 'array' then x -> 'prs' else '[]'::jsonb end) as r limit 3) q)
  from jsonb_array_elements(items) as x
  where to_timestamp((x ->> 'start')::double precision / 1000) between since and now() + interval '1 day'
    and (x ->> 'day')::date between since::date and current_date + 2
  on conflict (user_id, id) do update
  set u = excluded.u, name = excluded.name, day = excluded.day, start_at = excluded.start_at,
      mins = excluded.mins, sets = excluded.sets, npr = excluded.npr, prs = excluded.prs
  where excluded.u >= p.u;
end $$;

-- cụng tạ / bỏ cụng tạ cho buổi của người khác trong cùng nhóm
create or replace function public.ggym_group_kudos(member uuid, post text, give boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Chưa đăng nhập' using errcode = '28000'; end if;
  if member = me or not exists (
    select 1 from public.ggym_posts p
    join public.ggym_members a on a.user_id = p.user_id
    join public.ggym_members b on b.group_id = a.group_id and b.user_id = me
    where p.user_id = member and p.id = post
  ) then raise exception 'Buổi tập này không còn trong nhóm'; end if;
  if give then
    insert into public.ggym_kudos (user_id, post_id, from_id) values (member, post, me) on conflict do nothing;
  else
    delete from public.ggym_kudos k where k.user_id = member and k.post_id = post and k.from_id = me;
  end if;
end $$;

-- Postgres mặc định cho mọi người chạy hàm mới: thu hồi hết rồi chỉ cấp cho người đã đăng nhập.
revoke execute on function
  public.ggym_members_gone(), public.ggym_new_code(),
  public.ggym_group_get(date), public.ggym_group_create(text, text, integer), public.ggym_group_join(text, text, integer),
  public.ggym_group_save(text, integer, text), public.ggym_group_leave(), public.ggym_group_recode(uuid),
  public.ggym_group_post(jsonb, text[]), public.ggym_group_kudos(uuid, text, boolean)
from public, anon, authenticated;
grant execute on function
  public.ggym_group_get(date), public.ggym_group_create(text, text, integer), public.ggym_group_join(text, text, integer),
  public.ggym_group_save(text, integer, text), public.ggym_group_leave(), public.ggym_group_recode(uuid),
  public.ggym_group_post(jsonb, text[]), public.ggym_group_kudos(uuid, text, boolean)
to authenticated;

-- báo PostgREST nạp lại danh sách hàm ngay, không phải chờ
notify pgrst, 'reload schema';
