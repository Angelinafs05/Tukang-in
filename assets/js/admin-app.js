/**
 * Tukang-In Admin Control Center Interactive Controller
 */

(function () {
  const Auth = window.TukangInAuth;
  const Store = window.TukangInAdminStore;

  // Enforce Admin session (gracefully fallback to default Admin demo if opened directly without storage)
  let session = Auth.getSession();
  if (!session || session.role !== "admin") {
    window.location.href = "../index.html";
    return;
  }

  let state = Store.loadState();
  let activeTab = "dispatch-live";
  let selectedOrderId = null;
  let selectedTukangId = null;
  let tukangSort = "skill_match"; // skill_match | nearest | rating | tools
  let historyFilter = "all";
  let historyPeriod = "month"; // today | 7days | month
  let historyQuery = "";
  let mitraFilter = "all";
  let mitraQuery = "";
  let mitraSkillFilter = "all";
  let mitraMovingOnly = false;

  // Ensure initial selections
  function syncSelections() {
    const waitingOrders = state.orders.filter((o) => o.status === "waiting");
    if (!waitingOrders.some((o) => o.id === selectedOrderId)) {
      selectedOrderId = waitingOrders.length > 0 ? waitingOrders[0].id : null;
    }

    const standbyTukangs = getSortedTukangs().filter((t) => t.status === "standby");
    if (!standbyTukangs.some((t) => t.id === selectedTukangId)) {
      selectedTukangId = standbyTukangs.length > 0 ? standbyTukangs[0].id : null;
    }
  }

  function getSortedTukangs() {
    const list = state.tukangs.slice();
    const activeOrder = state.orders.find((o) => o.id === selectedOrderId) || null;
    list.sort((a, b) => {
      // Always keep standby above busy/offline in Dispatch section
      const rank = { standby: 0, busy: 1, offline: 2 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];

      if (tukangSort === "skill_match" && activeOrder && Store.evaluateSkillMatch) {
        const ma = Store.evaluateSkillMatch(a, activeOrder);
        const mb = Store.evaluateSkillMatch(b, activeOrder);
        if (mb.score !== ma.score) return mb.score - ma.score;
        return a.distanceKm - b.distanceKm;
      }
      if (tukangSort === "rating") return b.rating - a.rating;
      if (tukangSort === "tools") return b.toolsCount - a.toolsCount;
      return a.distanceKm - b.distanceKm;
    });
    return list;
  }

  function getMetrics() {
    const waitingLocal = state.orders.filter((o) => o.status === "waiting").length;
    const onDutyLocal = state.orders.filter((o) => o.status === "on_duty").length;
    const standbyLocal = state.tukangs.filter((t) => t.status === "standby").length;
    const hasActivity = state.orders.length > 0;

    return {
      waiting: waitingLocal,
      waitingLocal,
      standby: standbyLocal,
      standbyLocal,
      onDuty: onDutyLocal,
      onDutyLocal,
      avgResponse: hasActivity ? "2.4 mnt" : "-"
    };
  }

  function showToast(message, type) {
    const el = document.getElementById("adminToast");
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
    clearTimeout(window.__adminToastTimer);
    window.__adminToastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function updateHeader() {
    const avatarBtn = document.getElementById("headerAvatarText");
    if (avatarBtn) avatarBtn.textContent = session.avatarInitials || "AD";

    const unreadCount = state.notifications.filter((n) => !n.read).length;
    const badge = document.getElementById("notifUnreadDot");
    if (badge) {
      if (unreadCount > 0) {
        badge.classList.remove("hidden");
        badge.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
      } else {
        badge.classList.add("hidden");
      }
    }
  }

  function renderDispatchTab() {
    syncSelections();
    const m = getMetrics();

    // Update top banner & KPIs
    document.getElementById("bannerWaitingBadge").innerHTML =
      '<span class="material-symbols-outlined text-[14px]">bolt</span> ' + m.waiting + " Orderan Baru Masuk";
    document.getElementById("bannerCoverageArea").textContent = "Area " + state.settings.coverageArea;

    document.getElementById("kpiWaitingVal").textContent = m.waiting + " Order";
    document.getElementById("kpiStandbyVal").textContent = m.standby + " Tukang";
    document.getElementById("kpiOnDutyVal").textContent = m.onDuty + " Task";
    document.getElementById("kpiSpeedVal").textContent = m.avgResponse;

    // Render Queue Orders (clicking enters admin/order-detail.html?id=... to pick & assign Tukang)
    const queueContainer = document.getElementById("incomingOrdersList");
    const waitingOrders = state.orders.filter((o) => o.status === "waiting");

    if (waitingOrders.length === 0) {
      queueContainer.innerHTML =
        '<div class="w-full bg-surface-container-lowest rounded-xl p-5 shadow-sm text-center flex flex-col items-center gap-2">' +
        '<div class="w-12 h-12 rounded-full bg-surface-container text-primary flex items-center justify-center">' +
        '<span class="material-symbols-outlined text-[26px]">inbox</span></div>' +
        '<h3 class="font-headline-sm text-headline-sm text-on-surface">Belum Ada Orderan Masuk</h3>' +
        '<p class="font-body-sm text-body-sm text-on-surface-variant">Pesanan baru yang dibuat oleh Customer Tukang-In akan muncul otomatis di sini.</p>' +
        "</div>";
    } else {
      queueContainer.innerHTML = waitingOrders
        .map((order) => {
          const detailUrl = "./order-detail.html?id=" + encodeURIComponent(order.id);
          return (
            '<div class="w-full bg-surface-container-lowest rounded-xl p-space-md shadow-sm hover:shadow-md border border-outline-variant/50 hover:border-primary/40 flex flex-col gap-space-sm transition-all">' +
            '  <div class="flex items-start justify-between gap-space-xs">' +
            '    <div class="flex flex-col min-w-0">' +
            '      <div class="flex items-center gap-space-xs flex-wrap">' +
            '        <span class="font-label-lg text-label-lg text-primary font-bold">' + order.id + "</span>" +
            (order.urgent
              ? '<span class="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm flex items-center gap-1"><span class="material-symbols-outlined text-[12px]">schedule</span> ' + order.timeAgo + " • Urgent</span>"
              : '<span class="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm">' + order.timeAgo + "</span>") +
            "      </div>" +
            '      <h3 class="font-headline-sm text-headline-sm text-on-surface mt-1 truncate">' + order.customerName + ' <span class="text-on-surface-variant font-body-sm">(' + (order.room || "Unit Kos") + ")</span></h3>" +
            "    </div>" +
            '    <span class="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10px] font-bold shrink-0">Waiting</span>' +
            "  </div>" +
            '  <div class="bg-surface-container-low rounded-lg p-space-sm flex flex-col gap-1.5">' +
            '    <div class="flex items-start gap-1.5">' +
            '      <span class="material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5">location_on</span>' +
            '      <span class="font-body-sm text-body-sm text-on-surface leading-tight">' + order.address + "</span>" +
            "    </div>" +
            '    <div class="flex items-start gap-1.5">' +
            '      <span class="material-symbols-outlined text-tertiary text-[18px] shrink-0 mt-0.5">' + (order.serviceIcon || "handyman") + "</span>" +
            '      <span class="font-label-md text-label-md text-on-surface font-semibold">' + order.service + "</span>" +
            "    </div>" +
            (order.serviceModeLabel || order.scheduleLabel || order.dropoffLabel || order.guidePhotoDataUrl
              ? '<div class="flex flex-wrap gap-1 pt-0.5">' +
                (order.serviceModeLabel ? '<span class="px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px]">' + order.serviceModeLabel + "</span>" : "") +
                (order.scheduleLabel ? '<span class="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label-sm text-[10px]">📅 ' + order.scheduleLabel + "</span>" : "") +
                (order.dropoffLabel ? '<span class="px-2 py-0.5 rounded bg-secondary-container/70 text-on-secondary-container font-label-sm text-[10px]">📦 ' + order.dropoffLabel + "</span>" : "") +
                (order.guidePhotoDataUrl ? '<span class="px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10px]">📷 Ada Foto Panduan</span>' : "") +
                "</div>"
              : "") +
            "  </div>" +
            '  <div class="flex items-center justify-between pt-0.5">' +
            '    <div class="flex items-center gap-1.5">' +
            (order.paymentPaid
              ? '<span class="material-symbols-outlined text-secondary text-[18px]">verified</span><span class="font-label-sm text-label-sm text-on-surface font-bold">' + order.payment + "</span>"
              : '<span class="material-symbols-outlined text-tertiary text-[18px]">payments</span><span class="font-label-sm text-label-sm text-on-surface-variant font-bold">' + order.payment + "</span>") +
            "    </div>" +
            '    <span class="font-headline-sm text-headline-sm text-primary font-extrabold">' + Store.formatRupiah(order.price) + "</span>" +
            "  </div>" +
            '  <a href="' + detailUrl + '" class="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-label-lg text-label-lg shadow-sm hover:shadow-md active:scale-[0.98] flex items-center justify-center gap-2 transition-all">' +
            '    <span>Buka Pesanan &amp; Pilih Tukang</span>' +
            '    <span class="material-symbols-outlined text-[19px]">arrow_forward</span>' +
            "  </a>" +
            "</div>"
          );
        })
        .join("");
    }

    // Update Radar Map
    renderRadarMap("radarMapCanvas", false);
    document.getElementById("legendStandby").textContent = "Standby (" + m.standby + ")";
    document.getElementById("legendWaiting").textContent = "Order Baru (" + m.waiting + ")";
    document.getElementById("legendOnDuty").textContent = "On-Duty (" + m.onDuty + ")";
  }

  function executeDispatch(btn) {
    const order = state.orders.find((o) => o.id === selectedOrderId);
    const tukang = state.tukangs.find((t) => t.id === selectedTukangId);
    if (!order || !tukang) return;

    btn.disabled = true;
    btn.classList.remove("bg-primary", "hover:bg-primary-container");
    btn.classList.add("bg-secondary");
    btn.innerHTML =
      '<span class="material-symbols-outlined text-[20px] animate-spin">progress_activity</span> Mengirimkan Penugasan ke ' +
      tukang.name.split(" ").slice(0, 2).join(" ") + "...";

    setTimeout(() => {
      btn.innerHTML =
        '<span class="material-symbols-outlined text-[20px]">check</span> Berhasil Di-assign! Menunggu Konfirmasi Mitra';

      // Mutate state
      order.status = "on_duty";
      order.assignedTukangId = tukang.id;
      tukang.status = "busy";
      tukang.busyNote = "Menuju " + order.shortLocation;

      state.notifications.unshift({
        id: "NTF-" + Date.now(),
        title: "Dispatch Berhasil: " + order.id,
        body: tukang.name + " ditugaskan ke " + order.customerName + " (" + order.shortLocation + ").",
        time: "Baru saja",
        type: "success",
        read: false
      });

      Store.saveState(state);
      updateHeader();
      showToast(order.id + " berhasil di-assign ke " + tukang.name + "!", "success");

      setTimeout(() => {
        syncSelections();
        renderDispatchTab();
      }, 900);
    }, 750);
  }

  function renderRadarMap(containerId, isLarge) {
    const container = document.getElementById(containerId);
    if (!container || !window.TukangInMap) return;

    const selectedOrder = state.orders.find((o) => o.id === selectedOrderId);
    const selectedTukang = state.tukangs.find((t) => t.id === selectedTukangId);
    const waitingOrders = state.orders.filter((o) => o.status === "waiting");

    const markers = [];

    // Order pins on OpenStreetMap
    waitingOrders.forEach((o, idx) => {
      const coords = window.TukangInMap.resolveCoords(o, [-7.9542 + idx * 0.0018, 112.6080 + idx * 0.0015]);
      const isActive = o.id === selectedOrderId;
      if (isActive) {
        markers.push({
          coords,
          size: [140, 48],
          anchor: [70, 36],
          html:
            '<div class="flex flex-col items-center cursor-pointer">' +
            '  <span class="px-1.5 py-0.5 rounded bg-error text-on-error font-label-sm text-[10px] shadow font-bold whitespace-nowrap">' + o.id + " " + o.customerName.split(" ")[0] + "</span>" +
            '  <div class="w-7 h-7 rounded-full bg-error text-on-error flex items-center justify-center shadow-lg animate-bounce mt-0.5"><span class="material-symbols-outlined text-[16px]">room</span></div>' +
            "</div>",
          onClick: () => {
            selectedOrderId = o.id;
            renderDispatchTab();
            if (isLarge) renderRadarMap("fullscreenMapCanvas", true);
          }
        });
      } else {
        markers.push({
          coords,
          size: [60, 40],
          anchor: [30, 20],
          html:
            '<div class="flex flex-col items-center cursor-pointer">' +
            '  <div class="w-6 h-6 rounded-full bg-tertiary text-on-tertiary flex items-center justify-center shadow"><span class="material-symbols-outlined text-[14px]">home</span></div>' +
            '  <span class="px-1 rounded bg-surface/95 text-on-surface font-label-sm text-[9px] shadow mt-0.5 whitespace-nowrap">' + o.id + "</span>" +
            "</div>",
          onClick: () => {
            selectedOrderId = o.id;
            renderDispatchTab();
            if (isLarge) renderRadarMap("fullscreenMapCanvas", true);
          }
        });
      }
    });

    // Tukang pins on OpenStreetMap
    state.tukangs
      .filter((t) => t.status !== "offline")
      .forEach((t, idx) => {
        const coords = window.TukangInMap.resolveCoords(t, [-7.9522 + idx * 0.002, 112.6135 - idx * 0.0015]);
        const isChosen = t.id === selectedTukangId && t.status === "standby";
        if (isChosen) {
          markers.push({
            coords,
            size: [120, 48],
            anchor: [60, 20],
            html:
              '<div class="flex flex-col items-center cursor-pointer">' +
              '  <div class="w-8 h-8 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-lg border-2 border-surface-container-lowest"><span class="material-symbols-outlined text-[18px]">two_wheeler</span></div>' +
              '  <span class="px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label-sm text-[10px] shadow mt-0.5 whitespace-nowrap font-bold">' + t.name.split(" ").slice(0, 2).join(" ") + "</span>" +
              "</div>",
            onClick: () => {
              selectedTukangId = t.id;
              renderDispatchTab();
              if (isLarge) renderRadarMap("fullscreenMapCanvas", true);
            }
          });
        } else if (t.status === "standby") {
          markers.push({
            coords,
            size: [84, 42],
            anchor: [42, 18],
            html:
              '<div class="flex flex-col items-center cursor-pointer">' +
              '  <div class="w-6 h-6 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow"><span class="material-symbols-outlined text-[14px]">handyman</span></div>' +
              '  <span class="px-1 rounded bg-surface/95 text-on-surface font-label-sm text-[9px] shadow mt-0.5 whitespace-nowrap">' + t.name.split(" ")[1] + " (Free)</span>" +
              "</div>",
            onClick: () => {
              selectedTukangId = t.id;
              renderDispatchTab();
              if (isLarge) renderRadarMap("fullscreenMapCanvas", true);
            }
          });
        } else {
          markers.push({
            coords,
            size: [30, 30],
            anchor: [15, 15],
            html:
              '<div class="flex flex-col items-center opacity-80">' +
              '  <div class="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center shadow"><span class="material-symbols-outlined text-[13px]">build</span></div>' +
              "</div>"
          });
        }
      });

    let route = null;
    if (selectedOrder && selectedTukang) {
      route = [
        window.TukangInMap.resolveCoords(selectedTukang, [-7.9522, 112.6135]),
        window.TukangInMap.resolveCoords(selectedOrder, [-7.9542, 112.6080])
      ];
    }

    const routeSummary =
      selectedOrder && selectedTukang
        ? selectedTukang.name.split(" ").slice(0, 2).join(" ") + " ➔ " + selectedOrder.shortLocation + " (" + selectedTukang.distanceKm + " km • ETA " + selectedTukang.etaMin + " Menit)"
        : "OpenStreetMap Malang Raya • " + state.tukangs.filter((t) => t.status === "standby").length + " Tukang Standby";

    const sumEl = document.getElementById(isLarge ? "fullscreenRouteSummary" : "radarRouteSummary");
    if (sumEl) sumEl.textContent = routeSummary;

    window.TukangInMap.renderMap(containerId, {
      center: window.TukangInMap.MALANG_CENTER,
      zoom: isLarge ? 15 : 14,
      interactive: true,
      zoomControl: true,
      zoomPosition: "bottomright",
      scrollWheelZoom: true,
      markers,
      route,
      fitBounds: markers.length >= 2,
      fitPadding: isLarge ? [50, 50] : [36, 36]
    });
  }

  function openFullscreenMap() {
    const modal = document.getElementById("mapModal");
    modal.classList.remove("hidden");
    renderRadarMap("fullscreenMapCanvas", true);
  }

  function simulateIncomingOrder() {
    const nextNum = 7824 + state.orders.length;
    const sample = {
      id: "#TI-" + nextNum,
      customerName: "Rendra Wijaya",
      room: "Kamar 301",
      timeAgo: "Baru saja",
      urgent: true,
      status: "waiting",
      address: "Kos Graha Brawijaya, Jl. Candi Panggung No. 9",
      shortLocation: "Candi Panggung",
      service: "Pasang Bracket TV 43 Inch & Rapikan Kabel",
      serviceIcon: "tv",
      note: "Dinding beton, butuh bor impact & waterpass",
      payment: "QRIS Instant (Lunas)",
      paymentPaid: true,
      price: 55000,
      assignedTukangId: null,
      mapPos: { x: 52, y: 24 }
    };
    state.orders.unshift(sample);
    selectedOrderId = sample.id;
    Store.saveState(state);
    showToast("Order simulasi " + sample.id + " masuk ke antrean!", "info");
    renderDispatchTab();
  }

  // ==================== TAB 2: RIWAYAT ORDER & AUDIT ====================
  function renderHistoryTab() {
    const completedOrders = state.orders.filter((o) => o.status === "completed");
    const completedLocal = completedOrders.length;
    const onDutyLocal = state.orders.filter((o) => o.status === "on_duty").length;
    const cancelledLocal = state.orders.filter((o) => o.status === "cancelled").length;
    const warrantyLocal = state.orders.filter((o) => o.status === "warranty").length;

    const totalCompleted = completedLocal;
    const totalAll = state.orders.length;
    const totalCancelled = cancelledLocal;
    const totalWarranty = warrantyLocal;
    const totalTurnover = completedOrders.reduce((acc, o) => acc + (Number(o.price) || 0), 0);
    const finishedOrCancelled = completedLocal + cancelledLocal;
    const successRate = finishedOrCancelled > 0 ? Math.round((completedLocal / finishedOrCancelled) * 100) + "%" : "0%";

    // Update Bento KPIs
    const kpiCompletedEl = document.getElementById("auditTotalCompleted");
    if (kpiCompletedEl) kpiCompletedEl.textContent = totalCompleted.toLocaleString("id-ID");
    const kpiTurnoverEl = document.getElementById("auditTurnoverVal");
    if (kpiTurnoverEl) kpiTurnoverEl.textContent = Store.formatRupiah(totalTurnover);
    const kpiRateEl = document.getElementById("auditSuccessRate");
    if (kpiRateEl) kpiRateEl.textContent = successRate;

    // Update Filter Tab Badges
    const cAll = document.getElementById("countFilterAll");
    const cComp = document.getElementById("countFilterCompleted");
    const cOnDuty = document.getElementById("countFilterOnDuty");
    const cCanc = document.getElementById("countFilterCancelled");
    const cWarr = document.getElementById("countFilterWarranty");
    if (cAll) cAll.textContent = totalAll.toLocaleString("id-ID");
    if (cComp) cComp.textContent = totalCompleted.toLocaleString("id-ID");
    if (cOnDuty) cOnDuty.textContent = String(onDutyLocal);
    if (cCanc) cCanc.textContent = String(totalCancelled);
    if (cWarr) cWarr.textContent = String(totalWarranty);

    // Date Chip styling
    document.querySelectorAll(".history-date-chip").forEach((chip) => {
      const isAct = chip.dataset.period === historyPeriod;
      if (isAct) {
        chip.className = "history-date-chip px-3 py-1.5 rounded-full bg-primary text-on-primary font-label-md text-label-md whitespace-nowrap active:scale-95 shadow-sm transition-all flex items-center gap-1";
      } else {
        chip.className = "history-date-chip px-3 py-1.5 rounded-full bg-surface-container-low text-on-surface-variant font-label-md text-label-md whitespace-nowrap active:scale-95 shadow-sm transition-all flex items-center gap-1";
      }
    });

    // Filter Tab styling
    document.querySelectorAll(".history-filter-pill").forEach((pill) => {
      const isAct = pill.dataset.filter === historyFilter;
      pill.classList.remove("bg-primary", "text-on-primary", "bg-surface-container", "text-on-surface-variant");
      if (isAct) {
        pill.classList.add("bg-primary", "text-on-primary");
      } else {
        pill.classList.add("bg-surface-container", "text-on-surface-variant");
      }
    });

    // Show non-waiting audit orders by default (or all matching filter/search)
    const periodOrder = { today: 1, "7days": 2, month: 3 };
    const maxPeriodRank = periodOrder[historyPeriod] || 3;

    const filtered = state.orders.filter((o) => {
      if (historyFilter === "all" && o.status === "waiting") return false;
      const matchStatus = historyFilter === "all" || o.status === historyFilter;
      const orderPeriodRank = periodOrder[o.period || "today"] || 1;
      const matchPeriod = orderPeriodRank <= maxPeriodRank;
      const q = historyQuery.trim().toLowerCase();
      const tukang = state.tukangs.find((t) => t.id === o.assignedTukangId);
      const matchQuery =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.service.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q) ||
        (tukang && tukang.name.toLowerCase().includes(q));
      return matchStatus && matchPeriod && matchQuery;
    });

    const footerCounter = document.getElementById("auditFooterCounter");
    if (footerCounter) {
      footerCounter.textContent =
        "Menampilkan " +
        filtered.length +
        " dari " +
        totalAll.toLocaleString("id-ID") +
        " riwayat transaksi Tukang-In Malang • Enkripsi Audit SHA-256 Aktif";
    }

    const listEl = document.getElementById("historyOrdersList");
    if (filtered.length === 0) {
      listEl.innerHTML =
        '<div class="bg-surface-container-lowest rounded-2xl p-6 text-center text-on-surface-variant font-body-sm shadow-sm flex flex-col items-center gap-2">' +
        '<span class="material-symbols-outlined text-[28px] text-outline">receipt_long</span>' +
        "<p>Tidak ada transaksi audit yang sesuai dengan filter.</p>" +
        "</div>";
      return;
    }

    listEl.innerHTML = filtered
      .map((o) => {
        const tukang = state.tukangs.find((t) => t.id === o.assignedTukangId);
        const dateLabel = o.dateLabel || o.timeAgo;
        const catTag = o.categoryTag || "Layanan";
        const catCls = o.categoryTagClass || "bg-primary-fixed text-on-primary-fixed";
        const serviceSub = o.serviceDetail || o.note || "Layanan Tukang-In Malang";

        // Status badge per type
        let badgeHtml = "";
        let idColor = "text-primary";
        if (o.status === "completed") {
          badgeHtml =
            '<span class="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0">' +
            '<span class="material-symbols-outlined text-[14px]">' + (o.statusIcon || "check_circle") + "</span>" +
            (o.statusBadge || "Selesai (Lunas)") +
            "</span>";
        } else if (o.status === "warranty") {
          badgeHtml =
            '<span class="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0">' +
            '<span class="material-symbols-outlined text-[14px]">shield</span>' +
            (o.statusBadge || "Klaim Diproses") +
            "</span>";
        } else if (o.status === "cancelled") {
          idColor = "text-on-surface-variant";
          badgeHtml =
            '<span class="px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0">' +
            '<span class="material-symbols-outlined text-[14px]">cancel</span>Dibatalkan</span>';
        } else if (o.status === "on_duty") {
          badgeHtml =
            '<span class="px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0">' +
            '<span class="material-symbols-outlined text-[14px]">engineering</span>On-Duty</span>';
        } else {
          badgeHtml =
            '<span class="px-2.5 py-1 rounded-full bg-surface-variant text-on-surface-variant font-label-sm text-label-sm font-bold shrink-0">Menunggu</span>';
        }

        // Subtitle tone
        const subClass =
          o.status === "warranty"
            ? "text-tertiary font-medium"
            : o.status === "cancelled"
            ? "text-error"
            : "text-on-surface-variant";

        // Middle Row: Handyman / Refund summary
        let middleRowHtml = "";
        if (o.status === "cancelled") {
          middleRowHtml =
            '<div class="flex items-center justify-between px-1 gap-2">' +
            '  <div class="flex items-center gap-2 min-w-0">' +
            '    <div class="w-8 h-8 rounded-full bg-error-container text-on-error-container flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[18px]">currency_exchange</span></div>' +
            '    <div class="flex flex-col min-w-0">' +
            '      <span class="font-label-md text-label-md text-on-surface">Refund Berhasil</span>' +
            '      <span class="font-body-sm text-body-sm text-on-surface-variant truncate">' + (o.refundChannel || "Auto-credited ke saldo pelanggan") + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col items-end shrink-0">' +
            '    <span class="font-headline-sm text-headline-sm text-error font-extrabold">' + Store.formatRupiah(o.price) + "</span>" +
            '    <span class="font-label-sm text-label-sm text-on-surface-variant">100% Pengembalian</span>' +
            "  </div>" +
            "</div>";
        } else if (o.status === "warranty") {
          middleRowHtml =
            '<div class="flex items-center justify-between px-1 gap-2">' +
            '  <div class="flex items-center gap-2 min-w-0">' +
            '    <div class="w-8 h-8 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[18px]">handyman</span></div>' +
            '    <div class="flex flex-col min-w-0">' +
            '      <span class="font-label-md text-label-md text-on-surface truncate">' + (tukang ? tukang.name : "Mitra Garansi") + "</span>" +
            '      <span class="font-body-sm text-body-sm text-on-surface-variant truncate">' + (o.warrantySchedule || "Jadwal ulang diproses") + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col items-end shrink-0">' +
            '    <span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-semibold">Gratis Biaya Garansi</span>' +
            '    <span class="font-body-sm text-body-sm text-outline mt-0.5">Biaya awal: ' + Store.formatRupiah(o.price) + "</span>" +
            "  </div>" +
            "</div>";
        } else {
          const isPro = tukang && tukang.badge === "PRO";
          const avatarBg = isPro
            ? "bg-secondary-container text-on-secondary-container"
            : "bg-surface-container-high text-primary";
          const roleIcon = tukang ? (tukang.specialtyIcon === "bolt" ? "bolt" : "engineering") : "person_search";
          middleRowHtml =
            '<div class="flex items-center justify-between px-1 gap-2">' +
            '  <div class="flex items-center gap-2 min-w-0">' +
            '    <div class="w-8 h-8 rounded-full ' + avatarBg + ' flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[18px]">' + roleIcon + "</span></div>" +
            '    <div class="flex flex-col min-w-0">' +
            '      <div class="flex items-center gap-1">' +
            '        <span class="font-label-md text-label-md text-on-surface truncate">' + (tukang ? tukang.name : "Belum di-assign") + "</span>" +
            (tukang && tukang.badge
              ? '<span class="px-1.5 py-0.5 rounded-full ' + (tukang.badgeClass || "bg-primary text-on-primary") + ' font-label-sm text-[10px] shrink-0">' + tukang.badge + "</span>"
              : "") +
            "      </div>" +
            '      <span class="font-body-sm text-body-sm text-on-surface-variant truncate">' + (tukang ? (tukang.roleSubtitle || "Rating " + tukang.rating) : "Menunggu penugasan") + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col items-end shrink-0">' +
            '    <span class="font-body-sm text-body-sm ' + (o.paymentPaid ? "text-secondary font-medium" : "text-on-surface-variant") + '">' + (o.paymentShort || o.payment) + "</span>" +
            '    <span class="font-headline-sm text-headline-sm text-on-surface font-extrabold">' + Store.formatRupiah(o.price) + "</span>" +
            (o.paymentSubNote
              ? '<span class="font-label-sm text-label-sm text-secondary flex items-center gap-0.5">' + o.paymentSubNote + "</span>"
              : "") +
            "  </div>" +
            "</div>";
        }

        // Action Buttons per status
        let actionsHtml = "";
        if (o.status === "completed") {
          actionsHtml =
            '<div class="grid grid-cols-2 gap-2 pt-1">' +
            '  <button type="button" data-action="invoice" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-surface-container text-primary font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">receipt</span>Lihat Invoice</button>' +
            '  <button type="button" data-action="print" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-primary text-on-primary font-label-md text-label-md flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">print</span>Cetak Bukti</button>' +
            "</div>";
        } else if (o.status === "warranty") {
          actionsHtml =
            '<div class="grid grid-cols-2 gap-2 pt-1">' +
            '  <button type="button" data-action="warranty" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">priority_high</span>Tinjau Komplain</button>' +
            '  <button type="button" data-action="invoice" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">description</span>Detail Invoice</button>' +
            "</div>";
        } else if (o.status === "cancelled") {
          actionsHtml =
            '<div class="grid grid-cols-2 gap-2 pt-1">' +
            '  <button type="button" data-action="cancel-log" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">history_edu</span>Log Pembatalan</button>' +
            '  <button type="button" data-action="refund" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-surface-container-high text-primary font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">forward_to_inbox</span>Bukti Refund</button>' +
            "</div>";
        } else {
          actionsHtml =
            '<div class="grid grid-cols-2 gap-2 pt-1">' +
            '  <button type="button" data-action="invoice" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-surface-container text-primary font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">receipt</span>Detail Order</button>' +
            '  <button type="button" data-action="complete" data-order-id="' + o.id + '" class="history-action-btn h-10 rounded-lg bg-secondary text-on-secondary font-label-md text-label-md flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-transform"><span class="material-symbols-outlined text-[16px]">check_circle</span>Tandai Selesai</button>' +
            "</div>";
        }

        const pinBg = o.status === "cancelled" ? "bg-surface-container-high text-on-surface-variant" : "bg-primary-container text-on-primary";

        return (
          '<article class="order-card flex flex-col p-4 rounded-2xl bg-surface-container-lowest shadow-sm hover:shadow-md transition-shadow gap-3">' +
          '  <div class="flex items-center justify-between gap-2">' +
          '    <div class="flex items-center gap-1.5 min-w-0">' +
          '      <span class="font-label-lg text-label-lg font-extrabold ' + idColor + '">' + o.id + "</span>" +
          '      <span class="text-outline-variant">•</span>' +
          '      <span class="font-body-sm text-body-sm text-on-surface-variant truncate">' + dateLabel + "</span>" +
          "    </div>" +
          badgeHtml +
          "  </div>" +
          '  <div class="flex flex-col p-3 rounded-xl bg-surface-container-low gap-2">' +
          '    <div class="flex items-start justify-between gap-2">' +
          '      <div class="flex flex-col min-w-0">' +
          '        <span class="font-headline-sm text-headline-sm text-on-surface font-semibold truncate">' + o.service + "</span>" +
          '        <span class="font-body-sm text-body-sm ' + subClass + ' truncate">' + serviceSub + "</span>" +
          "      </div>" +
          '      <span class="px-2 py-0.5 rounded ' + catCls + ' font-label-sm text-label-sm shrink-0">' + catTag + "</span>" +
          "    </div>" +
          '    <div class="flex items-center gap-2 pt-1">' +
          '      <div class="w-7 h-7 rounded-full ' + pinBg + ' flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[15px]">home_pin</span></div>' +
          '      <div class="flex flex-col min-w-0">' +
          '        <span class="font-label-md text-label-md text-on-surface truncate">' + o.customerName + (o.room ? " (" + o.room + ")" : "") + "</span>" +
          '        <span class="font-body-sm text-body-sm text-on-surface-variant truncate">' + o.address + "</span>" +
          "      </div>" +
          "    </div>" +
          "  </div>" +
          middleRowHtml +
          actionsHtml +
          "</article>"
        );
      })
      .join("");

    listEl.querySelectorAll(".history-action-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const orderId = btn.dataset.orderId;
        const action = btn.dataset.action;
        if (action === "print") {
          showToast("Bukti transaksi " + orderId + " siap dicetak / disimpan PDF.", "success");
          openOrderDetailModal(orderId, "invoice");
        } else if (action === "refund") {
          showToast("Bukti refund " + orderId + " berhasil dibuka.", "info");
          openOrderDetailModal(orderId, "refund");
        } else if (action === "complete") {
          const order = state.orders.find((x) => x.id === orderId);
          if (order) {
            const t = state.tukangs.find((x) => x.id === order.assignedTukangId);
            order.status = "completed";
            order.statusBadge = "Selesai (Lunas)";
            order.statusIcon = "check_circle";
            if (t) {
              t.status = "standby";
              t.completedTasks += 1;
              t.busyNote = "";
            }
            Store.saveState(state);
            showToast("Order " + orderId + " berhasil ditandai Selesai!", "success");
            renderHistoryTab();
          }
        } else {
          openOrderDetailModal(orderId, action);
        }
      });
    });
  }

  function openOrderDetailModal(orderId, mode) {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    const tukang = state.tukangs.find((t) => t.id === order.assignedTukangId);
    const body = document.getElementById("orderDetailBody");

    const modeTitle =
      mode === "warranty"
        ? "Tinjauan Klaim Garansi 48 Jam"
        : mode === "cancel-log"
        ? "Log Audit Pembatalan"
        : mode === "refund"
        ? "Bukti Pengembalian Dana (Refund)"
        : "Invoice & Ringkasan Audit";

    body.innerHTML =
      '<div class="flex items-center justify-between gap-2">' +
      '  <div>' +
      '    <span class="font-label-sm text-label-sm text-primary uppercase">' + modeTitle + "</span>" +
      '    <h3 class="font-headline-md text-headline-md text-on-surface">' + order.id + " • " + order.customerName + "</h3>" +
      "  </div>" +
      '  <span class="font-headline-sm text-headline-sm ' + (order.status === "cancelled" ? "text-error" : "text-primary") + ' font-extrabold">' + Store.formatRupiah(order.price) + "</span>" +
      "</div>" +
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2 text-body-sm">' +
      '  <p><strong>Jadwal / Waktu:</strong> ' + (order.scheduleLabel || order.dateLabel || order.timeAgo) + "</p>" +
      '  <p><strong>Layanan:</strong> ' + order.service + (order.serviceModeLabel ? ' <span class="px-1.5 py-0.5 rounded bg-primary-fixed text-on-primary-fixed text-[10px] font-bold">' + order.serviceModeLabel + "</span>" : "") + "</p>" +
      '  <p><strong>Lokasi:</strong> ' + order.address + (order.roomPosition || order.room ? " (" + (order.roomPosition || order.room) + ")" : "") + "</p>" +
      (order.dropoffFullLabel ? '<p><strong>Penyerahan Barang:</strong> ' + order.dropoffFullLabel + (order.insuranceEnabled ? ' • <span class="text-secondary font-bold">Asuransi Aktif</span>' : "") + "</p>" : "") +
      '  <p><strong>Pembayaran:</strong> ' + order.payment + (order.paymentSubNote ? " (" + order.paymentSubNote + ")" : "") + "</p>" +
      '  <p><strong>Mitra Tukang:</strong> ' + (tukang ? tukang.name + " • " + tukang.phone : "Tidak ada mitra") + "</p>" +
      (order.guidePhotoDataUrl
        ? '<div class="flex items-center gap-2.5 bg-surface-container-lowest p-2 rounded-lg border border-outline-variant/40">' +
          '  <img src="' + order.guidePhotoDataUrl + '" alt="Foto Panduan" class="w-16 h-16 rounded-lg object-cover shrink-0 border border-outline-variant/40" />' +
          '  <div class="flex flex-col min-w-0">' +
          '    <span class="font-label-sm text-on-surface font-bold">Foto Kardus / Buku Panduan</span>' +
          '    <span class="text-[11px] text-on-surface-variant truncate">' + (order.guidePhotoName || "panduan-customer.jpg") + "</span>" +
          "  </div>" +
          "</div>"
        : "") +
      (order.proofBeforePhoto || order.proofAfterPhoto
        ? '<div class="bg-surface-container-lowest p-2.5 rounded-lg border border-secondary/30 flex flex-col gap-1.5">' +
          '  <span class="font-label-sm text-secondary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[15px]">verified</span>Bukti Foto Hasil Kerja Tukang</span>' +
          '  <div class="grid grid-cols-2 gap-2">' +
          (order.proofBeforePhoto
            ? '<div class="relative rounded-lg overflow-hidden border border-outline-variant/40 h-24"><img src="' + order.proofBeforePhoto + '" alt="Foto Sebelum" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-inverse-surface/80 text-inverse-on-surface text-[9px] font-bold">Sebelum</span></div>'
            : "") +
          (order.proofAfterPhoto
            ? '<div class="relative rounded-lg overflow-hidden border border-secondary/50 h-24"><img src="' + order.proofAfterPhoto + '" alt="Foto Sesudah" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">Sesudah</span></div>'
            : "") +
          "  </div>" +
          "</div>"
        : "") +
      (order.note ? '<p class="italic text-on-surface-variant bg-surface-container-lowest p-2 rounded-lg"><strong>Catatan Audit:</strong> ' + order.note + "</p>" : "") +
      "</div>" +
      '<div class="flex flex-col gap-2 pt-1">' +
      (order.status === "waiting"
        ? '<button type="button" id="modalGoDispatchBtn" class="w-full min-h-[44px] rounded-xl bg-primary text-on-primary font-label-lg text-label-lg">Pilih &amp; Dispatch Sekarang</button>'
        : "") +
      (order.status === "on_duty"
        ? '<button type="button" id="modalMarkDoneBtn" class="w-full min-h-[44px] rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg">Tandai Pekerjaan Selesai</button>'
        : "") +
      (order.status === "warranty"
        ? '<button type="button" id="modalResolveWarrantyBtn" class="w-full min-h-[44px] rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg">Selesaikan Klaim Garansi</button>'
        : "") +
      (order.status === "waiting" || order.status === "on_duty"
        ? '<button type="button" id="modalCancelOrderBtn" class="w-full min-h-[42px] rounded-xl bg-error-container text-on-error-container font-label-md text-label-md">Batalkan Order</button>'
        : "") +
      "</div>";

    const modal = document.getElementById("orderDetailModal");
    modal.classList.remove("hidden");

    const goBtn = document.getElementById("modalGoDispatchBtn");
    if (goBtn) {
      goBtn.addEventListener("click", () => {
        modal.classList.add("hidden");
        window.location.href = "./order-detail.html?id=" + encodeURIComponent(order.id);
      });
    }

    const doneBtn = document.getElementById("modalMarkDoneBtn");
    if (doneBtn) {
      doneBtn.addEventListener("click", () => {
        order.status = "completed";
        order.statusBadge = "Selesai (Lunas)";
        order.statusIcon = "check_circle";
        if (tukang) {
          tukang.status = "standby";
          tukang.completedTasks += 1;
          tukang.busyNote = "";
        }
        Store.saveState(state);
        modal.classList.add("hidden");
        showToast("Order " + order.id + " ditandai Selesai!", "success");
        renderHistoryTab();
      });
    }

    const resolveWarrantyBtn = document.getElementById("modalResolveWarrantyBtn");
    if (resolveWarrantyBtn) {
      resolveWarrantyBtn.addEventListener("click", () => {
        order.status = "completed";
        order.statusBadge = "Garansi Selesai";
        order.statusIcon = "verified";
        order.note = "Revisi garansi 48 jam telah diselesaikan oleh mitra.";
        Store.saveState(state);
        modal.classList.add("hidden");
        showToast("Klaim garansi " + order.id + " berhasil diselesaikan!", "success");
        renderHistoryTab();
      });
    }

    const cancelBtn = document.getElementById("modalCancelOrderBtn");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        order.status = "cancelled";
        order.statusBadge = "Dibatalkan";
        order.refundChannel = "Auto-refund diproses admin";
        if (tukang) {
          tukang.status = "standby";
          tukang.busyNote = "";
        }
        Store.saveState(state);
        modal.classList.add("hidden");
        showToast("Order " + order.id + " dibatalkan.", "error");
        renderHistoryTab();
      });
    }
  }

  // ==================== TAB 3: KELOLA TUKANG ====================
  function renderMitraTab() {
    const standbyLocal = state.tukangs.filter((t) => t.status === "standby").length;
    const busyLocal = state.tukangs.filter((t) => t.status === "busy").length;
    const offlineLocal = state.tukangs.filter((t) => t.status === "offline").length;

    const totalDisplay = state.tukangs.length;
    const standbyDisplay = standbyLocal;
    const busyDisplay = busyLocal;
    const offlineDisplay = offlineLocal;

    document.getElementById("mitraStatTotal").textContent = String(totalDisplay);
    document.getElementById("mitraStatStandby").textContent = standbyDisplay + " Org";
    document.getElementById("mitraStatBusy").textContent = busyDisplay + " Task";

    const cAll = document.getElementById("chipMitraAll");
    const cStandby = document.getElementById("chipMitraStandby");
    const cBusy = document.getElementById("chipMitraBusy");
    const cOffline = document.getElementById("chipMitraOffline");
    if (cAll) cAll.textContent = String(totalDisplay);
    if (cStandby) cStandby.textContent = String(standbyDisplay);
    if (cBusy) cBusy.textContent = String(busyDisplay);
    if (cOffline) cOffline.textContent = String(offlineDisplay);

    document.querySelectorAll(".mitra-filter-pill").forEach((pill) => {
      const isAct = pill.dataset.filter === mitraFilter;
      pill.classList.remove("bg-primary", "text-on-primary", "shadow-sm", "bg-surface-container-low", "text-on-surface-variant", "hover:bg-surface-container");
      if (isAct) {
        pill.classList.add("bg-primary", "text-on-primary", "shadow-sm");
      } else {
        pill.classList.add("bg-surface-container-low", "text-on-surface-variant", "hover:bg-surface-container");
      }
    });

    const q = mitraQuery.trim().toLowerCase();
    const filtered = state.tukangs.filter((t) => {
      const matchStatus = mitraFilter === "all" || t.status === mitraFilter;
      const skillsArr = Array.isArray(t.skills) ? t.skills : [];
      const areasArr = Array.isArray(t.serviceAreas) ? t.serviceAreas : [];
      const matchSkill =
        mitraSkillFilter === "all" ||
        skillsArr.includes(mitraSkillFilter) ||
        (t.specialty || "").toLowerCase().includes(mitraSkillFilter.toLowerCase());
      const matchMoving = !mitraMovingOnly || !!t.supportsMoving;
      const matchQuery =
        !q ||
        t.name.toLowerCase().includes(q) ||
        (t.specialty || "").toLowerCase().includes(q) ||
        skillsArr.join(" ").toLowerCase().includes(q) ||
        areasArr.join(" ").toLowerCase().includes(q) ||
        (t.equipment || "").toLowerCase().includes(q) ||
        (t.vehicle || "").toLowerCase().includes(q) ||
        (t.area || "").toLowerCase().includes(q);
      return matchStatus && matchSkill && matchMoving && matchQuery;
    });

    const listEl = document.getElementById("mitraListContainer");
    if (filtered.length === 0) {
      listEl.innerHTML =
        '<div class="bg-surface-container-lowest rounded-xl p-6 text-center text-on-surface-variant font-body-sm shadow-sm flex flex-col items-center gap-2">' +
        '<span class="material-symbols-outlined text-[28px] text-outline">engineering</span>' +
        "<p>Tidak ada tukang sesuai pencarian atau filter.</p>" +
        "</div>";
      return;
    }

    listEl.innerHTML = filtered
      .map((t, idx) => {
        const vehicle = t.vehicle || "Motor Operasional • Malang";
        const wallet = Store.formatRupiah(t.walletBalance || 0);
        const standbyZone = t.standbyZone || (t.distanceKm + " km (" + t.area + ")");

        if (t.status === "offline") {
          return (
            '<div class="mitra-item bg-surface-container-lowest/85 rounded-xl p-space-md shadow-sm relative flex flex-col gap-space-sm transition-all opacity-90 hover:opacity-100">' +
            '  <div class="flex items-start justify-between gap-space-sm">' +
            '    <div class="flex items-center gap-space-sm min-w-0">' +
            '      <div class="relative w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 bg-surface-container text-on-surface-variant font-headline-sm font-bold">' +
            t.initials +
            '        <span class="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-outline ring-2 ring-surface-container-lowest"></span>' +
            "      </div>" +
            '      <div class="min-w-0">' +
            '        <div class="flex items-center gap-1">' +
            '          <h3 class="font-headline-sm text-headline-sm text-on-surface truncate">' + t.name + "</h3>" +
            (t.verified ? '<span class="material-symbols-outlined text-outline text-[16px]">verified</span>' : "") +
            "        </div>" +
            '        <p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 truncate">' +
            '          <span class="material-symbols-outlined text-[14px]">two_wheeler</span> ' + vehicle +
            "        </p>" +
            "      </div>" +
            "    </div>" +
            '    <span class="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm flex items-center gap-1 flex-shrink-0">' +
            '      <span class="w-1.5 h-1.5 rounded-full bg-outline"></span> OFFLINE' +
            "    </span>" +
            "  </div>" +
            '  <div class="bg-surface-container/60 p-space-sm rounded-lg flex items-center gap-2">' +
            '    <span class="material-symbols-outlined text-[18px] text-outline shrink-0">bedtime</span>' +
            '    <p class="font-body-sm text-body-sm text-on-surface-variant">' + (t.offlineReason || "Sedang istirahat / shift non-aktif") + "</p>" +
            "  </div>" +
            '  <div class="flex items-center justify-between pt-1 gap-2">' +
            '    <div class="flex items-center gap-3 font-body-sm text-body-sm min-w-0">' +
            '      <span class="flex items-center gap-1 text-on-surface-variant shrink-0"><span class="material-symbols-outlined icon-filled text-tertiary text-[14px]">star</span> ' + t.rating + " (" + t.completedTasks + " task)</span>" +
            '      <span class="text-outline text-label-sm truncate">' + t.specialty + "</span>" +
            "    </div>" +
            '    <button type="button" data-tukang-action="detail" data-tukang-id="' + t.id + '" class="tukang-card-btn px-3 py-1.5 rounded-lg bg-surface-container text-on-surface-variant font-label-sm text-label-sm hover:text-primary transition-colors shrink-0">Log Aktivitas</button>' +
            "  </div>" +
            "</div>"
          );
        }

        if (t.status === "busy") {
          return (
            '<div class="mitra-item bg-surface-container-lowest rounded-xl p-space-md shadow-sm relative flex flex-col gap-space-sm transition-all hover:shadow-md">' +
            '  <div class="flex items-start justify-between gap-space-sm">' +
            '    <div class="flex items-center gap-space-sm min-w-0">' +
            '      <div class="relative w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ' + (t.avatarBg || "bg-tertiary-fixed text-tertiary") + ' font-headline-sm font-bold">' +
            t.initials +
            '        <span class="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-tertiary-container ring-2 ring-surface-container-lowest"></span>' +
            "      </div>" +
            '      <div class="min-w-0">' +
            '        <div class="flex items-center gap-1">' +
            '          <h3 class="font-headline-sm text-headline-sm text-on-surface truncate">' + t.name + "</h3>" +
            (t.verified ? '<span class="material-symbols-outlined text-secondary text-[16px]" title="KTP &amp; SKCK Terverifikasi">verified</span>' : "") +
            "        </div>" +
            '        <p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 truncate">' +
            '          <span class="material-symbols-outlined text-[14px]">two_wheeler</span> ' + vehicle +
            "        </p>" +
            "      </div>" +
            "    </div>" +
            '    <span class="px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm flex items-center gap-1 flex-shrink-0">' +
            '      <span class="w-1.5 h-1.5 rounded-full bg-tertiary"></span> ON DUTY' +
            "    </span>" +
            "  </div>" +
            '  <div class="bg-surface-container-high/60 p-space-sm rounded-lg flex flex-col gap-1">' +
            '    <div class="flex items-center justify-between gap-2">' +
            '      <span class="font-label-sm text-label-sm text-tertiary font-bold flex items-center gap-1 truncate"><span class="material-symbols-outlined text-[14px]">build_circle</span> ' + (t.activeTaskCode || "Tugas Lapangan Aktif") + "</span>" +
            '      <span class="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-0.5 shrink-0"><span class="material-symbols-outlined text-[14px]">timer</span> ' + (t.busyNote || "On-Duty") + "</span>" +
            "    </div>" +
            '    <p class="font-body-sm text-body-sm text-on-surface flex items-center gap-1 truncate"><span class="material-symbols-outlined text-[14px] text-outline">location_on</span> ' + (t.activeTaskLocation || "Area " + t.area) + "</p>" +
            "  </div>" +
            '  <div class="grid grid-cols-3 gap-1 py-1 font-body-sm text-body-sm text-on-surface-variant">' +
            '    <div class="flex flex-col">' +
            '      <span class="font-label-sm text-label-sm text-outline">Rating &amp; Order</span>' +
            '      <span class="font-label-md text-label-md text-on-surface flex items-center gap-0.5"><span class="material-symbols-outlined icon-filled text-tertiary text-[15px]">star</span> ' + t.rating + ' <span class="text-outline-variant font-normal">(' + t.completedTasks + ")</span></span>" +
            "    </div>" +
            '    <div class="flex flex-col">' +
            '      <span class="font-label-sm text-label-sm text-outline">Status OTW</span>' +
            '      <span class="font-label-md text-label-md text-tertiary flex items-center gap-0.5 truncate"><span class="material-symbols-outlined text-[14px]">near_me</span> Pengerjaan</span>' +
            "    </div>" +
            '    <div class="flex flex-col text-right">' +
            '      <span class="font-label-sm text-label-sm text-outline">Dompet Tukang</span>' +
            '      <span class="font-label-md text-label-md text-on-surface font-bold">' + wallet + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="grid grid-cols-2 gap-space-sm pt-1">' +
            '    <button type="button" data-tukang-action="detail" data-tukang-id="' + t.id + '" class="tukang-card-btn h-10 px-3 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md hover:bg-surface-container-high transition-colors flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">badge</span> Detail Profil</button>' +
            '    <button type="button" data-tukang-action="gps" data-tukang-id="' + t.id + '" class="tukang-card-btn h-10 px-3 rounded-lg bg-surface-container-highest text-primary font-label-md text-label-md hover:bg-primary hover:text-on-primary transition-all flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">share_location</span> Pantau GPS</button>' +
            "  </div>" +
            "</div>"
          );
        }

        // Standby Card
        const isFirstStandby = idx === 0;
        const skillTags = (Array.isArray(t.skills) && t.skills.length ? t.skills : [t.specialty || "Servis Umum"])
          .slice(0, 3)
          .map(
            (s) =>
              '<span class="px-2 py-0.5 rounded-md bg-primary-fixed/60 text-on-primary-fixed font-label-sm text-[10px]">' +
              s +
              "</span>"
          )
          .join("");
        const extraSkillsCount = Array.isArray(t.skills) && t.skills.length > 3 ? t.skills.length - 3 : 0;
        const movingBadge = t.supportsMoving
          ? '<span class="px-2 py-0.5 rounded-md bg-secondary-container/70 text-on-secondary-container font-label-sm text-[10px] inline-flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">local_shipping</span>Bongkar/Pindah</span>'
          : "";
        const baseRateStr = Store.formatRupiah(t.baseRate || 35000);
        const rightBtnHtml = isFirstStandby
          ? '<button type="button" data-tukang-action="dispatch" data-tukang-id="' + t.id + '" class="tukang-card-btn h-10 px-3 rounded-lg bg-primary text-on-primary font-label-lg text-label-lg shadow-sm hover:bg-surface-tint active:scale-[0.98] transition-all flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">send</span> Tugaskan Cepat</button>'
          : '<button type="button" data-tukang-action="shift" data-tukang-id="' + t.id + '" class="tukang-card-btn h-10 px-3 rounded-lg bg-surface-container text-on-surface-variant font-label-md text-label-md hover:bg-surface-container-high transition-colors flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">sync_alt</span> Ubah Shift</button>';

        return (
          '<div class="mitra-item bg-surface-container-lowest rounded-xl p-space-md shadow-sm relative flex flex-col gap-space-sm transition-all hover:shadow-md">' +
          '  <div class="flex items-start justify-between gap-space-sm">' +
          '    <div class="flex items-center gap-space-sm min-w-0">' +
          '      <div class="relative w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ' + (t.avatarBg || "bg-primary-fixed text-primary") + ' font-headline-sm font-bold">' +
          t.initials +
          '        <span class="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-secondary ring-2 ring-surface-container-lowest"></span>' +
          "      </div>" +
          '      <div class="min-w-0">' +
          '        <div class="flex items-center gap-1">' +
          '          <h3 class="font-headline-sm text-headline-sm text-on-surface truncate">' + t.name + "</h3>" +
          (t.verified
            ? '<span class="material-symbols-outlined text-secondary text-[16px]" title="KTP &amp; SKCK Terverifikasi">verified</span>'
            : '<span class="px-1.5 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed text-[9px] font-bold">BARU</span>') +
          "        </div>" +
          '        <p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 truncate">' +
          '          <span class="material-symbols-outlined text-[14px]">two_wheeler</span> ' + vehicle +
          "        </p>" +
          "      </div>" +
          "    </div>" +
          '    <span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm flex items-center gap-1 flex-shrink-0">' +
          '      <span class="w-1.5 h-1.5 rounded-full bg-secondary animate-pulse"></span> STANDBY' +
          "    </span>" +
          "  </div>" +
          '  <div class="bg-surface-container-low p-space-sm rounded-lg flex flex-col gap-1.5">' +
          '    <div class="flex flex-wrap items-center gap-1">' +
          skillTags +
          (extraSkillsCount > 0 ? '<span class="px-1.5 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-label-sm text-[10px]">+' + extraSkillsCount + "</span>" : "") +
          movingBadge +
          "    </div>" +
          '    <p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 truncate">' +
          '      <span class="material-symbols-outlined text-[14px]">' + (t.equipmentIcon || "home_repair_service") + "</span> " + (t.equipment || "Alat standar Tukang-In lengkap") +
          "    </p>" +
          "  </div>" +
          '  <div class="grid grid-cols-3 gap-1 py-1 font-body-sm text-body-sm text-on-surface-variant">' +
          '    <div class="flex flex-col">' +
          '      <span class="font-label-sm text-label-sm text-outline">Tarif Dasar</span>' +
          '      <span class="font-label-md text-label-md text-primary font-bold">' + baseRateStr + "</span>" +
          "    </div>" +
          '    <div class="flex flex-col">' +
          '      <span class="font-label-sm text-label-sm text-outline">Area Layanan</span>' +
          '      <span class="font-label-md text-label-md text-on-surface truncate flex items-center gap-0.5"><span class="material-symbols-outlined text-primary text-[14px]">pin_drop</span> ' + standbyZone + "</span>" +
          "    </div>" +
          '    <div class="flex flex-col text-right">' +
          '      <span class="font-label-sm text-label-sm text-outline">Dompet Tukang</span>' +
          '      <span class="font-label-md text-label-md text-secondary font-bold">' + wallet + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <div class="grid grid-cols-2 gap-space-sm pt-1">' +
          '    <button type="button" data-tukang-action="detail" data-tukang-id="' + t.id + '" class="tukang-card-btn h-10 px-3 rounded-lg bg-surface-container text-primary font-label-md text-label-md hover:bg-surface-container-high transition-colors flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">account_balance_wallet</span> ' + (isFirstStandby ? "Detail &amp; Saldo" : "Detail Profil") + "</button>" +
          rightBtnHtml +
          "  </div>" +
          "</div>"
        );
      })
      .join("");

    listEl.querySelectorAll(".tukang-card-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.tukangId;
        const action = btn.dataset.tukangAction;
        const t = state.tukangs.find((x) => x.id === id);
        if (!t) return;

        if (action === "dispatch") {
          selectedTukangId = t.id;
          showToast(t.name + " dipilih untuk penugasan cepat!", "info");
          switchTab("dispatch-live");
        } else if (action === "gps") {
          openFullscreenMap();
        } else if (action === "shift") {
          t.status = "offline";
          t.offlineReason = "Shift dihentikan sementara oleh Admin";
          Store.saveState(state);
          showToast(t.name + " dipindahkan ke status Offline.", "info");
          renderMitraTab();
        } else {
          openTukangDetailModal(t.id);
        }
      });
    });
  }

  function openTukangDetailModal(tukangId) {
    const t = state.tukangs.find((x) => x.id === tukangId);
    if (!t) return;

    const statusBadge =
      t.status === "standby"
        ? '<span class="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm">STANDBY</span>'
        : t.status === "busy"
        ? '<span class="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-label-sm">ON DUTY</span>'
        : '<span class="px-2.5 py-1 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm">OFFLINE</span>';

    const body = document.getElementById("tukangDetailBody");
    body.innerHTML =
      '<div class="flex items-center justify-between gap-2">' +
      '  <div class="flex items-center gap-3">' +
      '    <div class="w-12 h-12 rounded-full ' + (t.avatarBg || "bg-primary-fixed text-primary") + ' font-headline-sm font-bold flex items-center justify-center shrink-0">' + t.initials + "</div>" +
      '    <div>' +
      '      <h3 class="font-headline-sm text-headline-sm text-on-surface">' + t.name + "</h3>" +
      '      <p class="font-body-sm text-body-sm text-on-surface-variant">' + (t.vehicle || "Motor Operasional") + "</p>" +
      "    </div>" +
      "  </div>" +
      statusBadge +
      "</div>" +
      '<div class="grid grid-cols-2 gap-2">' +
      '  <div class="bg-surface-container-low rounded-xl p-3">' +
      '    <p class="font-label-sm text-label-sm text-outline">Dompet Tukang</p>' +
      '    <p class="font-headline-sm text-headline-sm text-secondary font-bold mt-0.5">' + Store.formatRupiah(t.walletBalance || 0) + "</p>" +
      "  </div>" +
      '  <div class="bg-surface-container-low rounded-xl p-3">' +
      '    <p class="font-label-sm text-label-sm text-outline">Rating &amp; Order</p>' +
      '    <p class="font-headline-sm text-headline-sm text-on-surface font-bold mt-0.5">★ ' + t.rating + " (" + t.completedTasks + ")</p>" +
      "  </div>" +
      "</div>" +
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2 text-body-sm">' +
      '  <p><strong>No. HP / WA:</strong> ' + t.phone + "</p>" +
      '  <p><strong>Tarif Dasar:</strong> <span class="text-primary font-bold">' + Store.formatRupiah(t.baseRate || 35000) + " / kunjungan</span></p>" +
      '  <p><strong>Area Layanan:</strong> ' + (Array.isArray(t.serviceAreas) && t.serviceAreas.length ? t.serviceAreas.join(", ") : t.area) + "</p>" +
      '  <p><strong>Opsi Bongkar/Pindah:</strong> ' + (t.supportsMoving ? '<span class="text-secondary font-bold">Tersedia ✓</span>' : "Tidak tersedia") + "</p>" +
      '  <div><strong>Keahlian Spesifik:</strong><div class="flex flex-wrap gap-1 mt-1">' +
      (Array.isArray(t.skills) && t.skills.length ? t.skills : [t.specialty || "Servis Umum"])
        .map((s) => '<span class="px-2 py-0.5 rounded-md bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px]">' + s + "</span>")
        .join("") +
      "  </div></div>" +
      '  <p><strong>Peralatan:</strong> ' + (t.equipment || "Lengkap") + "</p>" +
      '  <p><strong>Verifikasi:</strong> ' + (t.verified ? '<span class="text-secondary font-bold">Terverifikasi KTP &amp; SKCK ✓</span>' : '<span class="text-tertiary font-bold">Menunggu Verifikasi Admin</span>') + "</p>" +
      "</div>" +
      '<div class="flex flex-col gap-2 pt-1">' +
      (!t.verified
        ? '<button type="button" id="modalTukangVerifyBtn" class="w-full min-h-[44px] rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg flex items-center justify-center gap-1.5"><span class="material-symbols-outlined text-[18px]">verified</span>Verifikasi KTP &amp; Aktifkan PRO</button>'
        : "") +
      (t.status === "standby"
        ? '<button type="button" id="modalTukangDispatchBtn" class="w-full min-h-[44px] rounded-xl bg-primary text-on-primary font-label-lg text-label-lg">Tugaskan di Dispatch Live</button>' +
          '<button type="button" id="modalTukangOfflineBtn" class="w-full min-h-[42px] rounded-xl bg-surface-container-high text-on-surface-variant font-label-md text-label-md">Ubah ke Offline</button>'
        : '<button type="button" id="modalTukangStandbyBtn" class="w-full min-h-[44px] rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg">Aktifkan Status Standby</button>') +
      "</div>";

    const modal = document.getElementById("tukangDetailModal");
    modal.classList.remove("hidden");

    const verifyBtn = document.getElementById("modalTukangVerifyBtn");
    if (verifyBtn) {
      verifyBtn.addEventListener("click", () => {
        t.verified = true;
        t.badge = "PRO";
        t.badgeClass = "bg-primary text-on-primary";
        t.roleSubtitle = "Pro Tukang Terverifikasi";
        Store.saveState(state);
        modal.classList.add("hidden");
        showToast(t.name + " berhasil diverifikasi sebagai Mitra PRO Tukang-In!", "success");
        renderMitraTab();
      });
    }

    const dispBtn = document.getElementById("modalTukangDispatchBtn");
    if (dispBtn) {
      dispBtn.addEventListener("click", () => {
        selectedTukangId = t.id;
        modal.classList.add("hidden");
        switchTab("dispatch-live");
      });
    }
    const offBtn = document.getElementById("modalTukangOfflineBtn");
    if (offBtn) {
      offBtn.addEventListener("click", () => {
        t.status = "offline";
        t.offlineReason = "Shift non-aktif sementara oleh Admin";
        Store.saveState(state);
        modal.classList.add("hidden");
        showToast(t.name + " diubah ke Offline.", "info");
        renderMitraTab();
      });
    }
    const stbyBtn = document.getElementById("modalTukangStandbyBtn");
    if (stbyBtn) {
      stbyBtn.addEventListener("click", () => {
        t.status = "standby";
        t.busyNote = "";
        t.activeTaskCode = "";
        t.offlineReason = "";
        Store.saveState(state);
        modal.classList.add("hidden");
        showToast(t.name + " sekarang aktif & STANDBY!", "success");
        renderMitraTab();
      });
    }
  }

  // ==================== TAB 4: PENGATURAN ====================
  function renderSettingsTab() {
    document.getElementById("settingsAdminInitials").textContent = session.avatarInitials || "RP";
    document.getElementById("settingsAdminName").textContent = session.name;
    document.getElementById("settingsAdminEmail").textContent = session.email + " • " + (session.phone || "-");
    document.getElementById("toggleAutoRefresh").checked = !!state.settings.autoRefresh;
    document.getElementById("toggleUrgentSound").checked = !!state.settings.urgentSound;
  }

  // ==================== NOTIFICATIONS SHEET ====================
  function renderNotificationsSheet() {
    const list = document.getElementById("notificationsList");
    if (state.notifications.length === 0) {
      list.innerHTML =
        '<div class="p-5 rounded-xl bg-surface-container-low text-center text-body-sm text-on-surface-variant">Belum ada notifikasi transaksi.</div>';
      return;
    }
    list.innerHTML = state.notifications
      .map((n) => {
        const icon = n.type === "urgent" ? "bolt" : n.type === "success" ? "check_circle" : "notifications";
        const iconBg =
          n.type === "urgent"
            ? "bg-error-container text-on-error-container"
            : n.type === "success"
            ? "bg-secondary-container text-on-secondary-container"
            : "bg-primary-fixed text-on-primary-fixed";
        return (
          '<div class="p-3 rounded-xl ' + (n.read ? "bg-surface-container-lowest" : "bg-primary-fixed/30 border border-primary/15") + ' flex items-start gap-3">' +
          '  <div class="w-9 h-9 rounded-full ' + iconBg + ' flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[18px]">' + icon + "</span></div>" +
          '  <div class="flex-1 min-w-0">' +
          '    <div class="flex items-center justify-between gap-2">' +
          '      <p class="font-label-md text-label-md text-on-surface truncate">' + n.title + "</p>" +
          '      <span class="font-label-sm text-[10px] text-outline shrink-0">' + n.time + "</span>" +
          "    </div>" +
          '    <p class="font-body-sm text-body-sm text-on-surface-variant mt-0.5">' + n.body + "</p>" +
          "  </div>" +
          "</div>"
        );
      })
      .join("");
  }

  // ==================== TAB NAVIGATION ====================
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.tab !== tabName);
    });

    document.querySelectorAll(".bottom-nav-item").forEach((link) => {
      const isAct = link.dataset.path === tabName;
      const icon = link.querySelector(".material-symbols-outlined");
      if (isAct) {
        link.classList.remove("text-on-surface-variant");
        link.classList.add("text-primary", "font-bold");
        if (icon) icon.classList.add("icon-filled");
      } else {
        link.classList.remove("text-primary", "font-bold");
        link.classList.add("text-on-surface-variant");
        if (icon) icon.classList.remove("icon-filled");
      }
    });

    const fabWrap = document.getElementById("tukangFabWrap");
    if (fabWrap) fabWrap.classList.toggle("hidden", tabName !== "mitra-tukang");

    if (tabName === "dispatch-live") renderDispatchTab();
    if (tabName === "riwayat-order") renderHistoryTab();
    if (tabName === "mitra-tukang") renderMitraTab();
    if (tabName === "pengaturan") renderSettingsTab();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== EVENT BINDINGS ====================
  document.querySelectorAll(".bottom-nav-item").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      switchTab(link.dataset.path);
    });
  });

  document.querySelectorAll(".tukang-sort-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      tukangSort = pill.dataset.sort;
      const standbySorted = getSortedTukangs().filter((t) => t.status === "standby");
      if (standbySorted.length > 0) selectedTukangId = standbySorted[0].id;
      renderDispatchTab();
    });
  });

  document.querySelectorAll(".history-filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      historyFilter = pill.dataset.filter;
      renderHistoryTab();
    });
  });

  document.querySelectorAll(".history-date-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      historyPeriod = chip.dataset.period;
      renderHistoryTab();
    });
  });

  document.getElementById("btnFilterAdvance").addEventListener("click", () => {
    historyFilter = "all";
    historyPeriod = "month";
    historyQuery = "";
    document.getElementById("historySearchInput").value = "";
    renderHistoryTab();
    showToast("Filter riwayat order di-reset ke Semua (Bulan Ini).", "info");
  });

  document.getElementById("historySearchInput").addEventListener("input", (e) => {
    historyQuery = e.target.value;
    renderHistoryTab();
  });

  document.getElementById("backToDashboardBtn").addEventListener("click", () => {
    switchTab("dispatch-live");
  });

  document.querySelectorAll(".mitra-filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      mitraFilter = pill.dataset.filter;
      renderMitraTab();
    });
  });

  document.getElementById("searchMitraInput").addEventListener("input", (e) => {
    mitraQuery = e.target.value;
    renderMitraTab();
  });

  // Populate Skill Filter Dropdown & Onboarding Form Chips
  function initMitraFormAndFilters() {
    const skillFilterEl = document.getElementById("mitraSkillFilter");
    if (skillFilterEl && Store.SKILL_OPTIONS) {
      skillFilterEl.innerHTML =
        '<option value="all">Semua Keahlian</option>' +
        Store.SKILL_OPTIONS.map((s) => '<option value="' + s.label + '">' + s.label + "</option>").join("");
    }

    function renderChips(containerId, items, nameAttr, checkedClasses) {
      const container = document.getElementById(containerId);
      if (!container || !Array.isArray(items)) return;
      container.innerHTML = items
        .map((item) => {
          const val = typeof item === "string" ? item : item.label;
          const iconHtml =
            typeof item === "object" && item.icon
              ? '<span class="material-symbols-outlined text-[14px]">' + item.icon + "</span>"
              : "";
          return (
            '<label class="cursor-pointer">' +
            '<input type="checkbox" name="' + nameAttr + '" value="' + val + '" class="peer sr-only" />' +
            '<span class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant/70 bg-surface-container-low text-on-surface-variant font-label-sm text-[11px] ' +
            checkedClasses +
            ' transition-all select-none">' +
            iconHtml +
            "<span>" + val + "</span></span></label>"
          );
        })
        .join("");
    }

    renderChips("mitraSkillChips", Store.SKILL_OPTIONS, "mitraSkill", "peer-checked:border-primary peer-checked:bg-primary-fixed peer-checked:text-on-primary-fixed peer-checked:font-bold");
    renderChips("mitraAreaChips", Store.AREA_OPTIONS, "mitraArea", "peer-checked:border-secondary peer-checked:bg-secondary-container peer-checked:text-on-secondary-container peer-checked:font-bold");
    renderChips("mitraToolChips", Store.TOOL_OPTIONS, "mitraTool", "peer-checked:border-tertiary peer-checked:bg-tertiary-fixed peer-checked:text-on-tertiary-fixed peer-checked:font-bold");
  }
  initMitraFormAndFilters();

  document.getElementById("mitraSkillFilter").addEventListener("change", (e) => {
    mitraSkillFilter = e.target.value;
    renderMitraTab();
  });

  document.getElementById("mitraMovingOnlyCheck").addEventListener("change", (e) => {
    mitraMovingOnly = e.target.checked;
    renderMitraTab();
  });

  document.getElementById("btnResetMitraFilter").addEventListener("click", () => {
    mitraFilter = "all";
    mitraQuery = "";
    mitraSkillFilter = "all";
    mitraMovingOnly = false;
    document.getElementById("searchMitraInput").value = "";
    document.getElementById("mitraSkillFilter").value = "all";
    document.getElementById("mitraMovingOnlyCheck").checked = false;
    renderMitraTab();
    showToast("Filter daftar tukang di-reset ke Semua.", "info");
  });

  document.getElementById("closeTukangDetailModal").addEventListener("click", () => {
    document.getElementById("tukangDetailModal").classList.add("hidden");
  });
  document.getElementById("tukangDetailModal").addEventListener("click", (e) => {
    if (e.target.id === "tukangDetailModal") e.target.classList.add("hidden");
  });

  // Sync Real-time trigger
  document.getElementById("syncRealtimeBtn").addEventListener("click", () => {
    const icon = document.getElementById("syncRealtimeIcon");
    icon.classList.add("animate-spin");
    setTimeout(() => {
      icon.classList.remove("animate-spin");
      showToast("Data Dispatch Tukang-In tersinkronisasi real-time.", "info");
    }, 550);
  });

  // Open Fullscreen Map & Refresh buttons
  document.getElementById("mapRefreshBtn").addEventListener("click", () => {
    const icon = document.getElementById("mapRefreshBtn").querySelector("span");
    icon.classList.add("animate-spin");
    if (window.TukangInMap) window.TukangInMap.invalidate("radarMapCanvas");
    renderRadarMap("radarMapCanvas", false);
    setTimeout(() => {
      icon.classList.remove("animate-spin");
      showToast("Peta OpenStreetMap & posisi GPS tukang diperbarui.", "info");
    }, 500);
  });
  document.getElementById("mapExpandBtn").addEventListener("click", openFullscreenMap);
  document.getElementById("openLargeMapBtn").addEventListener("click", openFullscreenMap);
  document.getElementById("closeMapModal").addEventListener("click", () => document.getElementById("mapModal").classList.add("hidden"));
  document.getElementById("mapModal").addEventListener("click", (e) => {
    if (e.target.id === "mapModal") e.target.classList.add("hidden");
  });

  // Order Detail Modal close
  document.getElementById("closeOrderDetailModal").addEventListener("click", () => document.getElementById("orderDetailModal").classList.add("hidden"));
  document.getElementById("orderDetailModal").addEventListener("click", (e) => {
    if (e.target.id === "orderDetailModal") e.target.classList.add("hidden");
  });

  // Notifications Modal
  document.getElementById("notifHeaderBtn").addEventListener("click", () => {
    renderNotificationsSheet();
    document.getElementById("notifModal").classList.remove("hidden");
  });
  document.getElementById("closeNotifModal").addEventListener("click", () => document.getElementById("notifModal").classList.add("hidden"));
  document.getElementById("notifModal").addEventListener("click", (e) => {
    if (e.target.id === "notifModal") e.target.classList.add("hidden");
  });
  document.getElementById("markAllReadBtn").addEventListener("click", () => {
    state.notifications.forEach((n) => (n.read = true));
    Store.saveState(state);
    updateHeader();
    renderNotificationsSheet();
    showToast("Semua notifikasi ditandai sudah dibaca.", "info");
  });

  // Profile Header Quick Sheet
  document.getElementById("headerProfileBtn").addEventListener("click", () => {
    switchTab("pengaturan");
  });

  // Add Mitra Modal
  const addMitraModal = document.getElementById("addMitraModal");
  document.getElementById("openAddMitraBtn").addEventListener("click", () => addMitraModal.classList.remove("hidden"));
  document.getElementById("closeAddMitraModal").addEventListener("click", () => addMitraModal.classList.add("hidden"));
  addMitraModal.addEventListener("click", (e) => {
    if (e.target === addMitraModal) addMitraModal.classList.add("hidden");
  });
  document.getElementById("addMitraForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("mitraNameInput").value.trim();
    const vehicle = document.getElementById("mitraVehicleInput").value.trim();
    const phone = document.getElementById("mitraPhoneInput").value.trim();
    const baseRate = Number(document.getElementById("mitraRateInput").value) || 35000;
    const supportsMoving = document.getElementById("mitraSupportsMovingCheck").checked;
    const skills = Array.from(addMitraModal.querySelectorAll('input[name="mitraSkill"]:checked')).map((el) => el.value);
    const serviceAreas = Array.from(addMitraModal.querySelectorAll('input[name="mitraArea"]:checked')).map((el) => el.value);
    const checkedTools = Array.from(addMitraModal.querySelectorAll('input[name="mitraTool"]:checked')).map((el) => el.value);
    const customTools = document.getElementById("mitraEquipmentInput").value.trim();

    if (!name || !phone) return;
    if (skills.length === 0) {
      showToast("Pilih minimal 1 keahlian spesifik tukang!", "error");
      return;
    }
    if (serviceAreas.length === 0) {
      showToast("Pilih minimal 1 area layanan Malang Raya!", "error");
      return;
    }
    if (supportsMoving && !skills.includes("Angkut & Pindahan")) {
      skills.push("Angkut & Pindahan");
    }

    const equipment = checkedTools.concat(customTools ? [customTools] : []).join(", ");
    Store.addTukangRecord({
      name,
      vehicle,
      phone,
      skills,
      serviceAreas,
      baseRate,
      supportsMoving,
      equipment,
      verified: true
    });
    state = Store.loadState();
    addMitraModal.classList.add("hidden");
    e.target.reset();
    showToast("Tukang " + name + " (" + skills.length + " keahlian) berhasil diverifikasi & siap standby!", "success");
    renderMitraTab();
  });

  // Settings Toggles & Reset & Logout
  document.getElementById("toggleAutoRefresh").addEventListener("change", (e) => {
    state.settings.autoRefresh = e.target.checked;
    Store.saveState(state);
    showToast("Auto-refresh radar " + (e.target.checked ? "diaktifkan" : "dinonaktifkan"), "info");
  });
  document.getElementById("toggleUrgentSound").addEventListener("change", (e) => {
    state.settings.urgentSound = e.target.checked;
    Store.saveState(state);
  });
  document.getElementById("resetDemoDataBtn").addEventListener("click", () => {
    state = Store.resetState();
    selectedOrderId = null;
    selectedTukangId = null;
    updateHeader();
    showToast("Data demo Tukang-In berhasil di-reset ke kondisi awal.", "info");
    switchTab("dispatch-live");
  });
  document.getElementById("adminLogoutBtn").addEventListener("click", () => {
    Auth.logout("../index.html");
  });

  // Initial Render
  updateHeader();
  switchTab("dispatch-live");
})();

