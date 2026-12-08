(() => {
  const form = document.getElementById("login-form");
  const identifierInput = document.getElementById("identifier");
  const passwordInput = document.getElementById("password");
  const loginButton = document.getElementById("login-button");
  const errorMessage = document.getElementById("login-error");
  const togglePassword = document.getElementById("toggle-password");
  const destinations = {
    admin: "/admin-dashboard.html",
    owner: "/owner-dashboard.html",
    cashier: "/pos.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };

  togglePassword.addEventListener("click", () => {
    const showPassword = passwordInput.type === "password";
    passwordInput.type = showPassword ? "text" : "password";
    togglePassword.textContent = showPassword ? "Hide" : "Show";
    togglePassword.setAttribute("aria-label", showPassword ? "Hide password" : "Show password");
    togglePassword.setAttribute("aria-pressed", String(showPassword));
  });

  document.getElementById("forgot-password-link").addEventListener("click", (event) => {
    event.preventDefault();
    document.getElementById("forgot-password-message").classList.remove("hidden");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorMessage.classList.add("hidden");
    errorMessage.textContent = "";
    loginButton.disabled = true;
    loginButton.textContent = "Signing in…";

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifierInput.value.trim(),
          password: passwordInput.value,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.message || "Username/email or password is incorrect.");
      }

      const destination = destinations[result.user?.role];
      if (!result.token || !destination) {
        throw new Error("Your account role is not recognized. Please contact your administrator.");
      }
      localStorage.setItem("miniMartToken", result.token);
      localStorage.setItem("miniMartRole", result.user.role);
      window.location.replace(destination);
    } catch (error) {
      errorMessage.textContent = error.message || "Unable to sign in. Please try again.";
      errorMessage.classList.remove("hidden");
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = "Login";
    }
  });
})();
