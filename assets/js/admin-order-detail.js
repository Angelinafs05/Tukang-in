/**
 * Tukang-In Admin Dedicated Order Detail & Tukang Assignment Controller
 * Admin enters a specific order first, reviews full details/photo/map, then picks & assigns a Tukang.
 */

(function () {
  const Auth = window.TukangInAuth;
  const Store = window.TukangInAdminStore;

  const session = Auth.getSession();
  if (!session || session.role !== "admin") {
    window.location.href = "../index.html";
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const orderIdParam = params.get("id") || "";

  let state = Store.loadState();
  let sortMode = "skill_match"; // skill_match | nearest | rating | tools
  let selectedTukangId = null;

  function showToast(message, type) {
    const el = document.getElementById("detailToast");
    if (!el) return;
    const color =
      type === "success"
        ? "bg-secondary text-on-secondary"
        : type === "error"
        ? "bg-error text-on-error"
        : "bg-inverse-surface text-inverse-on-surface";
    const icon = type === "success" ? "check_circle" : type === "error" ? "error" : "info";
    el.className = "mobile-toast";
    el.innerHTML =
      '<div class="' + color + ' px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 font-label-md text-label-md">' +
      '<span class="material-symbols-outlined text-[18px]">' + icon + "</span>" +
      '<span class="leading-snug">' + message + "</span></div>";
    clearTimeout(window.__detailToastTimer);
    window.__detailToastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
  }

  function getOrder() {
    return state.orders.find((o) => o.id === orderIdParam) || null;
  }

  function getSortedTukangs(order) {
    const list = state.tukangs.slice();
    list.sort((a, b) => {
      const rank = { standby: 0, busy: 1, offline: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];

      if (sortMode === "skill_match" && order && Store.evaluateSkillMatch) {
        const ma = Store.evaluateSkillMatch(a, order);
        const mb = Store.evaluateSkillMatch(b, order);
        if (mb.score !== ma.score) return mb.score - ma.score;
        return a.distanceKm - b.distanceKm;
      }
      if (sortMode === "rating") return b.rating - a.rating;
      if (sortMode === "tools") return b.toolsCount - a.toolsCount;
      return a.distanceKm - b.distanceKm;
    });
    return list;
  }

  function renderOrderMap(order) {
    if (!window.TukangInMap || !order) return;
    const destCoords = window.TukangInMap.resolveCoords(order, [-7.9542, 112.6080]);
    const markers = [
      {
        coords: destCoords,
        size: [110, 48],
        anchor: [55, 28],
        popup: "<strong>Lokasi Order " + order.id + "</strong><br/>" + order.customerName + "<br/>" + order.address,
        html:
          '<div class="flex flex-col items-center">' +
          '<div class="bg-error text-on-error p-1.5 rounded-full shadow-lg ring-2 ring-white flex items-center justify-center">' +
          '<span class="material-symbols-outlined text-[18px]">home_pin</span>' +
          "</div>" +
          '<span class="bg-surface-container-lowest text-on-surface text-[10px] font-bold px-2 py-0.5 rounded-md mt-0.5 shadow-sm whitespace-nowrap border border-outline-variant/50">' + (order.shortLocation || "Lokasi Kos") + "</span>" +
          "</div>"
      }
    ];

    let route = null;
    const targetTukangId = order.status === "waiting" ? selectedTukangId : order.assignedTukangId;

    state.tukangs.forEach((t) => {
      if (t.status === "offline") return;
      const tCoords = window.TukangInMap.resolveCoords(t, [-7.9522, 112.6135]);
      const isChosen = t.id === targetTukangId;
      if (isChosen) {
        route = [tCoords, destCoords];
      }
      markers.push({
        coords: tCoords,
        size: [92, 46],
        anchor: [46, 26],
        popup:
          "<strong>" + t.name + "</strong> (" + (t.status === "standby" ? "Standby" : "On-Duty") + ")<br/>" +
          t.distanceKm + " km • ETA ~" + t.etaMin + " mnt<br/>" + t.specialty,
        html:
          '<div class="flex flex-col items-center">' +
          '<div class="' + (isChosen ? "bg-primary text-on-primary ring-2 ring-white scale-110" : "bg-secondary text-on-secondary ring-2 ring-white") + ' p-1.5 rounded-full shadow-lg flex items-center justify-center">' +
          '<span class="material-symbols-outlined text-[16px]">two_wheeler</span>' +
          "</div>" +
          '<span class="' + (isChosen ? "bg-primary text-on-primary" : "bg-inverse-surface text-inverse-on-surface") + ' text-[9px] font-bold px-1.5 py-0.5 rounded mt-0.5 shadow-sm whitespace-nowrap">' + t.name.split(" ").slice(0, 2).join(" ") + "</span>" +
          "</div>",
        onClick: () => {
          if (order.status === "waiting" && t.status === "standby") {
            selectedTukangId = t.id;
            renderPage();
            showToast(t.name + " dipilih dari peta OpenStreetMap!", "info");
          }
        }
      });
    });

    window.TukangInMap.renderMap("orderDetailOsmMap", {
      center: destCoords,
      zoom: 15,
      interactive: true,
      zoomControl: true,
      zoomPosition: "bottomright",
      scrollWheelZoom: true,
      route,
      markers,
      fitBounds: markers.length >= 2,
      fitPadding: [40, 40]
    });
  }

  function renderPage() {
    state = Store.loadState();
    const order = getOrder();

    if (!order) {
      document.getElementById("detailNotFound").classList.remove("hidden");
      document.getElementById("detailContentWrap").classList.add("hidden");
      document.getElementById("detailBottomBar").classList.add("hidden");
      return;
    }

    document.getElementById("detailNotFound").classList.add("hidden");
    document.getElementById("detailContentWrap").classList.remove("hidden");
    document.getElementById("detailBottomBar").classList.remove("hidden");

    // Header & Status
    document.getElementById("detailHeaderOrderId").textContent = order.id;
    const statusBadge = document.getElementById("detailStatusBadge");
    if (order.status === "waiting") {
      statusBadge.textContent = "Waiting Assignment";
      statusBadge.className = "px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10px] font-bold shrink-0";
    } else if (order.status === "on_duty") {
      statusBadge.textContent = "On-Duty / OTW";
      statusBadge.className = "px-2.5 py-1 rounded-full bg-primary-fixed text-primary font-label-sm text-[10px] font-bold shrink-0";
    } else if (order.status === "completed") {
      statusBadge.textContent = "Selesai (Lunas)";
      statusBadge.className = "px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-[10px] font-bold shrink-0";
    } else {
      statusBadge.textContent = order.statusBadge || "Dibatalkan";
      statusBadge.className = "px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-sm text-[10px] font-bold shrink-0";
    }

    // Order Info
    document.getElementById("detailCustInitials").textContent = Auth.getInitials(order.customerName);
    document.getElementById("detailCustName").textContent = order.customerName;
    document.getElementById("detailScheduleLine").innerHTML =
      '<span class="material-symbols-outlined text-[14px] text-primary">event</span>' +
      "<span>" + (order.scheduleLabel || order.dateLabel || order.timeAgo || "Hari Ini") + "</span>";
    document.getElementById("detailPriceVal").textContent = Store.formatRupiah(order.price);
    document.getElementById("detailSvcIcon").textContent = order.serviceIcon || "handyman";
    document.getElementById("detailSvcTitle").textContent = order.service;
    document.getElementById("detailAddress").textContent = order.address;
    document.getElementById("detailRoomPos").textContent = order.roomPosition || order.room || "Unit Kos";
    document.getElementById("detailPaymentBadge").textContent =
      order.payment + (order.paymentSubNote ? " • " + order.paymentSubNote : "");

    // Meta badges
    const badges = [];
    if (order.urgent) badges.push('<span class="px-2 py-0.5 rounded bg-error-container text-on-error-container font-label-sm text-[10px] font-bold">Urgent</span>');
    if (order.serviceModeLabel) badges.push('<span class="px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px] font-bold">' + order.serviceModeLabel + "</span>");
    if (order.dropoffLabel) badges.push('<span class="px-2 py-0.5 rounded bg-secondary-container/70 text-on-secondary-container font-label-sm text-[10px] font-bold">📦 ' + order.dropoffLabel + "</span>");
    if (order.insuranceEnabled) badges.push('<span class="px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10px] font-bold">🛡️ Asuransi Aktif</span>');
    document.getElementById("detailMetaBadges").innerHTML = badges.join("");

    // Note
    const noteBox = document.getElementById("detailNoteBox");
    if (order.note) {
      noteBox.innerHTML = '<strong>Catatan Customer:</strong> ' + order.note;
      noteBox.classList.remove("hidden");
    } else {
      noteBox.classList.add("hidden");
    }

    // Guide Photo
    const guideBox = document.getElementById("detailGuidePhotoBox");
    if (order.guidePhotoDataUrl) {
      document.getElementById("detailGuidePhotoImg").src = order.guidePhotoDataUrl;
      document.getElementById("detailGuidePhotoName").textContent = order.guidePhotoName || "panduan-customer.jpg";
      guideBox.classList.remove("hidden");
    } else {
      guideBox.classList.add("hidden");
    }

    // Work Proof Photos (if completed)
    const proofBox = document.getElementById("detailWorkProofBox");
    if (order.proofBeforePhoto || order.proofAfterPhoto) {
      document.getElementById("detailWorkProofGrid").innerHTML =
        (order.proofBeforePhoto
          ? '<div class="relative rounded-lg overflow-hidden border border-outline-variant/40 h-24"><img src="' + order.proofBeforePhoto + '" alt="Sebelum" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-inverse-surface/80 text-inverse-on-surface text-[9px] font-bold">Sebelum</span></div>'
          : "") +
        (order.proofAfterPhoto
          ? '<div class="relative rounded-lg overflow-hidden border border-secondary/50 h-24"><img src="' + order.proofAfterPhoto + '" alt="Sesudah" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">Sesudah</span></div>'
          : "");
      proofBox.classList.remove("hidden");
    } else {
      proofBox.classList.add("hidden");
    }

    // Section 2: Waiting vs Already Assigned
    const chooseSection = document.getElementById("chooseTukangSection");
    const assignedSection = document.getElementById("assignedTukangSection");
    const bottomAssign = document.getElementById("bottomAssignControls");
    const bottomStatus = document.getElementById("bottomStatusControls");

    if (order.status === "waiting") {
      chooseSection.classList.remove("hidden");
      assignedSection.classList.add("hidden");
      bottomAssign.classList.remove("hidden");
      bottomStatus.classList.add("hidden");

      const sortedTukangs = getSortedTukangs(order);
      const standbyTukangs = sortedTukangs.filter((t) => t.status === "standby");
      document.getElementById("detailStandbyBadge").textContent = standbyTukangs.length + " Standby";

      if (!standbyTukangs.some((t) => t.id === selectedTukangId)) {
        selectedTukangId = standbyTukangs.length > 0 ? standbyTukangs[0].id : null;
      }

      // Required Skills Bar
      const reqBar = document.getElementById("detailRequiredSkillsBar");
      if (Store.inferRequiredSkills) {
        const { requiredSkills, requiresMoving } = Store.inferRequiredSkills(order);
        reqBar.innerHTML =
          '<span class="font-label-sm text-[10px] text-on-surface-variant">Kebutuhan Skill:</span>' +
          requiredSkills.map((s) => '<span class="px-2 py-0.5 rounded-md bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px] font-bold">' + s + "</span>").join("") +
          (requiresMoving ? '<span class="px-2 py-0.5 rounded-md bg-secondary-container text-on-secondary-container font-label-sm text-[10px] font-bold">Wajib Siap Pindah</span>' : "");
      }

      // Sort pills UI
      document.querySelectorAll(".detail-sort-pill").forEach((pill) => {
        const isAct = pill.dataset.dsort === sortMode;
        pill.className = isAct
          ? "detail-sort-pill px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-label-sm text-[11px] font-bold whitespace-nowrap shadow-sm transition-all"
          : "detail-sort-pill px-3 py-1.5 rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-primary font-label-sm text-[11px] whitespace-nowrap transition-all";
      });

      // Tukang Selection List
      const listEl = document.getElementById("detailTukangList");
      listEl.innerHTML = sortedTukangs
        .map((t) => {
          const isStandby = t.status === "standby";
          const isSelected = isStandby && t.id === selectedTukangId;
          const match = Store.evaluateSkillMatch ? Store.evaluateSkillMatch(t, order) : { isMatch: false, matchedSkills: [] };
          const matchBadge = match.isMatch
            ? '<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-secondary-container text-on-secondary-container font-label-sm text-[10px] font-bold"><span class="material-symbols-outlined text-[12px]">verified</span>Cocok: ' + match.matchedSkills.join(", ") + "</span>"
            : '<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-label-sm text-[10px]">Keahlian Umum</span>';

          if (!isStandby) {
            return (
              '<div class="bg-surface-container-lowest/75 rounded-xl p-3.5 border border-outline-variant/40 opacity-70 flex items-center justify-between gap-3">' +
              '  <div class="flex items-center gap-2.5 min-w-0">' +
              '    <div class="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant font-label-lg font-bold flex items-center justify-center shrink-0">' + t.initials + "</div>" +
              '    <div class="flex flex-col min-w-0">' +
              '      <span class="font-label-lg text-on-surface font-bold truncate">' + t.name + "</span>" +
              '      <span class="text-[11px] text-on-surface-variant truncate">' + t.specialty + "</span>" +
              "    </div>" +
              "  </div>" +
              '  <span class="px-2 py-0.5 rounded-full ' + (t.status === "busy" ? "bg-tertiary-fixed text-on-tertiary-fixed" : "bg-surface-container text-outline") + ' font-label-sm text-[10px] font-bold shrink-0">' + (t.status === "busy" ? "ON DUTY" : "OFFLINE") + "</span>" +
              "</div>"
            );
          }

          return (
            '<div role="button" tabindex="0" data-pick-tukang="' + t.id + '" class="pick-tukang-card cursor-pointer rounded-xl p-3.5 transition-all flex flex-col gap-2 ' +
            (isSelected
              ? "bg-primary-fixed/25 border-2 border-primary shadow-md"
              : "bg-surface-container-lowest border border-outline-variant/50 hover:border-primary/40 shadow-sm") +
            '">' +
            '  <div class="flex items-start justify-between gap-2">' +
            '    <div class="flex items-center gap-2.5 min-w-0">' +
            '      <div class="relative shrink-0">' +
            '        <div class="w-11 h-11 rounded-full ' + (isSelected ? "bg-primary text-on-primary" : "bg-secondary/15 text-secondary") + ' font-headline-sm font-bold flex items-center justify-center">' + t.initials + "</div>" +
            '        <span class="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-secondary border-2 border-white"></span>' +
            "      </div>" +
            '      <div class="flex flex-col min-w-0">' +
            '        <div class="flex items-center gap-1">' +
            '          <h4 class="font-headline-sm text-on-surface font-bold truncate">' + t.name + "</h4>" +
            (t.verified ? '<span class="material-symbols-outlined text-primary text-[15px] shrink-0">verified</span>' : "") +
            "        </div>" +
            '        <div class="flex items-center gap-1.5 text-[11px] text-on-surface-variant">' +
            '          <span class="text-tertiary font-bold">★ ' + t.rating + "</span>" +
            '          <span>•</span>' +
            '          <span>' + t.distanceKm + " km (~" + t.etaMin + " mnt)</span>" +
            '          <span>•</span>' +
            '          <span class="text-primary font-bold">' + Store.formatRupiah(t.baseRate || 35000) + "</span>" +
            "        </div>" +
            "      </div>" +
            "    </div>" +
            '    <div class="w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ' + (isSelected ? "border-primary bg-primary text-on-primary" : "border-outline-variant bg-surface") + '">' +
            (isSelected ? '<span class="material-symbols-outlined text-[15px]">check</span>' : "") +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-wrap items-center gap-1">' +
            matchBadge +
            (t.supportsMoving ? '<span class="px-2 py-0.5 rounded-md bg-primary-fixed/60 text-on-primary-fixed font-label-sm text-[10px] font-bold">Siap Bongkar/Pindah</span>' : "") +
            "  </div>" +
            '  <p class="text-[11px] text-on-surface-variant flex items-center gap-1 truncate">' +
            '    <span class="material-symbols-outlined text-[14px] text-outline shrink-0">home_repair_service</span>' +
            '    <span class="truncate">' + (t.equipment || t.specialty) + "</span>" +
            "  </p>" +
            "</div>"
          );
        })
        .join("");

      listEl.querySelectorAll(".pick-tukang-card").forEach((card) => {
        card.addEventListener("click", () => {
          selectedTukangId = card.dataset.pickTukang;
          renderPage();
        });
      });

      // Update Bottom Bar Summary
      const chosen = standbyTukangs.find((t) => t.id === selectedTukangId);
      const summaryEl = document.getElementById("selectedTukangSummary");
      const assignBtn = document.getElementById("confirmAssignTukangBtn");
      if (chosen) {
        summaryEl.textContent = chosen.name + " (" + chosen.distanceKm + " km)";
        assignBtn.disabled = false;
        assignBtn.className = "h-11 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-lg font-bold shadow flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-all";
      } else {
        summaryEl.textContent = "Tidak ada tukang standby";
        assignBtn.disabled = true;
        assignBtn.className = "h-11 px-4 rounded-xl bg-surface-container-high text-outline font-label-lg font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-not-allowed";
      }
    } else {
      chooseSection.classList.add("hidden");
      assignedSection.classList.remove("hidden");
      bottomAssign.classList.add("hidden");
      bottomStatus.classList.remove("hidden");

      const tukang = state.tukangs.find((t) => t.id === order.assignedTukangId);
      document.getElementById("assignedDispatchModeBadge").textContent = order.claimedByTukang
        ? "Diambil via Bursa Tukang"
        : "Ditugaskan oleh Admin";
      document.getElementById("assignedTukangCard").innerHTML = tukang
        ? '<div class="flex items-center gap-3 min-w-0">' +
          '  <div class="w-11 h-11 rounded-full bg-primary-fixed text-primary font-headline-sm font-bold flex items-center justify-center shrink-0">' + tukang.initials + "</div>" +
          '  <div class="flex flex-col min-w-0">' +
          '    <span class="font-label-lg text-on-surface font-bold truncate">' + tukang.name + "</span>" +
          '    <span class="text-[12px] text-on-surface-variant truncate">' + tukang.phone + " • " + (tukang.vehicle || "Motor Operasional") + "</span>" +
          "  </div>" +
          "</div>" +
          '<span class="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-[10px] font-bold shrink-0">★ ' + tukang.rating + "</span>"
        : '<p class="text-body-sm text-on-surface-variant">Belum ada mitra tukang terhubung.</p>';

      document.getElementById("detailMarkDoneBtn").classList.toggle("hidden", order.status !== "on_duty");
      document.getElementById("detailCancelOrderBtn").classList.toggle("hidden", order.status !== "on_duty");
    }

    renderOrderMap(order);
  }

  // Sort pill bindings
  document.querySelectorAll(".detail-sort-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      sortMode = pill.dataset.dsort;
      selectedTukangId = null;
      renderPage();
    });
  });

  // Confirm Assign Tukang
  document.getElementById("confirmAssignTukangBtn").addEventListener("click", () => {
    const order = getOrder();
    const tukang = state.tukangs.find((t) => t.id === selectedTukangId && t.status === "standby");
    if (!order || !tukang) {
      showToast("Pilih tukang standby terlebih dahulu!", "error");
      return;
    }

    const btn = document.getElementById("confirmAssignTukangBtn");
    btn.disabled = true;
    document.getElementById("confirmAssignBtnLabel").textContent = "Menugaskan...";

    order.status = "on_duty";
    order.assignedTukangId = tukang.id;
    order.claimedByTukang = false;
    order.statusBadge = "On-Duty / OTW";
    order.tukangLiveLat = typeof tukang.lat === "number" ? tukang.lat : -7.9522;
    order.tukangLiveLng = typeof tukang.lng === "number" ? tukang.lng : 112.6135;
    order.tukangDistKm = tukang.distanceKm || 0.8;
    order.tukangEtaMin = tukang.etaMin || 6;
    order.tukangArrived = false;
    order.tukangNavStatus = "Ditugaskan Admin • Siap OTW menuju kos";

    tukang.status = "busy";
    tukang.busyNote = "OTW " + (order.shortLocation || order.address);
    tukang.activeTaskCode = order.id;
    tukang.activeTaskLocation = order.shortLocation || order.address;

    state.notifications.unshift({
      id: "NTF-" + Date.now(),
      title: "Penugasan Berhasil (" + order.id + ")",
      body: tukang.name + " ditugaskan menangani " + order.service + " milik " + order.customerName + ".",
      time: "Baru saja",
      type: "success",
      read: false
    });

    if (!Array.isArray(state.customerNotifications)) state.customerNotifications = [];
    state.customerNotifications.unshift({
      id: "CNTF-" + Date.now(),
      orderId: order.id,
      customerName: order.customerName,
      service: order.service,
      tukangId: tukang.id,
      tukangName: tukang.name,
      tukangPhone: tukang.phone || "082144556677",
      tukangVehicle: tukang.vehicle || "Motor Operasional",
      tukangRating: tukang.rating || 5.0,
      tukangSpecialty: tukang.specialty || "Mitra Tukang-In",
      source: "Admin Dispatcher Tukang-In",
      time: "Baru saja",
      read: false,
      popupShown: false
    });
    Store.saveState(state);

    showToast(tukang.name + " berhasil ditugaskan ke " + order.id + "!", "success");
    setTimeout(() => {
      window.location.href = "./dashboard.html";
    }, 850);
  });

  // Mark Done / Cancel for On-Duty Order
  document.getElementById("detailMarkDoneBtn").addEventListener("click", () => {
    const order = getOrder();
    if (!order) return;
    const tukang = state.tukangs.find((t) => t.id === order.assignedTukangId);
    order.status = "completed";
    order.statusBadge = "Selesai (Lunas)";
    if (tukang) {
      tukang.status = "standby";
      tukang.completedTasks += 1;
      tukang.busyNote = "";
    }
    Store.saveState(state);
    showToast("Order " + order.id + " ditandai Selesai!", "success");
    renderPage();
  });

  document.getElementById("detailCancelOrderBtn").addEventListener("click", () => {
    const order = getOrder();
    if (!order) return;
    const tukang = state.tukangs.find((t) => t.id === order.assignedTukangId);
    order.status = "cancelled";
    order.statusBadge = "Dibatalkan";
    if (tukang) {
      tukang.status = "standby";
      tukang.busyNote = "";
    }
    Store.saveState(state);
    showToast("Order " + order.id + " dibatalkan.", "error");
    renderPage();
  });

  renderPage();
})();
