# Uji migrasi

Menjalankan semua berkas di `supabase/migrations/` pada PostgreSQL sementara di memori (PGlite), lalu
memeriksa izin dan aturan tabel dari `0002_agent_backend.sql`. Tidak ada koneksi ke proyek Supabase, dan
tidak perlu Docker.

Membutuhkan Node 22 atau lebih baru.

```bash
cd supabase/tests
npm ci
npm test
```

Bagian Supabase yang dibutuhkan migrasi (`auth`, `storage`, dan peran `anon`, `authenticated`,
`service_role`) ditiru di awal berkas tes. Karena itu tes ini tidak menggantikan percobaan di proyek
Supabase untuk pengembangan, terutama untuk Storage dan PostgREST.

Tes berjalan berurutan dan memakai data dari langkah sebelumnya. Tambahkan langkah baru di tempat yang
sesuai, bukan selalu di akhir.
