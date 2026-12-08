(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    owner: "/owner-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const tableBody = document.getElementById("employees-table-body");
  const loading = document.getElementById("employees-loading");
  const empty = document.getElementById("employees-empty");
  const pageError = document.getElementById("page-error");
  let employees = [];
  let currentUserId = "";
  let editingId = null;
  let resettingId = null;

  function redirectForRole(role) {
    if (role === "admin") return;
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

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
  }

  function roleName(role) {
    return {
      admin: "Admin",
      cashier: "Cashier",
      stock_staff: "Stock staff",
      owner: "Owner",
    }[role] || role;
  }

  function showMessage(message, isError = false) {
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

  function showPageMessage(message) {
    const box = document.getElementById("page-message");
    box.textContent = message;
    box.classList.remove("hidden");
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
      throw new Error("Administrator access is required.");
    }
    if (!response.ok) throw new Error(result.message || "The request could not be completed.");
    return result;
  }

  function renderEmployees() {
    tableBody.innerHTML = employees.map((employee) => {
      const isSelf = employee._id === currentUserId;
      const active = employee.isActive !== false;
      return `
        <tr class="hover:bg-slate-50">
          <td class="whitespace-nowrap px-5 py-3 font-medium text-slate-800">${escapeHtml(employee.fullName)}${isSelf ? '<span class="ml-2 text-xs font-normal text-slate-500">(you)</span>' : ""}</td>
          <td class="px-4 py-3 text-slate-600">${escapeHtml(employee.email)}</td>
          <td class="px-4 py-3"><span class="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">${escapeHtml(roleName(employee.role))}</span></td>
          <td class="px-4 py-3"><span class="rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}">${active ? "Active" : "Inactive"}</span></td>
          <td class="whitespace-nowrap px-4 py-3 text-slate-500">${escapeHtml(formatDate(employee.createdAt))}</td>
          <td class="whitespace-nowrap px-5 py-3 text-right">
            <button type="button" class="edit-employee rounded-md px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" data-id="${escapeHtml(employee._id)}">Edit</button>
            <button type="button" class="reset-password rounded-md px-2 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50" data-id="${escapeHtml(employee._id)}">Reset password</button>
            <button type="button" class="toggle-status rounded-md px-2 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50" data-id="${escapeHtml(employee._id)}" ${isSelf && active ? 'disabled title="You cannot deactivate your own account."' : ""}>${active ? "Deactivate" : "Activate"}</button>
            <button type="button" class="delete-employee rounded-md px-2 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50" data-id="${escapeHtml(employee._id)}" ${isSelf ? 'disabled title="You cannot delete your own account."' : ""}>Delete</button>
          </td>
        </tr>`;
    }).join("");
    const activeCount = employees.filter((employee) => employee.isActive !== false).length;
    document.getElementById("employee-count").textContent = employees.length.toLocaleString();
    document.getElementById("active-count").textContent = activeCount.toLocaleString();
    document.getElementById("list-summary").textContent = `${employees.length.toLocaleString()} employee account${employees.length === 1 ? "" : "s"}`;
    loading.classList.add("hidden");
    empty.classList.toggle("hidden", employees.length > 0);
    tableBody.classList.toggle("hidden", employees.length === 0);
  }

  async function loadEmployees() {
    pageError.textContent = "";
    pageError.classList.add("hidden");
    loading.classList.remove("hidden");
    try {
      const result = await request("/api/users");
      employees = result.employees;
      renderEmployees();
    } catch (error) {
      loading.classList.add("hidden");
      employees = [];
      tableBody.innerHTML = "";
      tableBody.classList.add("hidden");
      empty.classList.add("hidden");
      pageError.textContent = error.message;
      pageError.classList.remove("hidden");
    }
  }

  function resetEmployeeForm() {
    document.getElementById("employee-form").reset();
    document.getElementById("form-title").textContent = "Add employee";
    document.getElementById("save-employee").textContent = "Add employee";
    document.getElementById("password").required = true;
    document.getElementById("password").placeholder = "At least 8 characters";
    document.getElementById("password-hint").textContent = "Required for a new account.";
    document.getElementById("password-field").classList.remove("hidden");
    document.getElementById("cancel-edit").classList.add("hidden");
    editingId = null;
    clearFormMessage();
  }

  function beginEdit(employee) {
    editingId = employee._id;
    document.getElementById("full-name").value = employee.fullName;
    document.getElementById("email").value = employee.email;
    document.getElementById("employee-role").value = employee.role;
    document.getElementById("password").value = "";
    document.getElementById("password").required = false;
    document.getElementById("password-field").classList.add("hidden");
    document.getElementById("password").placeholder = "Leave blank to keep current password";
    document.getElementById("password-hint").textContent = "Optional. Use Reset password for a dedicated reset.";
    document.getElementById("form-title").textContent = "Edit employee";
    document.getElementById("save-employee").textContent = "Save changes";
    document.getElementById("cancel-edit").classList.remove("hidden");
    clearFormMessage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setPasswordModal(open) {
    const modal = document.getElementById("password-modal");
    modal.classList.toggle("hidden", !open);
    modal.classList.toggle("flex", open);
  }

  function openPasswordModal(employee) {
    resettingId = employee._id;
    document.getElementById("password-modal-user").textContent = employee.fullName;
    document.getElementById("password-modal-error").classList.add("hidden");
    document.getElementById("password-form").reset();
    setPasswordModal(true);
    document.getElementById("new-password").focus();
  }

  tableBody.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const employee = employees.find((entry) => entry._id === button.dataset.id);
    if (!employee) return;

    if (button.classList.contains("edit-employee")) {
      beginEdit(employee);
      return;
    }
    if (button.classList.contains("reset-password")) {
      openPasswordModal(employee);
      return;
    }
    if (button.classList.contains("toggle-status")) {
      const activate = employee.isActive === false;
      if (!activate && !window.confirm(`Deactivate ${employee.fullName}'s account? They will no longer be able to sign in.`)) return;
      try {
        await request(`/api/users/${encodeURIComponent(employee._id)}/status`, {
          method: "PATCH",
          body: JSON.stringify({ isActive: activate }),
        });
        showPageMessage(`${employee.fullName}'s account is ${activate ? "active" : "deactivated"}.`);
        await loadEmployees();
      } catch (error) {
        pageError.textContent = error.message;
        pageError.classList.remove("hidden");
      }
      return;
    }
    if (button.classList.contains("delete-employee")) {
      if (!window.confirm(`Delete ${employee.fullName}'s account? This cannot be undone.`)) return;
      try {
        await request(`/api/users/${encodeURIComponent(employee._id)}`, { method: "DELETE" });
        showPageMessage(`${employee.fullName}'s account was deleted.`);
        if (editingId === employee._id) resetEmployeeForm();
        await loadEmployees();
      } catch (error) {
        pageError.textContent = error.message;
        pageError.classList.remove("hidden");
      }
    }
  });

  document.getElementById("employee-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormMessage();
    const saveButton = document.getElementById("save-employee");
    const isEditing = Boolean(editingId);
    const employee = {
      fullName: document.getElementById("full-name").value.trim(),
      email: document.getElementById("email").value.trim(),
      role: document.getElementById("employee-role").value,
    };
    const password = document.getElementById("password").value;
    if (password) employee.password = password;
    if (!isEditing && !password) {
      showMessage("A password is required for a new employee.", true);
      return;
    }
    saveButton.disabled = true;
    try {
      await request(isEditing ? `/api/users/${encodeURIComponent(editingId)}` : "/api/users", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(employee),
      });
      resetEmployeeForm();
      showPageMessage(isEditing ? "Employee details updated." : "Employee account created.");
      await loadEmployees();
    } catch (error) {
      showMessage(error.message, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  document.getElementById("cancel-edit").addEventListener("click", resetEmployeeForm);
  document.getElementById("password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = document.getElementById("new-password").value;
    const confirmation = document.getElementById("confirm-password").value;
    const errorBox = document.getElementById("password-modal-error");
    if (password !== confirmation) {
      errorBox.textContent = "Passwords do not match.";
      errorBox.classList.remove("hidden");
      return;
    }
    const saveButton = document.getElementById("save-password");
    saveButton.disabled = true;
    errorBox.classList.add("hidden");
    try {
      const resetId = resettingId;
      await request(`/api/users/${encodeURIComponent(resetId)}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password }),
      });
      const employee = employees.find((entry) => entry._id === resetId);
      setPasswordModal(false);
      if (resetId === currentUserId) {
        localStorage.removeItem("miniMartToken");
        localStorage.removeItem("miniMartRole");
        window.location.replace("/login.html");
        return;
      }
      showPageMessage(`Password reset for ${employee?.fullName || "employee"}.`);
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.classList.remove("hidden");
    } finally {
      saveButton.disabled = false;
    }
  });

  document.getElementById("close-password-modal").addEventListener("click", () => setPasswordModal(false));
  document.getElementById("cancel-password-modal").addEventListener("click", () => setPasswordModal(false));
  document.getElementById("password-modal").addEventListener("click", (event) => {
    if (event.target.id === "password-modal") setPasswordModal(false);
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
      currentUserId = user.id;
      localStorage.setItem("miniMartRole", user.role);
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "A").slice(0, 1).toUpperCase();
      return loadEmployees();
    })
    .then(() => {
      if (new URLSearchParams(window.location.search).get("action") === "add") {
        document.getElementById("full-name").focus();
        document.getElementById("employee-form").scrollIntoView({ behavior: "smooth", block: "center" });
      }
    })
    .catch((error) => {
      loading.classList.add("hidden");
      pageError.textContent = error.message;
      pageError.classList.remove("hidden");
    });
})();