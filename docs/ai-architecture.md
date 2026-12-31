# Arsitektur backend AI REMBUK

Status: **disetujui, kerangka tersedia di `backend/`**. Prompt dan logika inti agen belum ditulis.
Kontrak untuk frontend ada di [api-contract.md](api-contract.md).

Angka kuota diperiksa pada 31 Desember 2026. Angka token adalah batas yang ditetapkan sebelum prompt
ditulis, jadi ukur lagi setelah prompt selesai.

## 1. Keputusan utama

| Keputusan | Alasan |
| --- | --- |
| Alat dijalankan oleh kode, bukan lewat tool calling LLM | Groq tidak mendukung tool use bersama Structured Outputs. Teks dari halaman web juga jadi tidak bisa memicu alat. |
| Hasil terstruktur agen disimpan di tabel `agent_results` | Endpoint laporan hanya menerima teks pesan. Tanpa data ini, laporan tidak bisa disusun tanpa LLM. |
| Hanya Lumi yang menerima gambar | Satu gambar memakan 2.048 token. Agen lain membaca hasil Lumi. |
| Kata kunci pencarian pertama dibuat Lumi | Menghemat satu panggilan. Kata kunci baru tetap dibuat Nara. |
| LLM merujuk sumber lewat ID (`c1`), bukan URL | Kode yang mengisi URL, judul, dan waktu, sehingga URL tidak bisa dikarang. |
| Isi yang disetujui tidak bisa diubah, dan penerbitan hanya menerima ID dan hash | Isi yang terbit dijamin sama dengan yang disetujui. |
| Agen berjalan berurutan dalam satu proses | Setiap agen membaca hasil agen sebelumnya, dan kuotanya terbatas. |
| Jenis produk harus disebut seniman | Jika tidak jelas, Lumi dan Rana tetap bekerja, lalu Orchestrator bertanya. Nara dan Kavi menunggu jawabannya. |
| Halaman publik dibaca langsung dari Supabase | Halaman tetap terbuka walaupun backend sedang tertidur. |

## 2. Komponen

```mermaid
flowchart LR
  subgraph Browser
    WEB["Studio, dengan login"]
    PUB["Halaman listing, tanpa login"]
  end
  subgraph Backend["Backend FastAPI, satu proses"]
    API["Endpoint HTTP"]
    AUTH["Auth dan kepemilikan"]
    ORC["Orchestrator dan runner"]
    AG["Agen: Lumi, Rana, Nara, Kavi"]
    CODE["Kode murni: harga, laporan, teks id/en"]
    PROP["Usulan dan penerbitan"]
    GW["LLM gateway: kuota, retry, validasi"]
    SEA["Search service: cache"]
    IMG["Image loader"]
    REPO["Repository: satu-satunya pemegang secret key"]
    UD["User data: memakai token seniman"]
  end
  GROQ["Groq"]
  TAV["Tavily"]
  SB[("Supabase: Auth, Postgres, Storage")]

  WEB -->|"runs, reports, proposals, listings"| API
  WEB -->|"pesan dan laporan, dengan RLS"| SB
  API --> AUTH
  API --> ORC
  API --> CODE
  API --> PROP
  ORC --> AG
  AG --> GW
  AG --> SEA
  AG --> IMG
  AG --> CODE
  ORC --> REPO
  PROP --> REPO
  SEA --> REPO
  GW --> GROQ
  SEA --> TAV
  PUB -->|"listing terbit dan salinan gambar"| SB
  IMG --> UD
  PROP --> UD
  UD --> SB
  AUTH --> SB
  REPO --> SB
```

Interface yang bisa diganti:

| Interface | Implementasi awal | Metode |
| --- | --- | --- |
| `LLMProvider` | `GroqProvider` (TODO) | `complete(model, prompt, schema, max_output_tokens)` |
| `LLM` | `LLMGateway` (TODO) | `structured(step, prompt, output)` |
| `SearchProvider` | `TavilyProvider` (TODO) | `search(query, language, max_results)` |
| `Repository` | `SupabaseRepository`, `MemoryRepository` | Hasil agen, usulan, listing, cache |
| `UserData` | `SupabaseUserData`, `DemoUserData` | Diskusi dan gambar milik seniman |
| `Planner`, `Agent` | Kelas di `app/agents/` (TODO), agen tiruan | `plan(...)`, `run(...)` |

`MemoryRepository` dipakai untuk tes dan mode demo. Isinya hilang saat proses berhenti.

## 3. Urutan satu sesi

