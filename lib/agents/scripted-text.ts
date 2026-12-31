import type { Language } from "@/lib/domain/types";
import type { Focus } from "./measure";

type Shape = "square" | "landscape" | "portrait";
type Tone = "dark" | "light" | "mid";
type Temperature = "warm" | "cool" | "neutral";
type Contrast = "soft" | "clear";

interface Words {
  shape: Record<Shape, string>;
  tone: Record<Tone, string>;
  temperature: Record<Temperature, string>;
  contrast: Record<Contrast, string>;
  focus: Record<Focus, string>;
}

/** Facts about one image, already in the words of the language. */
export interface Described {
  size: string;
  print: string;
  shape: string;
  tone: string;
  temperature: string;
  contrast: string;
  focus: string;
  /** Much of the frame is quiet. */
  open: boolean;
  /** Little tonal contrast. */
  soft: boolean;
  quietAreas: number;
  brightness: number;
  spread: number;
}

const enWords: Words = {
  shape: { square: "square", landscape: "landscape", portrait: "portrait" },
  tone: { dark: "dark", light: "light", mid: "mid-toned" },
  temperature: { warm: "warm", cool: "cool", neutral: "neutral" },
  contrast: { soft: "soft", clear: "clear" },
  focus: {
    "upper left": "upper left",
    top: "top",
    "upper right": "upper right",
    left: "left",
    center: "center",
    right: "right",
    "lower left": "lower left",
    bottom: "bottom",
    "lower right": "lower right",
  },
};

const idWords: Words = {
  shape: { square: "persegi", landscape: "mendatar", portrait: "tegak" },
  tone: { dark: "gelap", light: "terang", mid: "bernada sedang" },
  temperature: { warm: "hangat", cool: "dingin", neutral: "netral" },
  contrast: { soft: "lembut", clear: "jelas" },
  focus: {
    "upper left": "kiri atas",
    top: "atas",
    "upper right": "kanan atas",
    left: "kiri",
    center: "tengah",
    right: "kanan",
    "lower left": "kiri bawah",
    bottom: "bawah",
    "lower right": "kanan bawah",
  },
};

const en = {
  words: enWords,
  noteGoesTo: (names: string) => `Your note goes to ${names}.`,
  answered: (names: string) =>
    `${names} answered your note. Add more context, or create the report.`,
  firstReading: (names: string) =>
    `${names} gave a first reading. Correct anything they got wrong, ask one of them directly, or create the report.`,

  source: {
    text: "Placeholder. In a live session, Nara's finding appears here with its source and retrieval time.",
    title: "Example source (placeholder)",
  },
  buyers: (d: Described) =>
    `Buyers choosing ${d.tone}, ${d.temperature} work for a ${
      d.open ? "calm room" : "feature wall"
    } may respond to this piece.`,

  opening: {
    lumi: (d: Described) =>
      `The file is ${d.size}, ${d.shape}. Local contrast is strongest near the ${d.focus} of the frame, so that is probably where a viewer looks first. ${d.quietAreas} of 9 areas are close to flat. ${
        d.open
          ? "That is a lot of open space, and I would check whether it supports the subject or leaves it stranded."
          : "The eye has few places to rest."
      }`,
    rana: (d: Described, intention: string, afterLumi: boolean) =>
      `${
        afterLumi && d.open ? "Lumi, I read that open space differently. It can be the point. " : ""
      }The palette is ${d.tone} and ${d.temperature}, with ${d.contrast} tonal contrast. The artist's intention is ${intention}. Does the image say that on its own, or is the title doing the work? This is my reading, not a rule.`,
    nara: "I have no live sources in this demo, so I cannot report market data. The notes below show how I keep a sourced finding apart from a guess.",
    kavi: (d: Described, outcome: string, afterNara: boolean) =>
      `The goal is ${outcome}. At 300 dpi this file prints sharply up to about ${d.print}. ${
        afterNara
          ? "Nara has no comparable sales yet, so I will not suggest a price."
          : "Nobody has looked at comparable sales here, so I will not suggest a price."
      } I would lead with the intention, because only the artist can say that part.`,
  },

  reply: {
    lumi: (d: Described, note: string) =>
      `You said: ${note}. The strongest contrast is still near the ${d.focus} of the frame, so the question becomes whether that is where this idea should land.`,
    rana: (d: Described, note: string) =>
      `I will work from your reading: ${note}. Where my first interpretation conflicts with it, drop mine. What I would check next is whether a ${d.tone}, ${d.temperature} palette carries that for someone who has not read your note.`,
    nara: (_: Described, note: string) =>
      `Noted: ${note}. That changes who I would look for. Without live sources it stays a hypothesis.`,
    kavi: (_: Described, note: string) =>
      `I will carry this into the positioning: ${note}. It belongs in the product description, in your words.`,
  },

  report: {
    overview: (title: string, d: Described, intention: string, outcome: string) =>
      `${title}, ${d.size}, ${d.shape}. The stated intention is ${intention} and the desired outcome is ${outcome}.`,
    context: "Context you added",
    visual: (d: Described) =>
      `Local contrast peaks near the ${d.focus} of the frame. ${d.quietAreas} of 9 areas are close to flat. Mean brightness is ${d.brightness} of 100, with a spread of ${d.spread}.`,
    lumiAdvice: (d: Described) =>
      d.open
        ? "Crop a copy so there is less open space, then compare which version is closer to your intention."
        : `Simplify one busy area next to the ${d.focus} so the eye has a place to rest.`,
    artistic: (d: Described) =>
      `The palette reads as ${d.tone} and ${d.temperature} with ${d.contrast} tonal contrast. Whether that serves the intention is a judgment, and yours counts most.`,
    ranaAdvice: (d: Described) =>
      d.soft
        ? "Make one version with a wider tonal range and compare the two side by side."
        : `Check a grayscale copy: the ${d.focus} should still read first without color.`,
    basis: "Based on the image measurements and the discussion.",
    strengths: "Strengths",
    strength: (d: Described) =>
      d.soft
        ? "The narrow tonal range gives the piece one consistent mood."
        : `Clear tonal contrast gives the ${d.focus} a strong pull.`,
    weaknesses: "Weaknesses",
    weakness: (d: Described): string =>
      d.open
        ? "Large quiet areas may read as unfinished to someone who does not know the intention."
        : "Several areas compete for attention at the same strength.",
    improvements:
      "Each suggestion is a test to run on a copy. The original file stays as you uploaded it.",
    audience: (d: Described) =>
      `A starting hypothesis: people choosing ${d.tone}, ${d.temperature} work for a ${
        d.open ? "calm room" : "feature wall"
      }. No source in this session confirms it.`,
    market: "The demo has no market access. Sourced findings and hypotheses are listed separately.",
    naraAdvice:
      "Show the piece to a few people you would like as buyers and write down the words they use for it.",
    business: "No price is suggested, because no comparable sales were retrieved.",
    product: "A draft for you to accept, edit or reject. It is not published anywhere.",
    printAdvice: (d: Described) =>
      `If you offer prints, stay at or below about ${d.print} so they hold up at 300 dpi.`,
    priceAdvice: "Collect three comparable listings before you set a price.",
    productText: (title: string, intention: string, d: Described) =>
      `${title}. ${intention} Supplied as a ${d.size} ${d.shape} file.`,
  },
};

