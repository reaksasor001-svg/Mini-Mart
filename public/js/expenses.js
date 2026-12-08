(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    admin: "/admin-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const pageError = document.getElementById("page-error");
  const tableBody = document.getElementById("expenses-table-body");
  const loading = document.getElementById("expenses-loading");
  const empty = document.getElementById("expenses-empty");
  let expenseRows = [];
  let editingId = null;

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

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { timeZone: "UTC" });
  }

  function dateInputValue(value) {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
  }

  function localToday() {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  }

  function showFormMessage(message, isError = false) {
    const box = document.getElementById("form-message");
    box.textContent = message;
    box.classList.remove("hidden", "bg-red-50", "text-red-700", "bg-emerald-50", "text-emerald-700");
    box.classList.add(isError ? "bg-red-50" : "bg-emerald-50", isError ? "text-red-700" : "text-emerald-700");
  }

  function clearFormMessage() {
    const box = document.getElementById("form-message");
    box.textContent = "";
    box.classList.add("hidden");
  }

  async function request(url, options = {}) {
    const headers = { Authorization: `Bearer ${token}`, ...(options.headers || {}) };
    if (options.body) headers["Content-Type"] = "application/json";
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
      throw new Error("Only the owner can manage expenses.");
    }
    if (!response.ok) throw new Error(result.message || "The request could not be completed.");
    return result;
  }

  function renderExpenses(expenses, total) {
    expenseRows = expenses;
    tableBody.innerHTML = expenses.map((expense) => `
      <tr class="hover:bg-slate-50">
        <td class="whitespace-nowrap px-5 py-3 text-slate-600">${escapeHtml(formatDate(expense.expenseDate))}</td>
        <td class="px-4 py-3 font-medium text-slate-800">${escapeHtml(expense.expenseName)}</td>
        <td class="px-4 py-3 text-slate-600">${escapeHtml(expense.category)}</td>
        <td class="whitespace-nowrap px-4 py-3 text-right font-semibold">${formatAmount(expense.amount)}</td>
        <td class="whitespace-nowrap px-5 py-3 text-right">
          <button type="button" class="edit-expense rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" data-id="${escapeHtml(expense._id)}">Edit</button>
          <button type="button" class="delete-expense rounded-md px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50" data-id="${escapeHtml(expense._id)}" data-name="${escapeHtml(expense.expenseName)}">Delete</button>
        </td>
      </tr>`).join("");
    document.getElementById("expenses-total").textContent = formatAmount(total);
    document.getElementById("expense-count").textContent = `${expenses.length.toLocaleString()} expense${expenses.length === 1 ? "" : "s"}`;
    loading.classList.add("hidden");
    empty.classList.toggle("hidden", expenses.length > 0);
    tableBody.classList.toggle("hidden", expenses.length === 0);
  }

  function showPageError(message) {
    pageError.textContent = message;
    pageError.classList.remove("hidden");
  }

  async function loadExpenses() {
    pageError.textContent = "";
    pageError.classList.add("hidden");
    loading.classList.remove("hidden");
    const params = new URLSearchParams();
    const startDate = document.getElementById("filter-start-date").value;
    const endDate = document.getElementById("filter-end-date").value;
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const query = params.toString();
    try {
      const { expenses, total } = await request(`/api/expenses${query ? `?${query}` : ""}`);
      renderExpenses(expenses, total);
    } catch (error) {
      loading.classList.add("hidden");
      tableBody.innerHTML = "";
      tableBody.classList.add("hidden");
      empty.classList.add("hidden");
      expenseRows = [];
      document.getElementById("expense-count").textContent = "Could not load expenses";
      document.getElementById("expenses-total").textContent = "—";
      showPageError(error.message);
    }
  }

  function resetForm() {
    const form = document.getElementById("expense-form");
    form.reset();
    document.getElementById("expense-date").value = localToday();
    document.getElementById("form-title").textContent = "Record an expense";
    document.getElementById("save-expense").textContent = "Save expense";
    document.getElementById("cancel-edit").classList.add("hidden");
    editingId = null;
    clearFormMessage();
  }

  function startEditing(expense) {
    editingId = expense._id;
    document.getElementById("expense-name").value = expense.expenseName;
    document.getElementById("expense-category").value = expense.category;
    document.getElementById("expense-amount").value = expense.amount;
    document.getElementById("expense-date").value = dateInputValue(expense.expenseDate);
    document.getElementById("form-title").textContent = "Edit expense";
    document.getElementById("save-expense").textContent = "Update expense";
    document.getElementById("cancel-edit").classList.remove("hidden");
    clearFormMessage();
    document.getElementById("expense-name").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  tableBody.addEventListener("click", async (event) => {
    const editButton = event.target.closest(".edit-expense");
    if (editButton) {
      const expense = expenseRows.find((entry) => entry._id === editButton.dataset.id);
      if (expense) startEditing(expense);
      return;
    }

    const deleteButton = event.target.closest(".delete-expense");
    if (!deleteButton || !window.confirm(`Delete "${deleteButton.dataset.name}"? This cannot be undone.`)) return;
    try {
      await request(`/api/expenses/${encodeURIComponent(deleteButton.dataset.id)}`, { method: "DELETE" });
      if (editingId === deleteButton.dataset.id) resetForm();
      await loadExpenses();
    } catch (error) {
      showPageError(error.message);
    }
  });

  document.getElementById("expense-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormMessage();
    const saveButton = document.getElementById("save-expense");
    saveButton.disabled = true;
    const expense = {
      expenseName: document.getElementById("expense-name").value.trim(),
      category: document.getElementById("expense-category").value.trim(),
      amount: document.getElementById("expense-amount").value,
      expenseDate: document.getElementById("expense-date").value,
    };
    const isEditing = Boolean(editingId);
    try {
      await request(editingId ? `/api/expenses/${encodeURIComponent(editingId)}` : "/api/expenses", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(expense),
      });
      resetForm();
      showFormMessage(isEditing ? "Expense updated." : "Expense recorded.");
      await loadExpenses();
    } catch (error) {
      showFormMessage(error.message, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  document.getElementById("cancel-edit").addEventListener("click", resetForm);
  document.getElementById("apply-date-filter").addEventListener("click", loadExpenses);
  document.getElementById("clear-date-filter").addEventListener("click", () => {
    document.getElementById("filter-start-date").value = "";
    document.getElementById("filter-end-date").value = "";
    loadExpenses();
  });

  if (!token) {
    window.location.replace("/login.html");
    return;
  }
  document.getElementById("expense-date").value = localToday();
  request("/api/auth/me")
    .then(({ user }) => {
      if (!user || user.role !== "owner") {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "O").slice(0, 1).toUpperCase();
      return loadExpenses();
    })
    .catch((error) => showPageError(error.message));
})();