# Backend REMBUK

Kerangka layanan agen. Endpoint, autentikasi, penyimpanan, persetujuan, dan penerbitan sudah berjalan.
Agennya masih **tiruan**: setiap teksnya berawalan `[DATA TIRUAN]` atau `[MOCK DATA]`, dan tidak ada LLM
yang dipanggil.

Rancangan: [docs/ai-architecture.md](../docs/ai-architecture.md).
Kontrak: [docs/api-contract.md](../docs/api-contract.md).

## Menjalankan

Membutuhkan Python 3.12 atau lebih baru.

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e '.[dev]'
cp .env.example .env
```

Untuk mencoba tanpa Supabase, isi `DEMO_MODE=true` di `.env`, lalu:

```bash
.venv/bin/uvicorn app.main:app --factory --reload
.venv/bin/python -m pytest
```

Isi `NEXT_PUBLIC_API_URL=http://localhost:8000` di `.env.local` milik website. Mode demo hanya cocok
dengan website yang juga berjalan tanpa Supabase.

Untuk Render: root directory `backend`, build `pip install .`, start
`uvicorn app.main:app --factory --host 0.0.0.0 --port $PORT`, health check `/health`. Pakai satu worker.

Jangan memakai agen tiruan pada proyek Supabase produksi. Hasil tiruan yang tersimpan akan dianggap sebagai
jawaban agen saat diskusi dilanjutkan.

## Isi

| Berkas | Tugas |
| --- | --- |
| `app/main.py` | Endpoint dan perakitan |
| `app/auth.py` | Verifikasi token |
| `app/repository.py` | Satu-satunya pemegang secret key |
| `app/user_data.py` | Membaca data seniman dengan token mereka |
| `app/planning.py`, `app/runner.py` | Aturan rencana, urutan agen, event, dan kelanjutan proses |
| `app/publishing.py` | Revisi, persetujuan, penerbitan, penarikan |
| `app/agents/` | Agen (TODO) dan agen tiruan |
| `app/llm/`, `app/search/` | Interface, anggaran token, provider (TODO) |
| `app/pricing.py`, `app/report.py` | Harga dan laporan (TODO) |
| `app/i18n.py` | Teks dua bahasa |

## Urutan TODO

Cari `TODO(` di `app/`. Uji setiap langkah sebelum melanjutkan.

1. `1a` `llm/groq.py`, lalu `1b` `llm/gateway.py`
2. `2a` `agents/orchestrator.py`, `2b` `agents/lumi.py`, `2c` `agents/rana.py`
3. `3a` `search/tavily.py`, `3b` dan `3c` `pricing.py`, `3d` sampai `3f` `agents/nara.py`
4. `4` `agents/kavi.py`
5. `5` `report.py`
6. `6` `main.py`: hapus pengaman di `real_team`, lalu isi `MOCK_AGENTS=false`
