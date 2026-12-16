/**
 * Tukang-In Tukang Mobile Dashboard Controller
 * Connects Online status & task completion directly with TukangInAdminStore
 */

(function () {
  const Auth = window.TukangInAuth;
  const Store = window.TukangInAdminStore;

  const session = Auth.requireRole("tukang", "../index.html");
  if (!session) return;

  const TUKANG_LOCAL_KEY = "tukangin_tukang_local_v4";

  const DEFAULT_LOCAL = {
    isOnline: true,
    doneToday: 0,
    earningsToday: 0,
    walletBalance: 0,
    bank: {
      code: "BCA",
      number: "812-004-9812",
      holder: "Joko Santoso"
    },
    arrived: false,
    taskFinished: false,
    mutations: [],
    history: []
  };

  function loadLocal() {
    try {
      const raw = localStorage.getItem(TUKANG_LOCAL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.history)) return parsed;
      }
    } catch (e) {
      // ignore
    }
    return JSON.parse(JSON.stringify(DEFAULT_LOCAL));
  }

  function saveLocal() {
    try {
      localStorage.setItem(TUKANG_LOCAL_KEY, JSON.stringify(localState));
    } catch (e) {
      // ignore
    }
  }

  let localState = loadLocal();
  let paymentMode = "qris"; // qris | cash
  let bursaFilter = "matched"; // matched | all
  let proofBeforeDataUrl = "";
  let proofAfterDataUrl = "";
  let liveDriveTimer = null;
  let isLiveDriving = false;
  let isNav3dMode = true;
  let navAutoFollowHeading = true;
  let navMapRotationDeg = 0;
  let lastTukangHeadingDeg = 0;
  let activeRouteCache = { taskId: null, points: [], steps: [], cursorIdx: 0, loading: false, loaded: false };
  let pendingRouteCallbacks = [];

  function normalizeAngle360(deg) {
    return ((Math.round(deg) % 360) + 360) % 360;
  }

  function updateFollowModeUI() {
    const pill = document.getElementById("followModePillBtn");
    const txt = document.getElementById("followModePillText");
    const recBtn = document.getElementById("recenterNavBtn");
    if (pill && txt) {
      if (navAutoFollowHeading) {
        pill.className = "px-2.5 py-1 rounded-full bg-primary text-on-primary shadow-md text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-all";
        txt.textContent = "Ikuti Arah Tukang";
      } else {
        pill.className = "px-2.5 py-1 rounded-full bg-surface-container-lowest/95 text-primary border border-primary/40 shadow-md text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-all";
        txt.textContent = "Putar Manual • Ikuti Arah";
      }
    }
    if (recBtn) {
      recBtn.className = navAutoFollowHeading
        ? "w-11 h-11 rounded-full bg-primary text-on-primary shadow-lg border border-white/40 flex items-center justify-center active:scale-95 transition-all"
        : "w-11 h-11 rounded-full bg-surface-container-lowest/95 text-primary shadow-lg border border-outline-variant/50 flex items-center justify-center active:scale-95 transition-all";
    }
  }

  function applyNavMapRotation(targetDeg, isDirectDelta) {
    if (isDirectDelta) {
      navMapRotationDeg = targetDeg;
    } else {
      // Shortest angular path so crossing 0/360 never spins backward
      const delta = ((targetDeg - navMapRotationDeg + 540) % 360) - 180;
      navMapRotationDeg = navMapRotationDeg + delta;
    }

    const stage = document.getElementById("inAppNav3dStage");
    if (stage) {
      stage.style.setProperty("--nav-map-rot", navMapRotationDeg.toFixed(1) + "deg");
    }
    const needle = document.getElementById("compassNeedleSvg");
    if (needle) {
      needle.style.transform = "rotate(" + navMapRotationDeg.toFixed(1) + "deg)";
    }
    const degLbl = document.getElementById("navCompassDegLabel");
    if (degLbl) {
      degLbl.textContent = normalizeAngle360(-navMapRotationDeg) + "°";
    }
    updateFollowModeUI();
  }

  function resetRouteCache() {
    activeRouteCache = { taskId: null, points: [], steps: [], cursorIdx: 0, loading: false, loaded: false };
    pendingRouteCallbacks = [];
  }

  function densifyPolyline(points, stepDistMeters) {
    if (!Array.isArray(points) || points.length < 2) return points || [];
    const out = [points[0]];
    const stepKm = (stepDistMeters || 30) / 1000;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const segDist = calcDistanceKm(a[0], a[1], b[0], b[1]);
      const pieces = Math.max(1, Math.ceil(segDist / stepKm));
      for (let p = 1; p <= pieces; p++) {
        const t = p / pieces;
        out.push([
          Number((a[0] + (b[0] - a[0]) * t).toFixed(6)),
          Number((a[1] + (b[1] - a[1]) * t).toFixed(6))
        ]);
      }
    }
    return out;
  }

  function ensureRoadRouteForTask(task, onReady, invokeIfLoaded) {
    if (!task || !window.TukangInMap) return;
    if (activeRouteCache.taskId === task.id && activeRouteCache.loaded) {
      if (invokeIfLoaded && typeof onReady === "function") onReady(activeRouteCache);
      return;
    }
    if (typeof onReady === "function") {
      pendingRouteCallbacks.push(onReady);
    }
    if (activeRouteCache.loading && activeRouteCache.taskId === task.id) return;

    const origin = getMyCoords();
    const dest = [task.lat, task.lng];
    activeRouteCache = { taskId: task.id, points: [origin, dest], steps: [], cursorIdx: 0, loading: true, loaded: false };

    window.TukangInMap.fetchRoadRoute(origin, dest).then((res) => {
      if (activeRouteCache.taskId !== task.id) return;
      const dense = densifyPolyline(res.points, 28);
      activeRouteCache = {
        taskId: task.id,
        points: dense.length >= 2 ? dense : [origin, dest],
        steps: res.steps || [],
        cursorIdx: 0,
        loading: false,
        loaded: true
      };
      const cbs = pendingRouteCallbacks.slice();
      pendingRouteCallbacks = [];
      cbs.forEach((fn) => {
        try {
          fn(activeRouteCache);
        } catch (e) {
          // ignore
        }
      });
    });
  }

  function getCurrentStepInfo(task) {
    const steps = activeRouteCache.steps || [];
    const pts = activeRouteCache.points || [];
    const idx = Math.min(activeRouteCache.cursorIdx || 0, Math.max(0, pts.length - 1));
    const progressRatio = pts.length > 1 ? idx / (pts.length - 1) : 0;

    if (localState.arrived || progressRatio >= 0.99) {
      return {
        current: { instruction: "Tiba di " + task.locationTitle, distanceM: 0, icon: "flag", roadName: task.locationTitle },
        next: null
      };
    }

    if (steps.length === 0) {
      const curr = getMyCoords();
      const remM = Math.round(calcDistanceKm(curr[0], curr[1], task.lat, task.lng) * 1000);
      return {
        current: { instruction: "Ikuti jalan menuju " + task.locationTitle, distanceM: remM, icon: "straight", roadName: "Jl. Gajayana" },
        next: { instruction: "Tiba di lokasi kos Customer" }
      };
    }

    const stepIdx = Math.min(steps.length - 1, Math.floor(progressRatio * Math.max(1, steps.length - 1)));
    const curStep = steps[stepIdx];
    const nextStep = steps[stepIdx + 1] || null;
    return { current: curStep, next: nextStep };
  }

  function formatArrivalClock(etaMin) {
    const now = new Date(Date.now() + (etaMin || 1) * 60000);
    return String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  }

  function compressProofImage(file, callback) {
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

  function updateWorkProofUI() {
    const bImg = document.getElementById("proofBeforePreview");
    const bPh = document.getElementById("proofBeforePlaceholder");
    const bClr = document.getElementById("clearProofBeforeBtn");
    const aImg = document.getElementById("proofAfterPreview");
    const aPh = document.getElementById("proofAfterPlaceholder");
    const aClr = document.getElementById("clearProofAfterBtn");
    const bar = document.getElementById("workProofStatusBar");
    const card = document.getElementById("workProofCard");

    if (bImg && bPh && bClr) {
      if (proofBeforeDataUrl) {
        bImg.src = proofBeforeDataUrl;
        bImg.classList.remove("hidden");
        bPh.classList.add("hidden");
        bClr.classList.remove("hidden");
      } else {
        bImg.src = "";
        bImg.classList.add("hidden");
        bPh.classList.remove("hidden");
        bClr.classList.add("hidden");
      }
    }
    if (aImg && aPh && aClr) {
      if (proofAfterDataUrl) {
        aImg.src = proofAfterDataUrl;
        aImg.classList.remove("hidden");
        aPh.classList.add("hidden");
        aClr.classList.remove("hidden");
      } else {
        aImg.src = "";
        aImg.classList.add("hidden");
        aPh.classList.remove("hidden");
        aClr.classList.add("hidden");
      }
    }
    if (card) {
      card.classList.remove("border-error", "ring-2", "ring-error/30");
    }
    if (bar) {
      const count = (proofBeforeDataUrl ? 1 : 0) + (proofAfterDataUrl ? 1 : 0);
      if (proofAfterDataUrl) {
        bar.innerHTML =
          '<span class="material-symbols-outlined text-[15px] text-secondary">check_circle</span>' +
          '<span class="text-secondary font-semibold">' + count + " foto bukti siap dikirim ke Customer &amp; Admin!</span>";
      } else {
        bar.innerHTML =
          '<span class="material-symbols-outlined text-[14px] text-tertiary">info</span>' +
          "<span>Unggah minimal Foto Sesudah Pasang sebelum menyelesaikan tugas.</span>";
      }
    }
  }

  function resetWorkProofs() {
    proofBeforeDataUrl = "";
    proofAfterDataUrl = "";
    const bi = document.getElementById("proofBeforeInput");
    const ai = document.getElementById("proofAfterInput");
    if (bi) bi.value = "";
    if (ai) ai.value = "";
    updateWorkProofUI();
  }

  const HEADER_TITLES = {
    "tugas-aktif": "Tugas Aktif",
    riwayat: "Riwayat Tugas",
    pendapatan: "Pendapatan",
    profil: "Profil Tukang"
  };

  function showToast(msg, type) {
    const el = document.getElementById("tukangToast");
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
    clearTimeout(window.__tukangToastTimer);
    window.__tukangToastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function getCurrentTukangId() {
    return session && session.id ? session.id : "TKG-001";
  }

  function getActiveTask() {
    const adminState = Store.loadState();
    const myId = getCurrentTukangId();
    const assigned = adminState.orders.find(
      (o) => o.assignedTukangId === myId && o.status === "on_duty"
    );

    if (!assigned) return null;

    return {
      id: assigned.id,
      customerName: assigned.customerName,
      customerInitials: Auth.getInitials(assigned.customerName),
      customerPhone: "0857-1122-3344",
      locationTitle: assigned.shortLocation || "Lokasi Customer",
      locationAddr: assigned.address,
      note: assigned.note || "Hubungi customer setibanya di lokasi.",
      service: assigned.service,
      serviceModeLabel: assigned.serviceModeLabel || "",
      scheduleLabel: assigned.scheduleLabel || assigned.dateLabel || "Segera",
      dropoffLabel: assigned.dropoffFullLabel || assigned.dropoffLabel || "",
      insuranceEnabled: !!assigned.insuranceEnabled,
      guidePhotoDataUrl: assigned.guidePhotoDataUrl || "",
      guidePhotoName: assigned.guidePhotoName || "",
      claimedByTukang: !!assigned.claimedByTukang,
      price: assigned.price || 35000,
      lat: typeof assigned.lat === "number" ? assigned.lat : -7.9542,
      lng: typeof assigned.lng === "number" ? assigned.lng : 112.6080
    };
  }

  function getMyCoords() {
    const adminState = Store.loadState();
    const me = adminState.tukangs.find((t) => t.id === getCurrentTukangId());
    if (me && typeof me.lat === "number" && typeof me.lng === "number") {
      return [me.lat, me.lng];
    }
    return [-7.9522, 112.6135];
  }

  function renderTukangStandbyMap() {
    if (!window.TukangInMap) return;
    const origin = getMyCoords();
    window.TukangInMap.renderMap("tukangStandbyOsmMap", {
      center: origin,
      zoom: 15,
      interactive: true,
      zoomControl: true,
      zoomPosition: "bottomright",
      scrollWheelZoom: true,
      fitBounds: false,
      markers: [
        {
          coords: origin,
          size: [110, 48],
          anchor: [55, 28],
          popup: "<strong>Posisi Standby Anda</strong><br/>" + session.name + " • Lowokwaru, Malang",
          html:
            '<div class="flex flex-col items-center">' +
            '<div class="bg-primary text-on-primary p-1.5 rounded-full shadow-lg flex items-center justify-center ring-2 ring-white">' +
            '<span class="material-symbols-outlined text-[18px]">two_wheeler</span>' +
            "</div>" +
            '<span class="bg-inverse-surface text-inverse-on-surface text-[10px] font-bold px-2 py-0.5 rounded-md mt-0.5 shadow-sm whitespace-nowrap">Posisi Anda</span>' +
            "</div>"
        }
      ]
    });
  }

  function calcDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
  }

  function broadcastTukangPosition(task, newLat, newLng, arrivedNow) {
    const adminState = Store.loadState();
    const myId = getCurrentTukangId();
    const me = adminState.tukangs.find((t) => t.id === myId);
    const targetOrder = adminState.orders.find((o) => o.id === task.id);
    const distKm = arrivedNow ? 0 : calcDistanceKm(newLat, newLng, task.lat, task.lng);
    const etaMin = arrivedNow ? 0 : Math.max(1, Math.ceil(distKm * 7));

    if (me) {
      me.lat = newLat;
      me.lng = newLng;
      me.distanceKm = distKm;
      me.etaMin = etaMin;
      me.busyNote = arrivedNow ? "Sudah tiba di lokasi kos" : "OTW • " + distKm + " km (~" + etaMin + " mnt)";
    }
    if (targetOrder) {
      targetOrder.tukangLiveLat = newLat;
      targetOrder.tukangLiveLng = newLng;
      targetOrder.tukangDistKm = distKm;
      targetOrder.tukangEtaMin = etaMin;
      targetOrder.tukangArrived = !!arrivedNow;
      targetOrder.tukangNavStatus = arrivedNow
        ? "Tukang sudah tiba di lokasi kos"
        : "OTW menuju kos (" + distKm + " km • ~" + etaMin + " mnt)";
      targetOrder.tukangLastGpsAt = new Date().toISOString();
    }
    Store.saveState(adminState);
    return { distKm, etaMin };
  }

  function renderNavMapOnContainer(containerId, task, origin, forceRefit, isFirstPerson) {
    if (!window.TukangInMap || !task) return;
    const dest = [task.lat, task.lng];
    const pts = activeRouteCache.taskId === task.id && activeRouteCache.points.length >= 2 ? activeRouteCache.points : [origin, dest];
    const curIdx = Math.min(activeRouteCache.cursorIdx || 0, Math.max(0, pts.length - 1));

    const remainingRoute = [origin].concat(pts.slice(Math.min(curIdx + 1, pts.length - 1)));
    const traveledRoute = curIdx > 0 ? pts.slice(0, curIdx + 1) : null;

    // Calculate compass heading toward next road point ahead
    const lookAheadPt = pts[Math.min(curIdx + 2, pts.length - 1)] || dest;
    const headingDeg = window.TukangInMap.calcBearing(origin, lookAheadPt);

    if (isFirstPerson) {
      lastTukangHeadingDeg = headingDeg;
      if (navAutoFollowHeading) {
        applyNavMapRotation(-headingDeg, false);
      } else {
        updateFollowModeUI();
      }
    }

    const destPinClass = isFirstPerson ? "nav-counter-rotate flex flex-col items-center" : "flex flex-col items-center";

    window.TukangInMap.renderMap(containerId, {
      center: origin,
      zoom: isFirstPerson ? 18 : 16,
      interactive: true,
      zoomControl: !isFirstPerson,
      zoomPosition: "bottomright",
      scrollWheelZoom: true,
      routeStyle: "navigation",
      route: remainingRoute.length >= 2 ? remainingRoute : [origin, dest],
      traveledRoute: traveledRoute,
      followCenter: isFirstPerson ? origin : null,
      fitBounds: !isFirstPerson,
      forceRefit: !!forceRefit,
      fitPadding: [44, 44],
      maxFitZoom: 17,
      markers: [
        {
          coords: origin,
          size: [56, 56],
          anchor: [28, 28],
          zIndexOffset: 500,
          popup: "<strong>Posisi Anda (Live)</strong><br/>" + session.name,
          html: window.TukangInMap.createNavArrowHtml(headingDeg)
        },
        {
          coords: dest,
          size: [110, 48],
          anchor: [55, 28],
          popup: "<strong>" + task.locationTitle + "</strong><br/>" + task.customerName + " • " + task.locationAddr,
          html:
            '<div class="' + destPinClass + '">' +
            '<div class="bg-error text-on-error p-1.5 rounded-full shadow-lg flex items-center justify-center ring-2 ring-white">' +
            '<span class="material-symbols-outlined text-[18px]">location_on</span>' +
            "</div>" +
            '<span class="bg-surface-container-lowest text-on-surface text-[10px] font-bold px-2 py-0.5 rounded-md mt-0.5 shadow-sm whitespace-nowrap border border-outline-variant/50">' +
            task.locationTitle +
            "</span>" +
            "</div>"
        }
      ]
    });
  }

  function renderTukangNavMap(task, forceRefit) {
    if (!window.TukangInMap || !task) return;
    if (activeRouteCache.taskId !== task.id || (!activeRouteCache.loaded && !activeRouteCache.loading)) {
      ensureRoadRouteForTask(task, () => {
        const latest = getActiveTask();
        if (latest && latest.id === task.id) renderTukangNavMap(latest, false);
      }, false);
    }

    const origin = getMyCoords();
    const distKm = calcDistanceKm(origin[0], origin[1], task.lat, task.lng);
    const etaMin = localState.arrived ? 0 : Math.max(1, Math.ceil(distKm * 6));
    const stepInfo = getCurrentStepInfo(task);

    const etaBadge = document.getElementById("tukangNavEtaBadge");
    if (etaBadge) {
      etaBadge.textContent = localState.arrived
        ? "Tiba di Lokasi ✓"
        : distKm + " km • ~" + etaMin + " Menit";
    }
    const mapDestLbl = document.getElementById("mapDestLabel");
    if (mapDestLbl) {
      mapDestLbl.textContent = localState.arrived
        ? "Anda sudah tiba di " + task.locationTitle
        : stepInfo.current.instruction;
    }

    renderNavMapOnContainer("tukangNavOsmMap", task, origin, false, false);

    // Sync fullscreen first-person driving HUD if open
    const navModal = document.getElementById("inAppNavModal");
    if (navModal && !navModal.classList.contains("hidden")) {
      document.getElementById("inAppNavDestTitle").textContent = task.locationTitle + " (" + task.customerName + ")";
      document.getElementById("inAppNavDestAddr").textContent = task.locationAddr;
      document.getElementById("inAppNavTurnIcon").textContent = stepInfo.current.icon || "straight";
      document.getElementById("inAppNavStepDist").textContent = localState.arrived
        ? "0 m"
        : stepInfo.current.distanceM >= 1000
        ? (stepInfo.current.distanceM / 1000).toFixed(1) + " km"
        : stepInfo.current.distanceM + " m";
      document.getElementById("inAppNavInstruction").textContent = stepInfo.current.instruction;
      document.getElementById("inAppNavNextStep").textContent = localState.arrived
        ? "Silakan temui customer & mulai pekerjaan"
        : stepInfo.next
        ? "Lalu: " + stepInfo.next.instruction
        : "Lalu: Tiba di lokasi kos Customer";
      document.getElementById("inAppNavEtaBig").textContent = localState.arrived ? "Tiba ✓" : etaMin + " mnt";
      document.getElementById("inAppNavDistEta").textContent = localState.arrived
        ? task.locationTitle
        : distKm + " km • Tiba ~" + formatArrivalClock(etaMin);
      document.getElementById("inAppNavSpeed").textContent = localState.arrived || !isLiveDriving ? "0" : String(22 + (activeRouteCache.cursorIdx % 7));
      document.getElementById("inAppNavProgressBadge").innerHTML = localState.arrived
        ? "TIBA ✓"
        : isLiveDriving
        ? '<span class="w-1.5 h-1.5 rounded-full bg-secondary-fixed animate-ping"></span> LIVE GPS'
        : "JEDA";

      renderNavMapOnContainer("inAppNavOsmMap", task, origin, !!forceRefit, true);
    }
  }

  function stopLiveDrive() {
    if (liveDriveTimer) {
      clearInterval(liveDriveTimer);
      liveDriveTimer = null;
    }
    isLiveDriving = false;
    const icon = document.getElementById("toggleLiveDriveIcon");
    const lbl = document.getElementById("toggleLiveDriveLabel");
    const spd = document.getElementById("inAppNavSpeed");
    if (icon) icon.textContent = "play_arrow";
    if (lbl) lbl.textContent = "Lanjut Jalan OTW";
    if (spd) spd.textContent = "0";
  }

  function startLiveDrive() {
    const task = getActiveTask();
    if (!task) return;
    stopLiveDrive();
    isLiveDriving = true;
    const icon = document.getElementById("toggleLiveDriveIcon");
    const lbl = document.getElementById("toggleLiveDriveLabel");
    if (icon) icon.textContent = "pause";
    if (lbl) lbl.textContent = "Jeda Jalan";

    ensureRoadRouteForTask(task, () => {
      const curr = getMyCoords();
      broadcastTukangPosition(task, curr[0], curr[1], false);
      renderTukangNavMap(task, true);
    }, true);

    showToast("Navigasi First-Person aktif! Ikuti anak panah biru di OpenStreetMap.", "success");

    liveDriveTimer = setInterval(() => {
      const active = getActiveTask();
      if (!active || localState.arrived) {
        stopLiveDrive();
        return;
      }
      const pts = activeRouteCache.points || [];
      if (pts.length >= 2) {
        const nextIdx = Math.min(pts.length - 1, (activeRouteCache.cursorIdx || 0) + 1);
        activeRouteCache.cursorIdx = nextIdx;
        const nextPt = pts[nextIdx];
        if (nextIdx >= pts.length - 1) {
          broadcastTukangPosition(active, active.lat, active.lng, true);
          markArrivedAtKos();
          stopLiveDrive();
          return;
        }
        broadcastTukangPosition(active, nextPt[0], nextPt[1], false);
        renderTukangNavMap(active, false);
      } else {
        const pos = getMyCoords();
        const nextLat = Number((pos[0] + (active.lat - pos[0]) * 0.2).toFixed(6));
        const nextLng = Number((pos[1] + (active.lng - pos[1]) * 0.2).toFixed(6));
        broadcastTukangPosition(active, nextLat, nextLng, false);
        renderTukangNavMap(active, false);
      }
    }, 1600);
  }

  function markArrivedAtKos() {
    const task = getActiveTask();
    localState.arrived = true;
    saveLocal();
    stopLiveDrive();
    if (task) {
      broadcastTukangPosition(task, task.lat, task.lng, true);
    }
    const btn = document.getElementById("arrivedBtn");
    if (btn) {
      btn.classList.remove("bg-primary");
      btn.classList.add("bg-secondary");
      btn.innerHTML = '<span class="material-symbols-outlined text-[20px]">done_all</span> Tiba di Lokasi (Tercatat)';
    }
    const navModal = document.getElementById("inAppNavModal");
    if (navModal) navModal.classList.add("hidden");
    if (task) renderTukangNavMap(task);
    showToast("Status tiba di kos tercatat! Customer & Admin sudah diberitahu.", "success");
  }

  function updateOnlineUI() {
    const sw = document.getElementById("onlineSwitch");
    const iconBox = document.getElementById("statusIconBox");
    const pingDot = document.getElementById("statusPingDot");
    const headTxt = document.getElementById("statusHeadlineText");
    const subTxt = document.getElementById("statusSubText");
    const hPill = document.getElementById("headerOnlinePill");
    const hDot = document.getElementById("headerOnlineDot");
    const hLbl = document.getElementById("headerOnlineLabel");

    const pBtn = document.getElementById("toggleShiftBtn");
    const pKnob = document.getElementById("toggleKnob");
    const pTitle = document.getElementById("shiftTitle");
    const pSub = document.getElementById("shiftSub");
    const pDot = document.getElementById("statusDotIndicator");

    if (localState.isOnline) {
      sw.className = "w-14 h-8 bg-secondary rounded-full p-1 transition-colors duration-200 flex items-center justify-end shrink-0 focus:outline-none";
      iconBox.className = "w-10 h-10 rounded-full bg-secondary-container/40 flex items-center justify-center text-secondary shrink-0";
      pingDot.className = "w-2 h-2 rounded-full bg-secondary animate-ping shrink-0";
      headTxt.textContent = "ONLINE • SIAP TERIMA TASK";
      subTxt.textContent = "Standby mencari order terdekat";
      hPill.className = "flex items-center gap-1.5 px-3 h-9 rounded-full bg-secondary-container/60 justify-center transition-colors";
      hDot.className = "w-2.5 h-2.5 rounded-full bg-secondary animate-pulse";
      hLbl.className = "font-label-md text-label-md text-on-secondary-container";
      hLbl.textContent = "Online";
      if (pBtn && pKnob && pTitle && pSub && pDot) {
        pBtn.classList.remove("bg-outline-variant");
        pBtn.classList.add("bg-secondary");
        pBtn.setAttribute("aria-pressed", "true");
        pKnob.classList.remove("translate-x-0");
        pKnob.classList.add("translate-x-5");
        pTitle.textContent = "ONLINE (Siaga Terima Order)";
        pTitle.classList.remove("text-on-surface-variant");
        pTitle.classList.add("text-secondary");
        pSub.textContent = "GPS Aktif • Radius 5 KM Kampus Malang";
        pDot.innerHTML = '<span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-75"></span><span class="relative inline-flex rounded-full h-3 w-3 bg-secondary"></span>';
      }
    } else {
      sw.className = "w-14 h-8 bg-outline rounded-full p-1 transition-colors duration-200 flex items-center justify-start shrink-0 focus:outline-none";
      iconBox.className = "w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-outline shrink-0";
      pingDot.className = "w-2 h-2 rounded-full bg-outline shrink-0";
      headTxt.textContent = "OFFLINE • ISTIRAHAT SHIFT";
      subTxt.textContent = "Tidak menerima penugasan sementara";
      hPill.className = "flex items-center gap-1.5 px-3 h-9 rounded-full bg-surface-container justify-center transition-colors";
      hDot.className = "w-2.5 h-2.5 rounded-full bg-outline";
      hLbl.className = "font-label-md text-label-md text-on-surface-variant";
      hLbl.textContent = "Offline";
      if (pBtn && pKnob && pTitle && pSub && pDot) {
        pBtn.classList.remove("bg-secondary");
        pBtn.classList.add("bg-outline-variant");
        pBtn.setAttribute("aria-pressed", "false");
        pKnob.classList.remove("translate-x-5");
        pKnob.classList.add("translate-x-0");
        pTitle.textContent = "OFFLINE (Sedang Istirahat)";
        pTitle.classList.remove("text-secondary");
        pTitle.classList.add("text-on-surface-variant");
        pSub.textContent = "Order baru tidak akan diteruskan sementara";
        pDot.innerHTML = '<span class="relative inline-flex rounded-full h-3 w-3 bg-outline"></span>';
      }
    }
  }

  function toggleOnlineStatus() {
    localState.isOnline = !localState.isOnline;
    saveLocal();
    updateOnlineUI();
    renderBursaOrders();

    // Sync current tukang's status to Admin store
    const adminState = Store.loadState();
    const me = adminState.tukangs.find((t) => t.id === getCurrentTukangId());
    if (me) {
      me.status = localState.isOnline ? "standby" : "offline";
      me.offlineReason = localState.isOnline ? "" : "Tukang menonaktifkan status dari aplikasi";
      Store.saveState(adminState);
    }

    showToast(
      localState.isOnline
        ? "Status ONLINE! Anda siap menerima penugasan dari Admin Tukang-In."
        : "Status OFFLINE. Penugasan baru dijeda sementara.",
      localState.isOnline ? "success" : "info"
    );
  }

  function claimBursaOrder(orderId) {
    if (!localState.isOnline) {
      showToast("Aktifkan status ONLINE terlebih dahulu untuk mengambil order dari Bursa!", "error");
      return;
    }
    const adminState = Store.loadState();
    const myId = getCurrentTukangId();
    const alreadyBusy = adminState.orders.some((o) => o.assignedTukangId === myId && o.status === "on_duty");
    if (alreadyBusy) {
      showToast("Selesaikan dulu tugas aktif Anda sebelum mengambil order baru.", "error");
      return;
    }
    const order = adminState.orders.find((o) => o.id === orderId && o.status === "waiting");
    if (!order) {
      showToast("Order ini sudah diambil tukang lain atau sudah di-assign Admin.", "info");
      renderIdentityAndKPIs();
      return;
    }

    order.status = "on_duty";
    order.assignedTukangId = myId;
    order.claimedByTukang = true;

    const me = adminState.tukangs.find((t) => t.id === myId);
    if (me) {
      me.status = "busy";
      me.busyNote = "Ambil mandiri dari Bursa • OTW";
      me.activeTaskCode = order.id;
      me.activeTaskLocation = order.shortLocation || order.address;
    }

    adminState.notifications.unshift({
      id: "NTF-" + Date.now(),
      title: "Order " + order.id + " Diambil via Bursa Tukang",
      body: session.name + " mengambil order " + order.service + " (" + order.customerName + ") secara mandiri sesuai kecocokan keahlian.",
      time: "Baru saja",
      type: "success",
      read: false
    });
    if (!Array.isArray(adminState.customerNotifications)) adminState.customerNotifications = [];
    adminState.customerNotifications.unshift({
      id: "CNTF-" + Date.now(),
      orderId: order.id,
      customerName: order.customerName,
      service: order.service,
      tukangId: myId,
      tukangName: me ? me.name : session.name,
      tukangPhone: (me && me.phone) || session.phone || "082144556677",
      tukangVehicle: (me && me.vehicle) || "Motor Operasional",
      tukangRating: (me && me.rating) || 5.0,
      tukangSpecialty: (me && me.specialty) || "Mitra Tukang-In",
      source: "Bursa Order Tukang",
      time: "Baru saja",
      read: false,
      popupShown: false
    });
    Store.saveState(adminState);

    showToast("Order " + order.id + " berhasil diambil! Peta navigasi siap.", "success");
    renderIdentityAndKPIs();
  }

  function renderBursaOrders() {
    const listEl = document.getElementById("tukangBursaList");
    if (!listEl) return;

    const adminState = Store.loadState();
    const myId = getCurrentTukangId();
    const me = adminState.tukangs.find((t) => t.id === myId) || adminState.tukangs[0];
    const waitingOrders = adminState.orders.filter((o) => o.status === "waiting" && !o.assignedTukangId);

    const enriched = waitingOrders.map((o) => {
      const match = Store.evaluateSkillMatch ? Store.evaluateSkillMatch(me, o) : { isMatch: true, matchedSkills: [], requiredSkills: [], score: 80 };
      return { order: o, match };
    });

    const matchedOnly = enriched.filter((x) => x.match.isMatch);
    const countAllEl = document.getElementById("bursaAllCount");
    const countMatchEl = document.getElementById("bursaMatchedCount");
    const countBadgeEl = document.getElementById("bursaOrderCount");
    if (countAllEl) countAllEl.textContent = String(enriched.length);
    if (countMatchEl) countMatchEl.textContent = String(matchedOnly.length);
    if (countBadgeEl) countBadgeEl.textContent = enriched.length + " Order";

    document.querySelectorAll(".bursa-filter-btn").forEach((btn) => {
      const isAct = btn.dataset.bursaFilter === bursaFilter;
      btn.className = isAct
        ? "bursa-filter-btn py-1.5 px-2 rounded-lg bg-primary text-on-primary font-label-sm text-[11px] shadow-sm transition-all"
        : "bursa-filter-btn py-1.5 px-2 rounded-lg text-on-surface-variant font-label-sm text-[11px] transition-all";
    });

    const visible = bursaFilter === "matched" ? matchedOnly : enriched;

    if (visible.length === 0) {
      const emptyMsg =
        enriched.length === 0
          ? "Anda sedang standby di area Malang Raya. Pesanan baru dari Customer akan muncul di Bursa Order ini atau ditugaskan langsung oleh Admin."
          : "Belum ada order menunggu yang cocok dengan keahlian utama Anda. Cek tab <strong>Semua Order Masuk</strong> untuk melihat order lainnya.";
      listEl.innerHTML =
        '<div class="bg-surface-container-lowest rounded-xl p-5 shadow-sm text-center flex flex-col items-center gap-2 border border-outline-variant/40">' +
        '  <div class="w-12 h-12 rounded-2xl bg-secondary-container/60 text-secondary flex items-center justify-center"><span class="material-symbols-outlined text-[26px]">radar</span></div>' +
        '  <h4 class="font-headline-sm text-headline-sm text-on-surface">' + (enriched.length === 0 ? "Belum Ada Order Menunggu" : "Tidak Ada Order Cocok Skill") + "</h4>" +
        '  <p class="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">' + emptyMsg + "</p>" +
        "</div>";
      return;
    }

    listEl.innerHTML = visible
      .map(({ order: o, match }) => {
        const netEst = Math.round((o.price || 35000) * 0.9);
        const matchPill = match.isMatch
          ? '<span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-[10px] font-bold inline-flex items-center gap-0.5"><span class="material-symbols-outlined text-[12px]">verified</span>Cocok: ' + match.matchedSkills.join(", ") + "</span>"
          : '<span class="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-[10px]">Skill Umum</span>';

        return (
          '<article class="bg-surface-container-lowest rounded-xl p-3.5 shadow-sm border ' + (match.isMatch ? "border-secondary/40" : "border-outline-variant/40") + ' flex flex-col gap-2.5">' +
          '  <div class="flex items-start justify-between gap-2">' +
          '    <div class="flex flex-col min-w-0">' +
          '      <div class="flex items-center gap-1.5 flex-wrap">' +
          '        <span class="font-label-lg text-primary font-bold">' + o.id + "</span>" +
          (o.serviceModeLabel ? '<span class="px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px] font-bold">' + o.serviceModeLabel + "</span>" : "") +
          "      </div>" +
          '      <h4 class="font-label-lg text-on-surface font-bold mt-1 leading-snug">' + o.service + "</h4>" +
          "    </div>" +
          '    <div class="text-right shrink-0">' +
          '      <span class="text-[10px] text-on-surface-variant block">Est. Bersih (90%)</span>' +
          '      <span class="font-headline-sm text-secondary font-extrabold">' + Store.formatRupiah(netEst) + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <div class="flex flex-wrap items-center gap-1">' +
          matchPill +
          (o.scheduleLabel ? '<span class="px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-[10px]">📅 ' + o.scheduleLabel + "</span>" : "") +
          (o.dropoffLabel ? '<span class="px-2 py-0.5 rounded-full bg-primary-fixed/50 text-on-primary-fixed font-label-sm text-[10px]">📦 ' + o.dropoffLabel + "</span>" : "") +
          (o.guidePhotoDataUrl ? '<span class="px-2 py-0.5 rounded-full bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10px]">📷 Ada Foto Panduan</span>' : "") +
          "  </div>" +
          '  <div class="bg-surface-container-low rounded-lg p-2.5 flex items-start gap-2 text-body-sm text-on-surface-variant">' +
          '    <span class="material-symbols-outlined text-primary text-[16px] mt-0.5 shrink-0">location_on</span>' +
          '    <div class="flex flex-col min-w-0">' +
          '      <span class="font-label-sm text-on-surface font-bold truncate">' + o.customerName + " • " + (o.shortLocation || o.address) + "</span>" +
          '      <span class="text-[11px] truncate">' + o.address + (o.roomPosition ? " (" + o.roomPosition + ")" : "") + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <button type="button" data-claim-order="' + o.id + '" class="claim-bursa-btn w-full min-h-[42px] rounded-lg ' + (localState.isOnline ? "bg-primary hover:bg-primary-container text-on-primary shadow-sm" : "bg-surface-container-high text-outline") + ' font-label-md text-label-md font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all">' +
          '    <span class="material-symbols-outlined text-[18px]">bolt</span>' +
          (localState.isOnline ? "Ambil Order Sekarang" : "Aktifkan Online untuk Ambil Order") +
          "  </button>" +
          "</article>"
        );
      })
      .join("");

    listEl.querySelectorAll(".claim-bursa-btn").forEach((btn) => {
      btn.addEventListener("click", () => claimBursaOrder(btn.dataset.claimOrder));
    });
  }

  function renderIdentityAndKPIs() {
    const initials = session.avatarInitials || Auth.getInitials(session.name);
    document.getElementById("tukangHeaderInitials").textContent = initials;
    document.getElementById("tukangCardInitials").textContent = initials;
    document.getElementById("tukangCardName").textContent = session.name;
    const adminMe = Store.loadState().tukangs.find((t) => t.id === getCurrentTukangId());
    const cardSpecEl = document.getElementById("tukangCardSpecialty");
    if (cardSpecEl) {
      if (adminMe && Array.isArray(adminMe.skills) && adminMe.skills.length) {
        cardSpecEl.textContent = adminMe.skills.join(" • ");
      } else if (session.specialty) {
        cardSpecEl.textContent = session.specialty;
      }
    }
    document.getElementById("tukangProfInitials").textContent = initials;
    document.getElementById("tukangProfName").textContent = session.name;
    const bank = localState.bank || { code: "BCA", number: "812-004-9812", holder: "Joko Santoso" };
    const last4 = bank.number.slice(-4);
    const profBankSub = document.getElementById("profBankSubtitle");
    if (profBankSub) profBankSub.textContent = bank.code + " • ****-" + last4 + " (Instant Auto-Withdraw)";
    const profTotalStat = document.getElementById("profTotalOrdersStat");
    if (profTotalStat) profTotalStat.textContent = String(localState.history.filter((h) => h.status === "completed").length);

    document.getElementById("kpiDoneToday").textContent = String(localState.doneToday);
    document.getElementById("kpiEarningsToday").textContent =
      localState.earningsToday >= 1000 ? Math.round(localState.earningsToday / 1000) + "rb" : "Rp0";

    // Active Task Info (show empty state when no assigned task)
    const task = getActiveTask();
    const emptyWrap = document.getElementById("tukangEmptyTaskState");
    const activeWrap = document.getElementById("tukangActiveTaskWrap");

    if (!task) {
      emptyWrap.classList.remove("hidden");
      activeWrap.classList.add("hidden");
      renderBursaOrders();
      renderTukangStandbyMap();
      return;
    }

    emptyWrap.classList.add("hidden");
    activeWrap.classList.remove("hidden");

    const rpStr = Store.formatRupiah(task.price);
    document.getElementById("activeTaskBannerTitle").textContent =
      (task.claimedByTukang ? "Order Bursa Diambil (" : "Tugas Baru Dari Admin (") + task.id + ")";
    document.getElementById("taskCustInitials").textContent = task.customerInitials;
    document.getElementById("taskCustName").textContent = task.customerName;
    document.getElementById("taskCustPhone").textContent = task.customerPhone;
    document.getElementById("taskLocationTitle").textContent = task.locationTitle;
    document.getElementById("taskLocationAddr").textContent = task.locationAddr;
    document.getElementById("taskSpecialNote").textContent = task.note;
    document.getElementById("taskServiceName").textContent = task.service;
    const schedEl = document.getElementById("taskScheduleChip");
    if (schedEl) schedEl.textContent = task.scheduleLabel || "Segera";

    const metaBadgesEl = document.getElementById("taskMetaBadges");
    if (metaBadgesEl) {
      const badges = [];
      if (task.serviceModeLabel) {
        badges.push('<span class="px-2 py-0.5 rounded-md bg-primary-fixed text-on-primary-fixed font-label-sm text-[10px]">' + task.serviceModeLabel + "</span>");
      }
      if (task.dropoffLabel) {
        badges.push('<span class="px-2 py-0.5 rounded-md bg-secondary-container/70 text-on-secondary-container font-label-sm text-[10px]">📦 ' + task.dropoffLabel + "</span>");
      }
      if (task.insuranceEnabled) {
        badges.push('<span class="px-2 py-0.5 rounded-md bg-tertiary-fixed text-on-tertiary-fixed font-label-sm text-[10px]">🛡️ Asuransi Aktif</span>');
      }
      metaBadgesEl.innerHTML = badges.join("");
    }

    const photoBox = document.getElementById("taskGuidePhotoBox");
    if (photoBox) {
      if (task.guidePhotoDataUrl) {
        document.getElementById("taskGuidePhotoImg").src = task.guidePhotoDataUrl;
        document.getElementById("taskGuidePhotoName").textContent = task.guidePhotoName || "panduan-customer.jpg";
        photoBox.classList.remove("hidden");
      } else {
        photoBox.classList.add("hidden");
      }
    }

    document.getElementById("mapDestLabel").textContent = "Rute OSM ke " + task.locationTitle;
    renderTukangNavMap(task);

    document.getElementById("settlementTotalBadge").textContent = rpStr;
    document.getElementById("qrisPromptLabel").textContent = "Tunjukkan QR code ini ke " + task.customerName;
    document.getElementById("qrisRefLabel").textContent = "Ref: " + task.id.replace("#", "") + "-RAKIT";
    document.getElementById("qrisServiceSub").textContent = task.service;
    document.getElementById("qrisAmountLabel").textContent = rpStr;
    document.getElementById("cashAmountBig").textContent = rpStr;
    document.getElementById("cashCheckTitle").textContent = "Uang Tunai Pas " + rpStr + " Sudah Diterima";
    document.getElementById("cashCheckDesc").textContent =
      "Saya menyatakan telah menerima fisik uang tunai dari " + task.customerName + " secara lengkap.";

    // Restore arrived/finished visual state
    const arrivedBtn = document.getElementById("arrivedBtn");
    if (localState.arrived) {
      arrivedBtn.classList.remove("bg-primary");
      arrivedBtn.classList.add("bg-secondary");
      arrivedBtn.innerHTML = '<span class="material-symbols-outlined text-[20px]">done_all</span> Tiba di Lokasi (Tercatat)';
    }

    const finishBtn = document.getElementById("finishBtn");
    if (localState.taskFinished) {
      finishBtn.classList.remove("bg-secondary");
      finishBtn.classList.add("bg-primary");
      finishBtn.innerHTML = '<span class="material-symbols-outlined text-[22px]">check_circle</span> Tugas Berhasil Diselesaikan!';
    }
  }

  let tukangHistoryFilter = "all"; // all | completed | cancelled
  let tukangHistoryQuery = "";

  function renderHistoryTab() {
    const completedItems = localState.history.filter((h) => h.status === "completed");
    const completedLocal = completedItems.length;
    const cancelledLocal = localState.history.filter((h) => h.status === "cancelled").length;
    const totalAll = localState.history.length;
    const totalNet = completedItems.reduce((acc, h) => acc + (Number(h.amount) || 0), 0);

    document.getElementById("riwayatStatCompleted").textContent = String(completedLocal);
    document.getElementById("riwayatStatNet").textContent = Store.formatRupiah(totalNet);
    document.getElementById("thCountAll").textContent = String(totalAll);
    document.getElementById("thCountCompleted").textContent = String(completedLocal);
    document.getElementById("thCountCancelled").textContent = String(cancelledLocal);

    document.querySelectorAll(".tukang-history-pill").forEach((btn) => {
      const isAct = btn.dataset.filter === tukangHistoryFilter;
      btn.className = isAct
        ? "tukang-history-pill px-4 py-2 rounded-full font-label-md text-label-md transition-all shrink-0 bg-primary text-on-primary hover:bg-primary-container shadow-sm"
        : "tukang-history-pill px-4 py-2 rounded-full font-label-md text-label-md transition-all shrink-0 bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-primary";
    });

    const q = tukangHistoryQuery.trim().toLowerCase();
    const filtered = localState.history.filter((item) => {
      const matchFilter = tukangHistoryFilter === "all" || item.status === tukangHistoryFilter;
      const blob = (item.id + " " + item.customer + " " + item.location + " " + item.service + " " + (item.serviceDesc || "")).toLowerCase();
      const matchQuery = !q || blob.includes(q);
      return matchFilter && matchQuery;
    });

    const listEl = document.getElementById("tukangHistoryList");
    const emptyEl = document.getElementById("tukangHistoryEmptyState");

    if (filtered.length === 0) {
      listEl.innerHTML = "";
      emptyEl.classList.remove("hidden");
      emptyEl.classList.add("flex");
      return;
    }

    emptyEl.classList.add("hidden");
    emptyEl.classList.remove("flex");

    listEl.innerHTML = filtered
      .map((item) => {
        const initials = item.initials || Auth.getInitials(item.customer);

        // Variant: Cancelled
        if (item.status === "cancelled" || item.variant === "cancelled") {
          return (
            '<article class="bg-surface-container-lowest rounded-xl p-4 shadow-sm flex flex-col gap-space-sm transition-all">' +
            '  <div class="flex items-start justify-between gap-space-xs">' +
            '    <div class="flex flex-col">' +
            '      <div class="flex items-center gap-1.5">' +
            '        <span class="font-label-lg text-label-lg text-on-surface font-bold">' + item.id + "</span>" +
            '        <span class="w-1 h-1 rounded-full bg-outline-variant"></span>' +
            '        <span class="font-label-sm text-label-sm text-on-surface-variant">' + item.date + "</span>" +
            "      </div>" +
            '      <span class="font-body-sm text-body-sm text-error flex items-center gap-1 mt-0.5"><span class="material-symbols-outlined text-[15px]">cancel</span>' + (item.durationText || "Dibatalkan oleh Sistem") + "</span>" +
            "    </div>" +
            '    <span class="px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0"><span class="material-symbols-outlined text-[14px]">block</span>Dibatalkan</span>' +
            "  </div>" +
            '  <div class="bg-surface-container-low p-3 rounded-lg flex items-start gap-space-sm">' +
            '    <div class="w-9 h-9 rounded-full bg-surface-variant flex items-center justify-center text-on-surface-variant shrink-0 font-bold font-label-md text-label-md">' + initials + "</div>" +
            '    <div class="flex flex-col min-w-0">' +
            '      <span class="font-label-md text-label-md text-on-surface truncate">' + item.customer + "</span>" +
            '      <span class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 mt-0.5"><span class="material-symbols-outlined text-[14px] text-outline shrink-0">location_on</span><span class="truncate">' + item.location + "</span></span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col gap-1.5">' +
            '    <div class="flex items-center gap-1.5 text-on-surface"><span class="material-symbols-outlined text-outline text-[18px]">' + (item.serviceIcon || "local_shipping") + '</span><span class="font-label-lg text-label-lg text-on-surface font-semibold">' + item.service + "</span></div>" +
            '    <div class="p-3 bg-error-container/40 rounded-lg flex items-start gap-2">' +
            '      <span class="material-symbols-outlined text-error text-[18px] shrink-0 mt-0.5">thunderstorm</span>' +
            '      <div class="flex flex-col"><span class="font-label-sm text-label-sm text-on-surface font-bold">Penyebab Pembatalan</span><span class="font-body-sm text-body-sm text-on-surface-variant">' + (item.cancelReason || "Dibatalkan customer.") + "</span></div>" +
            "    </div>" +
            "  </div>" +
            '  <div class="bg-surface-container p-3 rounded-lg flex items-center justify-between gap-2">' +
            '    <div class="flex flex-col"><span class="font-label-sm text-label-sm text-secondary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[15px]">currency_exchange</span>Kompensasi OTW Masuk ke Dompet</span><span class="font-body-sm text-body-sm text-on-surface-variant">Biaya kehadiran tukang di titik lokasi</span></div>' +
            '    <div class="text-right shrink-0"><span class="font-label-sm text-label-sm text-on-surface-variant block">Kompensasi</span><span class="font-headline-sm text-headline-sm text-secondary font-bold">+' + Store.formatRupiah(item.amount) + "</span></div>" +
            "  </div>" +
            '  <div class="grid grid-cols-2 gap-space-sm pt-1">' +
            '    <button type="button" data-thaction="detail" data-thid="' + item.id + '" class="th-action-btn h-10 px-3 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[18px]">info</span>Detail Batal</button>' +
            '    <button type="button" data-thaction="dispatcher" data-thid="' + item.id + '" class="th-action-btn h-10 px-3 rounded-lg bg-primary text-on-primary font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[18px]">support_agent</span>Hubungi Admin</button>' +
            "  </div>" +
            "</article>"
          );
        }

        // Variant: Warranty 48 Jam
        if (item.variant === "warranty") {
          return (
            '<article class="bg-surface-container-lowest rounded-xl p-4 shadow-sm flex flex-col gap-space-sm transition-all">' +
            '  <div class="flex items-start justify-between gap-space-xs">' +
            '    <div class="flex flex-col">' +
            '      <div class="flex items-center gap-1.5"><span class="font-label-lg text-label-lg text-on-surface font-bold">' + item.id + '</span><span class="w-1 h-1 rounded-full bg-outline-variant"></span><span class="font-label-sm text-label-sm text-on-surface-variant">' + item.date + "</span></div>" +
            '      <span class="font-body-sm text-body-sm text-primary flex items-center gap-1 mt-0.5 font-medium"><span class="material-symbols-outlined text-[15px]">security</span>' + item.durationText + "</span>" +
            "    </div>" +
            '    <span class="px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0"><span class="material-symbols-outlined text-[14px]">shield</span>Garansi 48 Jam</span>' +
            "  </div>" +
            '  <div class="bg-surface-container-low p-3 rounded-lg flex items-start gap-space-sm">' +
            '    <div class="w-9 h-9 rounded-full bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0 font-bold font-label-md text-label-md">' + initials + "</div>" +
            '    <div class="flex flex-col min-w-0"><span class="font-label-md text-label-md text-on-surface truncate">' + item.customer + '</span><span class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 mt-0.5"><span class="material-symbols-outlined text-[14px] text-outline shrink-0">location_on</span><span class="truncate">' + item.location + "</span></span></div>" +
            "  </div>" +
            '  <div class="flex flex-col gap-1">' +
            '    <div class="flex items-center gap-1.5 text-on-surface"><span class="material-symbols-outlined text-primary text-[18px]">' + (item.serviceIcon || "handyman") + '</span><span class="font-label-lg text-label-lg text-on-surface font-semibold">' + item.service + "</span></div>" +
            '    <p class="font-body-sm text-body-sm text-on-surface-variant">' + (item.serviceDesc || "") + "</p>" +
            "  </div>" +
            '  <div class="bg-surface-container p-3 rounded-lg flex items-center justify-between gap-2">' +
            '    <div class="flex flex-col"><span class="font-label-sm text-label-sm text-secondary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[15px]">add_circle</span>Insentif Dispatcher Ditanggung Sistem</span><span class="font-body-sm text-body-sm text-on-surface-variant">Kompensasi bensin &amp; transport</span></div>' +
            '    <div class="text-right shrink-0"><span class="font-label-sm text-label-sm text-on-surface-variant block">Saldo Masuk</span><span class="font-headline-sm text-headline-sm text-primary font-bold">+' + Store.formatRupiah(item.amount) + "</span></div>" +
            "  </div>" +
            '  <div class="grid grid-cols-2 gap-space-sm pt-1">' +
            '    <button type="button" data-thaction="detail" data-thid="' + item.id + '" class="th-action-btn h-10 px-3 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[18px]">visibility</span>Lihat Detail</button>' +
            '    <button type="button" data-thaction="help" data-thid="' + item.id + '" class="th-action-btn h-10 px-3 rounded-lg bg-surface-container-low text-on-surface-variant hover:text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[18px]">help</span>Bantuan</button>' +
            "  </div>" +
            "</article>"
          );
        }

        // Variant: Completed with Review or QRIS Breakdown
        const hasBreakdown = item.variant === "qris_breakdown" || (item.grossAmount && item.feeAmount > 0 && !item.review);
        const hasRealProofImgs = !!(item.proofBeforePhoto || item.proofAfterPhoto);
        const photoProofHtml = hasRealProofImgs
          ? '<div class="flex flex-col gap-1.5 mt-1">' +
            '  <span class="font-label-sm text-label-sm text-secondary font-bold flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">verified</span>Bukti Foto Hasil Kerja Terverifikasi</span>' +
            '  <div class="grid grid-cols-2 gap-2">' +
            (item.proofBeforePhoto
              ? '<div class="relative rounded-lg overflow-hidden border border-outline-variant/50 h-20"><img src="' + item.proofBeforePhoto + '" alt="Foto Sebelum" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-inverse-surface/80 text-inverse-on-surface text-[9px] font-bold">Sebelum</span></div>'
              : "") +
            (item.proofAfterPhoto
              ? '<div class="relative rounded-lg overflow-hidden border border-secondary/50 h-20"><img src="' + item.proofAfterPhoto + '" alt="Foto Sesudah" class="w-full h-full object-cover" /><span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-secondary text-on-secondary text-[9px] font-bold">Sesudah</span></div>'
              : "") +
            "  </div>" +
            "</div>"
          : item.photoProofCount
          ? '<div class="flex items-center gap-2.5 mt-0.5">' +
            '  <div class="w-14 h-14 rounded-lg bg-primary-fixed/50 text-primary flex flex-col items-center justify-center shrink-0"><span class="material-symbols-outlined text-[22px]">photo_library</span><span class="text-[9px] font-bold">' + item.photoProofCount + ' FOTO</span></div>' +
            '  <div class="flex flex-col"><span class="font-label-sm text-label-sm text-on-surface-variant">Dokumentasi Hasil</span><span class="font-body-sm text-body-sm text-secondary font-bold flex items-center gap-0.5"><span class="material-symbols-outlined text-[14px]">verified</span> ' + item.photoProofCount + " Foto Terverifikasi</span></div>" +
            "</div>"
          : "";

        const reviewHtml = item.review
          ? '<div class="bg-tertiary-fixed/25 p-3 rounded-lg flex flex-col gap-1">' +
            '  <div class="flex items-center gap-0.5 text-tertiary">' +
            '    <span class="material-symbols-outlined icon-filled text-[16px]">star</span><span class="material-symbols-outlined icon-filled text-[16px]">star</span><span class="material-symbols-outlined icon-filled text-[16px]">star</span><span class="material-symbols-outlined icon-filled text-[16px]">star</span><span class="material-symbols-outlined icon-filled text-[16px]">star</span>' +
            '    <span class="font-label-sm text-label-sm font-bold text-on-tertiary-fixed-variant ml-1">' + (item.rating ? item.rating.toFixed(1) : "5.0") + " / 5.0</span>" +
            "  </div>" +
            '  <p class="font-body-sm text-body-sm text-on-tertiary-fixed-variant italic">"' + item.review + '"</p>' +
            "</div>"
          : "";

        const financeHtml = hasBreakdown
          ? '<div class="bg-surface-container p-3 rounded-lg flex flex-col gap-1">' +
            '  <div class="flex items-center justify-between text-body-sm"><span class="text-on-surface-variant">Total Order (Kotor)</span><span class="text-on-surface">' + Store.formatRupiah(item.grossAmount || item.amount) + "</span></div>" +
            '  <div class="flex items-center justify-between text-body-sm"><span class="text-on-surface-variant">Biaya Layanan Tukang-In (10%)</span><span class="text-error">-' + Store.formatRupiah(item.feeAmount || 0) + "</span></div>" +
            '  <div class="pt-1.5 mt-1 flex items-center justify-between gap-2">' +
            '    <div class="flex items-center gap-1.5"><span class="font-label-sm text-label-sm uppercase px-1.5 py-0.5 bg-surface-container-highest text-on-surface-variant rounded">' + item.payment + '</span><span class="font-label-md text-label-md text-on-surface font-bold">Pendapatan Bersih:</span></div>' +
            '    <span class="font-headline-sm text-headline-sm text-secondary font-bold">' + Store.formatRupiah(item.amount) + "</span>" +
            "  </div>" +
            "</div>"
          : '<div class="bg-surface-container p-3 rounded-lg flex items-center justify-between gap-2">' +
            '  <div class="flex flex-col"><span class="font-label-sm text-label-sm text-on-surface-variant">Metode Pembayaran</span><span class="font-label-md text-label-md text-on-surface font-semibold">' + item.payment + "</span></div>" +
            '  <div class="text-right shrink-0"><span class="font-label-sm text-label-sm text-on-surface-variant block">Pendapatan Bersih</span><span class="font-headline-sm text-headline-sm text-secondary font-bold">' + Store.formatRupiah(item.amount) + "</span></div>" +
            "</div>";

        return (
          '<article class="bg-surface-container-lowest rounded-xl p-4 shadow-sm flex flex-col gap-space-sm transition-all">' +
          '  <div class="flex items-start justify-between gap-space-xs">' +
          '    <div class="flex flex-col">' +
          '      <div class="flex items-center gap-1.5"><span class="font-label-lg text-label-lg text-on-surface font-bold">' + item.id + '</span><span class="w-1 h-1 rounded-full bg-outline-variant"></span><span class="font-label-sm text-label-sm text-on-surface-variant">' + item.date + "</span></div>" +
          '      <span class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 mt-0.5"><span class="material-symbols-outlined text-[15px] text-secondary">' + (item.durationIcon || "timer") + "</span>" + (item.durationText || "Selesai Tepat Waktu") + "</span>" +
          "    </div>" +
          '    <span class="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-bold flex items-center gap-1 shrink-0"><span class="material-symbols-outlined text-[14px]">check_circle</span>Selesai (Lunas)</span>' +
          "  </div>" +
          '  <div class="bg-surface-container-low p-3 rounded-lg flex items-start gap-space-sm">' +
          '    <div class="w-9 h-9 rounded-full bg-primary-fixed flex items-center justify-center text-on-primary-fixed shrink-0 font-bold font-label-md text-label-md">' + initials + "</div>" +
          '    <div class="flex flex-col min-w-0"><span class="font-label-md text-label-md text-on-surface truncate">' + item.customer + '</span><span class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1 mt-0.5"><span class="material-symbols-outlined text-[14px] text-outline shrink-0">location_on</span><span class="truncate">' + item.location + "</span></span></div>" +
          "  </div>" +
          '  <div class="flex flex-col gap-1.5">' +
          '    <div class="flex items-center gap-1.5 text-on-surface"><span class="material-symbols-outlined text-primary text-[18px]">' + (item.serviceIcon || "build") + '</span><span class="font-label-lg text-label-lg text-on-surface font-semibold">' + item.service + "</span></div>" +
          (item.serviceDesc ? '<p class="font-body-sm text-body-sm text-on-surface-variant">' + item.serviceDesc + "</p>" : "") +
          photoProofHtml +
          "  </div>" +
          reviewHtml +
          financeHtml +
          '  <div class="grid grid-cols-2 gap-space-sm pt-1">' +
          '    <button type="button" data-thaction="detail" data-thid="' + item.id + '" class="th-action-btn h-10 px-3 rounded-lg bg-surface-container text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[18px]">visibility</span>Lihat Detail</button>' +
          '    <button type="button" data-thaction="help" data-thid="' + item.id + '" class="th-action-btn h-10 px-3 rounded-lg bg-surface-container-low text-on-surface-variant hover:text-on-surface font-label-md text-label-md flex items-center justify-center gap-1.5 active:scale-95 transition-transform"><span class="material-symbols-outlined text-[18px]">help</span>Bantuan</button>' +
          "  </div>" +
          "</article>"
        );
      })
      .join("");

    listEl.querySelectorAll(".th-action-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const oid = btn.dataset.thid;
        const act = btn.dataset.thaction;
        if (act === "dispatcher") {
          showToast("Menghubungkan ke Dispatcher Operasional Tukang-In untuk " + oid + "...", "info");
        } else if (act === "help") {
          openModal(
            "Pusat Bantuan " + oid,
            '<p class="text-body-sm text-on-surface-variant">Butuh bantuan terkait pembayaran selisih tip atau ketidaksesuaian barang pelanggan kos?</p>' +
              '<div class="flex flex-col gap-2 my-1">' +
              '  <button type="button" onclick="window.__tukangHelpPick(\'Laporan selisih nominal QRIS terkirim ke Admin!\')" class="w-full text-left p-3 rounded-lg bg-surface-container flex items-center justify-between text-on-surface font-label-md"><span>Customer salah bayar nominal QRIS</span><span class="material-symbols-outlined text-[18px]">chevron_right</span></button>' +
              '  <button type="button" onclick="window.__tukangHelpPick(\'Laporan kondisi barang dicatat di arsip audit!\')" class="w-full text-left p-3 rounded-lg bg-surface-container flex items-center justify-between text-on-surface font-label-md"><span>Barang rusak sebelum diperbaiki</span><span class="material-symbols-outlined text-[18px]">chevron_right</span></button>' +
              '  <button type="button" onclick="window.__tukangHelpPick(\'Menghubungkan ke Operator WhatsApp Tukang-In...\')" class="w-full text-left p-3 rounded-lg bg-surface-container flex items-center justify-between text-on-surface font-label-md"><span>Hubungi Operator WhatsApp Tukang-In</span><span class="material-symbols-outlined text-[18px]">support</span></button>' +
              "</div>"
          );
        } else {
          const refNum = Math.floor(1000 + Math.random() * 9000);
          openModal(
            "Arsip Pekerjaan " + oid,
            '<div class="p-3 bg-surface-container rounded-lg flex flex-col gap-1">' +
              '<span class="font-label-md text-label-md text-on-surface font-bold">Ringkasan Audit Digital</span>' +
              '<span class="font-body-sm text-body-sm text-on-surface-variant">Check-in GPS valid di koordinat area kos mahasiswa. Pengerjaan telah ditandatangani digital oleh pemesan kamar.</span>' +
              "</div>" +
              '<div class="flex flex-col gap-2 py-1 text-body-sm">' +
              '  <div class="flex justify-between items-center py-1"><span class="text-on-surface-variant">ID Referensi Dispatcher:</span><span class="font-label-md text-on-surface font-semibold">DSP-MALANG-' + refNum + "</span></div>" +
              '  <div class="flex justify-between items-center py-1"><span class="text-on-surface-variant">Status Klaim Garansi:</span><span class="font-label-md text-secondary font-bold">Terproteksi 100%</span></div>' +
              '  <div class="flex justify-between items-center py-1"><span class="text-on-surface-variant">Pencairan Dana:</span><span class="font-label-md text-on-surface font-semibold">Otomatis Masuk Dompet</span></div>' +
              "</div>"
          );
        }
      });
    });
  }

  window.__tukangHelpPick = function (msg) {
    document.getElementById("tukangInfoModal").classList.add("hidden");
    showToast(msg, "success");
  };

  let financePeriod = "week"; // today | week | month

  const FINANCE_DATA = {
    today: {
      subtitle: "Statistik pendapatan hari ini",
      orders: 3,
      delta: "+1 dari kemarin",
      gross: 160000,
      fee: 16000,
      net: 144000,
      chartTitle: "Trend Jam Sibuk Hari Ini",
      target: "78% Target",
      insight: 'Jam paling ramai hari ini pukul <strong class="font-bold">13:00–16:00</strong> (rakit meja &amp; instalasi kos).',
      bars: [
        { label: "08h", valText: "15k", pct: 35, peak: false },
        { label: "10h", valText: "25k", pct: 55, peak: false },
        { label: "12h", valText: "22k", pct: 48, peak: false },
        { label: "14h", valText: "45k", pct: 100, peak: true },
        { label: "16h", valText: "25k", pct: 55, peak: false },
        { label: "18h", valText: "12k", pct: 28, peak: false }
      ]
    },
    week: {
      subtitle: "Statistik pendapatan pekanan",
      orders: 12,
      delta: "+3 dari pekan lalu",
      gross: 520000,
      fee: 52000,
      net: 468000,
      chartTitle: "Trend Harian Minggu Ini",
      target: "92% Target",
      insight: 'Puncak order di <strong class="font-bold">Jumat</strong> (mahasiswa baru check-in kos &amp; perakitan kasur/meja).',
      bars: [
        { label: "Sen", valText: "65k", pct: 59, peak: false },
        { label: "Sel", valText: "80k", pct: 72, peak: false },
        { label: "Rab", valText: "45k", pct: 41, peak: false },
        { label: "Kam", valText: "90k", pct: 81, peak: false },
        { label: "Jum", valText: "110k", pct: 100, peak: true },
        { label: "Sab", valText: "78k", pct: 70, peak: false },
        { label: "Min", valText: "52k", pct: 47, peak: false }
      ]
    },
    month: {
      subtitle: "Statistik pendapatan bulanan",
      orders: 46,
      delta: "+14% dari bulan lalu",
      gross: 2045000,
      fee: 204500,
      net: 1840500,
      chartTitle: "Trend Mingguan Bulan Ini",
      target: "98% Target",
      insight: 'Pekan ke-3 paling tinggi (<strong class="font-bold">Rp560k</strong>) bertepatan awal semester kampus Malang.',
      bars: [
        { label: "Mgg 1", valText: "420k", pct: 75, peak: false },
        { label: "Mgg 2", valText: "490k", pct: 87, peak: false },
        { label: "Mgg 3", valText: "560k", pct: 100, peak: true },
        { label: "Mgg 4", valText: "468k", pct: 83, peak: false }
      ]
    }
  };

  function renderEarningsTab() {
    const bank = localState.bank || { code: "BCA", number: "812-004-9812", holder: "Joko Santoso" };
    document.getElementById("tukangWalletBalance").textContent = Store.formatRupiah(localState.walletBalance);
    document.getElementById("bankBadgeCode").textContent = bank.code;
    document.getElementById("bankAccNumber").textContent = bank.number;
    document.getElementById("bankAccHolder").textContent = "a.n. " + bank.holder;

    // Period switcher visual
    document.querySelectorAll(".finance-period-btn").forEach((btn) => {
      const isAct = btn.dataset.period === financePeriod;
      btn.classList.remove("bg-primary", "text-on-primary", "font-bold", "shadow-sm", "text-on-surface-variant");
      if (isAct) {
        btn.classList.add("bg-primary", "text-on-primary", "font-bold", "shadow-sm");
      } else {
        btn.classList.add("text-on-surface-variant");
      }
    });

    const completedItems = localState.history.filter((h) => h.status === "completed");
    const realOrdersCount = completedItems.length;
    const realGross = completedItems.reduce((acc, h) => acc + (Number(h.grossAmount) || Number(h.amount) || 0), 0);
    const realFee = completedItems.reduce((acc, h) => acc + (Number(h.feeAmount) || 0), 0);
    const realNet = completedItems.reduce((acc, h) => acc + (Number(h.amount) || 0), 0);

    const periodLabels = {
      today: { subtitle: "Statistik pendapatan hari ini", chartTitle: "Trend Jam Sibuk Hari Ini", labels: ["08h", "10h", "12h", "14h", "16h", "18h"] },
      week: { subtitle: "Statistik pendapatan pekanan", chartTitle: "Trend Harian Minggu Ini", labels: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] },
      month: { subtitle: "Statistik pendapatan bulanan", chartTitle: "Trend Mingguan Bulan Ini", labels: ["Mgg 1", "Mgg 2", "Mgg 3", "Mgg 4"] }
    };
    const pl = periodLabels[financePeriod] || periodLabels.week;

    document.getElementById("perfPeriodSubtitle").textContent = pl.subtitle;
    document.getElementById("perfOrdersVal").textContent = String(realOrdersCount);
    document.getElementById("perfOrdersDelta").textContent = realOrdersCount > 0 ? "Aktif tercatat" : "Belum ada tugas selesai";
    document.getElementById("perfGrossVal").textContent = Store.formatRupiah(realGross);
    document.getElementById("perfFeeVal").textContent = "-" + Store.formatRupiah(realFee);
    document.getElementById("perfNetVal").textContent = Store.formatRupiah(realNet);
    document.getElementById("perfChartTitle").textContent = pl.chartTitle;
    document.getElementById("perfTargetBadge").textContent = realOrdersCount > 0 ? "Aktif" : "0% Target";
    document.getElementById("perfInsightText").innerHTML =
      realOrdersCount > 0
        ? 'Total <strong class="font-bold">' + realOrdersCount + " tugas</strong> selesai dengan bagi hasil bersih 90% masuk dompet."
        : "Belum ada data transaksi. Selesaikan tugas pertama Anda untuk melihat grafik pendapatan.";

    // Bar Chart render
    const chartEl = document.getElementById("perfBarChart");
    chartEl.innerHTML = pl.labels
      .map((lbl, idx) => {
        const isLast = idx === pl.labels.length - 1;
        const pct = realNet > 0 && isLast ? 85 : 8;
        const valText = realNet > 0 && isLast ? Math.round(realNet / 1000) + "k" : "0";
        const barColor = realNet > 0 && isLast ? "bg-primary" : "bg-surface-container-high";
        return (
          '<div class="flex-1 flex flex-col items-center gap-1.5 group h-full justify-end">' +
          '  <span class="font-label-sm ' + (realNet > 0 && isLast ? "text-primary font-bold" : "text-outline") + ' text-[10px]">' + valText + "</span>" +
          '  <div class="w-full bg-surface-container rounded-t-md relative flex items-end justify-center" style="height:' + pct + '%;">' +
          '    <div class="w-full ' + barColor + ' rounded-t-md h-full transition-all"></div>' +
          "  </div>" +
          '  <span class="font-label-sm text-on-surface-variant">' + lbl + "</span>" +
          "</div>"
        );
      })
      .join("");

    // Render Mutations List
    const muts = localState.mutations || [];
    const listEl = document.getElementById("tukangEarningsList");
    if (muts.length === 0) {
      listEl.innerHTML =
        '<div class="p-5 rounded-xl bg-surface-container-lowest shadow-sm text-center text-body-sm text-on-surface-variant">Belum ada mutasi saldo. Pendapatan 90% akan otomatis tercatat di sini setelah tugas selesai.</div>';
      return;
    }
    listEl.innerHTML = muts
      .map((m) => {
        if (m.type === "withdraw") {
          return (
            '<div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between gap-3">' +
            '  <div class="flex items-center gap-3 min-w-0">' +
            '    <div class="w-10 h-10 rounded-lg bg-error-container/60 flex items-center justify-center text-error shrink-0"><span class="material-symbols-outlined text-[22px]">arrow_upward</span></div>' +
            '    <div class="flex flex-col min-w-0">' +
            '      <div class="flex items-center gap-1.5"><span class="font-label-md text-on-surface font-bold truncate">' + m.title + '</span><span class="font-label-sm text-on-surface-variant text-[10px]">' + m.id + "</span></div>" +
            '      <span class="font-body-sm text-on-surface-variant truncate">' + m.subtitle + "</span>" +
            '      <span class="font-body-sm text-on-surface-variant text-[11px] mt-0.5">' + m.date + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col items-end shrink-0"><span class="font-headline-sm text-error font-bold">-' + Store.formatRupiah(Math.abs(m.amount)) + '</span><span class="font-label-sm text-on-surface-variant text-[10px]">' + m.tag + "</span></div>" +
            "</div>"
          );
        }

        if (m.type === "bonus") {
          return (
            '<div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between gap-3">' +
            '  <div class="flex items-center gap-3 min-w-0">' +
            '    <div class="w-10 h-10 rounded-lg bg-tertiary-fixed flex items-center justify-center text-on-tertiary-fixed-variant shrink-0"><span class="material-symbols-outlined icon-filled text-[22px]">stars</span></div>' +
            '    <div class="flex flex-col min-w-0">' +
            '      <div class="flex items-center gap-1.5"><span class="font-label-md text-on-surface font-bold truncate">' + m.title + '</span><span class="font-label-sm text-on-surface-variant text-[10px]">' + m.id + "</span></div>" +
            '      <span class="font-body-sm text-on-surface-variant truncate">' + m.subtitle + "</span>" +
            '      <span class="font-body-sm text-on-surface-variant text-[11px] mt-0.5">' + m.date + "</span>" +
            "    </div>" +
            "  </div>" +
            '  <div class="flex flex-col items-end shrink-0"><span class="font-headline-sm text-tertiary font-black">+' + Store.formatRupiah(m.amount) + '</span><span class="font-label-sm text-tertiary font-semibold text-[10px]">' + m.tag + "</span></div>" +
            "</div>"
          );
        }

        return (
          '<div class="p-3.5 rounded-xl bg-surface-container-lowest shadow-sm flex items-center justify-between gap-3">' +
          '  <div class="flex items-center gap-3 min-w-0">' +
          '    <div class="w-10 h-10 rounded-lg bg-secondary-container/40 flex items-center justify-center text-secondary shrink-0"><span class="material-symbols-outlined text-[22px]">arrow_downward</span></div>' +
          '    <div class="flex flex-col min-w-0">' +
          '      <div class="flex items-center gap-1.5"><span class="font-label-md text-on-surface font-bold truncate">' + m.title + '</span><span class="font-label-sm text-on-surface-variant text-[10px]">' + m.id + "</span></div>" +
          '      <span class="font-body-sm text-on-surface-variant truncate">' + m.subtitle + "</span>" +
          '      <span class="font-body-sm text-on-surface-variant text-[11px] mt-0.5">' + m.date + "</span>" +
          "    </div>" +
          "  </div>" +
          '  <div class="flex flex-col items-end shrink-0"><span class="font-headline-sm text-secondary font-black">+' + Store.formatRupiah(m.amount) + '</span><span class="font-label-sm text-secondary font-semibold text-[10px]">' + m.tag + "</span></div>" +
          "</div>"
        );
      })
      .join("");
  }

  function openModal(title, bodyHtml) {
    document.getElementById("tukangModalTitle").textContent = title;
    document.getElementById("tukangModalBody").innerHTML = bodyHtml;
    document.getElementById("tukangInfoModal").classList.remove("hidden");
  }

  function switchTab(tabName) {
    document.getElementById("tukangHeaderTitle").textContent = HEADER_TITLES[tabName] || "Tugas Aktif";

    document.querySelectorAll(".tukang-tab-panel").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.tab !== tabName);
    });

    document.querySelectorAll(".tukang-nav-item").forEach((item) => {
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

    if (tabName === "tugas-aktif") renderIdentityAndKPIs();
    if (tabName === "riwayat") renderHistoryTab();
    if (tabName === "pendapatan") renderEarningsTab();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ==================== EVENT BINDINGS ====================
  document.querySelectorAll(".tukang-nav-item").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      switchTab(link.dataset.path);
    });
  });

  document.getElementById("onlineSwitch").addEventListener("click", toggleOnlineStatus);
  document.getElementById("headerOnlinePill").addEventListener("click", toggleOnlineStatus);
  document.querySelectorAll(".bursa-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      bursaFilter = btn.dataset.bursaFilter;
      renderBursaOrders();
    });
  });
  document.getElementById("tukangHeaderAvatarBtn").addEventListener("click", () => switchTab("profil"));
  document.getElementById("tukangBackActiveBtn").addEventListener("click", () => switchTab("tugas-aktif"));

  document.getElementById("taskCallCustBtn").addEventListener("click", () => {
    showToast("Menghubungi pelanggan melalui panggilan suara...", "info");
  });
  document.getElementById("taskChatCustBtn").addEventListener("click", () => {
    showToast("Membuka WhatsApp pelanggan untuk konfirmasi kedatangan...", "info");
  });

  // Payment Mode Tabs (QRIS vs Cash)
  const tabQris = document.getElementById("tabQris");
  const tabCash = document.getElementById("tabCash");
  const panelQris = document.getElementById("panelQris");
  const panelCash = document.getElementById("panelCash");

  tabQris.addEventListener("click", () => {
    paymentMode = "qris";
    tabQris.classList.add("bg-primary", "text-on-primary", "shadow-sm");
    tabQris.classList.remove("text-on-surface-variant");
    tabCash.classList.remove("bg-primary", "text-on-primary", "shadow-sm");
    tabCash.classList.add("text-on-surface-variant");
    panelQris.classList.remove("hidden");
    panelCash.classList.add("hidden");
  });

  tabCash.addEventListener("click", () => {
    paymentMode = "cash";
    tabCash.classList.add("bg-primary", "text-on-primary", "shadow-sm");
    tabCash.classList.remove("text-on-surface-variant");
    tabQris.classList.remove("bg-primary", "text-on-primary", "shadow-sm");
    tabQris.classList.add("text-on-surface-variant");
    panelCash.classList.remove("hidden");
    panelQris.classList.add("hidden");
  });

  // In-App First-Person Navigation Controls (Tanpa Keluar Aplikasi + Auto-Rotate & Putar Manual 360°)
  function enableAutoHeadingFollow(showFeedback) {
    navAutoFollowHeading = true;
    applyNavMapRotation(-lastTukangHeadingDeg, false);
    const task = getActiveTask();
    if (task) renderTukangNavMap(task, true);
    if (showFeedback) {
      showToast("Peta otomatis berputar mengikuti arah gerak tukang.", "info");
    }
  }

  document.getElementById("openInAppNavBtn").addEventListener("click", () => {
    const task = getActiveTask();
    if (!task) return;
    navAutoFollowHeading = true;
    document.getElementById("inAppNavModal").classList.remove("hidden");
    renderTukangNavMap(task, true);
    if (window.TukangInMap) window.TukangInMap.invalidate("inAppNavOsmMap");
    if (!isLiveDriving && !localState.arrived) {
      startLiveDrive();
    }
  });
  document.getElementById("closeInAppNavBtn").addEventListener("click", () => {
    document.getElementById("inAppNavModal").classList.add("hidden");
  });
  document.getElementById("toggleNav3dBtn").addEventListener("click", () => {
    isNav3dMode = !isNav3dMode;
    const stage = document.getElementById("inAppNav3dStage");
    const btn = document.getElementById("toggleNav3dBtn");
    if (stage) stage.classList.toggle("is-3d", isNav3dMode);
    if (btn) btn.textContent = isNav3dMode ? "3D" : "2D";
    if (window.TukangInMap) window.TukangInMap.invalidate("inAppNavOsmMap");
    showToast(isNav3dMode ? "Mode Perspektif 3D Orang Pertama aktif" : "Mode Peta Atas 2D aktif", "info");
  });
  document.getElementById("recenterNavBtn").addEventListener("click", () => {
    enableAutoHeadingFollow(true);
  });
  document.getElementById("followModePillBtn").addEventListener("click", () => {
    if (navAutoFollowHeading) {
      navAutoFollowHeading = false;
      updateFollowModeUI();
      showToast("Mode putar bebas aktif — gunakan tombol putar / 2 jari / klik kanan geser.", "info");
    } else {
      enableAutoHeadingFollow(true);
    }
  });
  document.getElementById("compassNavBtn").addEventListener("click", () => {
    if (!navAutoFollowHeading) {
      enableAutoHeadingFollow(true);
    } else {
      navAutoFollowHeading = false;
      applyNavMapRotation(0, false);
      showToast("Kompas dikunci menghadap Utara (0°). Klik lagi untuk ikuti arah tukang.", "info");
    }
  });

  // Tap or Hold Rotate Left / Right Buttons for Smooth 360° Spinning
  function bindRotateHoldButton(btnId, stepDeg) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    let holdTimer = null;
    let didHold = false;

    const startHold = () => {
      didHold = false;
      const stage = document.getElementById("inAppNav3dStage");
      navAutoFollowHeading = false;
      clearInterval(holdTimer);
      holdTimer = setInterval(() => {
        didHold = true;
        if (stage) stage.classList.add("is-manual-rotating");
        applyNavMapRotation(navMapRotationDeg + (stepDeg > 0 ? 5 : -5), true);
      }, 30);
    };
    const stopHold = () => {
      clearInterval(holdTimer);
      holdTimer = null;
      const stage = document.getElementById("inAppNav3dStage");
      if (stage) stage.classList.remove("is-manual-rotating");
    };

    btn.addEventListener("pointerdown", startHold);
    btn.addEventListener("pointerup", stopHold);
    btn.addEventListener("pointerleave", stopHold);
    btn.addEventListener("pointercancel", stopHold);
    btn.addEventListener("click", () => {
      if (didHold) return;
      navAutoFollowHeading = false;
      applyNavMapRotation(navMapRotationDeg + stepDeg, true);
    });
  }
  bindRotateHoldButton("rotateLeftNavBtn", 25);
  bindRotateHoldButton("rotateRightNavBtn", -25);

  // Two-Finger Touch Twist + Desktop Right-Click/Shift Drag Rotation directly on Map Stage
  (function initNavStageRotateGestures() {
    const stage = document.getElementById("inAppNav3dStage");
    if (!stage) return;

    let touchStartAngle = null;
    let touchBaseRot = 0;

    function getTouchAngle(t1, t2) {
      return (Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * 180) / Math.PI;
    }

    stage.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        touchStartAngle = getTouchAngle(e.touches[0], e.touches[1]);
        touchBaseRot = navMapRotationDeg;
        navAutoFollowHeading = false;
        stage.classList.add("is-manual-rotating");
      }
    }, { passive: true });

    stage.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && touchStartAngle !== null) {
        const curAngle = getTouchAngle(e.touches[0], e.touches[1]);
        applyNavMapRotation(touchBaseRot + (curAngle - touchStartAngle), true);
      }
    }, { passive: true });

    stage.addEventListener("touchend", () => {
      if (touchStartAngle !== null) {
        touchStartAngle = null;
        stage.classList.remove("is-manual-rotating");
      }
    });

    // Desktop Right-click drag or Shift + Left-click drag to spin 360°
    let mouseRotating = false;
    let mouseStartX = 0;
    let mouseBaseRot = 0;

    stage.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
    stage.addEventListener("mousedown", (e) => {
      if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
        e.preventDefault();
        mouseRotating = true;
        mouseStartX = e.clientX;
        mouseBaseRot = navMapRotationDeg;
        navAutoFollowHeading = false;
        stage.classList.add("is-manual-rotating");
      }
    });
    window.addEventListener("mousemove", (e) => {
      if (!mouseRotating) return;
      const dx = e.clientX - mouseStartX;
      applyNavMapRotation(mouseBaseRot + dx * 0.65, true);
    });
    window.addEventListener("mouseup", () => {
      if (!mouseRotating) return;
      mouseRotating = false;
      stage.classList.remove("is-manual-rotating");
    });
  })();

  document.getElementById("toggleLiveDriveBtn").addEventListener("click", () => {
    if (isLiveDriving) {
      stopLiveDrive();
      showToast("Perjalanan dijeda sementara.", "info");
    } else {
      startLiveDrive();
    }
  });
  document.getElementById("inAppArrivedBtn").addEventListener("click", markArrivedAtKos);

  // Arrived Button
  document.getElementById("arrivedBtn").addEventListener("click", markArrivedAtKos);

  // Work Proof Upload Handlers (Before & After)
  document.getElementById("proofBeforeInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    compressProofImage(file, (dataUrl) => {
      proofBeforeDataUrl = dataUrl;
      updateWorkProofUI();
      showToast("Foto Sebelum Pasang berhasil diunggah!", "success");
    });
  });
  document.getElementById("clearProofBeforeBtn").addEventListener("click", () => {
    proofBeforeDataUrl = "";
    document.getElementById("proofBeforeInput").value = "";
    updateWorkProofUI();
  });

  document.getElementById("proofAfterInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    compressProofImage(file, (dataUrl) => {
      proofAfterDataUrl = dataUrl;
      updateWorkProofUI();
      showToast("Foto Hasil Akhir (Sesudah Pasang) berhasil diunggah!", "success");
    });
  });
  document.getElementById("clearProofAfterBtn").addEventListener("click", () => {
    proofAfterDataUrl = "";
    document.getElementById("proofAfterInput").value = "";
    updateWorkProofUI();
  });

  // Finish & Settle Button
  document.getElementById("finishBtn").addEventListener("click", () => {
    if (localState.taskFinished) {
      showToast("Tugas ini sudah diselesaikan & masuk ke saldo pendapatan.", "info");
      return;
    }
    if (!proofAfterDataUrl) {
      const card = document.getElementById("workProofCard");
      if (card) {
        card.classList.add("border-error", "ring-2", "ring-error/30");
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      showToast("Unggah dulu Foto Sesudah Pasang (wajib sebagai bukti hasil kerja)!", "error");
      return;
    }
    if (paymentMode === "cash" && !document.getElementById("cashCheck").checked) {
      showToast("Centang dulu konfirmasi penerimaan uang tunai pas!", "error");
      return;
    }

    const task = getActiveTask();
    if (!task) {
      showToast("Tidak ada tugas aktif saat ini.", "info");
      return;
    }
    const btn = document.getElementById("finishBtn");
    btn.disabled = true;
    btn.classList.add("opacity-90");
    btn.innerHTML = '<span class="material-symbols-outlined text-[22px] animate-spin">sync</span> Memproses Bukti &amp; Pelunasan...';

    const capturedBefore = proofBeforeDataUrl;
    const capturedAfter = proofAfterDataUrl;
    const proofCount = (capturedBefore ? 1 : 0) + (capturedAfter ? 1 : 0);

    setTimeout(() => {
      const fee = Math.round(task.price * 0.1);
      const net = task.price - fee;
      localState.arrived = false;
      localState.taskFinished = false;
      localState.doneToday += 1;
      localState.earningsToday += net;
      localState.walletBalance += net;
      localState.history.unshift({
        id: task.id,
        date: "Hari Ini, Baru saja",
        durationText: "Selesai Tepat Waktu",
        durationIcon: "timer",
        status: "completed",
        variant: "qris_breakdown",
        customer: task.customerName,
        initials: task.customerInitials,
        location: task.locationAddr,
        service: task.service,
        serviceIcon: "build",
        photoProofCount: proofCount,
        proofBeforePhoto: capturedBefore,
        proofAfterPhoto: capturedAfter,
        payment: paymentMode === "qris" ? "QRIS Lunas" : "Tunai / Cash",
        grossAmount: task.price,
        feeAmount: fee,
        amount: net,
        rating: 5.0,
        review: ""
      });
      if (!Array.isArray(localState.mutations)) localState.mutations = [];
      localState.mutations.unshift({
        id: task.id,
        type: "income",
        title: task.service.split("+")[0].trim(),
        subtitle: task.customerName + " • " + (paymentMode === "qris" ? "QRIS Masuk" : "Setoran COD"),
        date: "Hari Ini, Baru saja",
        amount: net,
        tag: "90% Net"
      });
      saveLocal();

      // Sync completion & proof photos to Admin store (also visible to Customer)
      const adminState = Store.loadState();
      const targetOrder = adminState.orders.find((o) => o.id === task.id);
      if (targetOrder) {
        targetOrder.status = "completed";
        targetOrder.statusBadge = paymentMode === "qris" ? "Selesai (Lunas)" : "Lunas (COD)";
        targetOrder.assignedTukangId = getCurrentTukangId();
        targetOrder.proofBeforePhoto = capturedBefore;
        targetOrder.proofAfterPhoto = capturedAfter;
        targetOrder.proofUploadedAt = "Hari Ini, Baru saja";
      }
      const me = adminState.tukangs.find((t) => t.id === getCurrentTukangId());
      if (me) {
        me.status = "standby";
        me.completedTasks += 1;
        me.walletBalance = (me.walletBalance || 0) + net;
        me.busyNote = "";
      }
      adminState.notifications.unshift({
        id: "NTF-" + Date.now(),
        title: "Tugas " + task.id + " Selesai + " + proofCount + " Bukti Foto",
        body: session.name + " mengunggah bukti hasil kerja & pembayaran " + (paymentMode === "qris" ? "QRIS" : "Tunai") + " " + Store.formatRupiah(task.price) + " lunas.",
        time: "Baru saja",
        type: "success",
        read: false
      });
      if (!Array.isArray(adminState.customerNotifications)) {
        adminState.customerNotifications = [];
      }
      adminState.customerNotifications.unshift({
        id: "CNTF-" + Date.now(),
        type: "completed",
        orderId: task.id,
        customerName: task.customerName,
        tukangId: getCurrentTukangId(),
        tukangName: session.name,
        tukangPhone: (me && me.phone) || "082144556677",
        service: task.service,
        price: task.price,
        paymentLabel: paymentMode === "qris" ? "QRIS Lunas" : "Tunai / COD Lunas",
        proofBeforePhoto: capturedBefore || "",
        proofAfterPhoto: capturedAfter || "",
        time: "Baru saja",
        read: false,
        popupShown: false
      });
      Store.saveState(adminState);

      stopLiveDrive();
      resetRouteCache();
      resetWorkProofs();
      btn.disabled = false;
      btn.classList.remove("opacity-90", "bg-primary");
      btn.classList.add("bg-secondary");
      btn.innerHTML = '<span class="material-symbols-outlined text-[22px]">task_alt</span> Konfirmasi Selesai &amp; Terima Pembayaran';

      renderIdentityAndKPIs();
      showToast("Bukti foto tersimpan & pelunasan " + Store.formatRupiah(task.price) + " berhasil!", "success");
    }, 900);
  });

  // Notifications
  document.getElementById("tukangNotifBtn").addEventListener("click", () => {
    document.getElementById("tukangNotifDot").classList.add("hidden");
    const task = getActiveTask();
    const taskCard = task
      ? '<div class="p-3 rounded-xl bg-primary-fixed/35 border border-primary/20"><p class="font-label-md text-on-surface">Penugasan Aktif dari Admin (' + task.id + ')</p><p class="font-body-sm text-on-surface-variant mt-0.5">' + task.customerName + " • " + task.service + " di " + task.locationTitle + ".</p></div>"
      : '<div class="p-3 rounded-xl bg-surface-container-low"><p class="font-label-md text-on-surface">Belum Ada Penugasan Baru</p><p class="font-body-sm text-on-surface-variant mt-0.5">Tetap aktifkan status Online untuk menerima order dari Admin Tukang-In.</p></div>';
    openModal(
      "Notifikasi Tukang-In",
      '<div class="flex flex-col gap-2.5">' +
        taskCard +
        '<div class="p-3 rounded-xl bg-surface-container-low"><p class="font-label-md text-on-surface">Bonus Rating 4.9 Minggu Ini!</p><p class="font-body-sm text-on-surface-variant mt-0.5">Pertahankan tingkat penerimaan 100% untuk bonus insentif akhir pekan.</p></div>' +
        "</div>"
    );
  });

  // Withdraw Wallet, Bank Account Editor, Period Switcher & Mutations
  window.__confirmWithdraw = function () {
    const amt = localState.walletBalance;
    if (amt <= 0) {
      showToast("Saldo dompet saat ini Rp0.", "error");
      return;
    }
    const bank = localState.bank || { code: "BCA", number: "812-004-9812", holder: "Joko Santoso" };
    localState.walletBalance = 0;
    if (!Array.isArray(localState.mutations)) localState.mutations = [];
    localState.mutations.unshift({
      id: "#WD-" + Math.floor(1000 + Math.random() * 8999),
      type: "withdraw",
      title: "Penarikan Saldo " + bank.code,
      subtitle: "Sukses Masuk Rekening " + bank.holder,
      date: "Hari Ini, Baru saja",
      amount: -amt,
      tag: "Transfer Bank"
    });
    saveLocal();
    document.getElementById("tukangInfoModal").classList.add("hidden");
    renderEarningsTab();
    showToast("Permintaan Pencairan Diajukan! " + Store.formatRupiah(amt) + " dikirim ke " + bank.code + " " + bank.holder + ".", "success");
  };

  window.__saveBankAccount = function (e) {
    e.preventDefault();
    const code = document.getElementById("bankEditCode").value;
    const number = document.getElementById("bankEditNum").value.trim();
    const holder = document.getElementById("bankEditHolder").value.trim();
    if (!number || !holder) return;
    localState.bank = { code, number, holder };
    saveLocal();
    document.getElementById("tukangInfoModal").classList.add("hidden");
    renderEarningsTab();
    renderIdentityAndKPIs();
    showToast("Rekening tujuan pencairan berhasil diperbarui ke " + code + "!", "success");
  };

  function openBankEditorModal() {
    const bank = localState.bank || { code: "BCA", number: "812-004-9812", holder: "Joko Santoso" };
    openModal(
      "Kelola Rekening Pencairan",
      '<form onsubmit="window.__saveBankAccount(event)" class="flex flex-col gap-3">' +
        '<div class="flex flex-col gap-1"><label class="font-label-sm text-on-surface-variant">Bank / E-Wallet</label>' +
        '<select id="bankEditCode" class="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/60 text-body-md">' +
        '<option value="BCA"' + (bank.code === "BCA" ? " selected" : "") + '>Bank BCA</option>' +
        '<option value="BRI"' + (bank.code === "BRI" ? " selected" : "") + '>Bank BRI</option>' +
        '<option value="MDR"' + (bank.code === "MDR" ? " selected" : "") + '>Bank Mandiri</option>' +
        '<option value="DANA"' + (bank.code === "DANA" ? " selected" : "") + '>DANA E-Wallet</option>' +
        "</select></div>" +
        '<div class="flex flex-col gap-1"><label class="font-label-sm text-on-surface-variant">Nomor Rekening / HP</label>' +
        '<input id="bankEditNum" type="text" required value="' + bank.number + '" class="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-outline-variant/60 text-body-md" /></div>' +
        '<div class="flex flex-col gap-1"><label class="font-label-sm text-on-surface-variant">Nama Pemilik Rekening</label>' +
        '<input id="bankEditHolder" type="text" required value="' + bank.holder + '" class="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-outline-variant/60 text-body-md" /></div>' +
        '<button type="submit" class="w-full h-12 rounded-xl bg-primary text-on-primary font-label-lg shadow">Simpan Rekening</button>' +
        "</form>"
    );
  }

  document.getElementById("withdrawWalletBtn").addEventListener("click", () => {
    const bank = localState.bank || { code: "BCA", number: "812-004-9812", holder: "Joko Santoso" };
    openModal(
      "Tarik Saldo Instan (Bebas Biaya)",
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-1.5 text-body-sm">' +
        '<p><strong>Total Siap Cair:</strong> <span class="text-secondary font-bold">' + Store.formatRupiah(localState.walletBalance) + "</span></p>" +
        "<p><strong>Tujuan Rekening:</strong> " + bank.code + " " + bank.number + " (a.n. " + bank.holder + ")</p>" +
        "<p><strong>Biaya Admin:</strong> Rp0 (Gratis 24 Jam untuk Tukang-In)</p>" +
        "</div>" +
        '<button type="button" onclick="window.__confirmWithdraw()" class="w-full h-12 rounded-xl bg-primary text-on-primary font-label-lg text-label-lg shadow">Cairkan ' + Store.formatRupiah(localState.walletBalance) + " Sekarang</button>"
    );
  });

  document.getElementById("editBankInlineBtn").addEventListener("click", openBankEditorModal);
  document.getElementById("manageBankBtn").addEventListener("click", openBankEditorModal);

  document.getElementById("withdrawHistoryBtn").addEventListener("click", () => {
    const withdrawals = (localState.mutations || []).filter((m) => m.type === "withdraw");
    const html = withdrawals.length
      ? withdrawals
          .map(
            (w) =>
              '<div class="p-3 rounded-xl bg-surface-container-low flex items-center justify-between gap-2">' +
              '  <div><p class="font-label-md text-on-surface">' + w.title + ' <span class="text-outline text-[11px]">' + w.id + '</span></p><p class="text-body-sm text-on-surface-variant">' + w.date + "</p></div>" +
              '  <span class="font-label-lg text-error font-bold">-' + Store.formatRupiah(Math.abs(w.amount)) + "</span>" +
              "</div>"
          )
          .join("")
      : '<p class="text-body-sm text-on-surface-variant">Belum ada riwayat penarikan dana.</p>';
    openModal("Riwayat Tarik Dana", '<div class="flex flex-col gap-2">' + html + "</div>");
  });

  document.getElementById("viewAllMutationsBtn").addEventListener("click", () => {
    switchTab("riwayat");
  });

  document.querySelectorAll(".finance-period-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      financePeriod = btn.dataset.period;
      renderEarningsTab();
    });
  });

  // History Search & Filter Bindings
  document.getElementById("tukangHistorySearchInput").addEventListener("input", (e) => {
    tukangHistoryQuery = e.target.value;
    renderHistoryTab();
  });
  document.querySelectorAll(".tukang-history-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      tukangHistoryFilter = pill.dataset.filter;
      renderHistoryTab();
    });
  });
  document.getElementById("resetTukangHistoryBtn").addEventListener("click", () => {
    tukangHistoryFilter = "all";
    tukangHistoryQuery = "";
    document.getElementById("tukangHistorySearchInput").value = "";
    renderHistoryTab();
  });

  // Profile Shift Toggle & Settings Modules
  document.getElementById("toggleShiftBtn").addEventListener("click", toggleOnlineStatus);

  document.getElementById("profToolsBtn").addEventListener("click", () => {
    const adminMe = Store.loadState().tukangs.find((t) => t.id === getCurrentTukangId());
    const skillsStr = adminMe && Array.isArray(adminMe.skills) && adminMe.skills.length
      ? adminMe.skills.join(", ")
      : session.specialty || "Pasang & Rakit, Bongkar Barang, Ngebor Dinding";
    const areasStr = adminMe && Array.isArray(adminMe.serviceAreas) && adminMe.serviceAreas.length
      ? adminMe.serviceAreas.join(", ")
      : session.area || "Malang Raya";
    const rateStr = Store.formatRupiah((adminMe && adminMe.baseRate) || 35000);
    const movingStr = adminMe && adminMe.supportsMoving ? "Bersedia ✓" : "Tidak aktif";
    const equipStr = (adminMe && adminMe.equipment) || "Bor Cordless 18V Bosch, Obeng Set Lengkap, Palu Karet, Tangga Lipat";
    const vehicleStr = (adminMe && adminMe.vehicle) || "Honda Supra X • N 4521 AB";

    openModal(
      "Spesialisasi & Alat Mandiri",
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2 text-body-sm">' +
        "<p><strong>Keahlian Aktif:</strong> " + skillsStr + "</p>" +
        "<p><strong>Area Layanan:</strong> " + areasStr + "</p>" +
        "<p><strong>Tarif Dasar:</strong> <span class='text-primary font-bold'>" + rateStr + " / kunjungan</span></p>" +
        "<p><strong>Opsi Bongkar &amp; Pindah:</strong> " + movingStr + "</p>" +
        "<p><strong>Daftar Peralatan:</strong> " + equipStr + "</p>" +
        "<p><strong>Kendaraan:</strong> " + vehicleStr + "</p>" +
        "</div>"
    );
  });

  document.getElementById("profReviewsBtn").addEventListener("click", () => {
    openModal(
      "Ulasan Mahasiswa (★ 4.9 / 128)",
      '<div class="flex flex-col gap-2.5">' +
        '<div class="p-3 rounded-xl bg-surface-container-low"><p class="text-label-sm text-tertiary font-bold">★★★★★ 5.0 • Nadya (FIA UB)</p><p class="text-body-sm text-on-surface italic mt-1">"Pak Joko solutif bgt pas rak buku knock-down datang belum dipasang. 25 menit kelar, ramah pol!"</p></div>' +
        '<div class="p-3 rounded-xl bg-surface-container-low"><p class="text-label-sm text-tertiary font-bold">★★★★★ 5.0 • Dimas (Sigura-gura)</p><p class="text-body-sm text-on-surface italic mt-1">"Pak Joko sangat ramah dan rapi kerjanya! Kabel yang berantakan juga dibantuin isolasi."</p></div>' +
        '<div class="p-3 rounded-xl bg-surface-container-low"><p class="text-label-sm text-tertiary font-bold">★★★★★ 5.0 • Nadia Safitri (Kos Melati)</p><p class="text-body-sm text-on-surface italic mt-1">"Bawa obeng cordless sendiri, meja belajar &amp; kursi rapi banget."</p></div>' +
        "</div>"
    );
  });

  document.getElementById("profDocsBtn").addEventListener("click", () => {
    openModal(
      "Data Diri & Dokumen Legal",
      '<div class="bg-surface-container-low rounded-xl p-3.5 flex flex-col gap-2 text-body-sm">' +
        '<p class="flex items-center justify-between"><span>KTP Elektronik (e-KTP)</span><strong class="text-secondary">Terverifikasi ✓</strong></p>' +
        '<p class="flex items-center justify-between"><span>SKCK Polda Jatim</span><strong class="text-secondary">Aktif s/d Nov 2026 ✓</strong></p>' +
        '<p class="flex items-center justify-between"><span>Sertifikat K3 Listrik Ringan</span><strong class="text-secondary">Lulus ✓</strong></p>' +
        '<p class="flex items-center justify-between"><span>Asuransi Kecelakaan Kerja</span><strong class="text-primary">Aktif (Tukang-In)</strong></p>' +
        "</div>"
    );
  });

  document.getElementById("profBankBtn").addEventListener("click", openBankEditorModal);

  document.getElementById("profSosBtn").addEventListener("click", () => {
    openModal(
      "Pusat Bantuan & Dispatcher SOS",
      '<div class="flex flex-col gap-2.5">' +
        '<p class="text-body-sm text-on-surface-variant">Butuh bantuan darurat di lapangan atau kendala dengan alamat/customer kos?</p>' +
        '<button type="button" onclick="window.__tukangHelpPick(\'Menghubungi Dispatcher Darurat Tukang-In Malang...\')" class="w-full h-11 rounded-xl bg-error text-on-error font-label-lg flex items-center justify-center gap-2"><span class="material-symbols-outlined text-[19px]">phone_in_talk</span>Telepon Dispatcher SOS 24 Jam</button>' +
        '<button type="button" onclick="window.__tukangHelpPick(\'Chat WhatsApp Operasional Tukang-In dibuka!\')" class="w-full h-11 rounded-xl bg-secondary text-on-secondary font-label-lg flex items-center justify-center gap-2"><span class="material-symbols-outlined text-[19px]">chat</span>Chat Admin Operasional</button>' +
        "</div>"
    );
  });

  // Close modal
  document.getElementById("closeTukangModal").addEventListener("click", () => document.getElementById("tukangInfoModal").classList.add("hidden"));
  document.getElementById("tukangInfoModal").addEventListener("click", (e) => {
    if (e.target.id === "tukangInfoModal") e.target.classList.add("hidden");
  });

  // Logout
  document.getElementById("tukangLogoutBtn").addEventListener("click", () => {
    if (confirm("Yakin ingin keluar dari akun Tukang-In?")) {
      Auth.logout("../index.html");
    }
  });

  // Init
  updateOnlineUI();
  renderIdentityAndKPIs();
  switchTab("tugas-aktif");
})();
