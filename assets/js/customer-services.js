/**
 * Tukang-In Shared Customer Services Catalog
 * Used across customer/dashboard.html, customer/layanan.html, and customer/pesan.html
 */

(function (global) {
  const SERVICES_LIST = [
    {
      id: "rakit",
      title: "Rakit Meja & Lemari",
      shortDesc: "Jasa rakit & bongkar meja belajar, lemari, rak yang sudah Anda beli",
      fullDesc: "Khusus jasa perakitan furnitur knock-down yang sudah Anda beli sendiri. Tukang datang membawa obeng cordless & kunci lengkap.",
      defaultDetail: "Rakit Meja Belajar Knock-Down + Kursi",
      category: "pasang",
      categoryLabel: "Pasang & Rakit",
      categoryTag: "DIY Setup",
      categoryTagClass: "bg-primary-fixed text-on-primary-fixed",
      icon: "table_restaurant",
      iconBoxClass: "bg-surface-container-high text-primary",
      priceColorClass: "text-primary",
      basePrice: 35000,
      estDuration: "~35 Menit",
      popular: true,
      defaultMode: "pasang",
      toolsNote: "Obeng cordless, kunci L, palu karet"
    },
    {
      id: "angkut",
      title: "Angkut & Pindahan",
      shortDesc: "Bongkar, angkut kasur springbed, kardus & pindahan kos",
      fullDesc: "Bantuan angkat barang berat antar lantai atau pindah kos area Malang Raya, bisa sekaligus bongkar-pasang furnitur.",
      defaultDetail: "Angkut Kasur Springbed & Kardus Pindahan Kos",
      category: "pindah",
      categoryLabel: "Bongkar & Pindah",
      categoryTag: "Angkut",
      categoryTagClass: "bg-secondary-container text-on-secondary-container",
      icon: "local_shipping",
      iconBoxClass: "bg-secondary-container text-on-secondary-container",
      priceColorClass: "text-secondary",
      basePrice: 45000,
      estDuration: "~60 Menit",
      popular: true,
      defaultMode: "bongkar_pindah",
      toolsNote: "Troli lipat, tali tambang, pelindung barang"
    },
    {
      id: "bor",
      title: "Bor Dinding & Rak",
      shortDesc: "Jasa pasang ambalan, cermin, bracket TV & paku (barang dari Anda)",
      fullDesc: "Khusus jasa bor dinding beton/bata dengan fischer rapi untuk rak, cermin, atau bracket yang sudah Anda siapkan.",
      defaultDetail: "Pasang Rak Dinding, Ambalan & Cermin",
      category: "bor",
      categoryLabel: "Bor & Paku",
      categoryTag: "Instalasi",
      categoryTagClass: "bg-primary-fixed text-on-primary-fixed",
      icon: "carpenter",
      iconBoxClass: "bg-surface-container-high text-primary",
      priceColorClass: "text-primary",
      basePrice: 25000,
      estDuration: "~30 Menit",
      popular: true,
      defaultMode: "pasang",
      toolsNote: "Bor impact, mata bor beton, waterpass, fischer"
    },
    {
      id: "bongkar",
      title: "Bongkar Furnitur Lama",
      shortDesc: "Bongkar lemari, meja & tempat tidur rapi tanpa merusak",
      fullDesc: "Pembongkaran furnitur knock-down sebelum pindahan atau ganti perabot, baut dikumpulkan rapi dan siap dipasang ulang.",
      defaultDetail: "Bongkar Lemari Pakaian & Meja Belajar untuk Pindah",
      category: "pindah",
      categoryLabel: "Bongkar & Pindah",
      categoryTag: "Bongkar",
      categoryTagClass: "bg-tertiary-fixed text-on-tertiary-fixed",
      icon: "construction",
      iconBoxClass: "bg-tertiary-fixed text-on-tertiary-fixed",
      priceColorClass: "text-tertiary",
      basePrice: 30000,
      estDuration: "~30 Menit",
      popular: false,
      defaultMode: "bongkar",
      toolsNote: "Obeng cordless, tang, kantong simpan sekrup"
    },
    {
      id: "listrik",
      title: "Listrik Ringan & Lampu",
      shortDesc: "Ganti lampu plafon, stopkontak, saklar & rapikan kabel",
      fullDesc: "Penanganan kelistrikan ringan aman di kamar kos atau rumah oleh teknisi tersertifikasi, lengkap dengan tespen digital.",
      defaultDetail: "Ganti Lampu Plafon LED & Perbaiki Stopkontak Longgar",
      category: "perbaikan",
      categoryLabel: "Listrik & Atap",
      categoryTag: "Listrik",
      categoryTagClass: "bg-tertiary-fixed text-on-tertiary-fixed",
      icon: "bolt",
      iconBoxClass: "bg-tertiary-fixed text-tertiary",
      priceColorClass: "text-tertiary",
      basePrice: 30000,
      estDuration: "~25 Menit",
      popular: false,
      defaultMode: "pasang",
      toolsNote: "Tespen digital, isolasi listrik, tangga lipat"
    },
    {
      id: "perpipaan",
      title: "Perpipaan & Keran Bocor",
      shortDesc: "Ganti keran air, selang shower, wastafel & kuras bak",
      fullDesc: "Perbaikan keran menetes, pasang selang shower baru, seal tape ulang sambungan pipa, dan pembersihan saluran ringan.",
      defaultDetail: "Ganti Keran Kamar Mandi Bocor & Pasang Selang Shower",
      category: "air_cat",
      categoryLabel: "Air & Cat",
      categoryTag: "Perpipaan",
      categoryTagClass: "bg-secondary-container text-on-secondary-container",
      icon: "plumbing",
      iconBoxClass: "bg-secondary-container/70 text-on-secondary-container",
      priceColorClass: "text-secondary",
      basePrice: 30000,
      estDuration: "~30 Menit",
      popular: false,
      defaultMode: "pasang",
      toolsNote: "Kunci pipa, kunci inggris, seal tape"
    },
    {
      id: "genteng",
      title: "Perbaikan Genteng & Talang",
      shortDesc: "Tambal atap rembes, ganti genteng pecah & bersihkan talang",
      fullDesc: "Pengecekan atap bocor saat hujan, perbaikan posisi genteng melorot, tambal waterproofing, dan bersihkan talang tersumbat.",
      defaultDetail: "Perbaikan Genteng Geser & Bersihkan Talang Air Bocor",
      category: "perbaikan",
      categoryLabel: "Listrik & Atap",
      categoryTag: "Atap/Talang",
      categoryTagClass: "bg-error-container/70 text-on-error-container",
      icon: "roofing",
      iconBoxClass: "bg-error-container/60 text-error",
      priceColorClass: "text-error",
      basePrice: 50000,
      estDuration: "~60 Menit",
      popular: false,
      defaultMode: "pasang",
      toolsNote: "Tangga panjang, kuas waterproofing, peralatan atap"
    },
    {
      id: "custom",
      title: "Bantuan Lainnya & Cat",
      shortDesc: "Cat dinding kamar kos, perbaikan ringan & custom order",
      fullDesc: "Butuh bantuan lain di luar daftar utama? Cat dinding kamar, ganti engsel pintu, pasang gorden, atau perbaikan custom lainnya.",
      defaultDetail: "Bantuan Perbaikan Ringan / Cat Dinding Kamar Kos",
      category: "air_cat",
      categoryLabel: "Air & Cat",
      categoryTag: "Custom",
      categoryTagClass: "bg-surface-container-high text-on-surface",
      icon: "tune",
      iconBoxClass: "bg-surface-container text-on-surface-variant",
      priceColorClass: "text-on-surface",
      basePrice: 30000,
      estDuration: "~40 Menit",
      popular: false,
      defaultMode: "pasang",
      toolsNote: "Peralatan menyesuaikan catatan pesanan"
    }
  ];

  const SERVICES_MAP = {};
  SERVICES_LIST.forEach((s) => {
    SERVICES_MAP[s.id] = s;
  });

  const CATEGORIES = [
    { id: "all", label: "Semua Layanan" },
    { id: "pasang", label: "Pasang & Rakit" },
    { id: "pindah", label: "Bongkar & Pindah" },
    { id: "bor", label: "Bor & Paku" },
    { id: "perbaikan", label: "Listrik & Atap" },
    { id: "air_cat", label: "Air & Cat" }
  ];

  global.TukangInServices = {
    LIST: SERVICES_LIST,
    MAP: SERVICES_MAP,
    CATEGORIES,
    getById(id) {
      return SERVICES_MAP[id] || SERVICES_LIST[0];
    }
  };
})(window);
