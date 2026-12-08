(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    admin: "/admin-dashboard.html",
    owner: "/owner-dashboard.html",
    cashier: "/pos.html",
    customer: "/customer/shop.html",
  };
  const elements = {
    table: document.getElementById("inventory-table-body"),
    loading: document.getElementById("inventory-loading"),
    empty: document.getElementById("inventory-empty"),
    search: document.getElementById("inventory-search"),
    modal: document.getElementById("quantity-modal"),
    stockForm: document.getElementById("stock-in-form"),
    quantityForm: document.getElementById("quantity-form"),
    error: document.getElementById("inventory-error"),
    toast: document.getElementById("toast"),
  };
  let products = [];
  let canManage = false;
  let toastTimer;

  function redirectForRole(role) {
    const destination = role === "stock_staff" ? null : destinations[role] || "/login.html";
    if (!role || !destinations[role]) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
    }
    if (destination) window.location.replace(destination);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function showError(element, message) {
    element.textContent = message;
    element.classList.remove("hidden");
  }

  function clearError(element) {
    element.textContent = "";
    element.classList.add("hidden");
  }

  function notify(message) {
    elements.toast.textContent = message;
    elements.toast.classList.remove("hidden");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.add("hidden"), 3000);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }

  function setModal(open) {
    elements.modal.classList.toggle("hidden", !open);
    elements.modal.classList.toggle("flex", open);
  }

  async function request(url, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(url, { ...options, headers });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      throw new Error("Please sign in again.");
    }
    if (response.status === 403) {
      redirectForRole(localStorage.getItem("miniMartRole"));
      throw new Error("You do not have permission to change inventory.");
    }
    if (!response.ok) throw new Error(result.message || "The request could not be completed.");
    return result;
  }

  function renderProducts() {
    const searchTerm = elements.search.value.trim().toLocaleLowerCase();
    const filteredProducts = products.filter((product) =>
      `${product.productName} ${product.productId} ${product.categoryName}`.toLocaleLowerCase().includes(searchTerm)
    );
    elements.table.innerHTML = filteredProducts.map((product) => {
      const rowClass = product.isLowStock
        ? "border-l-4 border-l-red-500 bg-red-50/40"
        : product.isExpiring ? "border-l-4 border-l-orange-400 bg-orange-50/40" : "";
      const lowStockBadge = product.isLowStock
        ? '<span class="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">Low stock</span>'
        : "";
      const expiryBadge = product.isExpiring
        ? '<span class="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-800">Expired / near expiry</span>'
        : "";
      const stockBadge = product.isLowStock
        ? "bg-red-100 text-red-800"
        : "bg-emerald-50 text-emerald-700";
      const alertBadges = `${lowStockBadge}${expiryBadge}`;
      const actionCell = canManage
        ? `<td class="whitespace-nowrap px-5 py-3 text-right"><button class="update-quantity rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" data-id="${escapeHtml(product._id)}">Update quantity</button></td>`
        : "";
      return `<tr class="${rowClass} hover:bg-slate-50">
        <td class="px-5 py-3"><p class="max-w-56 truncate font-semibold text-slate-800">${escapeHtml(product.productName)}</p><p class="text-xs text-slate-500">ID: ${escapeHtml(product.productId)}</p></td>
        <td class="px-4 py-3 text-slate-600">${escapeHtml(product.categoryName || "—")}</td>
        <td class="px-4 py-3"><span class="rounded-full px-2.5 py-1 text-xs font-bold ${stockBadge}">${escapeHtml(product.quantity)}</span><span class="ml-2 text-xs text-slate-500">threshold ${escapeHtml(product.lowStockThreshold)}</span></td>
        <td class="whitespace-nowrap px-4 py-3 text-slate-600">${formatDate(product.expirationDate)}</td>
        <td class="px-4 py-3"><div class="flex flex-wrap gap-1.5">${alertBadges || '<span class="text-slate-400">—</span>'}</div></td>
        ${actionCell}
      </tr>`;
    }).join("");
    elements.loading.classList.add("hidden");
    elements.empty.classList.toggle("hidden", filteredProducts.length > 0);
    elements.table.classList.toggle("hidden", filteredProducts.length === 0);
    document.getElementById("product-count-label").textContent = `${filteredProducts.length} of ${products.length} products`;

    const options = products.map((product) =>
      `<option value="${escapeHtml(product._id)}">${escapeHtml(product.productName)} (${escapeHtml(product.quantity)} available)</option>`
    ).join("");
    document.getElementById("stock-product").innerHTML = `<option value="">Select a product</option>${options}`;
  }

  async function loadInventory() {
    clearError(elements.error);
    try {
      const data = await request("/api/inventory");
      products = data.products;
      document.getElementById("low-stock-badge").textContent = data.alerts.lowStock;
      document.getElementById("expiry-badge").textContent = data.alerts.expiring;
      renderProducts();
    } catch (error) {
      showError(elements.error, error.message);
      elements.loading.classList.add("hidden");
    }
  }

  function openQuantityModal(product) {
    document.getElementById("quantity-product-id").value = product._id;
    document.getElementById("quantity-product-name").textContent = `${product.productName} · Current stock: ${product.quantity}`;
    document.getElementById("new-quantity").value = product.quantity;
    document.getElementById("quantity-note").value = "";
    clearError(document.getElementById("quantity-error"));
    setModal(true);
    document.getElementById("new-quantity").focus();
  }

  document.getElementById("receive-stock-button").addEventListener("click", () => {
    document.getElementById("stock-entry-panel").scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("stock-product").focus({ preventScroll: true });
  });
  elements.search.addEventListener("input", renderProducts);
  elements.table.addEventListener("click", (event) => {
    const button = event.target.closest(".update-quantity");
    if (!button) return;
    const product = products.find((item) => item._id === button.dataset.id);
    if (product) openQuantityModal(product);
  });
  document.getElementById("close-quantity-modal").addEventListener("click", () => setModal(false));
  document.getElementById("cancel-quantity").addEventListener("click", () => setModal(false));
  elements.modal.addEventListener("click", (event) => {
    if (event.target === elements.modal) setModal(false);
  });

  elements.stockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = document.getElementById("stock-in-submit");
    const error = document.getElementById("stock-in-error");
    clearError(error);
    button.disabled = true;
    try {
      const payload = {
        productId: document.getElementById("stock-product").value,
        quantity: document.getElementById("stock-quantity").value,
        note: document.getElementById("stock-note").value.trim(),
      };
      await request("/api/inventory/stock-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      elements.stockForm.reset();
      await loadInventory();
      notify("New stock recorded.");
    } catch (requestError) {
      showError(error, requestError.message);
    } finally {
      button.disabled = false;
    }
  });

  elements.quantityForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = document.getElementById("save-quantity");
    const error = document.getElementById("quantity-error");
    clearError(error);
    button.disabled = true;
    try {
      const productId = document.getElementById("quantity-product-id").value;
      await request(`/api/inventory/${encodeURIComponent(productId)}/quantity`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: document.getElementById("new-quantity").value,
          note: document.getElementById("quantity-note").value.trim(),
        }),
      });
      setModal(false);
      await loadInventory();
      notify("Quantity updated.");
    } catch (requestError) {
      showError(error, requestError.message);
    } finally {
      button.disabled = false;
    }
  });

  if (!token) {
    window.location.replace("/login.html");
    return;
  }
  request("/api/auth/me")
    .then(({ user }) => {
      const allowedRoles = ["admin", "owner", "stock_staff"];
      if (!user || !allowedRoles.includes(user.role)) {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      canManage = ["admin", "stock_staff"].includes(user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "S").slice(0, 1).toUpperCase();
      document.getElementById("user-role-label").textContent = user.role.replace("_", " ");
      document.getElementById("dashboard-link").href = user.role === "owner" ? "/owner-dashboard.html" : "/admin-dashboard.html";
      if (canManage) {
        document.getElementById("stock-entry-panel").classList.remove("hidden");
        document.getElementById("receive-stock-button").classList.remove("hidden");
        document.getElementById("inventory-actions-heading").classList.remove("hidden");
      } else {
        document.getElementById("read-only-badge").classList.remove("hidden");
        document.getElementById("inventory-panel").classList.replace("xl:col-span-2", "xl:col-span-3");
      }
      return loadInventory();
    })
    .catch((error) => showError(elements.error, error.message));
})();