```mermaid
sequenceDiagram
  autonumber
  participant W as Website
  participant B as Backend
  participant L as LLM
  participant S as Pencarian
  participant D as Supabase

  W->>B: POST /v1/discussions/{id}/runs
  B->>D: Verifikasi JWT, baca diskusi dengan token seniman
  B->>D: Baca agent_results untuk permintaan ini
  B->>L: Orchestrator membuat rencana
  B-->>W: plan (agents, reason, steps)
  B-->>W: agent_started lumi
  B->>D: Unduh gambar
  B->>L: Lumi: gambar ke deskripsi terstruktur
  B->>D: Simpan hasil Lumi
  B-->>W: message lumi
  B-->>W: agent_started rana
  B->>L: Rana: hasil Lumi dan niat seniman
  B->>D: Simpan hasil Rana
  B-->>W: message rana
  B-->>W: agent_started nara
  loop Pencarian awal, lalu maksimal 2 kali ulang
    B-->>W: tool_call web_search
    B->>S: Kata kunci id dan en
    B-->>W: tool_result
    opt Pembanding sah kurang dari 3 dan masih ada jatah
      B->>L: Nara: minta kata kunci baru
    end
  end
  B->>L: Nara: analisis pembanding
  Note over B: Kode menghitung kisaran harga penawaran
  B->>D: Simpan hasil Nara
  B-->>W: message nara dengan market_notes
  B-->>W: agent_started kavi
  B->>L: Kavi: strategi dan draf listing
  B->>D: Simpan hasil Kavi dan usulan
  B-->>W: message kavi
  B-->>W: action_proposed
  B-->>W: message orchestrator, dari templat
  B-->>W: done
  W->>B: POST /v1/discussions/{id}/reports
  B->>D: Baca agent_results
  B-->>W: Laporan yang disusun kode
```

Hasil selalu disimpan **sebelum** event `message` dikirim. Selama menunggu, backend mengirim baris
kosong setiap 10 detik agar koneksi tetap hidup. Klien saat ini sudah mengabaikan baris kosong.

### Memilih agen

1. Jika `requested_agents` terisi, hanya agen itu yang menjawab, ditambah Lumi bila aturan 4 berlaku.
2. Jika kosong, Orchestrator memilih berdasarkan `objective` dan catatan terakhir seniman.
3. Kode menentukan urutan, ketergantungan, dan alat setiap agen. Nilai dari LLM untuk ketiganya
   diabaikan. Aturannya ada di `app/planning.py`.
4. Lumi ditambahkan hanya jika agen lain dipanggil dan diskusi belum punya hasil Lumi.
5. Jika rencana tetap tidak valid setelah satu kali ulang, kode memakai pemetaan `objective` yang
   sama dengan `lib/domain/agents.ts`, atau agen yang sudah hadir untuk pesan lanjutan.

### Jenis produk

Pilihannya: `digital_download`, `print`, `sticker`, `merchandise`, dan `commission`.

1. Orchestrator mengisi `product_type` beserta kutipan persis dari seniman. Kode membuang jenis produk
   jika kutipan itu tidak ditemukan dalam tulisan seniman.
2. Jika jenis produk belum diketahui, Nara ditunda. Kavi ikut ditunda pada tujuan `market_analysis` dan
   `prepare_for_selling`.
3. Lumi dan Rana tetap bekerja. Orchestrator lalu mengirim pertanyaan sebagai `message`, dan giliran
   kembali ke seniman. Klien lama sudah bisa menampilkannya.
4. Setelah seniman menjawab, agen yang ditunda masuk ke rencana berikutnya.

### Melanjutkan proses yang gagal

`request_key` adalah ID pesan terakhir dari `artist`, atau `first_round` jika belum ada.

| Pesan agen ada di `messages` | Ada di `agent_results` | Tindakan |
| --- | --- | --- |
| Ya | Ya | Lewati. Hasilnya menjadi konteks agen berikutnya. |
| Tidak | Ya | Kirim ulang `message` yang tersimpan, tanpa LLM. |
| Ya | Tidak | Lewati. Teks pesannya menjadi konteks. |
| Tidak | Tidak | Jalankan agen. |

Rencana juga disimpan di `agent_results` dengan `agent = 'orchestrator'`, sehingga proses lanjutan
memakai rencana yang sama. Usulan terbaru untuk permintaan itu dikirim ulang.

Hanya satu proses boleh berjalan per diskusi. Permintaan kedua mendapat `409`. Jika browser menutup
koneksi, backend berhenti sebelum panggilan LLM berikutnya.

## 4. Agen

| Agen | Tanggung jawab | Masukan | Keluaran | Model | Alat (dijalankan kode) |
| --- | --- | --- | --- | --- | --- |
| Orchestrator | Memilih agen dan tugas, mengenali jenis produk | Tujuan, niat, catatan terakhir, daftar hasil yang ada | `Plan` | `qwen/qwen3.8-27b` | Tidak ada |
| Lumi | Mendeskripsikan yang terlihat, tanpa menilai pasar | Gambar, judul, ukuran, catatan untuk Lumi | `LumiOutput` | `qwen/qwen3.8-27b` | `read_image` |
| Rana | Mengkritik kecocokan karya dengan niat | Hasil Lumi, niat, hasil yang diinginkan, catatan | `RanaOutput` | `qwen/qwen3.8-27b` | Tidak ada |
| Nara | Mencari pembanding, memisahkan temuan dan hipotesis | Ringkasan Lumi, jenis produk, cuplikan pembanding | `SearchTerms`, `NaraOutput` | `openai/gpt-oss-120b` | `web_search`, `price_calculator` |
| Kavi | Strategi dan draf listing, tanpa angka harga | Ringkasan Lumi, Rana, Nara, kisaran harga dari kode | `KaviOutput` | `openai/gpt-oss-120b` | `propose_listing` |

