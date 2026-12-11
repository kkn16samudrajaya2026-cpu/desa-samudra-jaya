-- Jalankan di Supabase > SQL Editor.
-- Tabel ini menyimpan seluruh data website sebagai satu dokumen JSON.
-- Hanya service_role key (dipakai server Vercel) yang boleh mengakses.

create table if not exists public.desa_data (
  id text primary key,
  doc jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.desa_data enable row level security;

-- Sengaja tidak ada policy untuk anon/authenticated.
-- service_role melewati RLS, sehingga hanya server yang bisa membaca/menulis.

comment on table public.desa_data is 'Data website Desa Samudra Jaya (dokumen JSON tunggal).';
comment on column public.desa_data.version is 'Dipakai untuk mencegah dua staff saling menimpa perubahan.';
