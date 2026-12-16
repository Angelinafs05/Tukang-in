/**
 * Tukang-In Admin Data Store (Clean State — 0 Dummy Transactions)
 * Persists real-time transactions across Admin, Customer, and Tukang in localStorage
 */

(function (global) {
  const STORE_KEY = "tukangin_admin_state_v5";

  const SKILL_OPTIONS = [
    { id: "pasang_rakit", label: "Pasang & Rakit", icon: "handyman" },
    { id: "bongkar", label: "Bongkar Barang", icon: "construction" },
    { id: "paku_gantung", label: "Paku & Gantung", icon: "hardware" },
    { id: "ngebor", label: "Ngebor Dinding", icon: "carpenter" },
    { id: "genteng_talang", label: "Genteng & Talang", icon: "roofing" },
    { id: "listrik", label: "Listrik Ringan", icon: "bolt" },
    { id: "perpipaan", label: "Perpipaan & Keran", icon: "plumbing" },
    { id: "pindahan", label: "Angkut & Pindahan", icon: "local_shipping" },
    { id: "cat_dinding", label: "Cat & Dinding", icon: "format_paint" }
  ];

  const AREA_OPTIONS = [
    "Lowokwaru (UB/UM)",
    "Dinoyo / ITN",
    "Sigura-gura",
    "Suhat",
    "Klojen",
    "Sukun",
    "Blimbing"
  ];

  const TOOL_OPTIONS = [
    "Obeng Cordless",
    "Bor Listrik/Impact",
    "Palu & Paku",
    "Tangga Lipat",
    "Kunci Pipa/Inggris",
    "Tespen & Isolasi",
    "Troli & Tali Tambang"
  ];

  const AREA_COORDS = {
    "Lowokwaru (UB/UM)": [-7.9522, 112.6135],
    "Dinoyo / ITN": [-7.9430, 112.6090],
    "Sigura-gura": [-7.9585, 112.6078],
    "Suhat": [-7.9465, 112.6220],
    "Klojen": [-7.9770, 112.6330],
    "Sukun": [-7.9920, 112.6180],
    "Blimbing": [-7.9405, 112.6420]
  };

  const INITIAL_STATE = {
    orders: [],
    tukangs: [
      {
        id: "TKG-001",
        name: "Pak Joko Santoso",
        initials: "PJ",
        avatarBg: "bg-primary-fixed text-primary",
        badge: "PRO",
        badgeClass: "bg-primary text-on-primary",
        verified: true,
        vehicle: "Honda Supra X • N 4521 AB",
        rating: 5.0,
        completedTasks: 0,
        status: "standby", // standby | busy | offline
        distanceKm: 0.5,
        etaMin: 6,
        standbyZone: "0.5 km (UB)",
        specialty: "Pasang & Rakit, Bongkar Barang, Ngebor Dinding",
        skills: ["Pasang & Rakit", "Bongkar Barang", "Paku & Gantung", "Ngebor Dinding"],
        serviceAreas: ["Lowokwaru (UB/UM)", "Sigura-gura", "Dinoyo / ITN"],
        baseRate: 35000,
        supportsMoving: true,
        equipment: "Obeng Cordless 18V, Bor Bosch, Palu Karet, Tangga Lipat 2m",
        equipmentIcon: "home_repair_service",
        specialtyIcon: "handyman",
        specialtyColor: "text-primary",
        roleSubtitle: "Pro Tukang Terverifikasi",
        toolsCount: 9,
        walletBalance: 0,
        area: "Lowokwaru",
        phone: "082144556677",
        busyNote: "",
        activeTaskCode: "",
        activeTaskLocation: "",
        offlineReason: "",
        lat: -7.9522,
        lng: 112.6135,
        mapPos: { x: 30, y: 70 }
      },
      {
        id: "TKG-002",
        name: "Mas Dimas Ardi",
        initials: "MD",
        avatarBg: "bg-tertiary-fixed text-tertiary",
        badge: "Teknisi",
        badgeClass: "bg-secondary text-on-secondary",
        verified: true,
        vehicle: "Yamaha Jupiter • N 2988 CD",
        rating: 5.0,
        completedTasks: 0,
        status: "standby",
        distanceKm: 0.9,
        etaMin: 10,
        standbyZone: "0.9 km (Sigura-gura)",
        specialty: "Listrik Ringan, Perpipaan & Keran, Genteng & Talang",
        skills: ["Listrik Ringan", "Perpipaan & Keran", "Genteng & Talang"],
        serviceAreas: ["Sigura-gura", "Lowokwaru (UB/UM)", "Sukun"],
        baseRate: 30000,
        supportsMoving: false,
        equipment: "Tespen Digital, Tang Kombinasi, Kunci Inggris, Isolasi",
        equipmentIcon: "home_repair_service",
        specialtyIcon: "bolt",
        specialtyColor: "text-tertiary",
        roleSubtitle: "Sertifikasi PLN Lite",
        toolsCount: 8,
        walletBalance: 0,
        area: "Sigura-gura",
        phone: "082233445566",
        busyNote: "",
        activeTaskCode: "",
        activeTaskLocation: "",
        offlineReason: "",
        lat: -7.9585,
        lng: 112.6078,
        mapPos: { x: 48, y: 50 }
      },
      {
        id: "TKG-003",
        name: "Pak Slamet Raharjo",
        initials: "SR",
        avatarBg: "bg-secondary-container text-on-secondary-container",
        badge: "PRO",
        badgeClass: "bg-primary text-on-primary",
        verified: true,
        vehicle: "Honda Beat • N 3110 XY",
        rating: 5.0,
        completedTasks: 0,
        status: "standby",
        distanceKm: 1.1,
        etaMin: 11,
        standbyZone: "1.1 km (Dinoyo/ITN)",
        specialty: "Angkut & Pindahan, Bongkar Barang, Pasang & Rakit",
        skills: ["Angkut & Pindahan", "Bongkar Barang", "Pasang & Rakit"],
        serviceAreas: ["Dinoyo / ITN", "Lowokwaru (UB/UM)", "Suhat"],
        baseRate: 45000,
        supportsMoving: true,
        equipment: "Siap Tali Tambang, Troli Lipat, Bubble Wrap",
        equipmentIcon: "trolley",
        specialtyIcon: "inventory_2",
        specialtyColor: "text-secondary",
        roleSubtitle: "Pro Tukang Terverifikasi",
        toolsCount: 10,
        walletBalance: 0,
        area: "Dinoyo / ITN",
        phone: "081299887766",
        busyNote: "",
        activeTaskCode: "",
        activeTaskLocation: "",
        offlineReason: "",
        lat: -7.9430,
        lng: 112.6090,
        mapPos: { x: 78, y: 76 }
      },
      {
        id: "TKG-004",
        name: "Mas Bayu Pratama",
        initials: "BP",
        avatarBg: "bg-primary-fixed text-primary",
        badge: "PRO",
        badgeClass: "bg-primary text-on-primary",
        verified: true,
        vehicle: "Honda Vario 125 • N 5120 EF",
        rating: 5.0,
        completedTasks: 0,
        status: "standby",
        distanceKm: 1.4,
        etaMin: 13,
        standbyZone: "1.4 km (Lowokwaru)",
        specialty: "Ngebor Dinding, Perpipaan & Keran, Genteng & Talang",
        skills: ["Ngebor Dinding", "Paku & Gantung", "Perpipaan & Keran", "Genteng & Talang", "Pasang & Rakit"],
        serviceAreas: ["Lowokwaru (UB/UM)", "Suhat", "Blimbing"],
        baseRate: 35000,
        supportsMoving: false,
        equipment: "Bor Impact 13mm, Kunci Pipa, Obeng Set Lengkap",
        equipmentIcon: "home_repair_service",
        specialtyIcon: "construction",
        specialtyColor: "text-primary",
        roleSubtitle: "Pro Tukang Terverifikasi",
        toolsCount: 11,
        walletBalance: 0,
        area: "Lowokwaru",
        phone: "081355667788",
        busyNote: "",
        activeTaskCode: "",
        activeTaskLocation: "",
        offlineReason: "",
        lat: -7.9498,
        lng: 112.6164,
        mapPos: { x: 18, y: 52 }
      },
      {
        id: "TKG-005",
        name: "Mas Rian Hidayat",
        initials: "RH",
        avatarBg: "bg-surface-container text-on-surface-variant",
        badge: "Mitra",
        badgeClass: "bg-surface-container-high text-on-surface-variant",
        verified: true,
        vehicle: "Suzuki Nex • N 6640 PP",
        rating: 5.0,
        completedTasks: 0,
        status: "offline",
        distanceKm: 2.3,
        etaMin: 20,
        standbyZone: "Suhat",
        specialty: "Cat & Dinding, Paku & Gantung",
        skills: ["Cat & Dinding", "Paku & Gantung", "Genteng & Talang"],
        serviceAreas: ["Suhat", "Blimbing", "Klojen"],
        baseRate: 40000,
        supportsMoving: false,
        equipment: "Roll Cat, Kuas Set, Terpal Pelindung Lantai",
        equipmentIcon: "format_paint",
        specialtyIcon: "format_paint",
        specialtyColor: "text-outline",
        roleSubtitle: "Spesialis Cat Dinding",
        toolsCount: 6,
        walletBalance: 0,
        area: "Suhat",
        phone: "085612349876",
        busyNote: "",
        activeTaskCode: "",
        activeTaskLocation: "",
        offlineReason: "Izin shift malam • Kembali online besok 08:00 WIB",
        lat: -7.9465,
        lng: 112.6220,
        mapPos: { x: 82, y: 22 }
      }
    ],
    notifications: [],
    customerNotifications: [],
    settings: {
      autoRefresh: true,
      urgentSound: true,
      slaTargetMinutes: 3,
      coverageArea: "Malang Raya (Lowokwaru, UB, UM, ITN)"
    },
    baseMetrics: {
      extraWaiting: 0,
      extraStandby: 0,
      extraOnDuty: 0,
      extraTotalTukang: 0,
      extraOfflineTukang: 0,
      avgResponseMin: 0
    }
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function hydrateTukangs(tukangs) {
    const defaultsById = {};
    INITIAL_STATE.tukangs.forEach((d) => {
      defaultsById[d.id] = d;
    });
    return tukangs.map((t) => {
      const def = defaultsById[t.id];
      if (!Array.isArray(t.skills) || t.skills.length === 0) {
        t.skills = def ? def.skills.slice() : [t.specialty || "Pasang & Rakit"];
      }
      if (!Array.isArray(t.serviceAreas) || t.serviceAreas.length === 0) {
        t.serviceAreas = def ? def.serviceAreas.slice() : [t.area || "Lowokwaru (UB/UM)"];
      }
      if (typeof t.baseRate !== "number" || isNaN(t.baseRate)) {
        t.baseRate = def ? def.baseRate : 35000;
      }
      if (typeof t.supportsMoving !== "boolean") {
        t.supportsMoving = def ? def.supportsMoving : t.skills.includes("Angkut & Pindahan");
      }
      if (typeof t.lat !== "number" || typeof t.lng !== "number") {
        const refCoords = AREA_COORDS[t.serviceAreas[0]] || [-7.9522, 112.6135];
        t.lat = def ? def.lat : refCoords[0];
        t.lng = def ? def.lng : refCoords[1];
      }
      return t;
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.orders) && Array.isArray(parsed.tukangs)) {
          parsed.tukangs = hydrateTukangs(parsed.tukangs);
          return parsed;
        }
      }
    } catch (e) {
      // ignore
    }
    const fresh = clone(INITIAL_STATE);
    saveState(fresh);
    return fresh;
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore
    }
  }

  function resetState() {
    const fresh = clone(INITIAL_STATE);
    saveState(fresh);
    return fresh;
  }

  function addTukangRecord(profile) {
    const state = loadState();
    const skills = Array.isArray(profile.skills) && profile.skills.length > 0 ? profile.skills : ["Pasang & Rakit"];
    const serviceAreas = Array.isArray(profile.serviceAreas) && profile.serviceAreas.length > 0 ? profile.serviceAreas : ["Lowokwaru (UB/UM)"];
    const primaryArea = serviceAreas[0];
    const baseCoords = AREA_COORDS[primaryArea] || [-7.9522, 112.6135];
    const lat = Number((baseCoords[0] + (Math.random() - 0.5) * 0.006).toFixed(5));
    const lng = Number((baseCoords[1] + (Math.random() - 0.5) * 0.006).toFixed(5));
    const dist = Number((0.6 + Math.random() * 1.4).toFixed(1));
    const parts = (profile.name || "TI").trim().split(/\s+/);
    const initials =
      parts.length === 1
        ? parts[0].substring(0, 2).toUpperCase()
        : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    const toolsText = (profile.equipment || "").trim() || "Obeng Set, Palu, Peralatan Standar";
    const toolsCount = toolsText.split(",").filter((x) => x.trim()).length || 5;

    const record = {
      id: profile.id || "TKG-" + Math.floor(100 + Math.random() * 899),
      name: (profile.name || "Mitra Tukang").trim(),
      initials,
      avatarBg: "bg-secondary-container text-on-secondary-container",
      badge: profile.verified ? "PRO" : "Mitra",
      badgeClass: profile.verified ? "bg-primary text-on-primary" : "bg-secondary text-on-secondary",
      verified: profile.verified !== false,
      vehicle: (profile.vehicle || "").trim() || "Motor Operasional",
      rating: 5.0,
      completedTasks: 0,
      status: "standby",
      distanceKm: dist,
      etaMin: Math.floor(7 + Math.random() * 8),
      standbyZone: dist + " km (" + primaryArea.split(" ")[0] + ")",
      specialty: skills.slice(0, 3).join(", "),
      skills,
      serviceAreas,
      baseRate: Math.max(15000, Number(profile.baseRate) || 35000),
      supportsMoving: !!profile.supportsMoving,
      equipment: toolsText,
      equipmentIcon: profile.supportsMoving ? "trolley" : "home_repair_service",
      specialtyIcon: skills.includes("Listrik Ringan")
        ? "bolt"
        : skills.includes("Genteng & Talang")
        ? "roofing"
        : skills.includes("Angkut & Pindahan")
        ? "local_shipping"
        : "handyman",
      specialtyColor: "text-primary",
      roleSubtitle: profile.verified ? "Tukang Baru Terverifikasi" : "Pendaftar Mandiri Baru",
      toolsCount,
      walletBalance: 0,
      area: serviceAreas.join(", "),
      phone: (profile.phone || "").trim(),
      email: (profile.email || "").trim(),
      busyNote: "",
      activeTaskCode: "",
      activeTaskLocation: "",
      offlineReason: "",
      lat,
      lng,
      mapPos: { x: 40 + Math.floor(Math.random() * 30), y: 40 + Math.floor(Math.random() * 35) }
    };

    // Avoid duplicate by id
    const existingIdx = state.tukangs.findIndex((t) => t.id === record.id);
    if (existingIdx >= 0) {
      state.tukangs[existingIdx] = record;
    } else {
      state.tukangs.unshift(record);
    }

    state.notifications.unshift({
      id: "NTF-" + Date.now(),
      title: "Pendaftaran Tukang Baru: " + record.name,
      body: "Keahlian: " + skills.join(", ") + " • Area: " + primaryArea + " • Tarif dasar " + formatRupiah(record.baseRate) + ".",
      time: "Baru saja",
      type: "info",
      read: false
    });

    saveState(state);
    return record;
  }

  function inferRequiredSkills(order) {
    if (!order) return { requiredSkills: [], requiresMoving: false };
    const text = (
      (order.service || "") +
      " " +
      (order.serviceDetail || "") +
      " " +
      (order.categoryTag || "") +
      " " +
      (order.note || "")
    ).toLowerCase();

    const skills = [];
    let requiresMoving = false;

    if (order.serviceMode === "bongkar_pindah" || /pindah|angkut|kasur|koper|kardus|troli/.test(text)) {
      skills.push("Angkut & Pindahan");
      requiresMoving = true;
    }
    if (order.serviceMode === "bongkar" || order.serviceMode === "bongkar_pindah" || /bongkar|lepas|copot/.test(text)) {
      skills.push("Bongkar Barang");
    }
    if (/bor|beton|ambalan|bracket|braket|cermin/.test(text)) {
      skills.push("Ngebor Dinding");
    }
    if (/paku|gantung|pigura|rak dinding|ambalan/.test(text)) {
      skills.push("Paku & Gantung");
    }
    if (/genteng|talang|atap|rembes/.test(text)) {
      skills.push("Genteng & Talang");
    }
    if (/listrik|lampu|colokan|stopkontak|kabel|saklar|fitting/.test(text)) {
      skills.push("Listrik Ringan");
    }
    if (/keran|pipa|wastafel|bak|kuras|saluran|bocor/.test(text)) {
      skills.push("Perpipaan & Keran");
    }
    if (/cat|tembok|plamir/.test(text)) {
      skills.push("Cat & Dinding");
    }
    if (order.serviceMode === "pasang" || /rakit|pasang|meja|lemari|kursi|furnitur|rak/.test(text) || skills.length === 0) {
      if (!skills.includes("Pasang & Rakit")) skills.push("Pasang & Rakit");
    }

    return {
      requiredSkills: Array.from(new Set(skills)),
      requiresMoving
    };
  }

  function evaluateSkillMatch(tukang, order) {
    const { requiredSkills, requiresMoving } = inferRequiredSkills(order);
    if (!tukang || requiredSkills.length === 0) {
      return { matchedSkills: [], requiredSkills, requiresMoving, movingOk: true, isMatch: false, score: 0 };
    }
    const tSkills = Array.isArray(tukang.skills) && tukang.skills.length
      ? tukang.skills
      : [tukang.specialty || ""];
    const matchedSkills = requiredSkills.filter((req) =>
      tSkills.some((ts) => ts.toLowerCase() === req.toLowerCase() || ts.toLowerCase().includes(req.toLowerCase().split(" ")[0]))
    );
    const movingOk = !requiresMoving || !!tukang.supportsMoving || tSkills.includes("Angkut & Pindahan");
    const ratio = matchedSkills.length / requiredSkills.length;
    const score = Math.round(ratio * 80) + (requiresMoving && movingOk ? 20 : 0);
    const isMatch = matchedSkills.length > 0 && movingOk;
    return {
      matchedSkills,
      requiredSkills,
      requiresMoving,
      movingOk,
      isMatch,
      score
    };
  }

  function formatRupiah(amount) {
    return "Rp" + Number(amount || 0).toLocaleString("id-ID");
  }

  global.TukangInAdminStore = {
    SKILL_OPTIONS,
    AREA_OPTIONS,
    TOOL_OPTIONS,
    AREA_COORDS,
    loadState,
    saveState,
    resetState,
    addTukangRecord,
    inferRequiredSkills,
    evaluateSkillMatch,
    formatRupiah
  };
})(window);
