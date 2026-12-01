-- ARNABVISUALS database + storage setup
-- Run this entire file in Supabase Dashboard -> SQL Editor.
-- Then create your admin Auth user and run the one-line admin grant in README.md.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 90),
  slug text not null unique,
  description text not null default '',
  cover_image_url text,
  published_at date,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums(id) on delete cascade,
  title text not null default 'Untitled photograph',
  alt_text text not null default '',
  storage_path text not null unique,
  is_featured boolean not null default false,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists albums_public_order_idx on public.albums(is_published, sort_order);
create index if not exists photos_album_public_order_idx on public.photos(album_id, is_published, sort_order);

create or replace function public.is_arnabvisuals_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_arnabvisuals_admin() from public;
grant execute on function public.is_arnabvisuals_admin() to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.albums enable row level security;
alter table public.photos enable row level security;

-- An authenticated user can only check their own admin membership.
drop policy if exists "admin can read own membership" on public.admin_users;
create policy "admin can read own membership" on public.admin_users
for select to authenticated using (user_id = auth.uid());

-- Published content is public. Administrators can see and manage drafts too.
drop policy if exists "public reads published albums" on public.albums;
create policy "public reads published albums" on public.albums
for select to anon, authenticated using (is_published or public.is_arnabvisuals_admin());
drop policy if exists "admins insert albums" on public.albums;
create policy "admins insert albums" on public.albums
for insert to authenticated with check (public.is_arnabvisuals_admin());
drop policy if exists "admins update albums" on public.albums;
create policy "admins update albums" on public.albums
for update to authenticated using (public.is_arnabvisuals_admin()) with check (public.is_arnabvisuals_admin());
drop policy if exists "admins delete albums" on public.albums;
create policy "admins delete albums" on public.albums
for delete to authenticated using (public.is_arnabvisuals_admin());

drop policy if exists "public reads published photos" on public.photos;
create policy "public reads published photos" on public.photos
for select to anon, authenticated using (
  is_published and exists (select 1 from public.albums a where a.id = album_id and a.is_published)
  or public.is_arnabvisuals_admin()
);
drop policy if exists "admins insert photos" on public.photos;
create policy "admins insert photos" on public.photos
for insert to authenticated with check (public.is_arnabvisuals_admin());
drop policy if exists "admins update photos" on public.photos;
create policy "admins update photos" on public.photos
for update to authenticated using (public.is_arnabvisuals_admin()) with check (public.is_arnabvisuals_admin());
drop policy if exists "admins delete photos" on public.photos;
create policy "admins delete photos" on public.photos
for delete to authenticated using (public.is_arnabvisuals_admin());

-- Public image delivery, admin-only upload/delete. Bucket is intentionally public
-- so published portfolio images can load without exposing any admin privileges.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-photos', 'portfolio-photos', true, 15728640, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public = true, file_size_limit = 15728640,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif'];

drop policy if exists "public reads portfolio photos" on storage.objects;
create policy "public reads portfolio photos" on storage.objects
for select to anon, authenticated using (bucket_id = 'portfolio-photos');
drop policy if exists "admins upload portfolio photos" on storage.objects;
create policy "admins upload portfolio photos" on storage.objects
for insert to authenticated with check (bucket_id = 'portfolio-photos' and public.is_arnabvisuals_admin());
drop policy if exists "admins update portfolio photos" on storage.objects;
create policy "admins update portfolio photos" on storage.objects
for update to authenticated using (bucket_id = 'portfolio-photos' and public.is_arnabvisuals_admin())
with check (bucket_id = 'portfolio-photos' and public.is_arnabvisuals_admin());
drop policy if exists "admins delete portfolio photos" on storage.objects;
create policy "admins delete portfolio photos" on storage.objects
for delete to authenticated using (bucket_id = 'portfolio-photos' and public.is_arnabvisuals_admin());