const id: typeof en = {
  words: idWords,
  noteGoesTo: (names) => `Catatan kamu diteruskan ke ${names}.`,
  answered: (names) => `${names} sudah menjawab catatan kamu. Tambahkan konteks, atau buat laporan.`,
  firstReading: (names) =>
    `${names} sudah memberi pembacaan pertama. Koreksi yang keliru, tanya salah satu dari mereka, atau buat laporan.`,

  source: {
    text: "Teks contoh. Di sesi sungguhan, temuan Nara muncul di sini dengan sumber dan waktu pengambilannya.",
    title: "Contoh sumber (bukan sungguhan)",
  },
  buyers: (d) =>
    `Pembeli yang mencari karya ${d.tone} dan ${d.temperature} untuk ${
      d.open ? "ruangan yang tenang" : "dinding utama"
    } mungkin tertarik pada karya ini.`,

  opening: {
    lumi: (d) =>
      `File ini berukuran ${d.size}, ${d.shape}. Kontras setempat paling kuat di bagian ${d.focus} bidang, jadi mungkin itu yang pertama dilihat orang. ${d.quietAreas} dari 9 area hampir datar. ${
        d.open
          ? "Ruang kosongnya banyak. Aku akan memeriksa apakah ruang itu mendukung subjek atau membuatnya terasing."
          : "Mata hanya punya sedikit tempat untuk beristirahat."
      }`,
    rana: (d, intention, afterLumi) =>
      `${
        afterLumi && d.open
          ? "Lumi, aku membaca ruang kosong itu secara berbeda. Bisa jadi justru itu intinya. "
          : ""
      }Paletnya ${d.tone} dan ${d.temperature}, dengan kontras nada yang ${d.contrast}. Niat senimannya adalah ${intention}. Apakah gambarnya menyampaikan itu sendiri, atau judulnya yang bekerja? Ini pembacaanku, bukan aturan.`,
    nara: "Aku tidak punya sumber langsung di demo ini, jadi aku tidak bisa melaporkan data pasar. Catatan di bawah menunjukkan caraku memisahkan temuan bersumber dari dugaan.",
    kavi: (d, outcome, afterNara) =>
      `Tujuannya adalah ${outcome}. Pada 300 dpi, file ini tercetak tajam sampai sekitar ${d.print}. ${
        afterNara
          ? "Nara belum punya penjualan pembanding, jadi aku tidak menyarankan harga."
          : "Belum ada yang memeriksa penjualan pembanding di sini, jadi aku tidak menyarankan harga."
      } Aku akan mendahulukan niatnya, karena hanya senimannya yang bisa menyampaikan bagian itu.`,
  },

  reply: {
    lumi: (d, note) =>
      `Kata kamu: ${note}. Kontras terkuat masih ada di bagian ${d.focus} bidang, jadi pertanyaannya sekarang apakah gagasan itu memang harus jatuh di sana.`,
    rana: (d, note) =>
      `Aku akan memakai pembacaanmu: ${note}. Kalau tafsiran pertamaku bertentangan, abaikan punyaku. Berikutnya aku akan memeriksa apakah palet yang ${d.tone} dan ${d.temperature} menyampaikan itu kepada orang yang belum membaca catatanmu.`,
    nara: (_, note) =>
      `Aku catat: ${note}. Itu mengubah siapa yang akan kucari. Tanpa sumber langsung, ini tetap hipotesis.`,
    kavi: (_, note) =>
      `Aku akan membawa ini ke positioning: ${note}. Tempatnya di deskripsi produk, dengan kata-katamu sendiri.`,
  },

  report: {
    overview: (title, d, intention, outcome) =>
      `${title}, ${d.size}, ${d.shape}. Niat yang disampaikan adalah ${intention} dan hasil yang diinginkan adalah ${outcome}.`,
    context: "Konteks yang kamu tambahkan",
    visual: (d) =>
      `Kontras setempat memuncak di bagian ${d.focus} bidang. ${d.quietAreas} dari 9 area hampir datar. Kecerahan rata-rata ${d.brightness} dari 100, dengan sebaran ${d.spread}.`,
    lumiAdvice: (d) =>
      d.open
        ? "Potong salinannya supaya ruang kosongnya berkurang, lalu bandingkan versi mana yang lebih dekat dengan niatmu."
        : `Sederhanakan satu area ramai di dekat bagian ${d.focus} supaya mata punya tempat beristirahat.`,
    artistic: (d) =>
      `Paletnya terbaca ${d.tone} dan ${d.temperature} dengan kontras nada yang ${d.contrast}. Apakah itu mendukung niatnya adalah soal penilaian, dan penilaianmu yang paling menentukan.`,
    ranaAdvice: (d) =>
      d.soft
        ? "Buat satu versi dengan rentang nada yang lebih lebar dan bandingkan keduanya berdampingan."
        : `Periksa salinan hitam putih: bagian ${d.focus} seharusnya tetap terbaca lebih dulu tanpa warna.`,
    basis: "Berdasarkan pengukuran gambar dan diskusi.",
    strengths: "Kekuatan",
    strength: (d) =>
      d.soft
        ? "Rentang nada yang sempit memberi karya ini satu suasana yang konsisten."
        : `Kontras nada yang jelas membuat bagian ${d.focus} sangat menarik mata.`,
    weaknesses: "Kelemahan",
    weakness: (d) =>
      d.open
        ? "Area kosong yang luas bisa terlihat belum selesai bagi orang yang tidak tahu niatnya."
        : "Beberapa area berebut perhatian dengan kekuatan yang sama.",
    improvements:
      "Setiap saran adalah percobaan untuk dilakukan pada salinan. File asli tetap seperti saat kamu unggah.",
    audience: (d) =>
      `Hipotesis awal: orang yang mencari karya ${d.tone} dan ${d.temperature} untuk ${
        d.open ? "ruangan yang tenang" : "dinding utama"
      }. Tidak ada sumber di sesi ini yang memastikannya.`,
    market: "Demo ini tidak punya akses pasar. Temuan bersumber dan hipotesis ditulis terpisah.",
    naraAdvice:
      "Tunjukkan karya ini ke beberapa orang yang kamu harapkan menjadi pembeli, lalu catat kata-kata yang mereka pakai.",
    business: "Tidak ada saran harga, karena tidak ada penjualan pembanding yang ditemukan.",
    product: "Draf untuk kamu terima, ubah, atau tolak. Belum diterbitkan di mana pun.",
    printAdvice: (d) =>
      `Kalau kamu menawarkan cetakan, jangan lebih besar dari sekitar ${d.print} supaya tetap tajam pada 300 dpi.`,
    priceAdvice: "Kumpulkan tiga listing pembanding sebelum menentukan harga.",
    productText: (title, intention, d) =>
      `${title}. ${intention} Tersedia sebagai file ${d.shape} berukuran ${d.size}.`,
  },
};

export const scriptedText = (language: Language) => ({ id, en })[language];