Model di atas adalah nilai awal. Setiap agen punya variabel sendiri: `ORCHESTRATOR_MODEL`, `LUMI_MODEL`,
`RANA_MODEL`, `NARA_MODEL`, dan `KAVI_MODEL`. `TEXT_MODELS` menentukan dua model teks yang saling
menjadi cadangan.

Groq memberi label **preview** pada qwen3.8-27b, yang menurut dokumentasinya ditujukan untuk evaluasi,
bukan produksi. Model itu bisa berubah atau dihentikan, dan Lumi tidak punya cadangan.

Pesan penutup Orchestrator dan laporan memakai templat dua bahasa. Untuk pesan lanjutan, agen
mengembalikan hasil lengkap yang diperbarui. Laporan memakai hasil terbaru setiap agen.

### Pembanding dan harga

Sebuah **pembanding sah** memenuhi semua syarat berikut:

- URL http(s) unik setelah parameter pelacakan dibuang.
- Harga dan mata uang terbaca oleh kode di cuplikan sumber.
- Jenis produknya sama dengan jenis produk yang disebut seniman.
- Mata uangnya sama dengan pembanding lain dalam kelompoknya.

Aturannya:

1. Pencarian berhenti begitu satu mata uang punya minimal 3 pembanding sah.
2. Setiap putaran mengirim satu kueri Indonesia dan satu kueri Inggris. Maksimal 3 putaran, termasuk
   pencarian pertama.
3. Nara menandai pembanding yang relevan. Kode menghitung ulang setelah itu. Nara tidak bisa
   menambah pembanding atau mengubah harga.
4. Untuk 3 sampai 4 pembanding, kisaran adalah nilai minimum sampai maksimum. Mulai dari 5, kisaran
   adalah kuartil 1 sampai kuartil 3.
5. Mata uang tidak dikonversi, karena tidak ada sumber kurs dalam rancangan ini.
6. Jika kurang dari 3, setiap referensi tetap tampil dengan harga dan tautannya, tanpa kisaran.
7. Teks Kavi yang memuat jumlah uang harus ditolak (TODO 4).

Teksnya selalu menyebut "harga penawaran" dan "bukan harga terjual". Harga listing hanya diisi oleh
seniman.

## 5. Skema JSON

Skema yang dikirim ke LLM mengikuti mode `strict` Groq: semua field ada di `required`, field opsional
memakai `null`, dan `additionalProperties` bernilai `false`. Batas panjang dan jumlah tidak dikirim,
tetapi diperiksa Pydantic. Key dan enum berbahasa Inggris. Isi teks mengikuti `language`.

### 5.1 Rencana

```json
{
  "$id": "Plan",
  "type": "object",
  "additionalProperties": false,
  "required": ["reason", "steps", "product_type", "product_type_quote"],
  "properties": {
    "reason": { "type": "string" },
    "steps": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["id", "agent", "task", "tools", "depends_on"],
        "properties": {
          "id": { "type": "string" },
          "agent": { "enum": ["lumi", "rana", "nara", "kavi"] },
          "task": { "type": "string" },
          "tools": {
            "type": "array",
            "items": { "enum": ["read_image", "web_search", "price_calculator", "propose_listing"] }
          },
          "depends_on": { "type": "array", "items": { "type": "string" } }
        }
      }
    },
    "product_type": { "enum": ["digital_download", "print", "sticker", "merchandise", "commission", null] },
    "product_type_quote": { "type": ["string", "null"] }
  }
}
```

### 5.2 Keluaran agen

Field `message` adalah teks yang tampil di ruang diskusi, maksimal 8.000 karakter sesuai database.

