(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    admin: "/admin-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const tabs = Array.from(document.querySelectorAll(".report-tab"));
  const loading = document.getElementById("report-loading");
  const errorBox = document.getElementById("report-error");
  const chartInstances = {};
  let activePeriod = "daily";
  let reportData = null;
  let requestSequence = 0;

  function redirectForRole(role) {
    localStorage.setItem("miniMartRole", role || "");
    if (role === "owner") return;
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

  function formatDate(dateString, options = {}) {
    const date = new Date(`${dateString}T00:00:00.000Z`);
    return Number.isNaN(date.getTime())
      ? dateString
      : date.toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
  }

  function formatPeriod(period) {
    if (activePeriod === "monthly") {
      return formatDate(`${period}-01`, { month: "short", year: "numeric" });
    }
    if (activePeriod === "weekly") {
      const start = new Date(`${period}T00:00:00.000Z`);
      const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
      return `${formatDate(period, { month: "short", day: "numeric" })} – ${formatDate(end.toISOString().slice(0, 10), { month: "short", day: "numeric" })}`;
    }
    return formatDate(period, { month: "short", day: "numeric" });
  }

  function setSelectedTab(period) {
    for (const tab of tabs) {
      const selected = tab.dataset.period === period;
      tab.setAttribute("aria-selected", String(selected));
      tab.classList.toggle("bg-white", selected);
      tab.classList.toggle("text-emerald-700", selected);
      tab.classList.toggle("shadow-sm", selected);
      tab.classList.toggle("text-slate-600", !selected);
    }
  }

  async function request(url) {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      throw new Error("Please sign in again.");
    }
    if (response.status === 403) {
      redirectForRole(localStorage.getItem("miniMartRole"));
      throw new Error("Owner access is required.");
    }
    if (!response.ok) throw new Error(payload.message || "Unable to load report data.");
    return payload;
  }

  function updateSummary(summary) {
    document.getElementById("total-revenue").textContent = formatAmount(summary.totalRevenue);
    document.getElementById("total-purchase-cost").textContent = formatAmount(summary.totalPurchaseCost);
    document.getElementById("total-expenses").textContent = formatAmount(summary.totalExpenses);
    const profit = document.getElementById("estimated-profit");
    profit.textContent = formatAmount(summary.estimatedProfit);
    profit.classList.toggle("text-red-700", summary.estimatedProfit < 0);
    profit.classList.toggle("text-emerald-900", summary.estimatedProfit >= 0);
  }

  function setChartError(id, visible) {
    document.getElementById(id).classList.toggle("hidden", !visible);
  }

  function destroyCharts() {
    for (const chart of Object.values(chartInstances)) chart.destroy();
    for (const key of Object.keys(chartInstances)) delete chartInstances[key];
  }

  function makeChart(canvasId, errorId, config) {
    if (typeof window.Chart === "undefined") {
      setChartError(errorId, true);
      return;
    }
    setChartError(errorId, false);
    chartInstances[canvasId] = new window.Chart(document.getElementById(canvasId), config);
  }

  function renderCharts(trend) {
    destroyCharts();
    const labels = trend.map((row) => formatPeriod(row.period));
    makeChart("trend-chart", "trend-chart-error", {
      type: "bar",
      data: {
        labels,
        datasets: [
          { label: "Revenue", data: trend.map((row) => row.revenue), backgroundColor: "#10b981", borderRadius: 4 },
          { label: "Purchase Cost", data: trend.map((row) => row.purchaseCost), backgroundColor: "#6366f1", borderRadius: 4 },
          { label: "Expenses", data: trend.map((row) => row.expenses), backgroundColor: "#f97316", borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
        scales: {
          y: { beginAtZero: true },
          x: { grid: { display: false }, ticks: { maxTicksLimit: activePeriod === "daily" ? 10 : 12 } },
        },
      },
    });
    makeChart("profit-chart", "profit-chart-error", {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Estimated Profit",
          data: trend.map((row) => row.estimatedProfit),
          borderColor: "#059669",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          fill: true,
          tension: 0.3,
          pointRadius: activePeriod === "daily" ? 1 : 3,
          pointHoverRadius: 5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: false }, x: { grid: { display: false }, ticks: { maxTicksLimit: activePeriod === "daily" ? 10 : 12 } } },
      },
    });
  }

  function renderBestSellers(products) {
    const body = document.getElementById("best-sellers-body");
    body.innerHTML = products.map((product, index) => `
      <tr class="hover:bg-slate-50">
        <td class="px-5 py-3 text-slate-500">${index + 1}</td>
        <td class="px-4 py-3 text-slate-600">${escapeHtml(product.productId)}</td>
        <td class="px-4 py-3 font-medium text-slate-800">${escapeHtml(product.productName)}</td>
        <td class="px-4 py-3 text-right font-semibold">${Number(product.quantitySold || 0).toLocaleString()}</td>
        <td class="whitespace-nowrap px-5 py-3 text-right">${formatAmount(product.revenue)}</td>
      </tr>`).join("");
    document.getElementById("best-sellers-loading").classList.add("hidden");
    document.getElementById("best-sellers-empty").classList.toggle("hidden", products.length > 0);
  }

  function renderReport(data) {
    reportData = data;
    updateSummary(data.summary);
    renderCharts(data.trend);
    renderBestSellers(data.bestSellers);
    document.getElementById("range-label").textContent =
      `${formatDate(data.range.startDate, { month: "long", day: "numeric", year: "numeric" })} – ${formatDate(data.range.endDate, { month: "long", day: "numeric", year: "numeric" })} · ${data.trend.length} ${activePeriod === "daily" ? "days" : activePeriod === "weekly" ? "weeks" : "months"}`;
    document.getElementById("export-csv").disabled = false;
  }

  async function loadReport() {
    const sequence = ++requestSequence;
    loading.classList.remove("hidden");
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
    document.getElementById("best-sellers-loading").classList.remove("hidden");
    try {
      const data = await request(`/api/reports?period=${encodeURIComponent(activePeriod)}`);
      if (sequence !== requestSequence) return;
      renderReport(data);
    } catch (error) {
      if (sequence !== requestSequence) return;
      errorBox.textContent = error.message;
      errorBox.classList.remove("hidden");
    } finally {
      if (sequence === requestSequence) loading.classList.add("hidden");
      if (sequence === requestSequence) document.getElementById("best-sellers-loading").classList.add("hidden");
    }
  }

  function csvCell(value) {
    let text = String(value ?? "");
    if (typeof value !== "number" && /^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    if (!reportData) return;
    const rows = [
      ["Mini-Mart Sales Report", activePeriod],
      ["Date range", reportData.range.startDate, reportData.range.endDate],
      [],
      ["Period", "Revenue", "Purchase Cost", "Expenses", "Estimated Profit"],
      ...reportData.trend.map((row) => [
        formatPeriod(row.period),
        row.revenue,
        row.purchaseCost,
        row.expenses,
        row.estimatedProfit,
      ]),
      ["Total", reportData.summary.totalRevenue, reportData.summary.totalPurchaseCost, reportData.summary.totalExpenses, reportData.summary.estimatedProfit],
      [],
      ["Best-Selling Products"],
      ["Product ID", "Product", "Units Sold", "Sales Revenue"],
      ...reportData.bestSellers.map((product) => [
        product.productId,
        product.productName,
        product.quantitySold,
        product.revenue,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mini-mart-${activePeriod}-report-${reportData.range.startDate}-to-${reportData.range.endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    const message = document.getElementById("export-message");
    message.textContent = "CSV report downloaded.";
    message.classList.remove("hidden");
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      activePeriod = tab.dataset.period;
      setSelectedTab(activePeriod);
      document.getElementById("export-csv").disabled = true;
      document.getElementById("export-message").classList.add("hidden");
      loadReport();
    });
  }
  document.getElementById("export-csv").addEventListener("click", exportCsv);

  if (!token) {
    window.location.replace("/login.html");
    return;
  }
  request("/api/auth/me")
    .then(({ user }) => {
      if (!user || user.role !== "owner") {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "O").slice(0, 1).toUpperCase();
      return loadReport();
    })
    .catch((error) => {
      errorBox.textContent = error.message;
      errorBox.classList.remove("hidden");
      loading.classList.add("hidden");
      document.getElementById("best-sellers-loading").classList.add("hidden");
    });
})();