(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    admin: "/admin-dashboard.html",
    owner: "/owner-dashboard.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const elements = {
    table: document.getElementById("sales-table-body"),
    loading: document.getElementById("sales-loading"),
    empty: document.getElementById("sales-empty"),
    error: document.getElementById("sales-error"),
    detailsModal: document.getElementById("details-modal"),
  };
  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let searchTimer;

  function redirectForRole(role) {
    if (["admin", "owner", "cashier"].includes(role)) return;
    const destination = destinations[role] || "/login.html";
    if (!destinations[role]) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
    }
    window.location.replace(destination);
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

  function formatAmount(value) {
    return Number(value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
  }

  function clearError() {
    elements.error.textContent = "";
    elements.error.classList.add("hidden");
  }

  async function request(url) {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      throw new Error("Please sign in again.");
    }
    if (response.status === 403) {
      redirectForRole(localStorage.getItem("miniMartRole"));
      throw new Error("You do not have permission to view sales history.");
    }
    if (!response.ok) throw new Error(result.message || "The request could not be completed.");
    return result;
  }

  function statusClass(status) {
    const classes = {
      completed: "bg-emerald-50 text-emerald-700",
      confirmed: "bg-blue-50 text-blue-700",
      processing: "bg-indigo-50 text-indigo-700",
      ready: "bg-violet-50 text-violet-700",
      pending: "bg-amber-50 text-amber-700",
      cancelled: "bg-slate-100 text-slate-600",
    };
    return classes[status] || "bg-slate-100 text-slate-600";
  }

  function queryString() {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    });
    const search = document.getElementById("search-input").value.trim();
    const startDate = document.getElementById("start-date").value;
    const endDate = document.getElementById("end-date").value;
    const paymentMethod = document.getElementById("payment-filter").value;
    if (search) params.set("search", search);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (paymentMethod) params.set("paymentMethod", paymentMethod);
    return params.toString();
  }

  function renderSales(sales) {
    elements.table.innerHTML = sales.map((sale) => `
      <tr class="hover:bg-slate-50">
        <td class="whitespace-nowrap px-5 py-3 font-semibold text-slate-800">${escapeHtml(sale.saleId)}</td>
        <td class="whitespace-nowrap px-4 py-3 text-slate-600">${escapeHtml(formatDate(sale.date))}</td>
        <td class="px-4 py-3 text-slate-600">${escapeHtml(sale.cashier || "—")}</td>
        <td class="px-4 py-3 text-slate-600">${escapeHtml(sale.customer || "Walk-in")}</td>
        <td class="px-4 py-3 capitalize text-slate-600">${escapeHtml(sale.paymentMethod)}</td>
        <td class="px-4 py-3"><span class="rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(sale.status)}">${escapeHtml(sale.status)}</span></td>
        <td class="whitespace-nowrap px-4 py-3 text-right font-semibold">${formatAmount(sale.totalAmount)}</td>
        <td class="px-5 py-3 text-right"><button class="view-details rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" data-id="${escapeHtml(sale._id)}">View details</button></td>
      </tr>`).join("");
    elements.loading.classList.add("hidden");
    elements.empty.classList.toggle("hidden", sales.length > 0);
    elements.table.classList.toggle("hidden", sales.length === 0);
  }

  async function loadSales() {
    clearError();
    elements.loading.classList.remove("hidden");
    try {
      const result = await request(`/api/sales?${queryString()}`);
      renderSales(result.sales);
      page = result.pagination.page;
      pageSize = result.pagination.limit;
      totalPages = result.pagination.totalPages;
      document.getElementById("page-label").textContent = `Page ${page} of ${totalPages}`;
      document.getElementById("results-summary").textContent = `${result.pagination.total.toLocaleString()} transaction${result.pagination.total === 1 ? "" : "s"}`;
      document.getElementById("previous-page").disabled = page <= 1;
      document.getElementById("next-page").disabled = page >= totalPages;
    } catch (error) {
      elements.loading.classList.add("hidden");
      elements.table.innerHTML = "";
      elements.empty.classList.add("hidden");
      elements.error.textContent = error.message;
      elements.error.classList.remove("hidden");
    }
  }

  function setDetailsModal(open) {
    elements.detailsModal.classList.toggle("hidden", !open);
    elements.detailsModal.classList.toggle("flex", open);
  }

  async function showDetails(id) {
    setDetailsModal(true);
    document.getElementById("details-loading").classList.remove("hidden");
    document.getElementById("details-content").classList.add("hidden");
    document.getElementById("details-error").classList.add("hidden");
    try {
      const { sale, items } = await request(`/api/sales/${encodeURIComponent(id)}`);
      document.getElementById("details-title").textContent = `Receipt ${sale.saleId}`;
      document.getElementById("details-subtitle").textContent = formatDate(sale.date);
      document.getElementById("detail-cashier").textContent = sale.cashier || "—";
      document.getElementById("detail-customer").textContent = sale.customer || "Walk-in";
      document.getElementById("detail-payment").textContent = sale.paymentMethod === "qr" ? "QR Payment" : "Cash";
      document.getElementById("detail-status").textContent = sale.status;
      const isCash = sale.paymentMethod === "cash";
      document.getElementById("detail-received-row").classList.toggle("hidden", !isCash);
      document.getElementById("detail-change-row").classList.toggle("hidden", !isCash);
      if (isCash) {
        document.getElementById("detail-received").textContent = formatAmount(sale.amountReceived);
        document.getElementById("detail-change").textContent = formatAmount(sale.changeDue);
      }
      document.getElementById("detail-total").textContent = formatAmount(sale.totalAmount);
      document.getElementById("details-items").innerHTML = items.map((item) => `
        <tr><td class="px-4 py-3 font-medium text-slate-800">${escapeHtml(item.productName)}</td><td class="px-4 py-3 text-slate-500">${escapeHtml(item.productIdLabel)}</td><td class="px-4 py-3 text-right">${escapeHtml(item.quantity)}</td><td class="whitespace-nowrap px-4 py-3 text-right">${formatAmount(item.unitPrice)}</td><td class="whitespace-nowrap px-4 py-3 text-right font-medium">${formatAmount(item.lineTotal)}</td></tr>`).join("");
      document.getElementById("details-loading").classList.add("hidden");
      document.getElementById("details-content").classList.remove("hidden");
    } catch (error) {
      document.getElementById("details-loading").classList.add("hidden");
      const detailsError = document.getElementById("details-error");
      detailsError.textContent = error.message;
      detailsError.classList.remove("hidden");
    }
  }

  elements.table.addEventListener("click", (event) => {
    const button = event.target.closest(".view-details");
    if (button) showDetails(button.dataset.id);
  });
  document.getElementById("apply-filters").addEventListener("click", () => {
    page = 1;
    loadSales();
  });
  document.getElementById("clear-filters").addEventListener("click", () => {
    document.getElementById("search-input").value = "";
    document.getElementById("start-date").value = "";
    document.getElementById("end-date").value = "";
    document.getElementById("payment-filter").value = "";
    page = 1;
    loadSales();
  });
  document.getElementById("search-input").addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      page = 1;
      loadSales();
    }, 300);
  });
  document.getElementById("previous-page").addEventListener("click", () => {
    if (page > 1) {
      page -= 1;
      loadSales();
    }
  });
  document.getElementById("next-page").addEventListener("click", () => {
    if (page < totalPages) {
      page += 1;
      loadSales();
    }
  });
  document.getElementById("page-size").addEventListener("change", (event) => {
    pageSize = Number(event.target.value);
    page = 1;
    loadSales();
  });
  document.getElementById("close-details").addEventListener("click", () => setDetailsModal(false));
  document.getElementById("close-details-footer").addEventListener("click", () => setDetailsModal(false));
  elements.detailsModal.addEventListener("click", (event) => {
    if (event.target === elements.detailsModal) setDetailsModal(false);
  });

  if (!token) {
    window.location.replace("/login.html");
    return;
  }
  request("/api/auth/me")
    .then(({ user }) => {
      if (!user || !["admin", "owner", "cashier"].includes(user.role)) {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "S").slice(0, 1).toUpperCase();
      document.getElementById("user-role-label").textContent = user.role;
      if (user.role === "owner") {
        document.getElementById("dashboard-link").href = "/owner-dashboard.html";
        document.getElementById("pos-link").classList.add("hidden");
        document.getElementById("reports-link").classList.add("hidden");
      } else if (user.role === "cashier") {
        document.getElementById("dashboard-link").href = "/pos.html";
        document.getElementById("dashboard-link").textContent = "Point of sale";
        document.getElementById("pos-link").classList.add("hidden");
        document.getElementById("reports-link").classList.add("hidden");
      }
      return loadSales();
    })
    .catch((error) => {
      elements.loading.classList.add("hidden");
      elements.error.textContent = error.message;
      elements.error.classList.remove("hidden");
    });
})();