```json
{
  "$id": "AgentOutputs",
  "$defs": {
    "texts": { "type": "array", "items": { "type": "string" } },
    "SearchTerms": {
      "type": "object",
      "additionalProperties": false,
      "required": ["id", "en"],
      "properties": {
        "id": { "$ref": "#/$defs/texts" },
        "en": { "$ref": "#/$defs/texts" }
      }
    },
    "LumiOutput": {
      "type": "object",
      "additionalProperties": false,
      "required": ["message", "summary", "subjects", "medium_guess", "style", "composition", "palette", "visible_text", "strengths", "weaknesses", "uncertainties", "recommendations", "search_terms"],
      "properties": {
        "message": { "type": "string" },
        "summary": { "type": "string" },
        "subjects": { "$ref": "#/$defs/texts" },
        "medium_guess": { "type": ["string", "null"] },
        "style": { "$ref": "#/$defs/texts" },
        "composition": {
          "type": "object",
          "additionalProperties": false,
          "required": ["focal_point", "balance", "negative_space"],
          "properties": {
            "focal_point": { "type": "string" },
            "balance": { "type": "string" },
            "negative_space": { "type": "string" }
          }
        },
        "palette": { "$ref": "#/$defs/texts" },
        "visible_text": { "$ref": "#/$defs/texts" },
        "strengths": { "$ref": "#/$defs/texts" },
        "weaknesses": { "$ref": "#/$defs/texts" },
        "uncertainties": { "$ref": "#/$defs/texts" },
        "recommendations": { "$ref": "#/$defs/texts" },
        "search_terms": { "$ref": "#/$defs/SearchTerms" }
      }
    },
    "RanaOutput": {
      "type": "object",
      "additionalProperties": false,
      "required": ["message", "evaluation", "intention_match", "intention_reason", "strengths", "weaknesses", "recommendations"],
      "properties": {
        "message": { "type": "string" },
        "evaluation": { "type": "string" },
        "intention_match": { "enum": ["supports", "partly", "conflicts", "unclear"] },
        "intention_reason": { "type": "string" },
        "strengths": { "$ref": "#/$defs/texts" },
        "weaknesses": { "$ref": "#/$defs/texts" },
        "recommendations": { "$ref": "#/$defs/texts" }
      }
    },
    "NaraOutput": {
      "type": "object",
      "additionalProperties": false,
      "required": ["message", "audience", "relevant_source_ids", "findings", "hypotheses", "recommendations"],
      "properties": {
        "message": { "type": "string" },
        "audience": { "type": "string" },
        "relevant_source_ids": { "$ref": "#/$defs/texts" },
        "findings": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": ["text", "source_id"],
            "properties": {
              "text": { "type": "string" },
              "source_id": { "type": "string" }
            }
          }
        },
        "hypotheses": { "$ref": "#/$defs/texts" },
        "recommendations": { "$ref": "#/$defs/texts" }
      }
    },
    "KaviOutput": {
      "type": "object",
      "additionalProperties": false,
      "required": ["message", "positioning", "recommendations", "product_description", "listing_draft"],
      "properties": {
        "message": { "type": "string" },
        "positioning": { "type": "string" },
        "recommendations": { "$ref": "#/$defs/texts" },
        "product_description": { "type": ["string", "null"] },
        "listing_draft": {
          "anyOf": [
            { "type": "null" },
            {
              "type": "object",
              "additionalProperties": false,
              "required": ["title", "description", "tags", "license"],
              "properties": {
                "title": { "type": "string" },
                "description": { "type": "string" },
                "tags": { "$ref": "#/$defs/texts" },
                "license": { "type": "string" }
              }
            }
          ]
        }
      }
    }
  }
}
```

`source_id` yang tidak dikenal mengubah temuan itu menjadi hipotesis. Kode menambahkan `image_sha256` pada
hasil Lumi, dan `product_type` pada usulan listing.

### 5.3 Data yang ditambahkan kode pada hasil Nara

```json
{
  "comparables": [
    {
      "id": "c1",
      "title": "Contoh judul",
      "url": "https://example.com/item",
      "product_type": "print",
      "price": { "amount": "150000", "currency": "IDR" },
      "retrieved_at": "2026-12-31T09:00:00Z",
      "relevant": true
    }
  ],
  "price_range": {
    "product_type": "print",
    "low": { "amount": "120000", "currency": "IDR" },
    "high": { "amount": "210000", "currency": "IDR" },
    "basis": "asking_price",
    "method": "min_max",
    "source_ids": ["c1", "c2", "c3"]
  },
  "search_rounds": 1,
  "search_status": "ok"
}
```

`price_range` bernilai `null` jika pembanding kurang dari 3. `search_status`: `ok`, `insufficient`, atau
`unavailable`. Jumlah uang disimpan sebagai string
desimal agar tidak ada pembulatan float.

### 5.4 Event

Event lama tidak berubah. `parseEvent` di `lib/agents/http.ts` melewati tipe yang tidak dikenal dan
hanya mengambil field yang ia pakai, jadi tambahan ini aman untuk klien lama.

| Event | Perubahan |
| --- | --- |
| `plan` | Tambah `steps`, dengan bentuk sama seperti `steps` di bagian 5.1 |
| `error` | Tambah `code`, `retryable`, `retry_after_s`. `detail` tetap ada. |
| `tool_call`, `tool_result`, `action_proposed` | Baru |

```json
{
  "$id": "NewEvents",
  "oneOf": [
    {
      "type": "object",
      "required": ["type", "call_id", "step_id", "agent", "tool", "input"],
      "properties": {
        "type": { "const": "tool_call" },
        "call_id": { "type": "string" },
        "step_id": { "type": "string" },
        "agent": { "enum": ["lumi", "rana", "nara", "kavi"] },
        "tool": { "enum": ["read_image", "web_search", "price_calculator", "propose_listing"] },
        "input": { "type": "object" }
      }
    },
    {
      "type": "object",
      "required": ["type", "call_id", "agent", "tool", "status", "summary"],
      "properties": {
        "type": { "const": "tool_result" },
        "call_id": { "type": "string" },
        "agent": { "enum": ["lumi", "rana", "nara", "kavi"] },
        "tool": { "enum": ["read_image", "web_search", "price_calculator", "propose_listing"] },
        "status": { "enum": ["ok", "empty", "error"] },
        "summary": { "type": "string" },
        "result_count": { "type": ["integer", "null"] },
        "cached": { "type": "boolean" }
      }
    },
    {
      "type": "object",
      "required": ["type", "agent", "proposal"],
      "properties": {
        "type": { "const": "action_proposed" },
        "agent": { "const": "kavi" },
        "proposal": { "$ref": "ActionProposal" }
      }
    }
  ]
}
```

