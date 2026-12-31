"""Every text the backend writes itself. Text from the agents follows the same language."""

from typing import Literal

Language = Literal["id", "en"]
DEFAULT_LANGUAGE: Language = "id"

TEXTS: dict[str, dict[Language, str]] = {
    # Errors
    "unauthorized": {
        "id": "Sesi kamu tidak valid atau sudah berakhir. Masuk lagi.",
        "en": "Your session is invalid or has ended. Sign in again.",
    },
    "not_found": {
        "id": "Data ini tidak ada, atau milik akun lain.",
        "en": "This item does not exist, or it belongs to another account.",
    },
    "invalid_request": {
        "id": "Permintaan ini tidak lengkap atau formatnya salah.",
        "en": "This request is incomplete or has the wrong format.",
    },
    "request_too_large": {
        "id": "Permintaan ini terlalu besar.",
        "en": "This request is too large.",
    },
    "run_in_progress": {
        "id": "Agen masih mengerjakan diskusi ini. Tunggu sampai selesai.",
        "en": "The agents are still working on this discussion. Wait until they finish.",
    },
    "run_timeout": {
        "id": "Proses ini terlalu lama dan dihentikan. Jawaban yang sudah masuk tersimpan, jadi kamu bisa melanjutkan.",
        "en": "This run took too long and was stopped. Finished replies are saved, so you can continue.",
    },
    "llm_unavailable": {
        "id": "Layanan AI sedang penuh atau tidak tersedia. Jawaban yang sudah masuk tersimpan, jadi kamu bisa melanjutkan nanti.",
        "en": "The AI service is busy or unavailable. Finished replies are saved, so you can continue later.",
    },
    "invalid_output": {
        "id": "Agen memberi jawaban yang tidak bisa dipakai. Jawaban sebelumnya tersimpan. Coba lanjutkan lagi.",
        "en": "An agent gave an answer that cannot be used. Earlier replies are saved. Try to continue.",
    },
    "image_unavailable": {
        "id": "Gambar tidak bisa dibaca, jadi Lumi tidak bisa bekerja. Progres tersimpan. Coba lanjutkan lagi.",
        "en": "The image could not be read, so Lumi cannot work. Your progress is saved. Try to continue.",
    },
    "storage_unavailable": {
        "id": "Hasil tidak bisa disimpan. Coba lagi sebentar lagi.",
        "en": "The result could not be saved. Try again in a moment.",
    },
    "internal_error": {
        "id": "Terjadi kesalahan di server. Jawaban yang sudah masuk tersimpan.",
        "en": "Something went wrong on the server. Finished replies are saved.",
    },
    "proposal_changed": {
        "id": "Isi listing sudah berubah atau tidak terbuka lagi. Tinjau versi terbaru sebelum menyetujui.",
        "en": "The listing has changed or is no longer open. Review the latest version before you approve it.",
    },
    "not_approved": {
        "id": "Listing ini belum disetujui, atau persetujuannya sudah berakhir.",
        "en": "This listing has not been approved, or the approval has expired.",
    },
    "price_missing": {
        "id": "Isi harga dulu sebelum menyetujui listing.",
        "en": "Enter a price before you approve the listing.",
    },
    "contact_missing": {
        "id": "Isi satu kontak dulu sebelum menyetujui listing: tautan https atau email.",
        "en": "Enter one contact before you approve the listing: an https link or an email address.",
    },
    "listing_exists": {
        "id": "Karya ini sudah punya listing yang terbit. Tarik listing itu dulu.",
        "en": "This artwork already has a published listing. Withdraw that one first.",
    },
    "image_changed": {
        "id": "File karya berbeda dari yang kamu setujui, jadi listing tidak diterbitkan.",
        "en": "The artwork file differs from the one you approved, so the listing was not published.",
    },
    "preview_not_removed": {
        "id": "Listing sudah ditarik, tetapi salinan gambarnya belum terhapus. Coba tarik lagi.",
        "en": "The listing is withdrawn, but its image copy is not deleted yet. Try to withdraw it again.",
    },
    # Messages from the Orchestrator
    "ask_product_type": {
        "id": "Karya ini ingin kamu jual sebagai apa: unduhan digital, cetakan, stiker, merchandise, atau komisi? Nara membutuhkannya untuk mencari pembanding yang setara.",
        "en": "What do you want to sell this work as: a digital download, a print, a sticker, merchandise or a commission? Nara needs this to look for comparable work.",
    },
    "waiting_for_product_type": {
        "id": "Pencarian pembanding menunggu jenis produk dari kamu.",
        "en": "The search for comparable work is waiting for your product type.",
    },
    "closing": {
        "id": "Semua agen yang dipanggil sudah menjawab. Koreksi yang keliru, tanyakan hal lain, atau buat laporan.",
        "en": "Every agent that was called has answered. Correct what is wrong, ask something else, or create the report.",
    },
    "contact_notice": {
        "id": "Kontak ini akan terlihat publik di halaman listing. Siapa pun bisa melihat dan menyimpannya.",
        "en": "This contact will be public on the listing page. Anyone can see and save it.",
    },
    "based_on_mock": {
        "id": "Catatan: jawaban ini memakai data tiruan dari {names}.",
        "en": "Note: this answer uses mock data from {names}.",
    },
    # Asking prices
    "asking_price": {"id": "Harga penawaran: {price}.", "en": "Asking price: {price}."},
    "price_range": {
        "id": "Kisaran harga penawaran dari {count} pembanding: {low} sampai {high}. Ini bukan harga terjual.",
        "en": "Asking prices across {count} comparable listings: {low} to {high}. These are not sale prices.",
    },
    "no_price_range": {
        "id": "Pembanding dengan harga penawaran kurang dari 3, jadi kisaran harga tidak ditampilkan.",
        "en": "Fewer than 3 comparable listings show an asking price, so no price range is given.",
    },
    "search_unavailable": {
        "id": "Pencarian web gagal, jadi tidak ada temuan bersumber.",
        "en": "The web search failed, so there are no sourced findings.",
    },
    # Report. The section titles belong to the website.
    "report_intention": {"id": "Niat kamu", "en": "Your intention"},
    "report_desired_outcome": {"id": "Hasil yang kamu inginkan", "en": "Your desired outcome"},
    "report_artist_notes": {"id": "Catatan yang kamu tambahkan", "en": "Notes you added"},
    "report_focal_point": {"id": "Titik fokus: {text}.", "en": "Focal point: {text}."},
    "report_balance": {"id": "Keseimbangan: {text}.", "en": "Balance: {text}."},
    "report_negative_space": {"id": "Ruang kosong: {text}.", "en": "Negative space: {text}."},
    "report_subjects": {"id": "Subjek", "en": "Subjects"},
    "report_style": {"id": "Gaya", "en": "Style"},
    "report_medium_guess": {"id": "Dugaan medium", "en": "Likely medium"},
    "report_palette": {"id": "Palet warna", "en": "Palette"},
    "report_visible_text": {"id": "Teks di dalam karya", "en": "Text in the artwork"},
    "report_uncertainties": {"id": "Yang belum pasti", "en": "What is uncertain"},
    "report_intention_match": {"id": "Kecocokan dengan niat", "en": "Match with the intention"},
    "report_match_supports": {"id": "Mendukung niat.", "en": "Supports the intention."},
    "report_match_partly": {
        "id": "Sebagian mendukung niat.",
        "en": "Partly supports the intention.",
    },
    "report_match_conflicts": {
        "id": "Bertentangan dengan niat.",
        "en": "Conflicts with the intention.",
    },
    "report_match_unclear": {"id": "Belum jelas.", "en": "Unclear."},
    "report_compiled_from": {
        "id": "Disusun dari jawaban {names}.",
        "en": "Compiled from the answers of {names}.",
    },
    "report_strengths": {"id": "Kekuatan", "en": "Strengths"},
    "report_weaknesses": {"id": "Kelemahan", "en": "Weaknesses"},
    "report_improvements_body": {
        "id": "Coba setiap saran pada salinan. File asli kamu tidak diubah.",
        "en": "Try each suggestion on a copy. Your original file is not changed.",
    },
    "report_product_description_body": {
        "id": "Draf untuk kamu terima, ubah, atau tolak. Belum diterbitkan di mana pun.",
        "en": "A draft for you to accept, edit or reject. It is not published anywhere.",
    },
    # Labels
    "mock": {"id": "[DATA TIRUAN]", "en": "[MOCK DATA]"},
    "untitled": {"id": "Tanpa judul", "en": "Untitled"},
    "artist": {"id": "Seniman", "en": "Artist"},
}


def as_language(value: object) -> Language | None:
    return value if value in ("id", "en") else None  # type: ignore[return-value]


def t(key: str, language: Language, **values: object) -> str:
    return TEXTS[key][language].format(**values)
