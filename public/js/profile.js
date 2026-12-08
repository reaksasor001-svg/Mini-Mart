(() => {
  const profileForm = document.getElementById("profile-form");
  const passwordForm = document.getElementById("password-form");
  const avatarInput = document.getElementById("avatar-file");
  const avatarPreview = document.getElementById("profile-avatar-preview");
  const toast = document.getElementById("profile-toast");
  const pageError = document.getElementById("profile-page-error");
  const roleNames = {
    admin: "Admin",
    owner: "Owner",
    cashier: "Cashier",
    stock_staff: "Stock staff",
    customer: "Customer",
  };
  const homePaths = {
    admin: "/admin-dashboard.html",
    owner: "/owner-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  let currentUser = null;
  let pendingAvatar = null;
  let previewUrl = null;
  let toastTimer = null;

  function redirectToLogin() {
    localStorage.removeItem("miniMartToken");
    localStorage.removeItem("miniMartRole");
    window.location.replace("/login.html");
  }

  function showToast(message, isError = false) {
    toast.textContent = message;
    toast.classList.remove("hidden", "bg-emerald-700", "text-white", "bg-red-700");
    toast.classList.add(isError ? "bg-red-700" : "bg-emerald-700", "text-white");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.add("hidden"), 4500);
  }

  async function request(url, options = {}) {
    const token = localStorage.getItem("miniMartToken");
    const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) };
    const response = await fetch(url, { ...options, headers });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) {
      redirectToLogin();
      throw new Error("Please sign in again.");
    }
    if (!response.ok) throw new Error(result.message || "The request could not be completed.");
    return result;
  }

  function drawAvatar(user, source = user.avatar) {
    const initial = (user.fullName || "?").trim().charAt(0).toUpperCase() || "?";
    for (const element of [avatarPreview]) {
      element.replaceChildren();
      if (!source) {
        element.textContent = initial;
        continue;
      }
      const image = document.createElement("img");
      image.src = source;
      image.alt = "Profile photo";
      image.className = "h-full w-full object-cover";
      image.onerror = () => {
        image.remove();
        element.textContent = initial;
      };
      element.appendChild(image);
    }
  }

  function updateForm(user) {
    currentUser = user;
    document.getElementById("full-name").value = user.fullName || "";
    document.getElementById("email").value = user.email || "";
    document.getElementById("phone").value = user.phone || "";
    document.getElementById("role").value = roleNames[user.role] || user.role || "";
    document.getElementById("profile-home-link").href = homePaths[user.role] || "/login.html";
    drawAvatar(user);
    window.updateMiniMartAccount?.(user);
  }

  async function loadProfile() {
    if (!localStorage.getItem("miniMartToken")) {
      redirectToLogin();
      return;
    }
    try {
      const result = await request("/api/users/me");
      updateForm(result.user);
    } catch (error) {
      pageError.textContent = error.message;
      pageError.classList.remove("hidden");
    }
  }

  document.getElementById("change-photo-button").addEventListener("click", () => avatarInput.click());
  avatarInput.addEventListener("change", () => {
    const file = avatarInput.files && avatarInput.files[0];
    if (!file) return;
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type) || file.size > 2 * 1024 * 1024) {
      avatarInput.value = "";
      pendingAvatar = null;
      drawAvatar(currentUser || { fullName: "" });
      showToast("Choose a JPG, PNG or WebP image up to 2 MB.", true);
      return;
    }
    pendingAvatar = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    drawAvatar(currentUser || { fullName: "" }, previewUrl);
  });
  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!profileForm.reportValidity()) return;
    const button = document.getElementById("save-profile-button");
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Saving…";
    try {
      const body = new FormData();
      body.append("fullName", document.getElementById("full-name").value.trim());
      body.append("email", document.getElementById("email").value.trim());
      body.append("phone", document.getElementById("phone").value.trim());
      if (pendingAvatar) body.append("avatar", pendingAvatar);
      const result = await request("/api/users/me", { method: "PUT", body });
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
      pendingAvatar = null;
      avatarInput.value = "";
      updateForm(result.user);
      showToast(result.warning || "Profile saved successfully.");
    } catch (error) {
      showToast(error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!passwordForm.reportValidity()) return;
    const currentPassword = document.getElementById("current-password").value;
    const newPassword = document.getElementById("new-password").value;
    const confirmPassword = document.getElementById("confirm-password").value;
    if (newPassword !== confirmPassword) {
      showToast("New password and confirmation do not match.", true);
      return;
    }
    if (newPassword === currentPassword) {
      showToast("Choose a new password different from your current password.", true);
      return;
    }
    const button = document.getElementById("save-password-button");
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Updating…";
    try {
      const result = await request("/api/users/me/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      localStorage.setItem("miniMartToken", result.token);
      currentUser = result.user;
      passwordForm.reset();
      document.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
        document.getElementById(toggle.dataset.passwordToggle).type = "password";
        toggle.textContent = "Show";
      });
      showToast("Password updated successfully.");
    } catch (error) {
      showToast(error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });

  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      const visible = input.type === "text";
      input.type = visible ? "password" : "text";
      button.textContent = visible ? "Show" : "Hide";
    });
  });

  loadProfile();
})();