Contoh aliran:

```
{"type":"plan","agents":["lumi","nara"],"reason":"Nara perlu deskripsi dari Lumi.","steps":[{"id":"s1","agent":"lumi","task":"Deskripsikan karya.","tools":["read_image"],"depends_on":[]},{"id":"s2","agent":"nara","task":"Cari pembanding.","tools":["web_search","price_calculator"],"depends_on":["s1"]}]}
{"type":"tool_call","call_id":"t1","step_id":"s2","agent":"nara","tool":"web_search","input":{"query":"cetakan ilustrasi laut","language":"id","round":1}}
{"type":"tool_result","call_id":"t1","agent":"nara","tool":"web_search","status":"ok","summary":"4 pembanding dengan harga ditemukan.","result_count":4,"cached":false}
{"type":"error","detail":"Layanan AI sedang penuh. Jawaban yang sudah masuk tetap tersimpan.","code":"llm_unavailable","retryable":true,"retry_after_s":60}
```

`input` tidak pernah memuat `image_url` atau kunci.

### 5.5 Usulan aksi

```json
{
  "$id": "ActionProposal",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "action", "status", "payload", "payload_hash", "price_range", "expires_at", "contact_notice"],
  "properties": {
    "id": { "type": "string", "format": "uuid" },
    "action": { "const": "publish_listing" },
    "status": { "enum": ["proposed", "approved", "published", "rejected", "superseded"] },
    "payload": {
      "type": "object",
      "additionalProperties": false,
      "required": ["artwork_id", "image_sha256", "language", "artist_name", "is_mock", "title", "description", "tags", "product_type", "license", "price", "contact"],
      "properties": {
        "artwork_id": { "type": "string", "format": "uuid" },
        "image_sha256": { "type": "string", "pattern": "^[0-9a-f]{64}$" },
        "language": { "enum": ["id", "en"] },
        "artist_name": { "type": "string" },
        "is_mock": { "type": "boolean" },
        "title": { "type": "string" },
        "description": { "type": "string" },
        "tags": { "type": "array", "items": { "type": "string" } },
        "product_type": { "enum": ["digital_download", "print", "sticker", "merchandise", "commission"] },
        "license": { "type": "string" },
        "price": {
          "type": ["object", "null"],
          "additionalProperties": false,
          "required": ["amount", "currency"],
          "properties": {
            "amount": { "type": "string", "pattern": "^[0-9]{1,12}(\\.[0-9]{1,2})?$" },
            "currency": { "type": "string", "pattern": "^[A-Z]{3}$" }
          }
        },
        "contact": { "type": ["string", "null"], "maxLength": 300 }
      }
    },
    "payload_hash": { "type": "string", "pattern": "^[0-9a-f]{64}$" },
    "price_range": { "type": ["object", "null"] },
    "expires_at": { "type": "string", "format": "date-time" },
    "contact_notice": { "type": "string" }
  }
}
```

`price` dan `contact` selalu `null` pada usulan dari agen. `price_range` hanya informasi dan bukan bagian dari isi
yang disetujui. `artist_name` awalnya diambil dari profil. `is_mock` dan `image_sha256` tidak bisa diedit.

## 6. Anggaran, kuota, dan durasi

Angka ini adalah batas keras per langkah di `app/llm/budget.py`. Tes memastikan jumlahnya tetap muat.

| Langkah | Panggilan | Masuk | Keluar | Total | Model |
| --- | ---: | ---: | ---: | ---: | --- |
| Orchestrator | 1 | 900 | 300 | 1.200 | qwen3.8-27b |
| Lumi, termasuk 2.048 token gambar | 1 | 2.648 | 800 | 3.448 | qwen3.8-27b |
| Rana | 1 | 1.400 | 900 | 2.300 | qwen3.8-27b |
| Nara, kata kunci baru | 0 sampai 2 | 350 | 150 | 500 per panggilan | gpt-oss-120b |
| Nara, analisis | 1 | 2.400 | 900 | 3.300 | gpt-oss-120b |
| Kavi | 1 | 2.400 | 1.200 | 3.600 | gpt-oss-120b |
| **Sesi penuh** | **5 sampai 7** | | | **13.848 sampai 14.848** | |

Per sesi, qwen memakai 6.948 token dan gpt-oss 6.900 sampai 7.900 token. Keduanya di bawah batas 8.000
per menit. Laporan, harga, pertanyaan jenis produk, dan pesan penutup tidak memakai LLM.

### Durasi satu sesi penuh

| Kondisi | Durasi | Menunggu kuota | Target 90 detik |
| --- | ---: | ---: | --- |
| Tanpa pencarian ulang | 34 detik | 0 | Tercapai |
| Satu pencarian ulang | 39 detik | 0 | Tercapai |
| Dua pencarian ulang | 44 detik | 0 | Tercapai |
| Satu keluaran Lumi, Rana, atau Kavi harus diperbaiki | 88 detik | 46 sampai 48 | Tercapai, hampir tanpa sisa |
| gpt-oss tidak tersedia, semua memakai qwen | 80 detik | 46 | Tercapai |
| Dua pencarian ulang dan satu perbaikan | 98 detik | 46 sampai 48 | **Tidak tercapai** |
| Sesi kedua dimulai bersamaan | 94 detik | 60 | **Tidak tercapai** |
| Sesi kedua dimulai 30 detik kemudian | 64 detik | 30 | Tercapai |

