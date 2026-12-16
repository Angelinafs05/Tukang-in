/**
 * Tukang-In Shared OpenStreetMap (Leaflet) Map Helper
 * Real Malang Raya coordinates + custom Material 3 markers & dashed routes
 */

(function (global) {
  const MALANG_CENTER = [-7.9525, 112.6122]; // Universitas Brawijaya / Jl. Gajayana, Malang
  const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

  const instances = {};

  function resolveCoords(item, fallback) {
    if (item && typeof item.lat === "number" && typeof item.lng === "number") {
      return [item.lat, item.lng];
    }
    return fallback || MALANG_CENTER;
  }

  function createDivIcon(html, size, anchor) {
    return L.divIcon({
      className: "tukangin-osm-marker",
      html: html,
      iconSize: size || [36, 36],
      iconAnchor: anchor || [18, 18]
    });
  }

  function destroyMap(containerId) {
    if (instances[containerId]) {
      try {
        instances[containerId].map.remove();
      } catch (e) {
        // ignore
      }
      delete instances[containerId];
    }
  }

  /**
   * Render or update an OpenStreetMap Leaflet instance inside containerId
   * @param {string} containerId
   * @param {object} opts { center, zoom, interactive, markers: [], route: [[lat,lng],[lat,lng]] }
   */
  function renderMap(containerId, opts) {
    const el = document.getElementById(containerId);
    if (!el || typeof L === "undefined") return null;

    const options = opts || {};
    const interactive = options.interactive !== false;
    const center = options.center || MALANG_CENTER;
    const zoom = options.zoom || 15;
    const showZoomControl = options.zoomControl !== false;
    const zoomPosition = options.zoomPosition || "bottomright";

    let entry = instances[containerId];
    // Recreate if DOM node was replaced
    if (entry && entry.el !== el) {
      destroyMap(containerId);
      entry = null;
    }

    let isNewInstance = false;
    if (!entry) {
      isNewInstance = true;
      el.innerHTML = "";
      const map = L.map(el, {
        center: center,
        zoom: zoom,
        zoomControl: false,
        attributionControl: options.attribution !== false,
        dragging: interactive,
        touchZoom: interactive,
        scrollWheelZoom: interactive && options.scrollWheelZoom !== false,
        doubleClickZoom: interactive,
        boxZoom: interactive,
        keyboard: interactive,
        inertia: true,
        tap: true
      });

      if (showZoomControl) {
        L.control.zoom({ position: zoomPosition }).addTo(map);
      }

      L.tileLayer(OSM_TILE_URL, {
        maxZoom: 19,
        attribution: OSM_ATTRIBUTION
      }).addTo(map);

      const layerGroup = L.layerGroup().addTo(map);
      entry = { map, layerGroup, el, userInteracted: false };
      map.on("dragstart zoomstart", () => {
        entry.userInteracted = true;
      });
      instances[containerId] = entry;
    }

    const { map, layerGroup } = entry;

    // Ensure interaction handlers stay active
    if (interactive) {
      if (map.dragging && !map.dragging.enabled()) map.dragging.enable();
      if (map.touchZoom && !map.touchZoom.enabled()) map.touchZoom.enable();
      if (map.doubleClickZoom && !map.doubleClickZoom.enabled()) map.doubleClickZoom.enable();
      if (map.scrollWheelZoom && options.scrollWheelZoom !== false && !map.scrollWheelZoom.enabled()) {
        map.scrollWheelZoom.enable();
      }
    }

    layerGroup.clearLayers();

    const boundsPoints = [];

    // Draw faded traveled route behind Tukang (if provided)
    if (Array.isArray(options.traveledRoute) && options.traveledRoute.length >= 2) {
      L.polyline(options.traveledRoute, {
        color: "#94a3b8",
        weight: 6,
        opacity: 0.55,
        lineCap: "round",
        lineJoin: "round"
      }).addTo(layerGroup);
    }

    // Draw route polyline (Navigation solid Google-Maps style OR overview dashed style)
    if (Array.isArray(options.route) && options.route.length >= 2) {
      if (options.routeStyle === "navigation") {
        // Outer white casing
        L.polyline(options.route, {
          color: "#ffffff",
          weight: 12,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round"
        }).addTo(layerGroup);
        // Dark blue border
        L.polyline(options.route, {
          color: "#1d4ed8",
          weight: 9,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round"
        }).addTo(layerGroup);
        // Bright inner navigation ribbon
        L.polyline(options.route, {
          color: "#3b82f6",
          weight: 6,
          opacity: 1,
          lineCap: "round",
          lineJoin: "round"
        }).addTo(layerGroup);
      } else {
        L.polyline(options.route, {
          color: "#004ac6",
          weight: 4,
          opacity: 0.9,
          dashArray: "8, 8",
          lineCap: "round"
        }).addTo(layerGroup);
      }
      options.route.forEach((pt) => boundsPoints.push(pt));
    }

    // Add markers
    (options.markers || []).forEach((m) => {
      if (!m || !Array.isArray(m.coords)) return;
      boundsPoints.push(m.coords);
      const marker = L.marker(m.coords, {
        icon: createDivIcon(m.html, m.size, m.anchor),
        interactive: typeof m.onClick === "function" || !!m.popup,
        zIndexOffset: typeof m.zIndexOffset === "number" ? m.zIndexOffset : 0
      }).addTo(layerGroup);

      if (m.popup) {
        marker.bindPopup(m.popup);
      }
      if (typeof m.onClick === "function") {
        marker.on("click", m.onClick);
      }
    });

    // Follow-camera mode (First-Person Driving) OR fitBounds/center
    const shouldFitView = isNewInstance || options.forceRefit === true || !entry.userInteracted;
    setTimeout(() => {
      try {
        map.invalidateSize(false);
        if (options.followCenter && Array.isArray(options.followCenter)) {
          if (isNewInstance || options.forceRefit === true) {
            map.setView(options.followCenter, zoom, { animate: false });
          } else {
            map.panTo(options.followCenter, { animate: true, duration: 0.65 });
          }
          return;
        }
        if (!shouldFitView) return;
        if (boundsPoints.length >= 2 && options.fitBounds !== false) {
          map.fitBounds(L.latLngBounds(boundsPoints), {
            padding: options.fitPadding || [36, 36],
            maxZoom: options.maxFitZoom || 16
          });
        } else if (boundsPoints.length === 1) {
          map.setView(boundsPoints[0], zoom);
        } else {
          map.setView(center, zoom);
        }
      } catch (e) {
        // ignore resize timing errors
      }
    }, 60);

    return map;
  }

  function calcBearing(fromCoords, toCoords) {
    if (!Array.isArray(fromCoords) || !Array.isArray(toCoords)) return 0;
    const lat1 = (fromCoords[0] * Math.PI) / 180;
    const lat2 = (toCoords[0] * Math.PI) / 180;
    const dLng = ((toCoords[1] - fromCoords[1]) * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    const brng = (Math.atan2(y, x) * 180) / Math.PI;
    return (brng + 360) % 360;
  }

  let navArrowSeq = 0;
  function createNavArrowHtml(headingDeg) {
    const rot = Math.round(Number(headingDeg) || 0);
    const gradId = "navConeGrad_" + (++navArrowSeq);
    return (
      '<div class="relative w-14 h-14 flex items-center justify-center pointer-events-none">' +
      '  <div class="nav-gps-halo absolute w-12 h-12 rounded-full bg-primary/35"></div>' +
      '  <div style="transform: rotate(' + rot + 'deg); transition: transform 0.45s ease-out;" class="relative w-12 h-12 flex items-center justify-center">' +
      '    <svg viewBox="0 0 64 64" class="w-12 h-12 drop-shadow-lg" xmlns="http://www.w3.org/2000/svg">' +
      '      <defs><linearGradient id="' + gradId + '" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#2563eb" stop-opacity="0.48"/><stop offset="100%" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs>' +
      '      <path d="M32 32 L12 3 L52 3 Z" fill="url(#' + gradId + ')"/>' +
      '      <circle cx="32" cy="34" r="17" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.5"/>' +
      '      <path d="M32 21 L42 42 L32 37.5 L22 42 Z" fill="#004ac6"/>' +
      '    </svg>' +
      '  </div>' +
      '</div>'
    );
  }

  function translateOsrmStep(step) {
    const m = (step && step.maneuver) || {};
    const type = m.type || "continue";
    const mod = m.modifier || "straight";
    const road = (step && step.name) ? step.name : "jalan setempat";
    const distM = Math.max(10, Math.round((step && step.distance) || 0));

    let action = "Lurus terus";
    let icon = "straight";
    if (type === "arrive") {
      action = "Tiba di tujuan";
      icon = "flag";
    } else if (type === "depart") {
      action = "Mulai jalan di";
      icon = "navigation";
    } else if (type === "roundabout" || type === "rotary") {
      action = "Masuk bundaran ke";
      icon = "roundabout_right";
    } else if (mod === "left" || mod === "sharp left") {
      action = "Belok kiri ke";
      icon = "turn_left";
    } else if (mod === "slight left") {
      action = "Serong kiri ke";
      icon = "turn_slight_left";
    } else if (mod === "right" || mod === "sharp right") {
      action = "Belok kanan ke";
      icon = "turn_right";
    } else if (mod === "slight right") {
      action = "Serong kanan ke";
      icon = "turn_slight_right";
    } else if (mod === "uturn") {
      action = "Putar balik di";
      icon = "u_turn_left";
    }

    return {
      instruction: type === "arrive" ? "Tiba di lokasi kos Customer" : action + " " + road,
      roadName: road,
      distanceM: distM,
      icon,
      location: Array.isArray(m.location) ? [m.location[1], m.location[0]] : null
    };
  }

  function buildFallbackRoadRoute(origin, dest) {
    const mid1 = [
      Number((origin[0] + (dest[0] - origin[0]) * 0.35).toFixed(6)),
      Number((origin[1] + (dest[1] - origin[1]) * 0.15).toFixed(6))
    ];
    const mid2 = [
      Number((origin[0] + (dest[0] - origin[0]) * 0.72).toFixed(6)),
      Number((origin[1] + (dest[1] - origin[1]) * 0.82).toFixed(6))
    ];
    const points = [origin, mid1, mid2, dest];
    const steps = [
      { instruction: "Lurus terus di Jl. Gajayana", roadName: "Jl. Gajayana", distanceM: 320, icon: "straight", location: origin },
      { instruction: "Belok kanan menuju gang kos", roadName: "Jl. Gajayana Dalam", distanceM: 180, icon: "turn_right", location: mid1 },
      { instruction: "Lurus ke titik lokasi kos", roadName: "Area Kos Mahasiswa", distanceM: 90, icon: "turn_slight_left", location: mid2 },
      { instruction: "Tiba di lokasi kos Customer", roadName: "Tujuan", distanceM: 0, icon: "flag", location: dest }
    ];
    return { points, steps, distanceKm: 0.6, durationMin: 4, isRealOsrm: false };
  }

  async function fetchRoadRoute(origin, dest) {
    try {
      const url =
        "https://router.project-osrm.org/route/v1/driving/" +
        origin[1] + "," + origin[0] + ";" + dest[1] + "," + dest[0] +
        "?overview=full&geometries=geojson&steps=true";
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
      const res = await fetch(url, controller ? { signal: controller.signal } : {});
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error("OSRM HTTP " + res.status);
      const data = await res.json();
      const route = data && data.routes && data.routes[0];
      if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates)) {
        throw new Error("No route geometry");
      }
      const points = route.geometry.coordinates.map((c) => [c[1], c[0]]);
      const rawSteps = (route.legs && route.legs[0] && route.legs[0].steps) || [];
      const steps = rawSteps.map(translateOsrmStep);
      return {
        points,
        steps,
        distanceKm: Number(((route.distance || 500) / 1000).toFixed(2)),
        durationMin: Math.max(1, Math.ceil((route.duration || 180) / 60)),
        isRealOsrm: true
      };
    } catch (e) {
      return buildFallbackRoadRoute(origin, dest);
    }
  }

  function invalidate(containerId) {
    const entry = instances[containerId];
    if (entry && entry.map) {
      setTimeout(() => {
        try {
          entry.map.invalidateSize(false);
        } catch (e) {
          // ignore
        }
      }, 120);
    }
  }

  global.TukangInMap = {
    MALANG_CENTER,
    resolveCoords,
    renderMap,
    destroyMap,
    invalidate,
    calcBearing,
    createNavArrowHtml,
    fetchRoadRoute
  };
})(window);
