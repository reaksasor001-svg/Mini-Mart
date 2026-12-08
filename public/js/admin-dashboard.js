(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    owner: "/owner-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const errorBox = document.getElementById("dashboard-error");
  let salesChart;

  function redirectForRole(role) {
    localStorage.setItem("miniMartRole", role || "");
    if (role === "admin") return;
    const destination = destinations[role] || "/login.html";
    if (!destinations[role]) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
    }
    window.location.replace(destination);
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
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

  function formatDate(value, options = {}) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString(undefined, options);
  }

  function statusClasses(status) {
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

  async function request(url) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      throw new Error("Please sign in again.");
    }
    if (response.status === 403) {
      redirectForRole(localStorage.getItem("miniMartRole"));
      throw new Error("Administrator access is required.");
    }
    if (!response.ok) throw new Error(payload.message || "Unable to load dashboard data.");
    return payload;
  }

  function renderSummary(summary) {
    document.getElementById("total-products").textContent = summary.totalProducts;
    document.getElementById("total-categories").textContent = summary.totalCategories;
    document.getElementById("total-employees").textContent = summary.totalEmployees;
    document.getElementById("low-stock-total").textContent = summary.lowStockProducts;
    document.getElementById("expiring-total").textContent = summary.expiringProducts;
  }

  function renderTransactions(transactions) {
    const tbody = document.getElementById("transactions-body");
    const empty = document.getElementById("transactions-empty");
    if (!transactions.length) {
      tbody.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }
    empty.classList.add("hidden");
    tbody.innerHTML = transactions.map((transaction) => {
      const customer = transaction.customer || "Walk-in";
      const cashier = transaction.cashier || "—";
      const date = formatDate(transaction.date, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
      return `<tr class="hover:bg-slate-50">
        <td class="whitespace-nowrap px-5 py-3 font-medium text-slate-800">${escapeHtml(transaction.saleId)}</td>
        <td class="whitespace-nowrap px-4 py-3 text-slate-600">${escapeHtml(date)}</td>
        <td class="px-4 py-3"><p class="font-medium text-slate-700">${escapeHtml(customer)}</p><p class="text-xs text-slate-500">${escapeHtml(cashier)}</p></td>
        <td class="px-4 py-3 capitalize text-slate-600">${escapeHtml(transaction.paymentMethod)}</td>
        <td class="px-4 py-3"><span class="rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses(transaction.status)}">${escapeHtml(transaction.status)}</span></td>
        <td class="whitespace-nowrap px-5 py-3 text-right font-semibold text-slate-800">${formatAmount(transaction.totalAmount)}</td>
      </tr>`;
    }).join("");
  }

  function renderLowStock(products) {
    const list = document.getElementById("low-stock-list");
    const empty = document.getElementById("low-stock-empty");
    if (!products.length) {
      list.innerHTML = "";
      empty.classList.remove("hidden");
      return;
    }
    empty.classList.add("hidden");
    list.innerHTML = products.map((product) => `
      <a href="/products.html" class="flex items-center justify-between gap-3 px-5 py-4 transition hover:bg-slate-50">
        <span class="min-w-0"><span class="block truncate text-sm font-semibold text-slate-800">${escapeHtml(product.productName)}</span><span class="block truncate text-xs text-slate-500">${escapeHtml(product.categoryName || "Uncategorized")}</span></span>
        <span class="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">${escapeHtml(product.quantity)} left</span>
      </a>`).join("");
  }

  function renderSalesChart(days) {
    const canvas = document.getElementById("sales-chart");
    const chartError = document.getElementById("chart-error");
    if (typeof Chart === "undefined") {
      chartError.classList.remove("hidden");
      return;
    }
    const labels = days.map((day) => {
      const date = new Date(`${day.date}T00:00:00Z`);
      return date.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
    });
    salesChart = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Sales",
          data: days.map((day) => day.total),
          borderColor: "#059669",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointHoverRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `Sales: ${formatAmount(context.parsed.y)}` } },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { callback: (value) => Number(value).toLocaleString() } },
        },
      },
    });
  }

  async function loadDashboard() {
    try {
      const data = await request("/api/dashboard/admin");
      renderSummary(data.summary);
      renderTransactions(data.recentTransactions);
      renderLowStock(data.lowStockProducts);
      renderSalesChart(data.salesPerDay);
      document.getElementById("today-label").textContent = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    } catch (error) {
      showError(error.message);
    }
  }

  document.getElementById("today-label").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  if (!token) {
    window.location.replace("/login.html");
    return;
  }

  request("/api/auth/me")
    .then(({ user }) => {
      if (!user || user.role !== "admin") {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "A").slice(0, 1).toUpperCase();
      return loadDashboard();
    })
    .catch((error) => showError(error.message));

  window.addEventListener("beforeunload", () => {
    if (salesChart) salesChart.destroy();
  });
})();