Ini hasil simulasi, bukan pengukuran. Asumsinya: kuota menit masih kosong, 200 token per detik (Groq
mencantumkan 450 dan 500), 1,5 detik per panggilan, 3 detik per pencarian, dan seluruh anggaran
dihitung sejak awal panggilan. Waktu membangunkan server tidak termasuk.

Dengan pembagian dan anggaran awal, sesi normal butuh 81 detik dan sesi dengan dua pencarian ulang 96
detik. Karena itu anggaran diperkecil sekitar 10% dan Rana serta Orchestrator dipindah ke qwen.

Target 90 detik berlaku untuk **satu sesi pada satu waktu**. Kuota Groq dihitung untuk seluruh
organisasi, sehingga beberapa pengguna bersamaan akan mengantre. Paket gratis tidak bisa menghindarinya.

### Batas paket gratis

| Layanan | Batas | Kapasitas |
| --- | --- | --- |
| Groq, per model | 10 permintaan/menit, 100/hari, 8K token/menit, 200K token/hari | Sekitar 25 sampai 28 sesi penuh per hari untuk seluruh pengguna |
| Tavily | 1.000 kredit/bulan, 1 kredit per pencarian `basic` | Sekitar 166 sampai 500 sesi per bulan tanpa cache |

Pesan lanjutan, perbaikan, dan pemakaian cadangan mengurangi angka itu.

## 7. Kegagalan dan penanganannya

### Urutan panggilan LLM

Kebijakan ini ditulis di TODO 1b dan belum dijalankan kode.

1. Gateway memeriksa sisa kuota model dalam jendela 60 detik sebelum memanggil.
2. Untuk `429` dengan `Retry-After` sampai 10 detik, backend menunggu lalu mencoba sekali lagi.
3. Jika lebih lama, model teks lainnya dipakai bila kuotanya cukup. Jika keduanya penuh, backend
   menunggu yang lebih dulu tersedia, maksimal 60 detik.
4. Timeout 45 detik atau `5xx` dicoba sekali lagi, lalu memakai model lainnya.
5. Jika keduanya gagal, backend mengirim `error` dan stream berakhir tanpa `done`.

Qwen dan gpt-oss sama-sama berjalan di Groq. Mereka saling menutupi saat satu model penuh atau
bermasalah, tetapi **tidak saat Groq sendiri mati**.

Keluaran yang gagal validasi dikirim balik satu kali beserta pesan kesalahannya. Keluaran yang terpotong
di batas token juga dianggap tidak valid.

| Skenario | Yang terjadi | Kode |
| --- | --- | --- |
| Kedua model teks gagal | `error`. Hasil sebelumnya tersimpan. | `llm_unavailable` |
| Lumi gagal, atau gambar tidak bisa dibaca | `error`. Tidak ada model cadangan. Rencana tersimpan, jadi sesi bisa dilanjutkan. | `image_unavailable` |
| Keluaran tidak valid dua kali | `error` | `invalid_output` |
| Rencana tidak valid dua kali | Rencana standar dari kode | Tidak ada |
| Pencarian gagal atau kredit habis | `tool_result` berstatus `error`. Nara hanya memberi hipotesis, tanpa harga. | Tidak ada |
| Pembanding kurang dari 3 | Referensi tampil tanpa kisaran harga | Tidak ada |
| Penyimpanan hasil gagal | `error`, dan `message` tidak dikirim | `storage_unavailable` |
| Proses melewati 4 menit | `error`. Bisa dilanjutkan. | `run_timeout` |
| Server restart atau koneksi putus | Klien menganggapnya gagal. Bisa dilanjutkan. | Tidak ada |
| Token tidak valid | HTTP `401` | `unauthorized` |
| Diskusi tidak ada atau milik orang lain | HTTP `404` untuk keduanya | `not_found` |
| Proses lain masih berjalan | HTTP `409` | `run_in_progress` |

### Server yang tertidur

