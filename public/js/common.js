(() => {
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  const menuButton = document.getElementById("menu-button");
  let drawerOpen = false;

  function isDesktop() {
    return window.matchMedia("(min-width: 1024px)").matches;
  }

  function syncDrawer() {
    if (!sidebar || !backdrop || !menuButton) return;
    if (isDesktop()) {
      drawerOpen = false;
      sidebar.classList.add("-translate-x-full");
      sidebar.setAttribute("aria-hidden", "false");
      backdrop.classList.add("hidden");
      menuButton.setAttribute("aria-expanded", "false");
      document.body.classList.remove("overflow-hidden");
      return;
    }
    sidebar.classList.toggle("-translate-x-full", !drawerOpen);
    sidebar.setAttribute("aria-hidden", String(!drawerOpen));
    backdrop.classList.toggle("hidden", !drawerOpen);
    menuButton.setAttribute("aria-expanded", String(drawerOpen));
  }

  function closeDrawer(returnFocus = false) {
    if (!sidebar || !backdrop || !menuButton || isDesktop()) return;
    drawerOpen = false;
    syncDrawer();
    document.body.classList.remove("overflow-hidden");
    if (returnFocus) menuButton.focus();
  }

  if (sidebar && backdrop && menuButton) {
    menuButton.setAttribute("aria-controls", "sidebar");
    menuButton.setAttribute("aria-expanded", "false");
    sidebar.setAttribute("aria-hidden", String(!isDesktop()));
    menuButton.addEventListener("click", () => {
      if (isDesktop()) return;
      drawerOpen = !drawerOpen;
      syncDrawer();
      document.body.classList.toggle("overflow-hidden", drawerOpen);
      if (drawerOpen) {
        const firstLink = sidebar.querySelector("a");
        firstLink?.focus();
      }
    });
    backdrop.addEventListener("click", () => closeDrawer(true));
    sidebar.addEventListener("click", (event) => {
      if (event.target.closest("a")) closeDrawer();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drawerOpen) closeDrawer(true);
    });
    window.addEventListener("resize", syncDrawer);
    syncDrawer();
  }

  function signOut() {
    localStorage.removeItem("miniMartToken");
    localStorage.removeItem("miniMartRole");
    window.location.replace("/login.html");
  }

  function createAccountMenu() {
    if (document.getElementById("account-menu")) return;
    const header = document.querySelector("main > header") || document.querySelector("header");
    if (!header) return;
    const container = document.createElement("div");
    container.className = "relative ml-auto shrink-0";
    container.innerHTML = `
      <button id="account-menu-toggle" type="button" class="flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500" aria-haspopup="menu" aria-expanded="false">
        <span id="header-user-avatar" class="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-100 text-sm font-bold text-emerald-700">?</span>
        <span class="hidden min-w-0 sm:block"><span id="header-user-name" class="block max-w-36 truncate text-sm font-semibold text-slate-800">Account</span><span id="header-user-role" class="block text-xs capitalize text-slate-500">Profile</span></span>
        <span aria-hidden="true" class="text-xs text-slate-500">▾</span>
      </button>
      <div id="account-menu" class="absolute right-0 top-full z-50 mt-2 hidden w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-lg" role="menu" aria-label="Account menu">
        <a href="/profile.html" class="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700" role="menuitem">My Profile</a>
        <button id="header-logout-button" type="button" class="min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50" role="menuitem">Sign out</button>
        <p id="account-menu-error" class="hidden px-3 py-2 text-xs text-red-600" role="status"></p>
      </div>`;
    header.appendChild(container);

    const toggle = document.getElementById("account-menu-toggle");
    const menu = document.getElementById("account-menu");
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("hidden") === false;
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (event) => {
      if (!container.contains(event.target)) {
        menu.classList.add("hidden");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        menu.classList.add("hidden");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  function roleLabel(role) {
    return {
      admin: "Admin",
      owner: "Owner",
      cashier: "Cashier",
      stock_staff: "Stock staff",
      customer: "Customer",
    }[role] || "Profile";
  }

  function renderAvatar(element, user) {
    if (!element) return;
    const initial = (user.fullName || "?").trim().charAt(0).toUpperCase() || "?";
    element.replaceChildren();
    if (!user.avatar) {
      element.textContent = initial;
      return;
    }
    const image = document.createElement("img");
    image.src = user.avatar;
    image.alt = "";
    image.className = "h-full w-full rounded-full object-cover";
    image.onerror = () => {
      image.remove();
      element.textContent = initial;
    };
    element.appendChild(image);
  }

  let accountUpdateVersion = 0;
  function updateAccount(user) {
    if (!user) return;
    accountUpdateVersion += 1;
    const name = user.fullName || "Account";
    for (const id of ["user-name", "header-user-name"]) {
      const element = document.getElementById(id);
      if (element) element.textContent = name;
    }
    const roleElement = document.getElementById("header-user-role");
    if (roleElement) roleElement.textContent = roleLabel(user.role);
    renderAvatar(document.getElementById("user-avatar"), user);
    renderAvatar(document.getElementById("header-user-avatar"), user);
  }

  createAccountMenu();
  document.getElementById("logout-button")?.addEventListener("click", signOut);
  document.getElementById("header-logout-button")?.addEventListener("click", signOut);
  window.updateMiniMartAccount = updateAccount;
  window.addEventListener("miniMartProfileUpdated", (event) => updateAccount(event.detail));

  const token = localStorage.getItem("miniMartToken");
  const hasAccountMenu = Boolean(document.getElementById("account-menu-toggle"));
  if (token && hasAccountMenu) {
    const requestVersion = accountUpdateVersion;
    fetch("/api/users/me", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (response.status === 401) {
          signOut();
          return null;
        }
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.message || "Unable to load account details.");
        return payload.user;
      })
      .then((user) => {
        if (user && requestVersion === accountUpdateVersion) updateAccount(user);
      })
      .catch((error) => {
        const errorMessage = document.getElementById("account-menu-error");
        if (errorMessage) {
          errorMessage.textContent = error.message;
          errorMessage.classList.remove("hidden");
        }
      });
  }
})();
