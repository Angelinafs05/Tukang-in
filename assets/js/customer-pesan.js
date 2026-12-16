/**
 * Tukang-In Dedicated Customer Order Page Controller (customer/pesan.html)
 * Full-page 3-step booking with photo upload, interactive OpenStreetMap pin picker,
 * service modes (pasang/bongkar/pindah), drop-off security, and insurance.
 */

(function () {
  const Auth = window.TukangInAuth;
  const Store = window.TukangInAdminStore;
  const Catalog = window.TukangInServices;

  const session = Auth.requireRole("customer", "../index.html");
  if (!session) return;

  const LOCATION_KEY = "tukangin_customer_location_v1";
  const PROFILE_KEY = "tukangin_customer_profile_v1";

  const params = new URLSearchParams(window.location.search);
  const serviceId = params.get("service") || "rakit";
  const requestedMode = params.get("mode") || "";
  const isUrgentParam = params.get("urgent") === "1";
  const svc = Catalog.getById(serviceId);

  let savedLocation = localStorage.getItem(LOCATION_KEY) || "Kos Melati Indah, Jl. Gajayana No. 15B, Malang";
  let savedRoom = "Lantai 2, Kamar 204 — paket di depan pintu kamar";
  try {
    const rawProf = localStorage.getItem(PROFILE_KEY);
    if (rawProf) {
      const p = JSON.parse(rawProf);
      if (p && p.roomNumber) savedRoom = p.roomNumber + " — paket di depan pintu kamar";
    }
  } catch (e) {
    // ignore
  }

  const SERVICE_MODE_META = {
    pasang: { label: "Pasang / Rakit", feeDelta: 0 },
    bongkar: { label: "Bongkar Saja", feeDelta: -5000 },
    bongkar_pindah: { label: "Bongkar + Pindahan", feeDelta: 25000 }
  };

  const IS_ITEM_SERVICE = ["rakit", "bongkar", "angkut"].includes(svc.id);

  const DROPOFF_MODE_META = IS_ITEM_SERVICE
    ? {
        temu_langsung: { label: "Saya Ada di Kos (Rakit Langsung)", shortLabel: "Temu Langsung", fee: 0 },
        titip_aman: { label: "Barang Dititip di Depan/Pos Kos", shortLabel: "Titip Pos Kos", fee: 5000 },
        jemput_simpan: { label: "Amankan Paket Sementara", shortLabel: "Amankan Paket", fee: 15000 }
      }
    : {
        temu_langsung: { label: "Saya Ada di Lokasi (Temu Langsung)", shortLabel: "Temu Langsung", fee: 0 },
        titip_aman: { label: "Koordinasi via Penjaga / Ibu Kos", shortLabel: "Via Penjaga Kos", fee: 0 },
        jemput_simpan: { label: "Koordinasi via Penjaga / Ibu Kos", shortLabel: "Via Penjaga Kos", fee: 0 }
      };

  let currentStep = 1;
  let guidePhotoDataUrl = "";
  let guidePhotoName = "";
  let pinLat = -7.9542;
  let pinLng = 112.6080;
  let mapClickBound = false;

  function showToast(msg, type) {
    const el = document.getElementById("pesanToast");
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
    clearTimeout(window.__pesanToastTimer);
    window.__pesanToastTimer = setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function getTodayDateISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function formatReadableDate(iso) {
    if (!iso || iso === getTodayDateISO()) return "Hari Ini";
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return Number(parts[2]) + " " + (months[Number(parts[1]) - 1] || parts[1]);
  }

  function compressImage(file, callback) {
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
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = function () {
        callback(evt.target.result);
      };
      img.src = evt.target.result;
    };
    reader.readAsDataURL(file);
  }

  function renderPinMap(forceRefit) {
    if (!window.TukangInMap) return;
    const coordsEl = document.getElementById("pesanCoordsLabel");
    if (coordsEl) {
      coordsEl.innerHTML =
        '<span class="material-symbols-outlined text-[14px] text-secondary">my_location</span>' +
        "Koordinat Pin: " + pinLat.toFixed(4) + ", " + pinLng.toFixed(4) + " (Malang Raya)";
    }

    const map = window.TukangInMap.renderMap("pesanPinOsmMap", {
      center: [pinLat, pinLng],
      zoom: 16,
      interactive: true,
      zoomControl: true,
      zoomPosition: "bottomright",
      scrollWheelZoom: true,
      fitBounds: false,
      forceRefit: !!forceRefit,
      markers: [
        {
          coords: [pinLat, pinLng],
          size: [110, 46],
          anchor: [55, 28],
          popup: "<strong>Titik Lokasi Kos</strong><br/>Ketuk titik lain di peta untuk menggeser pin.",
          html:
            '<div class="flex flex-col items-center">' +
            '<div class="bg-error text-on-error p-1.5 rounded-full shadow-lg ring-2 ring-white flex items-center justify-center">' +
            '<span class="material-symbols-outlined text-[18px]">home_pin</span>' +
            "</div>" +
            '<span class="bg-surface-container-lowest text-on-surface text-[10px] font-bold px-2 py-0.5 rounded-md mt-0.5 shadow-sm whitespace-nowrap border border-outline-variant/50">Lokasi Kos</span>' +
            "</div>"
        }
      ]
    });

    if (map && !mapClickBound) {
      mapClickBound = true;
      map.on("click", (e) => {
        pinLat = Number(e.latlng.lat.toFixed(5));
        pinLng = Number(e.latlng.lng.toFixed(5));
        renderPinMap(false);
        showToast("Pin lokasi kos dipindahkan ke koordinat baru!", "info");
      });
    }
  }

  function getPricing() {
    const modeEl = document.querySelector('input[name="pesanServiceMode"]:checked');
    const modeKey = modeEl ? modeEl.value : "pasang";
    const modeMeta = SERVICE_MODE_META[modeKey] || SERVICE_MODE_META.pasang;

    const dropEl = document.querySelector('input[name="pesanDropoffMode"]:checked');
    const dropKey = dropEl ? dropEl.value : "temu_langsung";
    const dropMeta = DROPOFF_MODE_META[dropKey] || DROPOFF_MODE_META.temu_langsung;

    const insuranceEnabled = !!document.getElementById("pesanInsuranceCheck").checked;
    const insuranceFee = insuranceEnabled ? 5000 : 0;

    const code = document.getElementById("pesanVoucherInput").value.trim().toUpperCase();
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
      movingFee: modeMeta.feeDelta > 0 ? modeMeta.feeDelta : 0,
      serviceSubtotal,
      finalPrice
    };
  }

  function updatePriceUI() {
    const p = getPricing();
    const rows = [
      '<div class="flex justify-between"><span>' + svc.title + " (" + p.modeMeta.label + ')</span><span class="font-semibold text-on-surface">' + Store.formatRupiah(p.serviceSubtotal) + "</span></div>"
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

    document.getElementById("pesanPriceBreakdown").innerHTML = rows.join("");
    const discEl = document.getElementById("pesanDiscountInfo");
    if (p.discountAmount > 0) {
      discEl.textContent = "Promo " + p.code + " (-" + Store.formatRupiah(p.discountAmount) + ")";
      discEl.classList.remove("hidden");
    } else {
      discEl.classList.add("hidden");
    }

    const totalFormatted = Store.formatRupiah(p.finalPrice);
    document.getElementById("pesanTotalCardVal").textContent = totalFormatted;
    document.getElementById("pesanFooterTotal").textContent = totalFormatted;
  }

  function goToStep(step) {
    if (step > 1) {
      if (!document.getElementById("pesanServiceInput").value.trim()) {
        showToast("Isi dulu detail barang & pekerjaan pada Langkah 1.", "error");
        step = 1;
      }
    }
    if (step > 2) {
      const addr = document.getElementById("pesanAddressInput").value.trim();
      const room = document.getElementById("pesanRoomPosInput").value.trim();
      if (!addr || !room) {
        showToast("Lengkapi alamat kos dan lokasi kamar/posisi barang dulu.", "error");
        step = 2;
      }
    }

    currentStep = step;
    [1, 2, 3].forEach((n) => {
      document.getElementById("pesanStep" + n).classList.toggle("hidden", n !== step);
    });

    document.querySelectorAll(".pesan-step-tab").forEach((tab) => {
      const n = Number(tab.dataset.pstep);
      const badge = tab.querySelector("span:first-child");
      if (n === step) {
        tab.className = "pesan-step-tab py-2 px-1.5 rounded-lg bg-primary text-on-primary font-label-sm text-[11px] flex items-center justify-center gap-1 transition-all shadow-sm";
        if (badge) badge.className = "w-4 h-4 rounded-full bg-white/25 text-[10px] font-extrabold flex items-center justify-center";
      } else if (n < step) {
        tab.className = "pesan-step-tab py-2 px-1.5 rounded-lg bg-secondary-container/60 text-on-secondary-container font-label-sm text-[11px] flex items-center justify-center gap-1 transition-all";
        if (badge) badge.className = "w-4 h-4 rounded-full bg-secondary text-on-secondary text-[10px] font-extrabold flex items-center justify-center";
      } else {
        tab.className = "pesan-step-tab py-2 px-1.5 rounded-lg text-on-surface-variant font-label-sm text-[11px] flex items-center justify-center gap-1 transition-all";
        if (badge) badge.className = "w-4 h-4 rounded-full bg-outline-variant/40 text-[10px] font-extrabold flex items-center justify-center";
      }
    });

    const prevBtn = document.getElementById("pesanPrevStepBtn");
    const nextLabel = document.getElementById("pesanNextStepLabel");
    const nextIcon = document.getElementById("pesanNextStepIcon");

    prevBtn.classList.toggle("hidden", step === 1);
    if (step === 1) {
      nextLabel.textContent = "Lanjut: Jadwal";
      nextIcon.textContent = "arrow_forward";
    } else if (step === 2) {
      nextLabel.textContent = "Lanjut: Bayar";
      nextIcon.textContent = "arrow_forward";
      renderPinMap(false);
    } else {
      nextLabel.textContent = "Konfirmasi & Pesan";
      nextIcon.textContent = "check_circle";
      updatePriceUI();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function submitOrder() {
    const serviceDesc = document.getElementById("pesanServiceInput").value.trim();
    const address = document.getElementById("pesanAddressInput").value.trim();
    const roomPosition = document.getElementById("pesanRoomPosInput").value.trim();
    const note = document.getElementById("pesanNoteInput").value.trim();
    const scheduledDate = document.getElementById("pesanDateInput").value || getTodayDateISO();
    const scheduledSlot = document.getElementById("pesanTimeSlotSelect").value;
    const scheduleLabel = formatReadableDate(scheduledDate) + " • " + scheduledSlot.split(" (")[0];
    const payment = document.getElementById("pesanPaymentSelect").value;
    const p = getPricing();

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
      urgent: isUrgentParam || scheduledSlot.indexOf("Segera") !== -1,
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
      guidePhotoDataUrl: guidePhotoDataUrl || "",
      guidePhotoName: guidePhotoName || "",
      address: address || savedLocation,
      shortLocation: (address || savedLocation).split(",")[0],
      service: serviceDesc,
      serviceDetail: p.modeMeta.label + (roomPosition ? " • " + roomPosition : ""),
      serviceIcon: svc.icon,
      note: fullNote,
      payment,
      paymentShort: payment.split(" (")[0],
      paymentSubNote:
        p.discountAmount > 0
          ? "Kupon " + p.code + " (-" + Store.formatRupiah(p.discountAmount) + ")"
          : p.insuranceEnabled
          ? "Termasuk Asuransi Barang"
          : "Order Customer App",
      paymentPaid: payment.indexOf("Lunas") !== -1,
      price: p.finalPrice,
      assignedTukangId: null,
      lat: pinLat,
      lng: pinLng,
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
        (guidePhotoDataUrl ? " + Foto Panduan" : "") +
        ".",
      time: "Baru saja",
      type: "urgent",
      read: false
    });
    Store.saveState(state);
    localStorage.setItem(LOCATION_KEY, address || savedLocation);

    const btn = document.getElementById("pesanNextStepBtn");
    btn.disabled = true;
    document.getElementById("pesanNextStepLabel").textContent = "Mengirim Pesanan...";
    showToast("Pesanan " + newId + " berhasil dibuat! Mengalihkan ke Pesanan Saya...", "success");
    setTimeout(() => {
      window.location.href = "./dashboard.html#pesanan";
    }, 650);
  }

  // ==================== INIT UI ====================
  document.getElementById("pesanHeaderSvcLabel").textContent = svc.title;
  document.getElementById("pesanHeroTitle").textContent = svc.title;
  document.getElementById("pesanHeroDesc").textContent = svc.fullDesc;
  document.getElementById("pesanHeroPrice").textContent = Store.formatRupiah(svc.basePrice);
  document.getElementById("pesanHeroEst").textContent = svc.estDuration;
  document.getElementById("pesanHeroTools").textContent = svc.toolsNote;
  document.getElementById("pesanHeroIcon").textContent = svc.icon;
  document.getElementById("pesanHeroIconBox").className =
    "w-12 h-12 rounded-xl " + svc.iconBoxClass + " flex items-center justify-center shrink-0 shadow-sm";

  document.getElementById("pesanServiceInput").value = svc.defaultDetail;
  document.getElementById("pesanAddressInput").value = savedLocation;
  document.getElementById("pesanRoomPosInput").value = savedRoom;
  document.getElementById("pesanDateInput").value = getTodayDateISO();

  const initialMode = SERVICE_MODE_META[requestedMode] ? requestedMode : (svc.defaultMode || "pasang");
  const defaultModeRadio = document.querySelector('input[name="pesanServiceMode"][value="' + initialMode + '"]');
  if (defaultModeRadio) defaultModeRadio.checked = true;

  // Adapt Step 3 Access Options based on service type (Furniture/Moving vs On-site Repair)
  if (!IS_ITEM_SERVICE) {
    document.getElementById("pesanAccessSectionTitle").textContent = "Kehadiran & Akses Lokasi Pengerjaan";
    document.getElementById("pesanAccessSectionSub").textContent =
      "Pilih cara tukang mengakses titik perbaikan/pemasangan di kamar atau rumah Anda:";
    document.getElementById("accessOpt1Title").textContent = "Saya Ada di Lokasi (Temu Langsung)";
    document.getElementById("accessOpt1Desc").textContent =
      "Anda berada di kos/rumah untuk menunjukkan langsung titik pengerjaan ke tukang.";
    document.getElementById("accessOpt2Title").textContent = "Koordinasi via Penjaga / Ibu Kos";
    document.getElementById("accessOpt2Desc").textContent =
      "Bila Anda sedang keluar — tukang lapor penjaga kos & wajib foto check-in di gerbang.";
    const opt2Fee = document.getElementById("accessOpt2Fee");
    opt2Fee.textContent = "Gratis";
    opt2Fee.className = "font-label-sm text-secondary font-bold shrink-0";
    document.getElementById("accessOpt3Wrap").classList.add("hidden");
  }

  // Event Bindings
  document.getElementById("pesanBackBtn").addEventListener("click", () => {
    if (document.referrer && document.referrer.indexOf("layanan.html") !== -1) {
      window.location.href = "./layanan.html";
    } else {
      window.location.href = "./dashboard.html";
    }
  });

  document.querySelectorAll(".pesan-step-tab").forEach((tab) => {
    tab.addEventListener("click", () => goToStep(Number(tab.dataset.pstep)));
  });

  document.getElementById("pesanPrevStepBtn").addEventListener("click", () => {
    if (currentStep > 1) goToStep(currentStep - 1);
  });

  document.getElementById("pesanNextStepBtn").addEventListener("click", () => {
    if (currentStep < 3) {
      goToStep(currentStep + 1);
    } else {
      submitOrder();
    }
  });

  document.getElementById("pesanOrderForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (currentStep < 3) {
      goToStep(currentStep + 1);
    } else {
      submitOrder();
    }
  });

  document.getElementById("pesanGuidePhotoInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    guidePhotoName = file.name;
    document.getElementById("pesanGuidePhotoLabel").textContent = "Foto dipilih: " + file.name;
    compressImage(file, (dataUrl) => {
      guidePhotoDataUrl = dataUrl;
      document.getElementById("pesanGuidePhotoImg").src = dataUrl;
      document.getElementById("pesanGuidePhotoName").textContent = file.name;
      document.getElementById("pesanGuidePhotoPreviewWrap").classList.remove("hidden");
      showToast("Foto kardus/panduan berhasil dilampirkan!", "success");
    });
  });

  document.getElementById("pesanRemoveGuidePhotoBtn").addEventListener("click", () => {
    guidePhotoDataUrl = "";
    guidePhotoName = "";
    document.getElementById("pesanGuidePhotoInput").value = "";
    document.getElementById("pesanGuidePhotoPreviewWrap").classList.add("hidden");
    document.getElementById("pesanGuidePhotoLabel").textContent = "Unggah Foto Kardus / Panduan";
    showToast("Foto panduan dihapus.", "info");
  });

  document.querySelectorAll(".loc-preset-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.getElementById("pesanAddressInput").value = chip.dataset.loc;
      pinLat = Number(chip.dataset.lat);
      pinLng = Number(chip.dataset.lng);
      renderPinMap(true);
      showToast("Lokasi kos & pin peta diperbarui!", "success");
    });
  });

  document.querySelectorAll('input[name="pesanServiceMode"], input[name="pesanDropoffMode"]').forEach((el) => {
    el.addEventListener("change", updatePriceUI);
  });
  document.getElementById("pesanInsuranceCheck").addEventListener("change", updatePriceUI);
  document.getElementById("pesanVoucherInput").addEventListener("input", updatePriceUI);

  document.getElementById("applyMahasiswaPromoBtn").addEventListener("click", () => {
    document.getElementById("pesanVoucherInput").value = "MAHASISWABARU";
    updatePriceUI();
    showToast("Kode promo MAHASISWABARU (-Rp12.000) berhasil diterapkan!", "success");
  });

  updatePriceUI();
  goToStep(1);
})();