Render gratis tidur setelah 15 menit tanpa trafik dan butuh sekitar satu menit untuk bangun. Saat
tertidur, backend tidak bisa mengirim status apa pun. Jadi status "server sedang dibangunkan" ditentukan
website dari jawaban `GET /health`. Caranya ada di [api-contract.md](api-contract.md#get-health).

`/health` tidak memerlukan token dan tidak memanggil layanan lain.

## 8. Keamanan dan bahasa

**Secret key.** Hanya `app/repository.py` yang membaca kuncinya. Modul itu menolak tabel selain empat
tabel baru. Setiap metode menerima `AuthedUser` dari token yang sudah diverifikasi dan menambahkan
`user_id` ke setiap operasi. Ada dua hal di luar aturan "empat tabel":

- Bucket `listing-images`, karena salinan publik harus dibuat backend agar gambarnya sama dengan yang
  disetujui.
- `search_cache` tidak punya `user_id`. Isinya hasil pencarian publik dan tidak pernah dikirim langsung
  ke klien.

**Autentikasi.** JWT diverifikasi dengan JWKS Supabase: tanda tangan, `iss`, `aud`, dan `exp`, dengan
algoritma asimetris saja. Proyek yang masih memakai secret HS256 perlu pindah ke signing key asimetris.

**Kepemilikan.** `discussion.user_id` di isi permintaan bisa dipalsukan. Backend membaca diskusi, karya,
dan profil memakai token seniman, sehingga RLS yang memutuskan. Data dari database menggantikan data dari
permintaan.

**Gambar masuk.** Hanya signed URL milik karya itu di host Supabase yang sama persis. Redirect ditolak,
ukuran maksimal 10 MB dan 40 megapiksel. `data:` hanya diterima dalam mode demo.

**Isi yang tidak tepercaya.** Cuplikan web, teks di dalam gambar, dan catatan seniman dikirim terpisah
dari instruksi. LLM tidak bisa memanggil alat, URL dan harga diisi kode, dan penerbitan membutuhkan
persetujuan. Backend tidak membuka halaman hasil pencarian.

**Log.** Log hanya memuat ID diskusi, kode, dan jenis kesalahan. Log bawaan `httpx` dimatikan karena
mencatat URL lengkap, termasuk signed URL.

**Pengaman konfigurasi.** `APP_ENV=production` menolak mode demo dan agen tiruan. Mode demo menolak
konfigurasi Supabase.

**Agen tiruan.** `MOCK_AGENTS` memilih bagian yang tiruan, satu per satu. Teks agen tiruan selalu berlabel.
Agen asli yang membaca hasil tiruan mendapat catatan tambahan pada pesannya, dan `is_mock` pada listing
bernilai `true` jika ada bagian mana pun yang tiruan.

**Bahasa.** Kolom `discussions.language` adalah acuan, dan klien tidak punya izin mengubahnya. Field
`language` pada permintaan dipakai jika kolom itu tidak tersedia. Jika keduanya kosong, dipakai `id`.

## 9. Persetujuan dan penerbitan

```mermaid
sequenceDiagram
  autonumber
  participant A as Seniman
  participant W as Website
  participant B as Backend
  participant D as Supabase

  B->>D: Simpan usulan: payload dan hash
  B-->>W: action_proposed
  W->>A: Tampilkan isi lengkap
  A->>W: Isi harga dan kontak, atau ubah teks
  W->>B: POST /v1/proposals/{id}/revisions
  B->>D: Tutup usulan lama, simpan usulan baru
  B-->>W: Usulan baru dengan hash baru
  A->>W: Setujui versi final
  W->>B: POST /v1/proposals/{id}/approve dengan payload_hash
  B->>D: Setujui jika hash cocok dan masih terbuka
  W->>B: POST /v1/listings dengan proposal_id dan payload_hash
  B->>D: Baca file asli dengan token seniman
  Note over B: Cocokkan SHA-256 dan buat salinan kecil
  B->>D: Unggah salinan, lalu publish_listing dalam satu transaksi
  B-->>W: Listing terbit
  A->>W: Tarik kembali
  W->>B: POST /v1/listings/{id}/withdraw
  B->>D: Sembunyikan listing, lalu hapus salinan gambar
```

Cara mencegah isi berubah setelah disetujui:

1. Isi usulan tidak pernah diedit. Setiap perubahan menjadi usulan baru dengan hash baru, dan
   persetujuan lama gugur. Draf baru dari Kavi juga menggugurkannya.
2. Hash adalah SHA-256 dari JSON kanonis: key terurut, UTF-8, teks dinormalisasi NFC, tanpa float.
3. Database tidak memberi izin mengubah kolom `payload`, termasuk kepada backend.
4. Endpoint penerbitan tidak menerima isi. Isinya disalin dari baris yang disetujui.
5. Transaksi mengunci baris, lalu memeriksa pemilik, status, hash, masa berlaku, harga, dan kontak.
6. `proposal_id` unik di `listings`, jadi permintaan ganda mengembalikan listing yang sama.
7. File asli harus cocok dengan `image_sha256` yang disetujui.

Usulan berlaku 7 hari, dan persetujuan berlaku 24 jam. Runner agen tidak punya akses ke modul
penerbitan. Menerima rekomendasi di laporan **bukan** persetujuan untuk menerbitkan.

### Kontak seniman

Kontak adalah satu tautan `https` atau satu alamat email, bagian dari isi yang dikunci saat disetujui.
Tanpa kontak, persetujuan ditolak dengan `contact_missing`, dan database memeriksanya lagi saat terbit.

- Agen tidak bisa mengisinya: skema keluaran Kavi tidak punya field itu dan menolak field tambahan.
- Backend juga tidak menyalin email akun, karena seniman mungkin tidak ingin alamat itu terbuka.
- Setiap usulan membawa `contact_notice`, keterangan bahwa kontak akan terlihat publik. Website wajib
  menampilkannya sebelum persetujuan.
- Draf baru dari Kavi memulai kontak dan harga dari kosong lagi.

### Gambar di halaman publik

Bucket `artworks` tetap privat. Saat listing terbit, backend membuat **salinan JPEG dengan sisi terpanjang
1.200 piksel** tanpa metadata, lalu menyimpannya di bucket publik `listing-images` dengan nama acak.

| Pilihan lain | Alasan tidak dipakai |
| --- | --- |
| Membuka bucket `artworks` | Semua file asli menjadi publik |
| Signed URL ke file asli | Membuka file resolusi penuh dan kedaluwarsa |
| Gambar lewat backend | Halaman kosong saat Render tertidur |

Saat listing ditarik, halamannya langsung hilang dari database, lalu salinannya dihapus. Jika penghapusan
gagal, API mengembalikan `preview_not_removed` dan penarikan bisa diulang. Alamat gambar masih mungkin
terbuka dari cache sekitar 5 menit, dan backend tidak bisa menghapus gambar yang sudah disimpan orang lain.

### Database

Migrasinya ada di
[`supabase/migrations/0002_agent_backend.sql`](../supabase/migrations/0002_agent_backend.sql) dan **belum
dijalankan di proyek Supabase mana pun**. Cara mengujinya ada di
[`supabase/tests/`](../supabase/tests/README.md).

| Tabel atau kolom | Isi | Klien | Publik |
| --- | --- | --- | --- |
| `discussions.language` | Bahasa diskusi. Diskusi lama menjadi `en`, yang baru `id`. | Diisi sekali saat dibuat | Tidak |
| `agent_results` | Rencana dan hasil terstruktur setiap agen | Baca milik sendiri | Tidak |
| `action_proposals` | Setiap versi usulan dan statusnya | Baca milik sendiri | Tidak |
| `listings` | Isi yang terbit atau ditarik | Baca milik sendiri dan yang terbit | Baca yang terbit, tanpa `user_id` |
| `search_cache` | Hasil pencarian selama 7 hari | Tidak | Tidak |

Satu karya hanya boleh punya satu listing terbit. Jika akun dihapus, baris listing ikut terhapus, tetapi
file di `listing-images` perlu dibersihkan terpisah.

## 10. Perubahan untuk tim frontend

Klien lama tetap berjalan tanpa perubahan ini, tetapi diskusi baru akan dijawab dalam bahasa Indonesia
dan usulan listing tidak terlihat.

| Perubahan | Lokasi |
| --- | --- |
| Pilihan bahasa saat membuat sesi, disimpan di `discussions.language` | `new-session-form.tsx`, `lib/domain/types.ts`, `lib/studio.ts` |
| Kirim `language` di tingkat atas permintaan | `lib/agents/types.ts`, `lib/agents/http.ts` |
| Baca `steps`, `tool_call`, `tool_result`, `action_proposed` | `lib/agents/`, `lib/studio.ts`, `discussion-room.tsx` |
| Tampilkan `detail` dari respons HTTP yang gagal. Sekarang hanya nomor status yang tampil. | `lib/agents/http.ts` |
| Cek `/health` dan tampilkan "server sedang dibangunkan" | `lib/agents/http.ts`, `discussion-room.tsx` |
| Layar tinjau, isi harga dan kontak beserta `contact_notice`, setujui, terbitkan, dan tarik | Komponen baru |
| Halaman publik `/listings/[id]`. `proxy.ts` tidak perlu diubah karena tidak menjaga rute ini. | Rute baru |
| Terjemahkan antarmuka, termasuk judul laporan dan `LIMITATIONS` | `lib/domain/`, komponen |

Jika seniman mengedit deskripsi produk di laporan, usulan listing tidak ikut berubah. Website perlu
mengirim teks itu sebagai revisi.

## 11. Asumsi dan hal yang perlu diuji

1. Backend berjalan sebagai **satu proses**. Kunci "satu proses per diskusi" dan kuota ada di memori.
2. Mode `strict` bersama masukan gambar perlu diuji pada qwen3.8-27b. Dokumentasi Groq hanya mencontohkan
   JSON mode untuk gambar.
3. Batas keluaran gpt-oss termasuk token penalaran. Ukur apakah 900 dan 1.200 token cukup untuk bahasa
   Indonesia.
4. Usulan listing hanya dibuat jika Kavi mengisi `listing_draft` dan jenis produk diketahui.
5. Diskusi tanpa `agent_results` tetap mendapat laporan dari teks pesan, tanpa rekomendasi (TODO 5).

## Sumber

- Groq: [batas](https://console.groq.com/docs/rate-limits),
  [model](https://console.groq.com/docs/models),
  [gambar](https://console.groq.com/docs/vision),
  [Structured Outputs](https://console.groq.com/docs/structured-outputs)
- Tavily: [kredit](https://docs.tavily.com/documentation/api-credits.md),
  [API pencarian](https://docs.tavily.com/documentation/api-reference/endpoint/search)
- Supabase: [JWT](https://supabase.com/docs/guides/auth/jwts),
  [API key](https://supabase.com/docs/guides/api/api-keys),
  [CDN Storage](https://supabase.com/docs/guides/storage/cdn/fundamentals)
- Render: [paket gratis](https://render.com/docs/free)
