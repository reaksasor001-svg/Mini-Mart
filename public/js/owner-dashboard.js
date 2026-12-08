(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    admin: "/admin-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const errorBox = document.getElementById("dashboard-error");
  const charts = [];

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

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
  }

  function formatAmount(value) {
    return Number(value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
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

  function renderSummary(summary) {
    document.getElementById("today-sales").textContent = formatAmount(summary.todaySales);
    document.getElementById("monthly-sales").textContent = formatAmount(summary.monthlySales);
    document.getElementById("total-revenue").textContent = formatAmount(summary.totalRevenue);
    document.getElementById("total-expenses").textContent = formatAmount(summary.totalExpenses);
    document.getElementById("estimated-profit").textContent = formatAmount(summary.estimatedProfit);
  }

  function formatDay(date) {
    return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }

  function renderSummaryRows(elementId, rows, periodFormatter) {
    document.getElementById(elementId).innerHTML = rows.map((row) => `
      <tr class="hover:bg-slate-50">
        <td class="whitespace-nowrap px-5 py-3 font-medium text-slate-700">${escapeHtml(periodFormatter(row.period))}</td>
        <td class="whitespace-nowrap px-4 py-3 text-right">${formatAmount(row.revenue)}</td>
        <td class="whitespace-nowrap px-4 py-3 text-right">${formatAmount(row.purchaseCost)}</td>
        <td class="whitespace-nowrap px-4 py-3 text-right">${formatAmount(row.expenses)}</td>
        <td class="whitespace-nowrap px-5 py-3 text-right font-semibold ${row.estimatedProfit < 0 ? "text-red-700" : "text-emerald-700"}">${formatAmount(row.estimatedProfit)}</td>
      </tr>`).join("");
  }

  function makeChart(canvasId, errorId, config) {
    const error = document.getElementById(errorId);
    if (typeof Chart === "undefined") {
      error.classList.remove("hidden");
      return;
    }
    charts.push(new Chart(document.getElementById(canvasId), config));
  }

  function renderCharts(data) {
    const monthlyLabels = data.monthlyTrend.map((row) => new Date(`${row.month}-01T00:00:00Z`).toLocaleDateString(undefined, {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    }));
    makeChart("monthly-chart", "monthly-chart-error", {
      type: "bar",
      data: {
        labels: monthlyLabels,
        datasets: [
          { label: "Revenue", data: data.monthlyTrend.map((row) => row.revenue), backgroundColor: "#10b981", borderRadius: 4 },
          { label: "Expenses", data: data.monthlyTrend.map((row) => row.expenses), backgroundColor: "#f97316", borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom" } },
        scales: { y: { beginAtZero: true }, x: { grid: { display: false } } },
      },
    });

    makeChart("daily-chart", "daily-chart-error", {
      type: "line",
      data: {
        labels: data.dailySales.map((row) => formatDay(row.date)),
        datasets: [{
          label: "Sales",
          data: data.dailySales.map((row) => row.revenue),
          borderColor: "#059669",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          fill: true,
          tension: 0.3,
          pointRadius: 2,
          pointHoverRadius: 5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true }, x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } } },
      },
    });

    if (!data.bestSellers.length) {
      document.getElementById("best-sellers-empty").classList.remove("hidden");
    } else {
      makeChart("best-sellers-chart", "best-sellers-chart-error", {
        type: "bar",
        data: {
          labels: data.bestSellers.map((product) => product.productName),
          datasets: [{
            label: "Units sold",
            data: data.bestSellers.map((product) => product.quantitySold),
            backgroundColor: "#6366f1",
            borderRadius: 4,
          }],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { x: { beginAtZero: true, ticks: { precision: 0 } }, y: { grid: { display: false } } },
        },
      });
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
    if (!response.ok) throw new Error(payload.message || "Unable to load dashboard data.");
    return payload;
  }

  async function loadDashboard() {
    try {
      const data = await request("/api/dashboard/owner");
      renderSummary(data.summary);
      renderCharts(data);
      renderSummaryRows("daily-summary-body", data.dailySummary, formatDay);
      renderSummaryRows("monthly-summary-body", data.monthlySummary, (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }));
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
      if (!user || user.role !== "owner") {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "O").slice(0, 1).toUpperCase();
      return loadDashboard();
    })
    .catch((error) => showError(error.message));

  window.addEventListener("beforeunload", () => charts.forEach((chart) => chart.destroy()));
})();
