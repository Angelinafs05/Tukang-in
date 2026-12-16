/**
 * Tukang-In Authentication & Multi-Actor Session Manager
 * Supports 3 actors: admin, tukang, customer
 */

(function (global) {
  const SESSION_KEY = "tukangin_session_v1";
  const USERS_KEY = "tukangin_users_v1";

  const DEFAULT_USERS = [
    {
      id: "ADM-001",
      role: "admin",
      name: "Raka Pratama",
      title: "Admin / Dispatcher Lead",
      email: "admin@tukangin.id",
      phone: "081234567890",
      password: "admin123",
      area: "Malang Raya",
      avatarInitials: "RP"
    },
    {
      id: "TKG-001",
      role: "tukang",
      name: "Pak Joko Santoso",
      title: "Mitra Tukang Senior",
      email: "joko@tukangin.id",
      phone: "082144556677",
      password: "tukang123",
      area: "Lowokwaru, Malang",
      specialty: "Rakit Meja/Lemari • Obeng Cordless & Bor",
      rating: 4.9,
      avatarInitials: "PJ"
    },
    {
      id: "CST-001",
      role: "customer",
      name: "Nadia Safitri",
      title: "Pelanggan Terverifikasi",
      email: "nadia@tukangin.id",
      phone: "085711223344",
      password: "customer123",
      area: "Kos Melati Indah, Jl. Gajayana No. 15B",
      avatarInitials: "NS"
    }
  ];

  const ROLE_CONFIG = {
    admin: {
      label: "Admin",
      badge: "Operations Center",
      dashboardPath: "admin/dashboard.html",
      colorClass: "bg-primary text-on-primary",
      softBgClass: "bg-primary-fixed text-on-primary-fixed",
      icon: "admin_panel_settings",
      description: "Kelola dispatch order, pantau peta live, dan atur mitra tukang."
    },
    tukang: {
      label: "Tukang",
      badge: "Mitra Lapangan",
      dashboardPath: "tukang/dashboard.html",
      colorClass: "bg-secondary text-on-secondary",
      softBgClass: "bg-secondary-container text-on-secondary-container",
      icon: "handyman",
      description: "Terima tugas masuk, update progres pekerjaan, dan cek komisi."
    },
    customer: {
      label: "Customer",
      badge: "Pesan Jasa",
      dashboardPath: "customer/dashboard.html",
      colorClass: "bg-tertiary text-on-tertiary",
      softBgClass: "bg-tertiary-fixed text-on-tertiary-fixed",
      icon: "person",
      description: "Pesan tukang kos & rumah cepat, lacak kedatangan secara real-time."
    }
  };

  function getUsers() {
    try {
      const saved = localStorage.getItem(USERS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      // ignore storage error
    }
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(DEFAULT_USERS));
    } catch (e) {
      // ignore
    }
    return DEFAULT_USERS.slice();
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (e) {
      // ignore
    }
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function setSession(user, remember) {
    const sessionData = {
      id: user.id,
      role: user.role,
      name: user.name,
      title: user.title || ROLE_CONFIG[user.role].badge,
      email: user.email,
      phone: user.phone,
      area: user.area || "Malang Raya",
      specialty: user.specialty || "",
      tukangProfile: user.tukangProfile || null,
      avatarInitials: user.avatarInitials || getInitials(user.name),
      remember: !!remember,
      loggedInAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
    } catch (e) {
      // ignore
    }
    return sessionData;
  }

  function logout(redirectToLogin) {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      // ignore
    }
    if (redirectToLogin) {
      window.location.href = redirectToLogin;
    }
  }

  function getInitials(name) {
    if (!name) return "TI";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function login(identifier, password, role, remember) {
    const cleanId = (identifier || "").trim().toLowerCase();
    const users = getUsers();
    const found = users.find((u) => {
      const matchesIdentity =
        u.email.toLowerCase() === cleanId ||
        (u.phone && u.phone.replace(/\s+/g, "") === cleanId);
      const matchesRole = !role || u.role === role;
      return matchesIdentity && matchesRole;
    });

    if (!found) {
      return {
        ok: false,
        message: "Akun tidak ditemukan untuk peran " + (ROLE_CONFIG[role]?.label || role) + "."
      };
    }

    if (found.password !== password) {
      return {
        ok: false,
        message: "Kata sandi salah. Periksa kembali atau gunakan akun demo."
      };
    }

    const session = setSession(found, remember);
    return {
      ok: true,
      session,
      redirectPath: ROLE_CONFIG[found.role].dashboardPath
    };
  }

  function register({ name, email, phone, password, role, tukangProfile }) {
    const users = getUsers();
    const cleanEmail = (email || "").trim().toLowerCase();
    const exists = users.some((u) => u.email.toLowerCase() === cleanEmail);
    if (exists) {
      return { ok: false, message: "Email sudah terdaftar di Tukang-In." };
    }
    if (!name || !cleanEmail || !password || password.length < 6) {
      return { ok: false, message: "Lengkapi data dengan benar (password min. 6 karakter)." };
    }
    const allowedRole = role === "tukang" ? "tukang" : "customer";

    if (allowedRole === "tukang") {
      const skills = tukangProfile && Array.isArray(tukangProfile.skills) ? tukangProfile.skills : [];
      const areas = tukangProfile && Array.isArray(tukangProfile.serviceAreas) ? tukangProfile.serviceAreas : [];
      if (skills.length === 0) {
        return { ok: false, message: "Pilih minimal 1 keahlian spesifik tukang." };
      }
      if (areas.length === 0) {
        return { ok: false, message: "Pilih minimal 1 area layanan Malang Raya." };
      }
    }

    const newId = (allowedRole === "tukang" ? "TKG-" : "CST-") + Math.floor(100 + Math.random() * 900);
    const cleanTukangProfile =
      allowedRole === "tukang" && tukangProfile
        ? {
            skills: tukangProfile.skills,
            serviceAreas: tukangProfile.serviceAreas,
            baseRate: Math.max(15000, Number(tukangProfile.baseRate) || 35000),
            supportsMoving: !!tukangProfile.supportsMoving,
            equipment: (tukangProfile.equipment || "").trim() || "Peralatan Standar Tukang-In",
            vehicle: (tukangProfile.vehicle || "").trim() || "Motor Operasional"
          }
        : null;

    const newUser = {
      id: newId,
      role: allowedRole,
      name: name.trim(),
      title: allowedRole === "tukang" ? "Mitra Tukang Baru" : "Pelanggan Tukang-In",
      email: cleanEmail,
      phone: (phone || "").trim(),
      password,
      area: cleanTukangProfile ? cleanTukangProfile.serviceAreas.join(", ") : "Malang Raya",
      specialty: cleanTukangProfile ? cleanTukangProfile.skills.join(", ") : "",
      tukangProfile: cleanTukangProfile,
      avatarInitials: getInitials(name)
    };
    users.push(newUser);
    saveUsers(users);

    // Sync newly registered tukang directly to Admin Store so Admin can filter & dispatch immediately
    if (allowedRole === "tukang" && cleanTukangProfile && global.TukangInAdminStore && typeof global.TukangInAdminStore.addTukangRecord === "function") {
      global.TukangInAdminStore.addTukangRecord({
        id: newId,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
        vehicle: cleanTukangProfile.vehicle,
        skills: cleanTukangProfile.skills,
        serviceAreas: cleanTukangProfile.serviceAreas,
        baseRate: cleanTukangProfile.baseRate,
        supportsMoving: cleanTukangProfile.supportsMoving,
        equipment: cleanTukangProfile.equipment,
        verified: false
      });
    }

    const session = setSession(newUser, true);
    return {
      ok: true,
      session,
      redirectPath: ROLE_CONFIG[allowedRole].dashboardPath
    };
  }

  function requireRole(expectedRole, loginPath) {
    const session = getSession();
    if (!session) {
      window.location.href = loginPath;
      return null;
    }
    if (expectedRole && session.role !== expectedRole) {
      window.location.href = loginPath;
      return null;
    }
    return session;
  }

  global.TukangInAuth = {
    ROLE_CONFIG,
    DEFAULT_USERS,
    getUsers,
    getSession,
    login,
    register,
    logout,
    requireRole,
    getInitials
  };
})(window);

