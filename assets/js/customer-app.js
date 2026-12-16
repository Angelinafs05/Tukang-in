/**
 * Tukang-In Customer Mobile Dashboard Controller
 * Syncs new customer orders directly with TukangInAdminStore
 */

(function () {
  const Auth = window.TukangInAuth;
  const Store = window.TukangInAdminStore;

  const session = Auth.requireRole("customer", "../index.html");
  if (!session) return;

  const LOCATION_KEY = "tukangin_customer_location_v1";
  const CUST_HISTORY_KEY = "tukangin_customer_history_v2";
  let savedLocation =
    localStorage.getItem(LOCATION_KEY) || "Kos Melati, Malang (Kamar 204)";
  let activeVoucherCopied = false;
  let pesananSubTab = "active"; // active | history
  let pesananHistoryFilter = "all"; // all | completed | cancelled | month
  let pesananSearchQuery = "";
  let currentServiceTemplate = null;
  let ratingTargetId = null;
  let selectedRatingStars = 5;

  const DEFAULT_CUST_HISTORY = [];

  function loadCustHistory() {
    try {
      const raw = localStorage.getItem(CUST_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      // ignore
    }
    return [];
  }

  function saveCustHistory(list) {
    try {
      localStorage.setItem(CUST_HISTORY_KEY, JSON.stringify(list));
    } catch (e) {
      // ignore
    }
  }

  let custHistory = loadCustHistory();

  const SERVICES = {
    rakit: {
      title: "Rakit Meja & Lemari",
      defaultDetail: "Rakit Meja Belajar Knock-Down + Kursi",
      categoryTag: "DIY Setup",
      categoryTagClass: "bg-primary-fixed text-on-primary-fixed",
      icon: "handyman",
      basePrice: 35000
    },
    angkut: {
      title: "Angkut & Pindahan",
      defaultDetail: "Angkut Kasur Springbed & Kardus Pindahan",
      categoryTag: "Angkut",
      categoryTagClass: "bg-secondary-container text-on-secondary-container",
      icon: "inventory_2",
      basePrice: 45000
    },
    bor: {
      title: "Bor Dinding & Rak",
      defaultDetail: "Pasang Rak Dinding, Ambalan & Cermin",
      categoryTag: "Instalasi",
      categoryTagClass: "bg-primary-fixed text-on-primary-fixed",
      icon: "build",
      basePrice: 25000
    },
    custom: {
      title: "Bantuan Lainnya (Custom)",
      defaultDetail: "Ganti Lampu Plafon / Perbaikan Keran Bocor",
      categoryTag: "Custom",
      categoryTagClass: "bg-tertiary-fixed text-on-tertiary-fixed",
      icon: "tune",
      basePrice: 30000
    }
  };

  function showToast(msg, type) {
    const el = document.getElementById("customerToast");
    if (!el) return;
    const cls =
      type === "error"
        ? "bg-error text-on-error"
        : type === "success"
        ? "bg-secondary text-on-secondary"
        : "bg-inverse-surface text-inverse-on-surface";
    const icon = type === "error" ? "error" : "check_circle";
    el.className = "mobile-toast";
    el.innerHTML =
      '<div class="' + cls + ' px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 font-label-md text-label-md">' +
      '<span class="material-symbols-outlined text-[18px]">' + icon + "</span>" +
      '<span class="leading-snug">' + msg + "</span></div>";
    clearTimeout(window.__custToastTimer);
    window.__custToastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function updateLocationUI() {
    document.getElementById("headerLocationText").textContent = savedLocation;
    document.getElementById("subLocationText").textContent = savedLocation;
    document.getElementById("custProfileAddress").textContent = savedLocation;
    const shortLoc = savedLocation.split("(")[0].trim() || "Malang";
    const shortLocEl = document.getElementById("custProfileShortLoc");
    if (shortLocEl) shortLocEl.textContent = shortLoc;
    try {
      localStorage.setItem(LOCATION_KEY, savedLocation);
    } catch (e) {
      // ignore
    }
  }

  function updateProfileUI() {
    const initials = session.avatarInitials || Auth.getInitials(session.name);
    document.getElementById("custHeaderInitials").textContent = initials;
    const profInit = document.getElementById("custProfileInitials");
    if (profInit) profInit.textContent = initials;
    document.getElementById("custProfileName").textContent = session.name;
    const profPhone = document.getElementById("custProfilePhone");
    if (profPhone) profPhone.textContent = session.phone || "0857-1122-3344";
    document.getElementById("custProfileEmail").textContent = session.email;

    const { orders } = getCustomerOrders();
    const completedStore = orders.filter((o) => o.status === "completed").length;
    const doneCount = custHistory.filter((h) => h.status === "completed").length + completedStore;
    const statEl = document.getElementById("profileCompletedStat");
    if (statEl) statEl.textContent = doneCount + " Selesai";
    const promoEl = document.getElementById("profilePromoSavedStat");
    if (promoEl) promoEl.textContent = Store.formatRupiah(doneCount * 12000);
  }

  function getCustomerOrders() {
    const state = Store.loadState();
    const myName = (session.name || "").toLowerCase();
    const mine = state.orders.filter(
      (o) => o.customerName.toLowerCase() === myName || o.createdByCustomer
    );
    return { state, orders: mine };
  }

  function renderActiveOrderCard() {
    const container = document.getElementById("activeOrderCardContainer");
    const { state, orders } = getCustomerOrders();

    // Only show real active orders (on_duty or waiting)
    const active =
      orders.find((o) => o.status === "on_duty") ||
      orders.find((o) => o.status === "waiting");

    if (!active) {
      const latestCompleted = orders.find((o) => o.status === "completed");
      if (latestCompleted) {
        const doneTukang = state.tukangs.find((t) => t.id === latestCompleted.assignedTukangId);
        const doneThumb = latestCompleted.proofAfterPhoto || latestCompleted.proofBeforePhoto || "";
        container.innerHTML =
          '<div class="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-secondary/35 flex flex-col gap-3">' +
          '  <div class="flex items-start justify-between gap-2">' +
          '    <div class="flex items-center gap-2.5 min-w-0">' +
          '      <div class="w-11 h-11 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0"><span class="material-symbols-outlined icon-filled text-[24px]">task_alt</span></div>' +
          '      <div class="min-w-0">' +
          '        <span class="inline-flex items-center gap-1 text-[10px] font-bold text-secondary uppercase tracking-wider">Pekerjaan Selesai • ' + latestCompleted.id + "</span>" +
          '        <h4 class="font-label-lg text-label-lg text-on-surface font-bold truncate">' + latestCompleted.service + "</h4>" +
          '        <p class="font-body-sm text-body-sm text-on-surface-variant truncate">Oleh ' + (doneTukang ? doneTukang.name : "Mitra Tukang-In") + " • " + (latestCompleted.statusBadge || "Selesai (Lunas)") + "</p>" +
          "      </div>" +
          "    </div>" +
          (doneThumb
            ? '<button type="button" id="heroDoneThumbBtn" class="w-12 h-12 rounded-lg overflow-hidden border border-secondary/50 shrink-0 relative"><img src="' + doneThumb + '" alt="Bukti Hasil" class="w-full h-full object-cover" /><span class="absolute bottom-0 inset-x-0 bg-secondary/85 text-on-secondary text-[8px] font-bold text-center">Bukti</span></button>'
            : "") +
          "  </div>" +
          '  <div class="grid grid-cols-2 gap-2">' +
          '    <button type="button" id="heroViewDoneDocBtn" class="h-10 rounded-lg bg-secondary text-on-secondary font-label-sm font-bold flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-transform"><span class="material-symbols-outlined text-[17px]">photo_library</span>Lihat Dokumentasi</button>' +
          '    <button type="button" id="emptyHeroBookBtn" class="h-10 rounded-lg bg-primary text-on-primary font-label-sm font-bold flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-transform"><span class="material-symbols-outlined text-[17px]">add_circle</span>Pesan Lagi</button>' +
          "  </div>" +
          "</div>";
        const thumbBtn = document.getElementById("heroDoneThumbBtn");
        if (thumbBtn && doneThumb) {
          thumbBtn.addEventListener("click", () => window.__custPreviewPhoto(doneThumb, "Bukti Hasil Kerja (" + latestCompleted.id + ")"));
        }
        const docBtn = document.getElementById("heroViewDoneDocBtn");
        if (docBtn) {
          docBtn.addEventListener("click", () => window.__custJumpToHistory());
        }
        const quickBtn = document.getElementById("emptyHeroBookBtn");
        if (quickBtn) quickBtn.addEventListener("click", () => openBookingModal("rakit"));
        return;
      }

      container.innerHTML =
        '<div class="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/40 flex items-center justify-between gap-3">' +
        '  <div class="flex items-center gap-3 min-w-0">' +
        '    <div class="w-11 h-11 rounded-xl bg-primary-fixed text-primary flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[24px]">handyman</span></div>' +
        '    <div class="min-w-0">' +
        '      <h4 class="font-label-lg text-label-lg text-on-surface font-bold">Belum Ada Pesanan Aktif</h4>' +
        '      <p class="font-body-sm text-body-sm text-on-surface-variant">Pilih layanan di bawah untuk panggil tukang ke kosmu.</p>' +
        "    </div>" +
        "  </div>" +
        '  <button type="button" id="emptyHeroBookBtn" class="px-3 py-2 rounded-lg bg-primary text-on-primary font-label-sm text-label-sm font-bold shrink-0 shadow-sm active:scale-95 transition-transform">Pesan</button>' +
        "</div>";
      const quickBtn = document.getElementById("emptyHeroBookBtn");
      if (quickBtn) quickBtn.addEventListener("click", () => openBookingModal("rakit"));
      return;
    }

    const tukang =
      (active.assignedTukangId
        ? state.tukangs.find((t) => t.id === active.assignedTukangId)
        : null) || state.tukangs[0];

    const orderId = active.id;
    const serviceName = active.service;
    const priceText = Store.formatRupiah(active.price);
    const paymentShort = active.paymentShort || "QRIS Instant";
    const isPaid = active.paymentPaid;
    const isWaiting = active.status === "waiting" && !active.assignedTukangId;

    const statusBadgeHtml = isWaiting
      ? '<span class="inline-flex items-center gap-1 bg-tertiary-fixed text-on-tertiary-fixed px-2.5 py-0.5 rounded-full font-label-sm text-label-sm font-bold"><span class="w-2 h-2 rounded-full bg-tertiary animate-pulse"></span>Menunggu Dispatch</span>'
      : '<span class="inline-flex items-center gap-1 bg-secondary-fixed/25 text-on-secondary-fixed-variant px-2.5 py-0.5 rounded-full font-label-sm text-label-sm font-bold"><span class="w-2 h-2 rounded-full bg-secondary animate-pulse"></span>OTW • Pesanan Aktif</span>';

    const rightTagHtml = isWaiting
      ? '<span class="font-label-sm text-label-sm text-tertiary font-bold bg-tertiary-fixed/60 px-2 py-0.5 rounded-full">Diproses Admin</span>'
      : '<span class="font-label-sm text-label-sm text-primary font-bold bg-primary-fixed/50 px-2 py-0.5 rounded-full">Ditugaskan Admin</span>';

    const tukangName = isWaiting ? "Mencari Tukang Terdekat..." : tukang.name;
    const tukangInitials = isWaiting ? "TI" : tukang.initials;
    const tukangRating = isWaiting ? "4.9" : tukang.rating;
    const etaLine = isWaiting
      ? '<span class="flex items-center gap-0.5 text-tertiary font-bold"><span class="material-symbols-outlined text-[0.875rem]">hourglass_top</span>Estimasi konfirmasi ~2 mnt</span>'
      : '<span class="flex items-center gap-0.5 text-secondary font-bold"><span class="material-symbols-outlined text-[0.875rem]">timer</span>~7 Mnt tiba</span><span>•</span><span>0.8 km dari kosmu</span>';

    container.innerHTML =
      '<div class="bg-surface-container-lowest rounded-xl p-3.5 shadow-md border border-primary/20 relative overflow-hidden">' +
      '  <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-surface-container-low">' +
      '    <div class="flex items-center gap-1.5 flex-wrap">' +
      statusBadgeHtml +
      '      <span class="font-label-sm text-label-sm text-on-surface-variant font-semibold">' + orderId + "</span>" +
      "    </div>" +
      rightTagHtml +
      "  </div>" +
      '  <div class="pt-3 flex items-start gap-3">' +
      '    <div class="relative shrink-0">' +
      '      <div class="w-12 h-12 rounded-full bg-primary-fixed text-primary font-headline-sm font-bold flex items-center justify-center ring-2 ring-primary/20">' + tukangInitials + "</div>" +
      '      <span class="absolute -bottom-1 -right-1 bg-secondary text-on-secondary w-4 h-4 rounded-full flex items-center justify-center"><span class="material-symbols-outlined text-[0.75rem]">verified</span></span>' +
      "    </div>" +
      '    <div class="flex-1 min-w-0">' +
      '      <div class="flex items-center justify-between gap-1">' +
      '        <h4 class="font-label-lg text-label-lg text-on-surface font-bold truncate">' + tukangName + "</h4>" +
      '        <div class="flex items-center gap-0.5 text-tertiary-container shrink-0">' +
      '          <span class="material-symbols-outlined icon-filled text-[0.875rem]">star</span>' +
      '          <span class="font-label-md text-label-md font-bold text-on-surface">' + tukangRating + "</span>" +
      "        </div>" +
      "      </div>" +
      '      <p class="font-label-sm text-label-sm text-primary font-semibold truncate">' + serviceName + "</p>" +
      '      <div class="flex items-center gap-2 mt-0.5 font-body-sm text-body-sm text-on-surface-variant">' + etaLine + "</div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="relative mt-3 rounded-lg overflow-hidden border border-surface-container h-44 shadow-inner">' +
      '    <div id="custBerandaOsmMap" class="w-full h-full"></div>' +
      '    <div class="absolute top-2 left-2 right-2 z-20 flex items-center justify-between pointer-events-none">' +
      '      <span class="bg-surface/95 backdrop-blur-sm text-on-surface font-label-sm text-label-sm px-2 py-0.5 rounded shadow-sm flex items-center gap-1 font-semibold">' +
      '        <span class="material-symbols-outlined text-primary text-[0.875rem]">two_wheeler</span>' +
      (isWaiting ? "Menunggu Penugasan Hub" : "Motor OTW Jl. Gajayana") +
      "      </span>" +
      '      <span class="bg-primary text-on-primary font-label-sm text-label-sm px-2 py-0.5 rounded font-bold shadow-sm">OpenStreetMap</span>' +
      "    </div>" +
      '    <div class="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between pointer-events-none">' +
      '      <div class="flex items-center gap-1.5 bg-surface/95 backdrop-blur-sm px-2 py-0.5 rounded shadow-sm max-w-[85%]">' +
      '        <span class="material-symbols-outlined text-error text-[0.875rem] shrink-0">home_pin</span>' +
      '        <span class="font-label-sm text-label-sm text-on-surface font-bold truncate">Tujuan: ' + savedLocation + "</span>" +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="mt-3 pt-2 border-t border-surface-container-low flex items-center justify-between text-body-sm gap-2">' +
      '    <div class="flex items-center gap-1.5 min-w-0">' +
      '      <span class="material-symbols-outlined text-secondary text-[1.125rem] shrink-0">account_balance_wallet</span>' +
      '      <span class="text-on-surface font-semibold truncate">' + paymentShort + "</span>" +
      '      <span class="text-secondary font-bold shrink-0">(' + (isPaid ? "Lunas" : "COD") + " - " + priceText + ")</span>" +
      "    </div>" +
      '    <button type="button" id="activeOrderDetailBtn" class="font-label-sm text-label-sm text-primary font-bold hover:underline shrink-0">Rincian</button>' +
      "  </div>" +
      '  <div class="mt-3 grid grid-cols-2 gap-2">' +
      '    <button type="button" id="callTukangBtn" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md font-bold transition-all active:scale-95">' +
      '      <span class="material-symbols-outlined text-[1.125rem] text-primary">call</span>Hubungi Tukang' +
      "    </button>" +
      '    <button type="button" id="openLiveTrackBtn" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-primary hover:bg-primary-container text-on-primary font-label-md text-label-md font-bold transition-all active:scale-95 shadow-sm">' +
      '      <span class="material-symbols-outlined text-[1.125rem]">navigation</span>Lihat Live Tracking' +
      "    </button>" +
      "  </div>" +
      "</div>";

    document.getElementById("activeOrderDetailBtn").addEventListener("click", () => {
      openInfoModal(
        "Rincian Pesanan " + orderId,
        '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2 text-body-sm">' +
          '<p><strong>Layanan:</strong> ' + serviceName + "</p>" +
          '<p><strong>Tukang:</strong> ' + tukangName + "</p>" +
          '<p><strong>Lokasi:</strong> ' + savedLocation + "</p>" +
          '<p><strong>Pembayaran:</strong> ' + paymentShort + " (" + priceText + ")</p>" +
          '<p><strong>Jaminan:</strong> Garansi Rapi 48 Jam Tukang-In</p>' +
          "</div>"
      );
    });

    document.getElementById("callTukangBtn").addEventListener("click", () => {
      openInfoModal(
        "Hubungi " + tukangName,
        '<div class="bg-surface-container-low rounded-xl p-4 flex flex-col gap-3">' +
          '<div class="flex items-center gap-3">' +
          '  <div class="w-11 h-11 rounded-full bg-primary-fixed text-primary font-bold flex items-center justify-center">' + tukangInitials + "</div>" +
          '  <div><p class="font-label-lg text-on-surface">' + tukangName + '</p><p class="font-body-sm text-on-surface-variant">' + (tukang.phone || "082144556677") + " • " + (tukang.vehicle || "Honda Supra X") + "</p></div>" +
          "</div>" +
          '<div class="grid grid-cols-2 gap-2">' +
          '  <button type="button" onclick="window.__custQuickNotify(\'Menghubungkan panggilan suara ke tukang...\')" class="min-h-[42px] rounded-xl bg-primary text-on-primary font-label-md flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]">call</span>Telepon</button>' +
          '  <button type="button" onclick="window.__custQuickNotify(\'Membuka chat WhatsApp dengan tukang...\')" class="min-h-[42px] rounded-xl bg-secondary text-on-secondary font-label-md flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]">chat</span>Chat WA</button>' +
          "</div></div>"
      );
    });

    document.getElementById("openLiveTrackBtn").addEventListener("click", () => {
      openTrackingModal(orderId, serviceName, tukangName, tukang, isWaiting, active);
    });

    // Render real OpenStreetMap in Beranda mini preview (uses live GPS position from Tukang)
    if (window.TukangInMap) {
      const destCoords = window.TukangInMap.resolveCoords(active, [-7.9542, 112.6080]);
      const tukangCoords = resolveLiveTukangCoords(active, tukang);
      window.TukangInMap.renderMap("custBerandaOsmMap", {
        center: destCoords,
        zoom: 15,
        interactive: true,
        zoomControl: true,
        zoomPosition: "bottomright",
        scrollWheelZoom: true,
        attribution: true,
        route: isWaiting ? null : [tukangCoords, destCoords],
        markers: [
          {
            coords: destCoords,
            size: [28, 28],
            anchor: [14, 14],
            html: '<div class="w-7 h-7 rounded-full bg-error text-on-error flex items-center justify-center shadow-md"><span class="material-symbols-outlined text-[15px]">home_pin</span></div>'
          }
        ].concat(
          isWaiting
            ? []
            : [
                {
                  coords: tukangCoords,
                  size: [30, 30],
                  anchor: [15, 15],
                  html: '<div class="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md border-2 border-white"><span class="material-symbols-outlined text-[15px]">two_wheeler</span></div>'
                }
              ]
        ),
        fitPadding: [24, 24]
      });
    }
  }

  window.__custQuickNotify = function (msg) {
    document.getElementById("custInfoModal").classList.add("hidden");
    showToast(msg, "info");
  };

  function resolveLiveTukangCoords(orderObj, tukang) {
    if (orderObj && typeof orderObj.tukangLiveLat === "number" && typeof orderObj.tukangLiveLng === "number") {
      return [orderObj.tukangLiveLat, orderObj.tukangLiveLng];
    }
    if (window.TukangInMap) {
      return window.TukangInMap.resolveCoords(tukang, [-7.9522, 112.6135]);
    }
    return [-7.9522, 112.6135];
  }

  let activeTrackingOrderId = null;
  let lastGpsSignature = "";

  function openTrackingModal(orderId, serviceName, tukangName, tukang, isWaiting, orderObj) {
    activeTrackingOrderId = orderId;
    const isArrived = !!(orderObj && orderObj.tukangArrived);
    const liveDist = orderObj && typeof orderObj.tukangDistKm === "number" ? orderObj.tukangDistKm : (tukang && tukang.distanceKm) || 0.8;
    const liveEta = orderObj && typeof orderObj.tukangEtaMin === "number" ? orderObj.tukangEtaMin : (tukang && tukang.etaMin) || 6;
    const tukangPhone = (tukang && tukang.phone) || "082144556677";

    document.getElementById("trackingModalSubtitle").textContent = isWaiting
      ? orderId + " • Menunggu Admin Tukang-In memilih tukang terdekat"
      : isArrived
      ? orderId + " • " + tukangName + " sudah tiba di kosmu!"
      : orderId + " • " + tukangName + " OTW (" + liveDist + " km • ~" + liveEta + " mnt)";

    document.getElementById("trackingModalBody").innerHTML =
      '<div class="w-full h-56 rounded-xl relative overflow-hidden border border-outline-variant/40">' +
      '  <div id="trackingOsmMap" class="w-full h-full"></div>' +
      '  <div class="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between pointer-events-none">' +
      '    <span class="bg-surface/95 px-2.5 py-1 rounded-full font-label-sm text-label-sm shadow flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-secondary animate-ping"></span> OpenStreetMap GPS Live</span>' +
      '    <span id="trackingLiveEtaBadge" class="bg-primary text-on-primary px-2.5 py-1 rounded-full font-label-sm text-label-sm shadow">' +
      (isWaiting ? "Antrean" : isArrived ? "Sudah Tiba ✓" : liveDist + " km • ~" + liveEta + " mnt") +
      "</span>" +
      "  </div>" +
      '  <div class="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 bg-surface/95 px-3 py-1 rounded-full shadow text-label-sm font-bold text-on-surface pointer-events-none whitespace-nowrap">' +
      (tukang && tukang.vehicle ? tukang.vehicle : "Honda Supra X • N 4521 AB") +
      "  </div>" +
      "</div>" +
      (!isWaiting
        ? '<div class="bg-surface-container-low rounded-xl p-3 flex items-center justify-between gap-2.5 border border-outline-variant/40">' +
          '  <div class="flex items-center gap-2.5 min-w-0">' +
          '    <div class="w-10 h-10 rounded-full bg-primary-fixed text-primary font-label-lg font-bold flex items-center justify-center shrink-0">' + ((tukang && tukang.initials) || "TI") + "</div>" +
          '    <div class="flex flex-col min-w-0">' +
          '      <span class="font-label-md text-on-surface font-bold truncate">' + tukangName + "</span>" +
          '      <span class="text-[12px] text-primary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">call</span>' + tukangPhone + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <div class="flex items-center gap-1.5 shrink-0">' +
          '    <a href="tel:' + tukangPhone + '" class="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-sm"><span class="material-symbols-outlined text-[18px]">call</span></a>' +
          '    <button type="button" onclick="window.__custQuickNotify(\'Membuka WhatsApp ' + tukangName + " (" + tukangPhone + ")...')\" class=\"w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shadow-sm\"><span class=\"material-symbols-outlined text-[18px]\">chat</span></button>" +
          "  </div>" +
          "</div>"
        : "") +
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2.5">' +
      '  <div class="flex items-center gap-2.5"><span class="w-5 h-5 rounded-full bg-secondary text-on-secondary flex items-center justify-center text-[12px]">✓</span><p class="font-body-sm text-on-surface"><strong>Pesanan Diterima</strong> — ' + serviceName + "</p></div>" +
      '  <div class="flex items-center gap-2.5"><span class="w-5 h-5 rounded-full ' + (isWaiting ? "bg-tertiary text-on-tertiary" : "bg-secondary text-on-secondary") + ' flex items-center justify-center text-[12px]">' + (isWaiting ? "•" : "✓") + '</span><p class="font-body-sm text-on-surface"><strong>Penugasan Tukang</strong> — ' + (isWaiting ? "Sedang mencocokkan tukang terdekat" : tukangName + " (" + tukangPhone + ")") + "</p></div>" +
      '  <div class="flex items-center gap-2.5"><span class="w-5 h-5 rounded-full ' + (isWaiting ? "bg-outline-variant text-surface" : isArrived ? "bg-secondary text-on-secondary" : "bg-primary text-on-primary animate-pulse") + ' flex items-center justify-center text-[12px]">' + (isArrived ? "✓" : "→") + '</span><p id="trackingLiveStatusText" class="font-body-sm text-on-surface"><strong>' + (isArrived ? "Tiba di Lokasi" : "Menuju Lokasi") + "</strong> — " + ((orderObj && orderObj.tukangNavStatus) || savedLocation) + "</p></div>" +
      "</div>";

    document.getElementById("trackingModal").classList.remove("hidden");

    if (window.TukangInMap) {
      const destCoords = window.TukangInMap.resolveCoords(orderObj, [-7.9542, 112.6080]);
      const tukangCoords = resolveLiveTukangCoords(orderObj, tukang);
      window.TukangInMap.renderMap("trackingOsmMap", {
        center: destCoords,
        zoom: 15,
        interactive: true,
        zoomControl: true,
        zoomPosition: "bottomright",
        scrollWheelZoom: true,
        route: isWaiting ? null : [tukangCoords, destCoords],
        markers: [
          {
            coords: destCoords,
            size: [72, 46],
            anchor: [36, 36],
            html: '<div class="flex flex-col items-center"><span class="px-1.5 py-0.5 rounded bg-error text-on-error font-label-sm text-[10px] font-bold shadow">Kosmu</span><div class="w-7 h-7 rounded-full bg-error text-on-error flex items-center justify-center shadow-lg mt-0.5"><span class="material-symbols-outlined text-[16px]">home_pin</span></div></div>'
          }
        ].concat(
          isWaiting
            ? []
            : [
                {
                  coords: tukangCoords,
                  size: [100, 48],
                  anchor: [50, 20],
                  html: '<div class="flex flex-col items-center"><div class="w-8 h-8 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-lg border-2 border-surface animate-bounce"><span class="material-symbols-outlined text-[18px]">two_wheeler</span></div><span class="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-sm text-[10px] mt-0.5 font-bold shadow whitespace-nowrap">' + tukangName.split(" ").slice(0, 2).join(" ") + "</span></div>"
                }
              ]
        ),
        fitPadding: [44, 44]
      });
    }
  }

  // ==================== TAB 2: PESANAN SAYA (BERLANGSUNG & RIWAYAT) ====================
  function switchOrderSubTab(subTab) {
    pesananSubTab = subTab;
    const secActive = document.getElementById("sectionOrderActive");
    const secHistory = document.getElementById("sectionOrderHistory");
    const btnActive = document.getElementById("tabOrderActive");
    const btnHistory = document.getElementById("tabOrderHistory");

    if (subTab === "active") {
      secActive.classList.remove("hidden");
      secActive.classList.add("flex");
      secHistory.classList.add("hidden");
      secHistory.classList.remove("flex");
      btnActive.className = "flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all bg-primary-container text-on-primary shadow-sm font-label-lg text-label-lg";
      btnHistory.className = "flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all text-on-surface-variant hover:text-on-surface font-label-lg text-label-lg";
    } else {
      secActive.classList.add("hidden");
      secActive.classList.remove("flex");
      secHistory.classList.remove("hidden");
      secHistory.classList.add("flex");
      btnActive.className = "flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all text-on-surface-variant hover:text-on-surface font-label-lg text-label-lg";
      btnHistory.className = "flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 transition-all bg-primary-container text-on-primary shadow-sm font-label-lg text-label-lg";
    }
  }

  function renderCustomerOrders() {
    const { state, orders } = getCustomerOrders();
    const q = pesananSearchQuery.trim().toLowerCase();

    // Active orders (waiting or on_duty)
    const activeOrders = orders.filter((o) => o.status === "waiting" || o.status === "on_duty");
    const filteredActive = activeOrders.filter((o) => {
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.service.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q)
      );
    });

    // Merge any completed/cancelled store orders into customer history view
    const finishedStoreOrders = orders
      .filter((o) => o.status === "completed" || o.status === "cancelled")
      .map((o) => {
        const t = state.tukangs.find((x) => x.id === o.assignedTukangId);
        const existingLocal = custHistory.find((h) => h.id === o.id);
        return {
          id: o.id,
          dateLabel: o.dateLabel || o.timeAgo || "Hari Ini",
          status: o.status,
          inThisMonth: true,
          serviceId: "rakit",
          service: o.service,
          icon: o.serviceIcon || "handyman",
          tukangName: t ? t.name : "Tukang Tukang-In",
          tukangRating: t ? String(t.rating) : "5.0",
          locationNote: o.shortLocation || "",
          cancelReason: o.note || "Dibatalkan",
          paymentLabel: "Total (" + (o.paymentShort || "QRIS") + ")",
          price: o.status === "cancelled" ? 0 : o.price,
          proofBeforePhoto: o.proofBeforePhoto || "",
          proofAfterPhoto: o.proofAfterPhoto || "",
          userRating: existingLocal ? existingLocal.userRating : null,
          userReview: existingLocal ? existingLocal.userReview : ""
        };
      });
    const combinedHistory = finishedStoreOrders.concat(
      custHistory.filter((h) => !finishedStoreOrders.some((f) => f.id === h.id))
    );

    // Update segment counts
    document.getElementById("pesananActiveCount").textContent = String(activeOrders.length);
    document.getElementById("pesananHistoryCount").textContent = "(" + combinedHistory.length + ")";

    // Update split bill hint from primary active order
    const firstActive = activeOrders[0];
    const splitAmt = firstActive ? firstActive.price : 0;
    document.getElementById("pesananSplitSubtitle").textContent = firstActive
      ? "Bagikan struk " + Store.formatRupiah(splitAmt) + " ke room-mate"
      : "Hitung patungan biaya pindahan bareng teman sekos";
    document.getElementById("pesananSplitBillBtn").dataset.amount = String(splitAmt || 90000);

    // Render Active List
    const activeListEl = document.getElementById("pesananActiveList");
    const displayActive = filteredActive;

    if (displayActive.length === 0) {
      activeListEl.innerHTML =
        '<div class="rounded-xl bg-surface-container-lowest p-6 text-center shadow-sm flex flex-col items-center gap-2">' +
        '  <div class="w-12 h-12 rounded-full bg-surface-container text-primary flex items-center justify-center"><span class="material-symbols-outlined text-[26px]">receipt_long</span></div>' +
        '  <h3 class="font-headline-sm text-headline-sm text-on-surface">Belum Ada Pesanan Berlangsung</h3>' +
        '  <p class="text-body-sm text-on-surface-variant">Pesan layanan tukang dari Beranda atau klik tombol di bawah.</p>' +
        '  <button type="button" id="emptyActiveBookBtn" class="mt-1 px-4 py-2 rounded-xl bg-primary text-on-primary font-label-md text-label-md shadow-sm">Pesan Jasa Sekarang</button>' +
        "</div>";
      const emptyBookBtn = document.getElementById("emptyActiveBookBtn");
      if (emptyBookBtn) emptyBookBtn.addEventListener("click", () => {
        window.location.href = "./layanan.html";
      });
    } else {
      activeListEl.innerHTML = displayActive
        .map((o) => {
          const tukang =
            (o.assignedTukangId ? state.tukangs.find((t) => t.id === o.assignedTukangId) : null) ||
            state.tukangs[0];
          const isWaiting = o.status === "waiting" && !o.assignedTukangId && o.createdByCustomer;
          const tukangName = isWaiting ? "Menunggu Penugasan Admin" : tukang.name;
          const tukangInitials = isWaiting ? "TI" : tukang.initials;
          const statusTitle = isWaiting ? "Menunggu Konfirmasi Admin" : "OTW ke Kos Kamu";
          const statusEta = isWaiting ? "Estimasi penugasan ~2 Menit lagi" : "Estimasi tiba ~6 Menit lagi";
          const distBadge = isWaiting ? "Antrean" : (tukang.distanceKm || 0.5) + " km";

          const metaBadgesHtml =
            '<div class="flex flex-wrap gap-1.5 mt-1">' +
            (o.serviceModeLabel
              ? '<span class="px-2 py-0.5 rounded-md bg-primary-fixed/60 text-on-primary-fixed font-label-sm text-[10px]">' + o.serviceModeLabel + "</span>"
              : "") +
            (o.scheduleLabel
              ? '<span class="px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-label-sm text-[10px] inline-flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">event</span>' + o.scheduleLabel + "</span>"
              : "") +
            (o.dropoffLabel
              ? '<span class="px-2 py-0.5 rounded-md bg-secondary-container/50 text-on-secondary-container font-label-sm text-[10px] inline-flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">inventory_2</span>' + o.dropoffLabel + "</span>"
              : "") +
            (o.insuranceEnabled
              ? '<span class="px-2 py-0.5 rounded-md bg-tertiary-fixed/70 text-on-tertiary-fixed font-label-sm text-[10px] inline-flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">shield</span>Asuransi Aktif</span>'
              : "") +
            "</div>";

          const guidePhotoThumbHtml = o.guidePhotoDataUrl
            ? '<div class="mt-1.5 p-2 rounded-lg bg-surface-container-low border border-outline-variant/40 flex items-center gap-2.5">' +
              '  <img src="' + o.guidePhotoDataUrl + '" alt="Foto Panduan" class="w-11 h-11 rounded-md object-cover shrink-0 border border-outline-variant/40" />' +
              '  <div class="flex flex-col min-w-0">' +
              '    <span class="font-label-sm text-on-surface text-[11px] truncate">Foto Kardus / Panduan Terlampir</span>' +
              '    <span class="text-[10px] text-on-surface-variant truncate">' + (o.guidePhotoName || "panduan-barang.jpg") + "</span>" +
              "  </div>" +
              "</div>"
            : "";

          return (
            '<div class="rounded-xl bg-surface-container-lowest p-space-md shadow-md flex flex-col gap-space-sm relative overflow-hidden">' +
            '  <div class="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary to-secondary"></div>' +
            '  <div class="flex items-center justify-between pt-1 gap-2">' +
            '    <div class="flex flex-col">' +
            '      <span class="text-label-sm font-label-sm text-outline">KODE BOOKING</span>' +
            '      <span class="text-headline-sm font-headline-sm text-primary tracking-tight font-bold">' + o.id + "</span>" +
            "    </div>" +
            '    <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary-container/50 text-on-secondary-container shrink-0">' +
            '      <span class="relative flex h-2 w-2"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75"></span><span class="relative inline-flex rounded-full h-2 w-2 bg-secondary"></span></span>' +
            '      <span class="text-label-sm font-label-sm font-bold">' + (o.dateLabel || "Hari Ini, 14:15 WIB") + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="rounded-lg bg-surface-container-low p-space-sm flex items-center justify-between gap-2">' +
            '    <div class="flex items-center gap-2.5 min-w-0">' +
            '      <div class="w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0 shadow-sm">' +
            '        <span class="material-symbols-outlined text-[20px] ' + (isWaiting ? "" : "animate-bounce") + '">' + (isWaiting ? "hourglass_top" : "two_wheeler") + "</span>" +
            "      </div>" +
            '      <div class="flex flex-col min-w-0">' +
            '        <div class="flex items-center gap-1">' +
            '          <span class="text-label-lg font-label-lg text-primary truncate">' + statusTitle + "</span>" +
            '          <span class="material-symbols-outlined icon-filled text-secondary text-[16px]">bolt</span>' +
            "        </div>" +
            '        <span class="text-body-sm font-body-sm text-on-surface-variant font-semibold">' + statusEta + "</span>" +
            "      </div>" +
            "    </div>" +
            '    <span class="px-2 py-1 rounded-md bg-secondary text-on-secondary text-label-sm font-label-sm font-bold shrink-0">' + distBadge + "</span>" +
            "  </div>" +
            '  <div class="flex flex-col gap-1.5 py-1">' +
            '    <div class="flex items-start gap-2.5">' +
            '      <div class="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center text-primary shrink-0 mt-0.5"><span class="material-symbols-outlined text-[19px]">home_repair_service</span></div>' +
            '      <div class="flex flex-col min-w-0 flex-1">' +
            '        <h3 class="text-label-lg font-label-lg text-on-surface leading-tight">' + o.service + "</h3>" +
            '        <p class="text-body-sm font-body-sm text-on-surface-variant mt-0.5 flex items-center gap-1"><span class="material-symbols-outlined text-[15px] text-tertiary shrink-0">location_on</span><span class="truncate">' + (o.address || savedLocation) + (o.roomPosition ? " • " + o.roomPosition : "") + "</span></p>" +
            metaBadgesHtml +
            guidePhotoThumbHtml +
            "      </div>" +
            "    </div>" +
            "  </div>" +
            '  <div class="rounded-xl bg-surface-container p-space-sm flex items-center justify-between gap-2">' +
            '    <div class="flex items-center gap-2.5 min-w-0">' +
            '      <div class="relative w-12 h-12 shrink-0">' +
            '        <div class="w-12 h-12 rounded-full bg-primary-fixed text-primary font-headline-sm font-bold flex items-center justify-center">' + tukangInitials + "</div>" +
            '        <span class="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-secondary text-on-secondary flex items-center justify-center"><span class="material-symbols-outlined icon-filled text-[11px]">check</span></span>' +
            "      </div>" +
            '      <div class="flex flex-col min-w-0">' +
            '        <div class="flex items-center gap-1">' +
            '          <span class="text-label-lg font-label-lg text-on-surface truncate">' + tukangName + "</span>" +
            (!isWaiting ? '<span class="px-1.5 py-0.5 rounded bg-primary-fixed text-on-primary-fixed text-[10px] font-bold shrink-0">Pro Tukang</span>' : "") +
            "        </div>" +
            (!isWaiting
              ? '<div class="flex items-center gap-1 text-body-sm font-body-sm text-on-surface-variant"><span class="material-symbols-outlined icon-filled text-tertiary-container text-[14px]">star</span><span class="font-bold text-on-surface">' + tukang.rating + "</span><span>(" + tukang.completedTasks + " pesanan)</span></div>" +
                '<span class="text-label-sm font-label-sm text-outline truncate">Posisi: Jl. Gajayana Barat</span>'
              : '<span class="text-label-sm font-label-sm text-outline truncate">Dispatcher sedang memilih tukang</span>') +
            "      </div>" +
            "    </div>" +
            '    <div class="flex items-center gap-1.5 shrink-0">' +
            '      <button type="button" data-paction="chat" data-oid="' + o.id + '" aria-label="Chat Tukang" class="pesanan-active-btn w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shadow-sm active:scale-95 transition-transform"><span class="material-symbols-outlined text-[19px]">chat</span></button>' +
            '      <button type="button" data-paction="call" data-oid="' + o.id + '" aria-label="Telepon Tukang" class="pesanan-active-btn w-9 h-9 rounded-full bg-surface-container-highest text-on-surface flex items-center justify-center shadow-sm active:scale-95 transition-transform"><span class="material-symbols-outlined text-[19px]">call</span></button>' +
            "    </div>" +
            "  </div>" +
            '  <div class="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-surface-container-low">' +
            '    <div class="flex items-center gap-1.5">' +
            '      <span class="material-symbols-outlined text-secondary text-[18px]">verified_user</span>' +
            '      <span class="text-label-sm font-label-sm text-on-surface-variant">Status Bayar:</span>' +
            '      <span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-label-sm font-label-sm font-bold">' + (o.paymentPaid ? (o.paymentShort || "QRIS") + " Lunas" : "COD") + "</span>" +
            "    </div>" +
            '    <span class="text-label-lg font-label-lg text-primary font-bold">' + Store.formatRupiah(o.price) + "</span>" +
            "  </div>" +
            '  <div class="relative w-full h-44 rounded-lg overflow-hidden shadow-inner border border-outline-variant/30">' +
            '    <div id="pesananOsmMap-' + o.id.replace("#", "") + '" class="w-full h-full"></div>' +
            '    <div class="absolute bottom-2 left-2 right-2 z-20 flex items-center justify-between pointer-events-none">' +
            '      <span class="text-label-sm font-label-sm text-surface bg-inverse-surface/85 px-2.5 py-0.5 rounded-full backdrop-blur-md">OpenStreetMap Live</span>' +
            '      <span class="text-label-sm font-label-sm text-on-primary bg-primary px-2 py-0.5 rounded-full font-bold shadow-sm">GPS Akurat</span>' +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col gap-2 pt-1">' +
            '    <button type="button" data-paction="track" data-oid="' + o.id + '" class="pesanan-active-btn w-full h-12 rounded-lg bg-primary text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-md hover:bg-primary-container active:scale-[0.98] transition-all"><span class="material-symbols-outlined text-[20px]">near_me</span><span>Lihat Live Tracking Peta</span></button>' +
            '    <button type="button" data-paction="contact" data-oid="' + o.id + '" class="pesanan-active-btn w-full h-11 rounded-lg bg-surface-container text-primary font-label-lg text-label-lg flex items-center justify-center gap-2 hover:bg-surface-variant active:scale-[0.98] transition-all"><span class="material-symbols-outlined text-[19px]">chat_bubble</span><span>Hubungi Tukang (' + (isWaiting ? "Admin Hub" : tukang.name.split(" ").slice(0, 2).join(" ")) + ")</span></button>" +
            "  </div>" +
            "</div>"
          );
        })
        .join("");

      activeListEl.querySelectorAll(".pesanan-active-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const oid = btn.dataset.oid;
          const act = btn.dataset.paction;
          const found = displayActive.find((x) => x.id === oid) || displayActive[0];
          const tukang =
            (found.assignedTukangId ? state.tukangs.find((t) => t.id === found.assignedTukangId) : null) ||
            state.tukangs[0];
          const isW = found.status === "waiting" && !found.assignedTukangId && found.createdByCustomer;
          if (act === "track") {
            openTrackingModal(found.id, found.service, isW ? "Menunggu Penugasan" : tukang.name, tukang, isW, found);
          } else if (act === "chat") {
            showToast("Membuka chat WhatsApp dengan " + (isW ? "Admin Tukang-In" : tukang.name) + "...", "info");
          } else if (act === "call") {
            showToast("Menghubungkan panggilan ke " + (isW ? "Admin Hub Tukang-In" : tukang.name) + "...", "info");
          } else {
            openInfoModal(
              "Hubungi " + (isW ? "Admin Hub Tukang-In" : tukang.name),
              '<div class="bg-surface-container-low rounded-xl p-4 flex flex-col gap-3">' +
                '<p class="font-body-sm text-on-surface-variant">Kontak cepat untuk pesanan <strong>' + found.id + "</strong>:</p>" +
                '<div class="grid grid-cols-2 gap-2">' +
                '  <button type="button" onclick="window.__custQuickNotify(\'Menghubungkan panggilan suara...\')" class="min-h-[42px] rounded-xl bg-primary text-on-primary font-label-md flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]">call</span>Telepon</button>' +
                '  <button type="button" onclick="window.__custQuickNotify(\'Membuka chat WhatsApp...\')" class="min-h-[42px] rounded-xl bg-secondary text-on-secondary font-label-md flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]">chat</span>Chat WA</button>' +
                "</div></div>"
            );
          }
        });
      });
      // Initialize OpenStreetMap preview for each active order card
      if (window.TukangInMap) {
        displayActive.forEach((o) => {
          const mapId = "pesananOsmMap-" + o.id.replace("#", "");
          const tukang =
            (o.assignedTukangId ? state.tukangs.find((t) => t.id === o.assignedTukangId) : null) ||
            state.tukangs[0];
          const isW = o.status === "waiting" && !o.assignedTukangId;
          const destCoords = window.TukangInMap.resolveCoords(o, [-7.9542, 112.6080]);
          const tukangCoords = resolveLiveTukangCoords(o, tukang);
          window.TukangInMap.renderMap(mapId, {
            center: destCoords,
            zoom: 15,
            interactive: true,
            zoomControl: true,
            zoomPosition: "bottomright",
            scrollWheelZoom: true,
            attribution: true,
            route: isW ? null : [tukangCoords, destCoords],
            markers: [
              {
                coords: destCoords,
                size: [28, 28],
                anchor: [14, 14],
                html: '<div class="w-7 h-7 rounded-full bg-error text-on-error flex items-center justify-center shadow-md"><span class="material-symbols-outlined text-[15px]">home_pin</span></div>'
              }
            ].concat(
              isW
                ? []
                : [
                    {
                      coords: tukangCoords,
                      size: [30, 30],
                      anchor: [15, 15],
                      html: '<div class="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-md border-2 border-white"><span class="material-symbols-outlined text-[15px]">two_wheeler</span></div>'
                    }
                  ]
            ),
            fitPadding: [24, 24]
          });
        });
      }
    }

    // Render History Sub-tab
    const countAll = combinedHistory.length;
    const countComp = combinedHistory.filter((h) => h.status === "completed").length;
    const countCanc = combinedHistory.filter((h) => h.status === "cancelled").length;
    document.getElementById("histCountAll").textContent = String(countAll);
    document.getElementById("histCountCompleted").textContent = String(countComp);
    document.getElementById("histCountCancelled").textContent = String(countCanc);

    document.querySelectorAll(".pesanan-history-chip").forEach((chip) => {
      const isAct = chip.dataset.hfilter === pesananHistoryFilter;
      chip.className = isAct
        ? "pesanan-history-chip px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-bold shadow-sm whitespace-nowrap transition-all"
        : "pesanan-history-chip px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-primary whitespace-nowrap transition-all";
    });

    const filteredHist = combinedHistory.filter((h) => {
      const matchFilter =
        pesananHistoryFilter === "all"
          ? true
          : pesananHistoryFilter === "month"
          ? !!h.inThisMonth
          : h.status === pesananHistoryFilter;
      const matchQuery =
        !q ||
        h.id.toLowerCase().includes(q) ||
        h.service.toLowerCase().includes(q) ||
        (h.tukangName || "").toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });

    document.getElementById("pesananHistoryFooterCount").textContent =
      "Menampilkan " + filteredHist.length + " pesanan 60 hari terakhir";

    const histListEl = document.getElementById("pesananHistoryList");
    if (filteredHist.length === 0) {
      histListEl.innerHTML =
        '<div class="rounded-xl bg-surface-container-lowest p-6 text-center text-body-sm text-on-surface-variant shadow-sm">Tidak ada riwayat pesanan pada kategori ini.</div>';
    } else {
      histListEl.innerHTML = filteredHist
        .map((h) => {
          if (h.status === "cancelled") {
            return (
              '<div class="rounded-xl bg-surface-container-lowest p-space-md shadow-sm flex flex-col gap-space-xs opacity-90 transition-all hover:opacity-100">' +
              '  <div class="flex items-center justify-between">' +
              '    <div class="flex items-center gap-1.5"><span class="text-label-sm font-label-sm text-outline font-bold">' + h.id + '</span><span class="text-outline">•</span><span class="text-body-sm font-body-sm text-outline">' + h.dateLabel + "</span></div>" +
              '    <span class="px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container text-label-sm font-label-sm font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[13px]">cancel</span>Dibatalkan</span>' +
              "  </div>" +
              '  <div class="flex items-start gap-2.5 pt-1">' +
              '    <div class="w-9 h-9 rounded-lg bg-surface-container text-outline flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[20px]">' + h.icon + "</span></div>" +
              '    <div class="flex flex-col min-w-0 flex-1">' +
              '      <h4 class="text-label-lg font-label-lg text-on-surface line-through opacity-70 leading-tight">' + h.service + "</h4>" +
              '      <p class="text-body-sm font-body-sm text-outline mt-0.5">Alasan: <em>' + (h.cancelReason || "Dibatalkan") + "</em></p>" +
              "    </div>" +
              "  </div>" +
              '  <div class="flex items-center justify-between pt-1 mt-1">' +
              '    <div class="flex flex-col"><span class="text-label-sm font-label-sm text-outline">' + h.paymentLabel + '</span><span class="text-headline-sm font-headline-sm text-outline font-bold">' + Store.formatRupiah(h.price) + "</span></div>" +
              '    <button type="button" data-reorder="' + h.serviceId + '" class="hist-reorder-btn px-4 py-2 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md font-bold flex items-center gap-1.5 active:scale-95 transition-transform hover:bg-surface-variant"><span class="material-symbols-outlined text-[16px]">refresh</span><span>Pesan Ulang</span></button>' +
              "  </div>" +
              "</div>"
            );
          }

          const hasReview = !!h.userRating;
          let reviewBlock = "";
          let rightActions = "";
          if (hasReview) {
            let starsHtml = "";
            for (let s = 1; s <= 5; s++) {
              starsHtml += '<span class="material-symbols-outlined ' + (s <= h.userRating ? "icon-filled text-tertiary-container" : "text-outline-variant") + ' text-[14px]">star</span>';
            }
            reviewBlock =
              '<div class="mt-1 rounded-lg bg-surface-container-low p-2.5 flex flex-col gap-1">' +
              '  <div class="flex items-center gap-0.5">' + starsHtml + '<span class="text-label-sm font-label-sm text-on-surface-variant ml-1">Ulasan Kamu</span></div>' +
              '  <p class="text-body-sm font-body-sm text-on-surface italic">"' + h.userReview + '"</p>' +
              "</div>";
            rightActions =
              '<button type="button" data-reorder="' + h.serviceId + '" class="hist-reorder-btn px-4 py-2 rounded-lg bg-primary-container text-on-primary font-label-md text-label-md font-bold flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform hover:bg-primary"><span class="material-symbols-outlined text-[16px]">replay</span><span>Pesan Lagi</span></button>';
          } else {
            reviewBlock =
              '<button type="button" data-rate-id="' + h.id + '" class="hist-rate-btn mt-1 rounded-lg bg-tertiary-fixed/35 p-2 flex items-center justify-between gap-2 w-full text-left hover:bg-tertiary-fixed/50 transition-colors">' +
              '  <div class="flex items-center gap-1.5"><span class="material-symbols-outlined text-tertiary-container text-[18px]">rate_review</span><span class="text-body-sm font-body-sm text-on-surface font-semibold">Dapatkan Koin Kos 500 Poin!</span></div>' +
              '  <span class="text-label-sm font-label-sm text-tertiary-container font-bold underline shrink-0">Yuk Nilai</span>' +
              "</button>";
            rightActions =
              '<div class="flex items-center gap-1.5">' +
              '  <button type="button" data-rate-id="' + h.id + '" class="hist-rate-btn px-3 py-2 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed font-label-md text-label-md font-bold flex items-center gap-1 shadow-sm active:scale-95 transition-transform hover:opacity-95"><span class="material-symbols-outlined icon-filled text-[16px]">star</span><span>Beri Rating</span></button>' +
              '  <button type="button" data-reorder="' + h.serviceId + '" class="hist-reorder-btn px-3 py-2 rounded-lg bg-surface-container text-primary font-label-md text-label-md font-bold flex items-center gap-1 active:scale-95 transition-transform hover:bg-surface-variant"><span class="material-symbols-outlined text-[16px]">replay</span><span>Pesan</span></button>' +
              "</div>";
          }

          const proofPhotosBlock =
            h.proofBeforePhoto || h.proofAfterPhoto
              ? '<div class="mt-1 p-2.5 rounded-lg bg-secondary-container/25 border border-secondary/25 flex flex-col gap-1.5">' +
                '  <div class="flex items-center justify-between gap-1">' +
                '    <span class="text-label-sm font-label-sm text-secondary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">verified</span>Bukti Foto Hasil Pasang Tukang</span>' +
                '    <span class="text-[10px] text-primary font-semibold">Ketuk foto</span>' +
                "  </div>" +
                '  <div class="grid grid-cols-2 gap-2">' +
                (h.proofBeforePhoto
                  ? '<button type="button" data-proof-src="' + h.proofBeforePhoto + '" data-proof-title="Foto Sebelum Pasang (' + h.id + ')" class="hist-proof-zoom-btn relative rounded-lg overflow-hidden border border-outline-variant/40 h-24 text-left"><img src="' + h.proofBeforePhoto + '" alt="Foto Sebelum" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-inverse-surface/80 text-inverse-on-surface text-[9px] font-bold">Sebelum</span><span class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 text-white flex items-center justify-center"><span class="material-symbols-outlined text-[13px]">zoom_in</span></span></button>'
                  : "") +
                (h.proofAfterPhoto
                  ? '<button type="button" data-proof-src="' + h.proofAfterPhoto + '" data-proof-title="Foto Sesudah Pasang (' + h.id + ')" class="hist-proof-zoom-btn relative rounded-lg overflow-hidden border border-secondary/50 h-24 text-left"><img src="' + h.proofAfterPhoto + '" alt="Foto Sesudah" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">Sesudah ✓</span><span class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 text-white flex items-center justify-center"><span class="material-symbols-outlined text-[13px]">zoom_in</span></span></button>'
                  : "") +
                "  </div>" +
                "</div>"
              : "";

          return (
            '<div class="rounded-xl bg-surface-container-lowest p-space-md shadow-sm flex flex-col gap-space-xs transition-all hover:shadow-md">' +
            '  <div class="flex items-center justify-between">' +
            '    <div class="flex items-center gap-1.5"><span class="text-label-sm font-label-sm text-outline font-bold">' + h.id + '</span><span class="text-outline">•</span><span class="text-body-sm font-body-sm text-outline">' + h.dateLabel + "</span></div>" +
            '    <span class="px-2.5 py-0.5 rounded-full bg-secondary-container/60 text-on-secondary-container text-label-sm font-label-sm font-bold flex items-center gap-1"><span class="material-symbols-outlined icon-filled text-[13px]">check_circle</span>Selesai</span>' +
            "  </div>" +
            '  <div class="flex items-start gap-2.5 pt-1">' +
            '    <div class="w-9 h-9 rounded-lg bg-surface-container text-primary flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[20px]">' + h.icon + "</span></div>" +
            '    <div class="flex flex-col min-w-0 flex-1">' +
            '      <h4 class="text-label-lg font-label-lg text-on-surface leading-tight">' + h.service + "</h4>" +
            '      <div class="flex items-center gap-1.5 mt-0.5 text-body-sm font-body-sm text-on-surface-variant flex-wrap">' +
            "        <span>Tukang: <strong>" + h.tukangName + "</strong></span>" +
            (h.tukangRating ? '<span class="flex items-center text-tertiary-container font-bold text-label-sm"><span class="material-symbols-outlined icon-filled text-[13px]">star</span> ' + h.tukangRating + "</span>" : "") +
            (h.locationNote ? '<span class="text-outline">• ' + h.locationNote + "</span>" : "") +
            "      </div>" +
            "    </div>" +
            "  </div>" +
            proofPhotosBlock +
            reviewBlock +
            '  <div class="flex items-center justify-between pt-1 mt-1 gap-2">' +
            '    <div class="flex flex-col"><span class="text-label-sm font-label-sm text-outline">' + h.paymentLabel + '</span><span class="text-headline-sm font-headline-sm text-on-surface font-bold">' + Store.formatRupiah(h.price) + "</span></div>" +
            rightActions +
            "  </div>" +
            "</div>"
          );
        })
        .join("");

      histListEl.querySelectorAll(".hist-reorder-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const svcKey = btn.dataset.reorder || "rakit";
          window.location.href = "./pesan.html?service=" + encodeURIComponent(svcKey);
        });
      });
      histListEl.querySelectorAll(".hist-rate-btn").forEach((btn) => {
        btn.addEventListener("click", () => openRatingModal(btn.dataset.rateId));
      });
      histListEl.querySelectorAll(".hist-proof-zoom-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.__custPreviewPhoto(btn.dataset.proofSrc, btn.dataset.proofTitle);
        });
      });
    }

    switchOrderSubTab(pesananSubTab);
  }

  function findHistoryEntryById(historyId) {
    let item = custHistory.find((h) => h.id === historyId);
    if (item) return item;
    const { state, orders } = getCustomerOrders();
    const storeOrder = orders.find((o) => o.id === historyId);
    if (!storeOrder) return null;
    const t = state.tukangs.find((x) => x.id === storeOrder.assignedTukangId);
    return {
      id: storeOrder.id,
      dateLabel: storeOrder.dateLabel || "Hari Ini",
      status: storeOrder.status,
      inThisMonth: true,
      serviceId: "rakit",
      service: storeOrder.service,
      icon: storeOrder.serviceIcon || "handyman",
      tukangName: t ? t.name : "Tukang Tukang-In",
      tukangRating: t ? String(t.rating) : "5.0",
      locationNote: storeOrder.shortLocation || "",
      paymentLabel: "Total (" + (storeOrder.paymentShort || "QRIS") + ")",
      price: storeOrder.price,
      proofBeforePhoto: storeOrder.proofBeforePhoto || "",
      proofAfterPhoto: storeOrder.proofAfterPhoto || "",
      userRating: null,
      userReview: ""
    };
  }

  function openRatingModal(historyId) {
    const item = findHistoryEntryById(historyId);
    if (!item) return;
    ratingTargetId = historyId;
    selectedRatingStars = 5;
    document.getElementById("ratingModalTitle").textContent = "Nilai " + item.tukangName + " (" + item.id + ")";
    document.getElementById("ratingCommentInput").value = "";
    updateRatingStarsUI();
    document.getElementById("ratingModal").classList.remove("hidden");
  }

  function updateRatingStarsUI() {
    document.querySelectorAll(".rating-star-btn").forEach((btn) => {
      const val = Number(btn.dataset.star);
      const icon = btn.querySelector("span");
      if (val <= selectedRatingStars) {
        btn.classList.add("text-tertiary-container");
        btn.classList.remove("text-outline-variant");
        if (icon) icon.classList.add("icon-filled");
      } else {
        btn.classList.remove("text-tertiary-container");
        btn.classList.add("text-outline-variant");
        if (icon) icon.classList.remove("icon-filled");
      }
    });
  }

  // ==================== BOOKING MODAL (3-STEP FLOW) ====================
  const SERVICE_MODE_META = {
    pasang: { label: "Pasang / Rakit", feeDelta: 0 },
    bongkar: { label: "Bongkar Saja", feeDelta: -5000 },
    bongkar_pindah: { label: "Bongkar + Pindahan", feeDelta: 25000 }
  };

  const DROPOFF_MODE_META = {
    temu_langsung: { label: "Temu Langsung di Kamar", shortLabel: "Temu Langsung", fee: 0 },
    titip_aman: { label: "Titip Aman (Depan/Pos Kos)", shortLabel: "Titip Aman", fee: 5000 },
    jemput_simpan: { label: "Jemput & Simpan Sementara", shortLabel: "Jemput & Simpan", fee: 15000 }
  };

  let bookingCurrentStep = 1;
  let bookingGuidePhotoDataUrl = "";
  let bookingGuidePhotoName = "";

  function getTodayDateISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function formatReadableDate(iso) {
    if (!iso) return "Hari Ini";
    if (iso === getTodayDateISO()) return "Hari Ini";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return Number(parts[2]) + " " + (months[Number(parts[1]) - 1] || parts[1]);
  }

  function clearGuidePhoto() {
    bookingGuidePhotoDataUrl = "";
    bookingGuidePhotoName = "";
    const inp = document.getElementById("bookingGuidePhotoInput");
    if (inp) inp.value = "";
    document.getElementById("bookingGuidePhotoPreviewWrap").classList.add("hidden");
    document.getElementById("bookingGuidePhotoLabel").textContent = "Unggah Foto Kardus / Panduan";
  }

  function compressImageToDataUrl(file, callback) {
    const reader = new FileReader();
    reader.onload = function (evt) {
      const img = new Image();
      img.onload = function () {
        const maxSide = 480;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w > h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = function () {
        callback(evt.target.result);
      };
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  }

  function goToBookingStep(step) {
    if (step > 1) {
      const svcVal = document.getElementById("bookingServiceInput").value.trim();
      if (!svcVal) {
        showToast("Isi dulu detail barang / pekerjaan pada Langkah 1.", "error");
        step = 1;
      }
    }
    if (step > 2) {
      const addrVal = document.getElementById("bookingAddressInput").value.trim();
      const roomVal = document.getElementById("bookingRoomPosInput").value.trim();
      if (!addrVal || !roomVal) {
        showToast("Lengkapi alamat kos dan lokasi kamar/posisi barang dulu.", "error");
        step = 2;
      }
    }

    bookingCurrentStep = step;
    [1, 2, 3].forEach((n) => {
      const panel = document.getElementById("bookingStep" + n);
      if (panel) panel.classList.toggle("hidden", n !== step);
    });

    document.querySelectorAll(".booking-step-tab").forEach((tab) => {
      const n = Number(tab.dataset.step);
      const badge = tab.querySelector("span:first-child");
      if (n === step) {
        tab.className = "booking-step-tab py-2 px-1.5 rounded-lg bg-primary text-on-primary font-label-sm text-[11px] flex items-center justify-center gap-1 transition-all shadow-sm";
        if (badge) badge.className = "w-4 h-4 rounded-full bg-white/25 text-[10px] font-extrabold flex items-center justify-center";
      } else if (n < step) {
        tab.className = "booking-step-tab py-2 px-1.5 rounded-lg bg-secondary-container/60 text-on-secondary-container font-label-sm text-[11px] flex items-center justify-center gap-1 transition-all";
        if (badge) badge.className = "w-4 h-4 rounded-full bg-secondary text-on-secondary text-[10px] font-extrabold flex items-center justify-center";
      } else {
        tab.className = "booking-step-tab py-2 px-1.5 rounded-lg text-on-surface-variant font-label-sm text-[11px] flex items-center justify-center gap-1 transition-all";
        if (badge) badge.className = "w-4 h-4 rounded-full bg-outline-variant/40 text-[10px] font-extrabold flex items-center justify-center";
      }
    });

    if (step === 3) recalcBookingPrice();
  }

  function openBookingModal(serviceId) {
    const svc = SERVICES[serviceId] || SERVICES.rakit;
    currentServiceTemplate = svc;
    document.getElementById("bookingModalTitle").textContent = svc.title;
    document.getElementById("bookingServiceInput").value = svc.defaultDetail;
    document.getElementById("bookingAddressInput").value = savedLocation;
    document.getElementById("bookingRoomPosInput").value = profileState.roomNumber
      ? profileState.roomNumber + " — paket di depan pintu kamar"
      : "Lantai 2, Kamar 204 — paket di dalam/depan kamar";
    document.getElementById("bookingNoteInput").value = "";
    document.getElementById("bookingDateInput").value = getTodayDateISO();
    document.getElementById("bookingTimeSlotSelect").value = "Segera (Express ~15 mnt)";
    document.getElementById("bookingVoucherInput").value = activeVoucherCopied ? "MAHASISWABARU" : "";

    const defaultMode = serviceId === "angkut" ? "bongkar_pindah" : "pasang";
    const modeRadio = document.querySelector('input[name="bookingServiceMode"][value="' + defaultMode + '"]');
    if (modeRadio) modeRadio.checked = true;
    const dropoffRadio = document.querySelector('input[name="bookingDropoffMode"][value="temu_langsung"]');
    if (dropoffRadio) dropoffRadio.checked = true;
    document.getElementById("bookingInsuranceCheck").checked = true;

    clearGuidePhoto();
    recalcBookingPrice();
    goToBookingStep(1);
    document.getElementById("bookingModal").classList.remove("hidden");
  }

  function getBookingPricing() {
    const svc = currentServiceTemplate || SERVICES.rakit;
    const modeEl = document.querySelector('input[name="bookingServiceMode"]:checked');
    const modeKey = modeEl ? modeEl.value : "pasang";
    const modeMeta = SERVICE_MODE_META[modeKey] || SERVICE_MODE_META.pasang;

    const dropEl = document.querySelector('input[name="bookingDropoffMode"]:checked');
    const dropKey = dropEl ? dropEl.value : "temu_langsung";
    const dropMeta = DROPOFF_MODE_META[dropKey] || DROPOFF_MODE_META.temu_langsung;

    const insuranceEnabled = !!document.getElementById("bookingInsuranceCheck").checked;
    const insuranceFee = insuranceEnabled ? 5000 : 0;

    const code = document.getElementById("bookingVoucherInput").value.trim().toUpperCase();
    const discountAmount = code === "MAHASISWABARU" ? 12000 : code === "KOSHEMAT10" ? 10000 : 0;

    const serviceSubtotal = Math.max(15000, svc.basePrice + modeMeta.feeDelta);
    const grossTotal = serviceSubtotal + dropMeta.fee + insuranceFee;
    const finalPrice = Math.max(15000, grossTotal - discountAmount);

    return {
      modeKey,
      modeMeta,
      dropKey,
      dropMeta,
      insuranceEnabled,
      insuranceFee,
      code,
      discountAmount,
      basePrice: svc.basePrice,
      movingFee: modeMeta.feeDelta > 0 ? modeMeta.feeDelta : 0,
      serviceSubtotal,
      grossTotal,
      finalPrice
    };
  }

  function recalcBookingPrice() {
    if (!currentServiceTemplate) return;
    const p = getBookingPricing();
    const rows = [
      '<div class="flex justify-between"><span>Layanan (' + p.modeMeta.label + ')</span><span class="font-semibold text-on-surface">' + Store.formatRupiah(p.serviceSubtotal) + "</span></div>"
    ];
    if (p.dropMeta.fee > 0) {
      rows.push('<div class="flex justify-between"><span>' + p.dropMeta.shortLabel + '</span><span class="font-semibold text-on-surface">+' + Store.formatRupiah(p.dropMeta.fee) + "</span></div>");
    }
    if (p.insuranceFee > 0) {
      rows.push('<div class="flex justify-between"><span>Proteksi Asuransi Barang</span><span class="font-semibold text-secondary">+' + Store.formatRupiah(p.insuranceFee) + "</span></div>");
    }
    if (p.discountAmount > 0) {
      rows.push('<div class="flex justify-between text-secondary font-bold"><span>Promo ' + p.code + '</span><span>-' + Store.formatRupiah(p.discountAmount) + "</span></div>");
    }

    const breakdownEl = document.getElementById("bookingPriceBreakdown");
    if (breakdownEl) breakdownEl.innerHTML = rows.join("");

    const discEl = document.getElementById("bookingDiscountInfo");
    if (p.discountAmount > 0) {
      discEl.textContent = "Promo " + p.code + " (-" + Store.formatRupiah(p.discountAmount) + ")";
      discEl.classList.remove("hidden");
    } else {
      discEl.classList.add("hidden");
    }
    document.getElementById("bookingPricePreview").textContent = Store.formatRupiah(p.finalPrice);
  }

  function openInfoModal(title, htmlBody) {
    document.getElementById("custInfoTitle").textContent = title;
    document.getElementById("custInfoBody").innerHTML = htmlBody;
    document.getElementById("custInfoModal").classList.remove("hidden");
  }

  // ==================== TAB NAVIGATION ====================
  function switchTab(tabName) {
    document.querySelectorAll(".cust-tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.tab !== tabName);
    });

    document.querySelectorAll(".cust-nav-item").forEach((item) => {
      const isAct = item.dataset.path === tabName;
      const icon = item.querySelector(".material-symbols-outlined");
      if (isAct) {
        item.classList.remove("text-on-surface-variant");
        item.classList.add("text-primary", "font-bold");
        if (icon) icon.classList.add("icon-filled");
      } else {
        item.classList.remove("text-primary", "font-bold");
        item.classList.add("text-on-surface-variant");
        if (icon) icon.classList.remove("icon-filled");
      }
    });

    if (tabName === "beranda") renderActiveOrderCard();
    if (tabName === "pesanan") renderCustomerOrders();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== EVENT BINDINGS ====================
  document.querySelectorAll(".cust-nav-item").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      switchTab(link.dataset.path);
    });
  });

  document.getElementById("headerProfileAvatarBtn").addEventListener("click", () => switchTab("profil"));
  document.getElementById("custBackHomeBtn").addEventListener("click", () => switchTab("beranda"));

  // Copy voucher
  const copyVoucherBtn = document.getElementById("copyVoucherBtn");
  copyVoucherBtn.addEventListener("click", () => {
    const code = "MAHASISWABARU";
    activeVoucherCopied = true;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    copyVoucherBtn.textContent = "Disalin ✓";
    copyVoucherBtn.classList.replace("bg-secondary-fixed", "bg-surface-container-lowest");
    showToast("Kode MAHASISWABARU disalin & siap dipakai saat pesan!", "success");
    setTimeout(() => {
      copyVoucherBtn.textContent = "Salin Kode";
      copyVoucherBtn.classList.replace("bg-surface-container-lowest", "bg-secondary-fixed");
    }, 2200);
  });

  // Quick Benefit Icon Pills (Default: 4 white icon-only boxes; Click: active blue + label + spring pop-up)
  const BENEFIT_TAG_INFO = {
    mahasiswa: {
      icon: "savings",
      badge: "Hemat Kantong Kos",
      title: "Harga Mahasiswa",
      desc: "Tarif transparan khusus mahasiswa & penghuni kos Malang Raya tanpa biaya tersembunyi.",
      points: [
        "Jasa pasang, bor & rakit mulai Rp25.000 – Rp35.000",
        "Kode promo MAHASISWABARU hemat hingga 40% (-Rp12rb)",
        "Tersedia fitur Patungan Mahasiswa untuk bagi biaya sekos"
      ],
      ctaLabel: "Lihat Layanan",
      ctaHref: "./layanan.html"
    },
    cepat: {
      icon: "schedule",
      badge: "Respon Cepat Malang",
      title: "Bisa Datang <30 Menit",
      desc: "Mitra tukang standby tersebar di koridor kampus Lowokwaru, UB, UM, ITN, dan Dinoyo.",
      points: [
        "Opsi jadwal Express (~15–30 menit) atau pilih slot jam sendiri",
        "Lacak pergerakan tukang secara real-time di OpenStreetMap",
        "Admin Dispatcher & Bursa Order aktif mempercepat penugasan"
      ],
      ctaLabel: "Pesan Cepat",
      ctaHref: "./pesan.html?service=rakit"
    },
    bor: {
      icon: "handyman",
      badge: "Peralatan Mandiri",
      title: "Bawa Bor Sendiri",
      desc: "Anda tidak perlu repot pinjam atau beli alat — tukang Tukang-In datang dengan perlengkapan lengkap.",
      points: [
        "Obeng cordless elektrik, bor beton/impact, waterpass & fischer",
        "Palu karet, kunci L, kunci pipa, hingga tangga lipat",
        "Upload foto kardus/panduan agar tukang bawa alat paling sesuai"
      ],
      ctaLabel: "Pesan Bor / Rakit",
      ctaHref: "./pesan.html?service=bor"
    },
    garansi: {
      icon: "verified",
      badge: "Jaminan Keamanan",
      title: "Garansi Rapi & Aman",
      desc: "Setiap pengerjaan dilindungi bukti foto sebelum-sesudah, opsi drop-off aman, dan garansi revisi.",
      points: [
        "Garansi perbaikan ulang gratis 48 jam jika hasil kurang rapi",
        "Opsi Titip Aman / Jemput-Simpan + Asuransi Barang s.d Rp1,5 Jt",
        "Seluruh tukang terverifikasi KTP & SKCK resmi"
      ],
      ctaLabel: "Pesan Sekarang",
      ctaHref: "./layanan.html"
    }
  };

  let activeBenefitTag = null;
  const benefitModal = document.getElementById("tagBenefitPopupModal");
  const benefitCard = document.getElementById("benefitPopupCard");

  const CHIP_INACTIVE_CLS =
    "cust-filter-chip h-11 min-w-[46px] flex-1 rounded-xl bg-surface-container-lowest text-on-surface-variant border border-outline-variant/60 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:scale-[1.03] hover:border-primary/50 hover:text-primary active:scale-95 flex items-center justify-center gap-1.5 px-3 transition-all duration-200";
  const CHIP_ACTIVE_CLS =
    "cust-filter-chip h-11 flex-auto rounded-xl bg-primary text-on-primary border border-primary shadow-md hover:bg-primary-container hover:shadow-lg hover:-translate-y-0.5 active:scale-95 flex items-center justify-center gap-1.5 px-3.5 transition-all duration-200";
  const CHIP_COMPACT_CLS =
    "cust-filter-chip h-11 w-11 shrink-0 rounded-xl bg-surface-container-lowest text-on-surface-variant border border-outline-variant/60 shadow-sm hover:shadow-md hover:-translate-y-0.5 hover:scale-105 hover:border-primary/50 hover:text-primary active:scale-95 flex items-center justify-center transition-all duration-200";

  function updateBenefitChipsUI() {
    document.querySelectorAll(".cust-filter-chip").forEach((c) => {
      const labelEl = c.querySelector(".chip-label");
      const isAct = activeBenefitTag && c.dataset.tag === activeBenefitTag;
      if (!activeBenefitTag) {
        c.className = CHIP_INACTIVE_CLS;
        if (labelEl) labelEl.classList.add("hidden");
      } else if (isAct) {
        c.className = CHIP_ACTIVE_CLS;
        if (labelEl) labelEl.classList.remove("hidden");
      } else {
        c.className = CHIP_COMPACT_CLS;
        if (labelEl) labelEl.classList.add("hidden");
      }
    });
  }

  function openBenefitPopup(tagKey) {
    const info = BENEFIT_TAG_INFO[tagKey];
    if (!info || !benefitModal) return;
    document.getElementById("benefitPopupIcon").textContent = info.icon;
    document.getElementById("benefitPopupBadge").textContent = info.badge;
    document.getElementById("benefitPopupTitle").textContent = info.title;
    document.getElementById("benefitPopupDesc").textContent = info.desc;
    document.getElementById("benefitPopupPoints").innerHTML = info.points
      .map(
        (pt) =>
          '<div class="flex items-start gap-2 text-body-sm text-on-surface">' +
          '<span class="material-symbols-outlined text-secondary text-[16px] shrink-0 mt-0.5">check_circle</span>' +
          '<span class="leading-snug">' + pt + "</span></div>"
      )
      .join("");
    const cta = document.getElementById("benefitPopupCta");
    cta.href = info.ctaHref;
    cta.querySelector("span:first-child").textContent = info.ctaLabel;

    benefitCard.classList.remove("cust-popup-card-anim");
    void benefitCard.offsetWidth;
    benefitCard.classList.add("cust-popup-card-anim");
    benefitModal.classList.remove("hidden");
  }

  function closeBenefitPopup() {
    if (benefitModal) benefitModal.classList.add("hidden");
  }

  document.getElementById("closeBenefitPopupBtn").addEventListener("click", closeBenefitPopup);
  document.getElementById("dismissBenefitPopupBtn").addEventListener("click", closeBenefitPopup);
  if (benefitModal) {
    benefitModal.addEventListener("click", (e) => {
      if (e.target === benefitModal) closeBenefitPopup();
    });
  }

  document.querySelectorAll(".cust-filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const tag = chip.dataset.tag;
      if (activeBenefitTag === tag) {
        activeBenefitTag = null;
        updateBenefitChipsUI();
        closeBenefitPopup();
      } else {
        activeBenefitTag = tag;
        updateBenefitChipsUI();
        openBenefitPopup(tag);
      }
    });
  });

  updateBenefitChipsUI();

  // SOS Quick button -> Dedicated Order Page (Urgent)
  document.getElementById("sosQuickBtn").addEventListener("click", () => {
    window.location.href = "./pesan.html?service=custom&urgent=1";
  });

  // 4 Service Cards -> Dedicated Order Page (customer/pesan.html)
  document.querySelectorAll(".service-card").forEach((card) => {
    card.addEventListener("click", () => {
      const svcId = card.dataset.serviceId || "rakit";
      window.location.href = "./pesan.html?service=" + encodeURIComponent(svcId);
    });
  });

  // Blue "Lihat Semua" button -> Dedicated All Services Catalog Page (customer/layanan.html)
  document.getElementById("viewAllServicesBtn").addEventListener("click", () => {
    window.location.href = "./layanan.html";
  });

  // Booking modal listeners (3-step, upload foto, mode, drop-off, asuransi)
  document.querySelectorAll(".booking-step-tab").forEach((tab) => {
    tab.addEventListener("click", () => goToBookingStep(Number(tab.dataset.step)));
  });
  document.getElementById("bookingNextStep1Btn").addEventListener("click", () => goToBookingStep(2));
  document.getElementById("bookingBackStep2Btn").addEventListener("click", () => goToBookingStep(1));
  document.getElementById("bookingNextStep2Btn").addEventListener("click", () => goToBookingStep(3));
  document.getElementById("bookingBackStep3Btn").addEventListener("click", () => goToBookingStep(2));

  document.getElementById("bookingGuidePhotoInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    bookingGuidePhotoName = file.name;
    document.getElementById("bookingGuidePhotoLabel").textContent = "Foto dipilih: " + file.name;
    compressImageToDataUrl(file, (dataUrl) => {
      bookingGuidePhotoDataUrl = dataUrl;
      document.getElementById("bookingGuidePhotoImg").src = dataUrl;
      document.getElementById("bookingGuidePhotoName").textContent = file.name;
      document.getElementById("bookingGuidePhotoPreviewWrap").classList.remove("hidden");
      showToast("Foto kardus/panduan berhasil dilampirkan!", "success");
    });
  });
  document.getElementById("removeGuidePhotoBtn").addEventListener("click", () => {
    clearGuidePhoto();
    showToast("Foto panduan dihapus.", "info");
  });

  document.querySelectorAll('input[name="bookingServiceMode"], input[name="bookingDropoffMode"]').forEach((el) => {
    el.addEventListener("change", recalcBookingPrice);
  });
  document.getElementById("bookingInsuranceCheck").addEventListener("change", recalcBookingPrice);
  document.getElementById("bookingVoucherInput").addEventListener("input", recalcBookingPrice);
  document.getElementById("closeBookingModal").addEventListener("click", () => document.getElementById("bookingModal").classList.add("hidden"));
  document.getElementById("bookingModal").addEventListener("click", (e) => {
    if (e.target.id === "bookingModal") e.target.classList.add("hidden");
  });

  document.getElementById("bookingForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const svc = currentServiceTemplate || SERVICES.rakit;
    const serviceDesc = document.getElementById("bookingServiceInput").value.trim();
    const address = document.getElementById("bookingAddressInput").value.trim();
    const roomPosition = document.getElementById("bookingRoomPosInput").value.trim();
    const note = document.getElementById("bookingNoteInput").value.trim();
    const scheduledDate = document.getElementById("bookingDateInput").value || getTodayDateISO();
    const scheduledSlot = document.getElementById("bookingTimeSlotSelect").value;
    const scheduleLabel = formatReadableDate(scheduledDate) + " • " + scheduledSlot.split(" (")[0];
    const payment = document.getElementById("bookingPaymentSelect").value;
    const p = getBookingPricing();

    const state = Store.loadState();
    const newId = "#TI-" + (7825 + state.orders.length);
    const fullNote = [
      roomPosition ? "Posisi: " + roomPosition : "",
      "Mode: " + p.modeMeta.label,
      "Penyerahan: " + p.dropMeta.label,
      p.insuranceEnabled ? "Asuransi Barang Aktif" : "",
      note
    ]
      .filter(Boolean)
      .join(" | ");

    const newOrder = {
      id: newId,
      customerName: session.name,
      room: roomPosition || "Unit Kos",
      roomPosition: roomPosition || "Unit Kos",
      timeAgo: "Baru saja",
      dateLabel: scheduleLabel,
      scheduledDate,
      scheduledSlot,
      scheduleLabel,
      period: "today",
      urgent: scheduledSlot.indexOf("Segera") !== -1,
      status: "waiting",
      createdByCustomer: true,
      categoryTag: p.modeKey === "bongkar_pindah" ? "Bongkar+Pindah" : svc.categoryTag,
      categoryTagClass: svc.categoryTagClass,
      serviceMode: p.modeKey,
      serviceModeLabel: p.modeMeta.label,
      dropoffMode: p.dropKey,
      dropoffLabel: p.dropMeta.shortLabel,
      dropoffFullLabel: p.dropMeta.label,
      dropoffFee: p.dropMeta.fee,
      movingFee: p.movingFee,
      insuranceEnabled: p.insuranceEnabled,
      insuranceFee: p.insuranceFee,
      guidePhotoDataUrl: bookingGuidePhotoDataUrl || "",
      guidePhotoName: bookingGuidePhotoName || "",
      address: address || savedLocation,
      shortLocation: (address || savedLocation).split(",")[0],
      service: serviceDesc,
      serviceDetail: p.modeMeta.label + (roomPosition ? " • " + roomPosition : ""),
      serviceIcon: svc.icon,
      note: fullNote,
      payment,
      paymentShort: payment.split(" (")[0],
      paymentSubNote: p.discountAmount > 0 ? "Kupon " + p.code + " (-" + Store.formatRupiah(p.discountAmount) + ")" : (p.insuranceEnabled ? "Termasuk Asuransi Barang" : "Order Customer App"),
      paymentPaid: payment.indexOf("Lunas") !== -1,
      price: p.finalPrice,
      assignedTukangId: null,
      lat: -7.9542 + (Math.random() - 0.5) * 0.004,
      lng: 112.6080 + (Math.random() - 0.5) * 0.004,
      mapPos: { x: 60, y: 34 }
    };

    state.orders.unshift(newOrder);
    state.notifications.unshift({
      id: "NTF-" + Date.now(),
      title: "Order Customer Baru (" + newId + ")",
      body:
        session.name +
        " • " +
        p.modeMeta.label +
        " (" +
        scheduleLabel +
        ") • " +
        p.dropMeta.shortLabel +
        (bookingGuidePhotoDataUrl ? " + Foto Panduan" : "") +
        ".",
      time: "Baru saja",
      type: "urgent",
      read: false
    });
    Store.saveState(state);

    document.getElementById("bookingModal").classList.add("hidden");
    showToast("Pesanan " + newId + " (" + p.modeMeta.label + ") terkirim ke Admin Dispatcher!", "success");
    renderActiveOrderCard();
    renderCustomerOrders();
  });

  // Location Picker Modal
  function openLocationModal() {
    document.getElementById("locationCustomInput").value = savedLocation;
    document.getElementById("locationModal").classList.remove("hidden");
  }
  document.getElementById("headerLocationBtn").addEventListener("click", openLocationModal);
  document.getElementById("locationDrawerBtn").addEventListener("click", openLocationModal);
  document.getElementById("editLocationFromProfileBtn").addEventListener("click", openLocationModal);
  document.getElementById("closeLocationModal").addEventListener("click", () => document.getElementById("locationModal").classList.add("hidden"));
  document.getElementById("locationModal").addEventListener("click", (e) => {
    if (e.target.id === "locationModal") e.target.classList.add("hidden");
  });
  document.querySelectorAll(".location-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      savedLocation = btn.dataset.preset;
      updateLocationUI();
      renderActiveOrderCard();
      document.getElementById("locationModal").classList.add("hidden");
      showToast("Lokasi panggilan diperbarui!", "success");
    });
  });
  document.getElementById("locationForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = document.getElementById("locationCustomInput").value.trim();
    if (!val) return;
    savedLocation = val;
    updateLocationUI();
    renderActiveOrderCard();
    document.getElementById("locationModal").classList.add("hidden");
    showToast("Lokasi panggilan diperbarui!", "success");
  });

  // Patungan Mahasiswa Splitter Modal
  function updateSplitResult() {
    const total = Math.max(0, Number(document.getElementById("splitTotalInput").value) || 0);
    const people = Math.max(2, Number(document.getElementById("splitPeopleInput").value) || 2);
    const perPerson = Math.ceil(total / people);
    document.getElementById("splitResultVal").textContent = Store.formatRupiah(perPerson);
  }
  document.getElementById("openSplitterBtn").addEventListener("click", () => {
    updateSplitResult();
    document.getElementById("splitterModal").classList.remove("hidden");
  });
  document.getElementById("splitTotalInput").addEventListener("input", updateSplitResult);
  document.getElementById("splitPeopleInput").addEventListener("input", updateSplitResult);
  document.getElementById("closeSplitterModal").addEventListener("click", () => document.getElementById("splitterModal").classList.add("hidden"));
  document.getElementById("splitterModal").addEventListener("click", (e) => {
    if (e.target.id === "splitterModal") e.target.classList.add("hidden");
  });
  document.getElementById("copySplitBtn").addEventListener("click", () => {
    const total = Number(document.getElementById("splitTotalInput").value) || 0;
    const people = Number(document.getElementById("splitPeopleInput").value) || 2;
    const perPerson = Math.ceil(total / people);
    const text = "Patungan Jasa Tukang-In: Total " + Store.formatRupiah(total) + " ÷ " + people + " orang = " + Store.formatRupiah(perPerson) + "/orang.";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    document.getElementById("splitterModal").classList.add("hidden");
    showToast("Ringkasan patungan (" + Store.formatRupiah(perPerson) + "/org) disalin!", "success");
  });

  // ==================== REAL-TIME TUKANG ASSIGNMENT NOTIFICATION & LIVE GPS SYNC ====================
  let currentPopupOrderId = null;

  function getMyCustomerNotifications(state) {
    const list = Array.isArray(state.customerNotifications) ? state.customerNotifications : [];
    return list.filter((n) => !n.customerName || n.customerName === session.name);
  }

  function updateCustNotifDot() {
    const state = Store.loadState();
    const unread = getMyCustomerNotifications(state).some((n) => !n.read);
    const dot = document.getElementById("custNotifDot");
    if (dot) dot.classList.toggle("hidden", !unread);
  }

  function openAssignedNotifPopup(notif, orderObj, tukangObj) {
    if (!notif) return;
    currentPopupOrderId = notif.orderId;
    const phone = notif.tukangPhone || (tukangObj && tukangObj.phone) || "082144556677";
    const name = notif.tukangName || (tukangObj && tukangObj.name) || "Mitra Tukang-In";
    const vehicle = notif.tukangVehicle || (tukangObj && tukangObj.vehicle) || "Motor Operasional";
    const liveDist = orderObj && typeof orderObj.tukangDistKm === "number" ? orderObj.tukangDistKm : 0.8;
    const liveEta = orderObj && typeof orderObj.tukangEtaMin === "number" ? orderObj.tukangEtaMin : 6;

    document.getElementById("assignedNotifOrderBadge").textContent = "Pesanan " + notif.orderId;
    document.getElementById("assignedNotifInitials").textContent = Auth.getInitials(name);
    document.getElementById("assignedNotifTukangName").textContent = name;
    document.getElementById("assignedNotifPhone").innerHTML =
      '<span class="material-symbols-outlined text-[14px]">call</span><span>' + phone + "</span>";
    document.getElementById("assignedNotifVehicle").textContent = vehicle;
    document.getElementById("assignedNotifCallLink").href = "tel:" + phone;
    document.getElementById("assignedNotifServiceLine").innerHTML =
      'Layanan: <strong class="text-on-surface">' + (notif.service || (orderObj && orderObj.service) || "Jasa Tukang-In") + "</strong>";
    document.getElementById("assignedNotifEtaChip").textContent =
      orderObj && orderObj.tukangArrived ? "Sudah Tiba ✓" : liveDist + " km • ~" + liveEta + " mnt";

    const modal = document.getElementById("custAssignedNotifModal");
    const card = document.getElementById("custAssignedNotifCard");
    if (card) {
      card.classList.remove("cust-popup-card-anim");
      void card.offsetWidth;
      card.classList.add("cust-popup-card-anim");
    }
    modal.classList.remove("hidden");

    if (window.TukangInMap) {
      const destCoords = window.TukangInMap.resolveCoords(orderObj, [-7.9542, 112.6080]);
      const tukangCoords = resolveLiveTukangCoords(orderObj, tukangObj);
      window.TukangInMap.renderMap("custNotifOsmMap", {
        center: destCoords,
        zoom: 15,
        interactive: true,
        zoomControl: true,
        zoomPosition: "bottomright",
        scrollWheelZoom: true,
        forceRefit: true,
        route: [tukangCoords, destCoords],
        markers: [
          {
            coords: destCoords,
            size: [60, 40],
            anchor: [30, 32],
            html: '<div class="flex flex-col items-center"><span class="px-1.5 py-0.5 rounded bg-error text-on-error text-[9px] font-bold shadow">Kosmu</span><div class="w-6 h-6 rounded-full bg-error text-on-error flex items-center justify-center shadow"><span class="material-symbols-outlined text-[14px]">home_pin</span></div></div>'
          },
          {
            coords: tukangCoords,
            size: [84, 42],
            anchor: [42, 20],
            html: '<div class="flex flex-col items-center"><div class="w-7 h-7 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow border-2 border-white animate-bounce"><span class="material-symbols-outlined text-[16px]">two_wheeler</span></div><span class="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container text-[9px] font-bold shadow whitespace-nowrap">' + name.split(" ").slice(0, 2).join(" ") + "</span></div>"
          }
        ],
        fitPadding: [30, 30]
      });
    }
  }

  function closeAssignedNotifPopup() {
    document.getElementById("custAssignedNotifModal").classList.add("hidden");
  }

  document.getElementById("closeAssignedNotifBtn").addEventListener("click", closeAssignedNotifPopup);
  document.getElementById("dismissAssignedNotifBtn").addEventListener("click", closeAssignedNotifPopup);
  document.getElementById("custAssignedNotifModal").addEventListener("click", (e) => {
    if (e.target.id === "custAssignedNotifModal") closeAssignedNotifPopup();
  });
  document.getElementById("assignedNotifWaBtn").addEventListener("click", () => {
    const nm = document.getElementById("assignedNotifTukangName").textContent;
    showToast("Membuka WhatsApp " + nm + "...", "info");
  });
  document.getElementById("openTrackFromNotifBtn").addEventListener("click", () => {
    closeAssignedNotifPopup();
    window.__custOpenTrackingByOrderId(currentPopupOrderId);
  });

  window.__custOpenTrackingByOrderId = function (oid) {
    const state = Store.loadState();
    const order = state.orders.find((o) => o.id === oid) || state.orders.find((o) => o.status === "on_duty");
    if (!order) {
      showToast("Pesanan tidak ditemukan atau sudah selesai.", "info");
      return;
    }
    const tukang = state.tukangs.find((t) => t.id === order.assignedTukangId) || state.tukangs[0];
    const isW = order.status === "waiting" && !order.assignedTukangId;
    document.getElementById("custInfoModal").classList.add("hidden");
    openTrackingModal(order.id, order.service, isW ? "Menunggu Penugasan" : tukang.name, tukang, isW, order);
  };

  window.__custPreviewPhoto = function (src, title) {
    if (!src) return;
    document.getElementById("custPhotoPreviewImg").src = src;
    document.getElementById("custPhotoPreviewTitle").textContent = title || "Dokumentasi Hasil Kerja";
    document.getElementById("custPhotoPreviewModal").classList.remove("hidden");
  };

  window.__custJumpToHistory = function () {
    document.getElementById("custInfoModal").classList.add("hidden");
    document.getElementById("custCompletedNotifModal").classList.add("hidden");
    pesananSubTab = "history";
    pesananHistoryFilter = "completed";
    switchTab("pesanan");
    switchOrderSubTab("history");
    renderCustomerOrders();
  };

  function openCompletedNotifPopup(notif, orderObj) {
    if (!notif) return;
    const beforePhoto = notif.proofBeforePhoto || (orderObj && orderObj.proofBeforePhoto) || "";
    const afterPhoto = notif.proofAfterPhoto || (orderObj && orderObj.proofAfterPhoto) || "";
    const price = notif.price || (orderObj && orderObj.price) || 0;
    const tukangName = notif.tukangName || "Mitra Tukang-In";
    const payLbl = notif.paymentLabel || "Lunas";

    document.getElementById("completedNotifOrderBadge").textContent = "Pesanan " + notif.orderId;
    document.getElementById("completedNotifService").textContent = notif.service || (orderObj && orderObj.service) || "Layanan Tukang-In";
    document.getElementById("completedNotifPrice").textContent = Store.formatRupiah(price);
    document.getElementById("completedNotifMeta").textContent = "Dikerjakan oleh " + tukangName + " • " + payLbl;

    const grid = document.getElementById("completedNotifPhotosGrid");
    const cards = [];
    if (beforePhoto) {
      cards.push(
        '<button type="button" data-zoom-src="' + beforePhoto + '" data-zoom-title="Foto Sebelum Pasang (' + notif.orderId + ')" class="completed-popup-photo relative rounded-xl overflow-hidden border border-outline-variant/50 h-28 text-left">' +
        '  <img src="' + beforePhoto + '" alt="Foto Sebelum" class="w-full h-full object-cover" />' +
        '  <span class="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-inverse-surface/85 text-inverse-on-surface text-[10px] font-bold">Sebelum</span>' +
        "</button>"
      );
    }
    if (afterPhoto) {
      cards.push(
        '<button type="button" data-zoom-src="' + afterPhoto + '" data-zoom-title="Foto Sesudah Pasang (' + notif.orderId + ')" class="completed-popup-photo relative rounded-xl overflow-hidden border-2 border-secondary/60 h-28 text-left ' + (!beforePhoto ? "col-span-2 h-36" : "") + '">' +
        '  <img src="' + afterPhoto + '" alt="Foto Sesudah" class="w-full h-full object-cover" />' +
        '  <span class="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold">Sesudah ✓</span>' +
        "</button>"
      );
    }
    grid.innerHTML = cards.length
      ? cards.join("")
      : '<div class="col-span-2 p-3 rounded-xl bg-surface-container-low text-center text-body-sm text-on-surface-variant">Pekerjaan telah diselesaikan &amp; tercatat di Riwayat Pesanan.</div>';

    grid.querySelectorAll(".completed-popup-photo").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.__custPreviewPhoto(btn.dataset.zoomSrc, btn.dataset.zoomTitle);
      });
    });

    const modal = document.getElementById("custCompletedNotifModal");
    const card = document.getElementById("custCompletedNotifCard");
    if (card) {
      card.classList.remove("cust-popup-card-anim");
      void card.offsetWidth;
      card.classList.add("cust-popup-card-anim");
    }
    modal.classList.remove("hidden");
  }

  document.getElementById("closeCompletedNotifBtn").addEventListener("click", () => document.getElementById("custCompletedNotifModal").classList.add("hidden"));
  document.getElementById("dismissCompletedNotifBtn").addEventListener("click", () => document.getElementById("custCompletedNotifModal").classList.add("hidden"));
  document.getElementById("custCompletedNotifModal").addEventListener("click", (e) => {
    if (e.target.id === "custCompletedNotifModal") document.getElementById("custCompletedNotifModal").classList.add("hidden");
  });
  document.getElementById("openHistoryFromCompletedBtn").addEventListener("click", () => window.__custJumpToHistory());

  document.getElementById("closePhotoPreviewBtn").addEventListener("click", () => document.getElementById("custPhotoPreviewModal").classList.add("hidden"));
  document.getElementById("custPhotoPreviewModal").addEventListener("click", (e) => {
    if (e.target.id === "custPhotoPreviewModal") document.getElementById("custPhotoPreviewModal").classList.add("hidden");
  });

  function syncRealtimeFromStore() {
    const state = Store.loadState();
    const myNotifs = getMyCustomerNotifications(state);
    updateCustNotifDot();

    // Auto pop-up if Admin/Bursa assigned a Tukang OR Tukang just finished the job with photo proof
    const unseen = myNotifs.find((n) => !n.popupShown);
    if (unseen) {
      unseen.popupShown = true;
      Store.saveState(state);
      const orderObj = state.orders.find((o) => o.id === unseen.orderId);
      if (unseen.type === "completed") {
        openCompletedNotifPopup(unseen, orderObj);
      } else {
        const tukangObj = state.tukangs.find((t) => t.id === unseen.tukangId) || state.tukangs[0];
        openAssignedNotifPopup(unseen, orderObj, tukangObj);
      }
      renderActiveOrderCard();
      renderCustomerOrders();
      updateProfileUI();
    }

    // Live GPS movement & completion status sync
    const myOrders = state.orders.filter((o) => o.createdByCustomer || o.customerName === session.name);
    const activeOrder = myOrders.find((o) => o.status === "on_duty" || o.status === "waiting");
    const completedCount = myOrders.filter((o) => o.status === "completed").length;
    const sig =
      (activeOrder
        ? [
            activeOrder.id,
            activeOrder.status,
            activeOrder.assignedTukangId || "",
            activeOrder.tukangLiveLat || "",
            activeOrder.tukangLiveLng || "",
            activeOrder.tukangArrived ? "1" : "0"
          ].join("|")
        : "none") +
      "|done=" +
      completedCount;

    if (sig !== lastGpsSignature) {
      const hadPrev = lastGpsSignature !== "";
      lastGpsSignature = sig;
      if (hadPrev) {
        renderActiveOrderCard();
        renderCustomerOrders();
        updateProfileUI();
        const trackModal = document.getElementById("trackingModal");
        if (trackModal && !trackModal.classList.contains("hidden") && activeTrackingOrderId) {
          const tracked = state.orders.find((o) => o.id === activeTrackingOrderId);
          if (tracked && tracked.status === "completed") {
            trackModal.classList.add("hidden");
          } else if (tracked) {
            const t = state.tukangs.find((x) => x.id === tracked.assignedTukangId) || state.tukangs[0];
            const isW = tracked.status === "waiting" && !tracked.assignedTukangId;
            openTrackingModal(tracked.id, tracked.service, isW ? "Menunggu Penugasan" : t.name, t, isW, tracked);
          }
        }
      }
    }
  }

  window.addEventListener("storage", syncRealtimeFromStore);
  setInterval(syncRealtimeFromStore, 2500);

  // Notifications, Terms, Help buttons
  document.getElementById("custNotifBtn").addEventListener("click", () => {
    const state = Store.loadState();
    const myNotifs = getMyCustomerNotifications(state);
    myNotifs.forEach((n) => {
      n.read = true;
    });
    Store.saveState(state);
    updateCustNotifDot();

    const itemsHtml = myNotifs.length
      ? myNotifs
          .map((n) => {
            if (n.type === "completed") {
              const thumb = n.proofAfterPhoto || n.proofBeforePhoto || "";
              return (
                '<div class="p-3.5 rounded-xl bg-secondary-container/25 border border-secondary/35 flex flex-col gap-2">' +
                '  <div class="flex items-start justify-between gap-2">' +
                '    <div class="min-w-0">' +
                '      <span class="px-2 py-0.5 rounded bg-secondary text-on-secondary text-[10px] font-bold">Pekerjaan Selesai • ' + n.orderId + "</span>" +
                '      <p class="font-label-lg text-on-surface font-bold mt-1">' + (n.service || "Layanan Tukang-In") + "</p>" +
                '      <p class="text-[11px] text-on-surface-variant">Tukang: <strong>' + n.tukangName + "</strong> • " + (n.paymentLabel || "Lunas") + "</p>" +
                "    </div>" +
                (thumb
                  ? '<img src="' + thumb + '" alt="Bukti" class="w-12 h-12 rounded-lg object-cover border border-secondary/50 shrink-0" />'
                  : '<span class="text-[10px] text-outline shrink-0">' + (n.time || "Baru saja") + "</span>") +
                "  </div>" +
                '  <button type="button" onclick="window.__custJumpToHistory()" class="w-full h-9 rounded-lg bg-secondary text-on-secondary font-label-sm font-bold flex items-center justify-center gap-1 shadow-sm"><span class="material-symbols-outlined text-[16px]">photo_library</span>Lihat Dokumentasi &amp; Beri Rating</button>' +
                "</div>"
              );
            }
            return (
              '<div class="p-3.5 rounded-xl bg-primary-fixed/30 border border-primary/20 flex flex-col gap-2">' +
              '  <div class="flex items-start justify-between gap-2">' +
              '    <div>' +
              '      <span class="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container text-[10px] font-bold">Tukang Ditugaskan • ' + n.orderId + "</span>" +
              '      <p class="font-label-lg text-on-surface font-bold mt-1">' + n.tukangName + "</p>" +
              '      <p class="text-[12px] text-primary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">call</span>' + n.tukangPhone + "</p>" +
              '      <p class="text-[11px] text-on-surface-variant">' + n.tukangVehicle + " • " + n.service + "</p>" +
              "    </div>" +
              '    <span class="text-[10px] text-outline shrink-0">' + (n.time || "Baru saja") + "</span>" +
              "  </div>" +
              '  <div class="grid grid-cols-2 gap-2 pt-1">' +
              '    <a href="tel:' + n.tukangPhone + '" class="h-9 rounded-lg bg-surface-container-lowest border border-outline-variant/50 text-on-surface font-label-sm font-bold flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[16px] text-primary">call</span>Telepon</a>' +
              '    <button type="button" onclick="window.__custOpenTrackingByOrderId(\'' + n.orderId + '\')" class="h-9 rounded-lg bg-primary text-on-primary font-label-sm font-bold flex items-center justify-center gap-1 shadow-sm"><span class="material-symbols-outlined text-[16px]">near_me</span>Pantau Peta Live</button>' +
              "  </div>" +
              "</div>"
            );
          })
          .join("")
      : '<div class="p-4 rounded-xl bg-surface-container-low text-center text-body-sm text-on-surface-variant">Belum ada notifikasi pesanan. Saat Admin menugaskan tukang atau pekerjaan selesai dengan foto dokumentasi, infonya muncul di sini.</div>';

    openInfoModal(
      "Notifikasi Tukang-In",
      '<div class="flex flex-col gap-2.5">' +
        itemsHtml +
        '<div class="p-3 rounded-xl bg-surface-container-low"><p class="font-label-md text-on-surface">Promo Anak Kos Aktif!</p><p class="font-body-sm text-on-surface-variant mt-0.5">Gunakan kode MAHASISWABARU untuk hemat hingga 40%.</p></div>' +
        "</div>"
    );
  });

  document.getElementById("openTermsBtn").addEventListener("click", () => {
    openInfoModal(
      "S&K Garansi Aman Tukang-In",
      '<div class="bg-surface-container-low rounded-xl p-3.5 text-body-sm flex flex-col gap-2">' +
        "<p>1. Seluruh tukang Tukang-In terverifikasi KTP &amp; SKCK asli.</p>" +
        "<p>2. Garansi perbaikan ulang gratis 48 jam apabila hasil pemasangan kurang rapi.</p>" +
        "<p>3. Perlindungan ganti rugi barang kos sesuai verifikasi foto sebelum &amp; sesudah pengerjaan.</p>" +
        "</div>"
    );
  });

  // ==================== TAB 3: BANTUAN & FAQ INTERACTIONS ====================
  let activeFaqCategory = "all";
  let selectedClaimType = "Furnitur Patah / Baret";

  function applyFaqFilters() {
    const q = (document.getElementById("faqSearchInput").value || "").toLowerCase().trim();
    let visibleCount = 0;
    document.querySelectorAll(".faq-item").forEach((item) => {
      const cat = item.dataset.category;
      const matchCat = activeFaqCategory === "all" || cat === activeFaqCategory;
      const matchSearch = !q || item.innerText.toLowerCase().includes(q);
      const show = matchCat && matchSearch;
      item.style.display = show ? "block" : "none";
      if (show) visibleCount += 1;
    });
    document.getElementById("faqEmptyState").classList.toggle("hidden", visibleCount > 0);
  }

  document.querySelectorAll(".faq-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const content = btn.nextElementSibling;
      const icon = btn.querySelector(".accordion-icon");
      const isHidden = content.classList.contains("hidden");
      content.classList.toggle("hidden", !isHidden);
      if (icon) icon.classList.toggle("rotate-180", isHidden);
    });
  });

  const FAQ_PILL_ACTIVE_CLS =
    "faq-pill shrink-0 px-4 py-2 rounded-full bg-primary text-on-primary hover:bg-primary-container text-label-md font-label-md shadow-sm transition-all";
  const FAQ_PILL_INACTIVE_CLS =
    "faq-pill shrink-0 px-4 py-2 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-primary text-label-md font-label-md transition-all";

  function updateFaqPillsUI() {
    document.querySelectorAll(".faq-pill").forEach((p) => {
      const isAct = (p.dataset.faqCat || "all") === activeFaqCategory;
      p.className = isAct ? FAQ_PILL_ACTIVE_CLS : FAQ_PILL_INACTIVE_CLS;
    });
  }

  document.querySelectorAll(".faq-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      activeFaqCategory = pill.dataset.faqCat || "all";
      updateFaqPillsUI();
      applyFaqFilters();
    });
  });

  const faqSearchInput = document.getElementById("faqSearchInput");
  const faqSearchClear = document.getElementById("faqSearchClear");
  faqSearchInput.addEventListener("input", (e) => {
    faqSearchClear.classList.toggle("hidden", e.target.value.trim().length === 0);
    applyFaqFilters();
  });
  faqSearchClear.addEventListener("click", () => {
    faqSearchInput.value = "";
    faqSearchClear.classList.add("hidden");
    applyFaqFilters();
  });

  document.querySelectorAll(".faq-quick-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const topic = chip.dataset.quickTopic || "";
      faqSearchInput.value = topic;
      faqSearchClear.classList.remove("hidden");
      activeFaqCategory = "all";
      updateFaqPillsUI();
      applyFaqFilters();
      // Open first visible FAQ automatically for quick answer
      const firstVisible = Array.from(document.querySelectorAll(".faq-item")).find((el) => el.style.display !== "none");
      if (firstVisible) {
        const content = firstVisible.querySelector(".accordion-content");
        const icon = firstVisible.querySelector(".accordion-icon");
        if (content) content.classList.remove("hidden");
        if (icon) icon.classList.add("rotate-180");
      }
    });
  });

  // Live Chat CS Modal
  const liveChatModal = document.getElementById("liveChatModal");
  document.getElementById("helpChatCsBtn").addEventListener("click", () => {
    liveChatModal.classList.remove("hidden");
    document.getElementById("liveChatInput").focus();
  });
  document.getElementById("closeLiveChatModal").addEventListener("click", () => liveChatModal.classList.add("hidden"));
  liveChatModal.addEventListener("click", (e) => {
    if (e.target === liveChatModal) liveChatModal.classList.add("hidden");
  });
  document.getElementById("liveChatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("liveChatInput");
    const msg = input.value.trim();
    if (!msg) return;
    const box = document.getElementById("liveChatMessages");
    const userBubble = document.createElement("div");
    userBubble.className = "self-end max-w-[85%] bg-primary text-on-primary rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-body-sm";
    userBubble.textContent = msg;
    box.appendChild(userBubble);
    input.value = "";
    box.scrollTop = box.scrollHeight;

    setTimeout(() => {
      const reply = document.createElement("div");
      reply.className = "self-start max-w-[85%] bg-surface-container-low rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-body-sm text-on-surface";
      reply.innerHTML = "Baik Kak <strong>" + session.name.split(" ")[0] + "</strong>, pesan sudah diterima Admin Dispatcher Tukang-In. Tim kami sedang menindaklanjuti di area <strong>" + savedLocation.split(",")[0] + "</strong>!";
      box.appendChild(reply);
      box.scrollTop = box.scrollHeight;
    }, 650);
  });

  // Formulir Klaim Garansi Modal
  const claimModal = document.getElementById("claimModal");
  document.getElementById("helpWarrantyBtn").addEventListener("click", () => {
    document.getElementById("claimOrderIdInput").value = "#TI-7821";
    claimModal.classList.remove("hidden");
  });
  document.getElementById("closeClaimModalBtn").addEventListener("click", () => claimModal.classList.add("hidden"));
  claimModal.addEventListener("click", (e) => {
    if (e.target === claimModal) claimModal.classList.add("hidden");
  });

  document.querySelectorAll(".claim-type-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedClaimType = btn.dataset.claimType || btn.textContent.trim();
      document.querySelectorAll(".claim-type-btn").forEach((b) => {
        b.classList.remove("bg-primary-container", "text-on-primary");
        b.classList.add("bg-surface-container-low", "text-on-surface-variant");
      });
      btn.classList.remove("bg-surface-container-low", "text-on-surface-variant");
      btn.classList.add("bg-primary-container", "text-on-primary");
    });
  });

  document.getElementById("claimFileInput").addEventListener("change", (e) => {
    const files = e.target.files;
    const label = document.getElementById("claimFileLabel");
    if (files && files.length > 0) {
      label.textContent = files.length + " file bukti dipilih (" + files[0].name + ")";
    } else {
      label.textContent = "Ambil Foto atau Pilih dari Galeri";
    }
  });

  document.getElementById("claimWarrantyForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const orderId = document.getElementById("claimOrderIdInput").value.trim() || "#TI-7821";
    const note = document.getElementById("claimNoteInput").value.trim();

    const state = Store.loadState();
    state.notifications.unshift({
      id: "NTF-" + Date.now(),
      title: "Klaim Garansi Masuk (" + orderId + ")",
      body: session.name + " • " + selectedClaimType + ": " + note,
      time: "Baru saja",
      type: "urgent",
      read: false
    });
    Store.saveState(state);

    claimModal.classList.add("hidden");
    e.target.reset();
    document.getElementById("claimFileLabel").textContent = "Ambil Foto atau Pilih dari Galeri";
    showToast("Laporan garansi diterima! Admin Tukang-In akan hubungi via WA dalam 15 menit.", "success");
  });

  document.getElementById("hotlineCallBtn").addEventListener("click", () => {
    showToast("Menghubungkan Hotline Darurat Kos: 0812-TUKANG-IN...", "info");
  });

  // Pesanan Segmented Tabs, Search, Filters, Rating & Actions
  document.getElementById("tabOrderActive").addEventListener("click", () => switchOrderSubTab("active"));
  document.getElementById("tabOrderHistory").addEventListener("click", () => switchOrderSubTab("history"));

  document.getElementById("pesananSearchTrigger").addEventListener("click", () => {
    const bar = document.getElementById("pesananSearchBarWrap");
    bar.classList.toggle("hidden");
    if (!bar.classList.contains("hidden")) {
      document.getElementById("pesananSearchInput").focus();
    }
  });
  document.getElementById("pesananSearchInput").addEventListener("input", (e) => {
    pesananSearchQuery = e.target.value;
    renderCustomerOrders();
  });
  document.getElementById("pesananFilterTrigger").addEventListener("click", () => {
    pesananHistoryFilter = "all";
    pesananSearchQuery = "";
    document.getElementById("pesananSearchInput").value = "";
    switchOrderSubTab("history");
    renderCustomerOrders();
    showToast("Menampilkan semua riwayat pesanan Tukang-In.", "info");
  });

  document.querySelectorAll(".pesanan-history-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      pesananHistoryFilter = chip.dataset.hfilter;
      renderCustomerOrders();
    });
  });

  document.getElementById("pesananChatCsBtn").addEventListener("click", () => {
    switchTab("bantuan");
    showToast("Terhubung ke Pusat Bantuan & CS 24 Jam Tukang-In.", "info");
  });
  document.getElementById("pesananSplitBillBtn").addEventListener("click", (e) => {
    const amt = Number(e.currentTarget.dataset.amount) || 42000;
    document.getElementById("splitTotalInput").value = String(amt);
    updateSplitResult();
    document.getElementById("splitterModal").classList.remove("hidden");
  });
  document.getElementById("downloadMonthlyReportBtn").addEventListener("click", () => {
    openInfoModal(
      "Rekap Laporan Bulanan Tukang-In",
      '<div class="bg-surface-container-low rounded-xl p-3.5 text-body-sm flex flex-col gap-1.5">' +
        "<p><strong>Periode:</strong> 60 Hari Terakhir</p>" +
        "<p><strong>Total Pesanan Selesai:</strong> " + custHistory.filter((h) => h.status === "completed").length + " pesanan</p>" +
        "<p><strong>Total Pengeluaran:</strong> " + Store.formatRupiah(custHistory.reduce((acc, h) => acc + (h.price || 0), 0)) + "</p>" +
        "<p class=\"text-secondary font-semibold pt-1\">✓ Siap diunduh sebagai bukti subsidi kampus / pemilik kos.</p>" +
        "</div>"
    );
    showToast("Rekap laporan bulanan PDF berhasil disiapkan!", "success");
  });

  // Rating Modal
  document.querySelectorAll(".rating-star-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedRatingStars = Number(btn.dataset.star);
      updateRatingStarsUI();
    });
  });
  document.getElementById("closeRatingModal").addEventListener("click", () => document.getElementById("ratingModal").classList.add("hidden"));
  document.getElementById("ratingModal").addEventListener("click", (e) => {
    if (e.target.id === "ratingModal") e.target.classList.add("hidden");
  });
  document.getElementById("ratingForm").addEventListener("submit", (e) => {
    e.preventDefault();
    let item = custHistory.find((h) => h.id === ratingTargetId);
    if (!item) {
      const fromStore = findHistoryEntryById(ratingTargetId);
      if (!fromStore) return;
      custHistory.unshift(fromStore);
      item = fromStore;
    }
    const comment = document.getElementById("ratingCommentInput").value.trim();
    item.userRating = selectedRatingStars;
    item.userReview = comment || "Pelayanan sangat memuaskan dan rapi!";
    saveCustHistory(custHistory);
    document.getElementById("ratingModal").classList.add("hidden");
    showToast("Terima kasih! +500 Koin Kos berhasil diklaim!", "success");
    renderCustomerOrders();
  });

  // Tracking & Info Modal close
  document.getElementById("closeTrackingModal").addEventListener("click", () => document.getElementById("trackingModal").classList.add("hidden"));
  document.getElementById("trackingModal").addEventListener("click", (e) => {
    if (e.target.id === "trackingModal") e.target.classList.add("hidden");
  });
  document.getElementById("closeCustInfoModal").addEventListener("click", () => document.getElementById("custInfoModal").classList.add("hidden"));
  document.getElementById("custInfoModal").addEventListener("click", (e) => {
    if (e.target.id === "custInfoModal") e.target.classList.add("hidden");
  });

  // ==================== TAB 4: PROFIL INTERACTIONS ====================
  const WA_PREF_KEY = "tukangin_cust_wa_notify_v1";
  const PAY_PREF_KEY = "tukangin_cust_pay_default_v1";
  const waToggle = document.getElementById("whatsappToggle");
  if (localStorage.getItem(WA_PREF_KEY) === "false") {
    waToggle.checked = false;
  }
  waToggle.addEventListener("change", (e) => {
    try {
      localStorage.setItem(WA_PREF_KEY, String(e.target.checked));
    } catch (err) {
      // ignore
    }
    if (navigator.vibrate) navigator.vibrate(20);
    showToast("Update via WhatsApp " + (e.target.checked ? "diaktifkan" : "dinonaktifkan") + ".", "info");
  });

  function applyDefaultPaymentBadge(methodShort) {
    const badge = document.getElementById("profileDefaultPayBadge");
    if (badge) badge.textContent = "Default: " + methodShort;
    try {
      localStorage.setItem(PAY_PREF_KEY, methodShort);
    } catch (err) {
      // ignore
    }
  }
  const savedPay = localStorage.getItem(PAY_PREF_KEY);
  if (savedPay) applyDefaultPaymentBadge(savedPay);

  window.__selectDefaultPay = function (shortLabel, selectVal) {
    applyDefaultPaymentBadge(shortLabel);
    const sel = document.getElementById("bookingPaymentSelect");
    if (sel && selectVal) sel.value = selectVal;
    document.getElementById("custInfoModal").classList.add("hidden");
    showToast("Metode pembayaran default diubah ke " + shortLabel + "!", "success");
  };

  window.__applyProfileVoucher = function (code) {
    activeVoucherCopied = true;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    document.getElementById("custInfoModal").classList.add("hidden");
    showToast("Voucher " + code + " disalin & otomatis dipakai saat pesan!", "success");
  };

  document.getElementById("custPhotoInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      const wrap = document.getElementById("custProfileAvatarWrap");
      wrap.innerHTML = '<img src="' + ev.target.result + '" alt="Foto Profil" class="w-full h-full object-cover" />';
      showToast("Foto profil berhasil diperbarui!", "success");
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("profilePaymentBtn").addEventListener("click", () => {
    openInfoModal(
      "Pilih Metode Pembayaran Default",
      '<div class="flex flex-col gap-2">' +
        '<button type="button" onclick="window.__selectDefaultPay(\'QRIS\', \'QRIS Instant (Lunas)\')" class="w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-surface-container flex items-center justify-between text-left"><span class="font-label-md text-on-surface">QRIS Instant (Semua E-Wallet &amp; Bank)</span><span class="text-label-sm text-primary font-bold">Pilih</span></button>' +
        '<button type="button" onclick="window.__selectDefaultPay(\'GoPay\', \'GoPay (Lunas)\')" class="w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-surface-container flex items-center justify-between text-left"><span class="font-label-md text-on-surface">GoPay (Terhubung)</span><span class="text-label-sm text-primary font-bold">Pilih</span></button>' +
        '<button type="button" onclick="window.__selectDefaultPay(\'COD\', \'Cash di Tempat (COD)\')" class="w-full p-3.5 rounded-xl bg-surface-container-low hover:bg-surface-container flex items-center justify-between text-left"><span class="font-label-md text-on-surface">Cash di Tempat (COD)</span><span class="text-label-sm text-primary font-bold">Pilih</span></button>' +
        "</div>"
    );
  });

  document.getElementById("profileVoucherBtn").addEventListener("click", () => {
    openInfoModal(
      "Voucher & Promo Aktif (2)",
      '<div class="flex flex-col gap-2.5">' +
        '<div class="p-3.5 rounded-xl bg-primary-fixed/30 border border-primary/20 flex items-center justify-between gap-2"><div><p class="font-label-lg text-primary font-extrabold">MAHASISWABARU</p><p class="font-body-sm text-on-surface-variant">Diskon s/d 40% (-Rp12rb) pindahan &amp; rakit</p></div><button type="button" onclick="window.__applyProfileVoucher(\'MAHASISWABARU\')" class="px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label-sm shrink-0">Pakai</button></div>' +
        '<div class="p-3.5 rounded-xl bg-secondary-container/35 border border-secondary/20 flex items-center justify-between gap-2"><div><p class="font-label-lg text-secondary font-extrabold">KOSHEMAT10</p><p class="font-body-sm text-on-surface-variant">Potongan Rp10.000 khusus area Malang Raya</p></div><button type="button" onclick="window.__applyProfileVoucher(\'KOSHEMAT10\')" class="px-3 py-1.5 rounded-lg bg-secondary text-on-secondary font-label-sm shrink-0">Salin</button></div>' +
        "</div>"
    );
  });

  document.getElementById("profileSplitterBtn").addEventListener("click", () => {
    updateSplitResult();
    document.getElementById("splitterModal").classList.remove("hidden");
  });

  document.getElementById("profileSecurityBtn").addEventListener("click", () => {
    openInfoModal(
      "Keamanan Akun Tukang-In",
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2 text-body-sm">' +
        '<p class="flex items-center justify-between"><span>Status Verifikasi</span><strong class="text-secondary">Terverifikasi ✓</strong></p>' +
        '<p class="flex items-center justify-between"><span>PIN Transaksi</span><strong class="text-primary">Aktif (6 Digit)</strong></p>' +
        '<p class="flex items-center justify-between"><span>Login Biometrik</span><strong class="text-on-surface-variant">Siap di Perangkat</strong></p>' +
        "</div>"
    );
  });

  document.getElementById("profileTermsLink").addEventListener("click", () => {
    document.getElementById("openTermsBtn").click();
  });
  document.getElementById("profilePrivacyLink").addEventListener("click", () => {
    openInfoModal(
      "Kebijakan Privasi Tukang-In",
      '<div class="bg-surface-container-low rounded-xl p-3.5 text-body-sm flex flex-col gap-2">' +
        "<p>Data alamat kamar kos dan nomor WhatsApp Anda hanya digunakan untuk penugasan tukang aktif dan dienkripsi penuh di sistem Tukang-In.</p>" +
        "<p>Setelah pesanan selesai, nomor kontak otomatis disembunyikan untuk menjaga privasi penghuni kos.</p>" +
        "</div>"
    );
  });
  document.getElementById("profileHelpLink").addEventListener("click", () => {
    switchTab("bantuan");
  });

  // Logout
  document.getElementById("custLogoutBtn").addEventListener("click", () => {
    if (confirm("Yakin ingin keluar dari akun Tukang-In?")) {
      Auth.logout("../index.html");
    }
  });

  // Init (support returning to #pesanan after creating order on pesan.html)
  updateProfileUI();
  updateLocationUI();
  const initialHash = (window.location.hash || "").replace("#", "");
  const allowedTabs = ["beranda", "pesanan", "bantuan", "profil"];
  switchTab(allowedTabs.includes(initialHash) ? initialHash : "beranda");
  syncRealtimeFromStore();
})();
