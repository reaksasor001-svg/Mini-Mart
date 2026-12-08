(() => {
  const token = localStorage.getItem("miniMartToken");
  const destinations = {
    owner: "/owner-dashboard.html",
    stock_staff: "/inventory.html",
    customer: "/customer/shop.html",
  };
  const elements = {
    grid: document.getElementById("products-grid"),
    search: document.getElementById("product-search"),
    cart: document.getElementById("cart-items"),
    cartEmpty: document.getElementById("cart-empty"),
    cartCount: document.getElementById("cart-count"),
    mobileCartCount: document.getElementById("mobile-cart-count"),
    mobileCartTotal: document.getElementById("mobile-cart-total"),
    cartPanel: document.getElementById("pos-cart-panel"),
    cartBackdrop: document.getElementById("cart-backdrop"),
    openCartButton: document.getElementById("open-cart-button"),
    error: document.getElementById("pos-error"),
    paymentError: document.getElementById("payment-error"),
    confirm: document.getElementById("confirm-payment"),
    receiptModal: document.getElementById("receipt-modal"),
    toast: document.getElementById("toast"),
  };
  const cart = new Map();
  let products = [];
  let paymentMethod = "cash";
  let cashierName = "";
  let toastTimer;

  function redirectForRole(role) {
    if (role === "admin" || role === "cashier") return;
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

  function cents(value) {
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) : null;
  }

  function totalCents() {
    let total = 0;
    for (const { product, quantity } of cart.values()) {
      total += Math.round(Number(product.sellingPrice) * 100) * quantity;
    }
    return total;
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
    toastTimer = window.setTimeout(() => elements.toast.classList.add("hidden"), 2500);
  }

  function closeCart(returnFocus = false) {
    elements.cartPanel.classList.add("translate-y-full");
    elements.cartBackdrop.classList.add("hidden");
    elements.openCartButton.classList.remove("hidden");
    document.body.classList.remove("overflow-hidden");
    if (returnFocus) elements.openCartButton.focus();
  }

  function openCart() {
    elements.cartPanel.classList.remove("translate-y-full");
    elements.cartBackdrop.classList.remove("hidden");
    elements.openCartButton.classList.add("hidden");
    document.body.classList.add("overflow-hidden");
    document.getElementById("close-cart-button").focus();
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
      throw new Error("You do not have permission to use the point of sale.");
    }
    if (!response.ok) throw new Error(result.message || "The request could not be completed.");
    return result;
  }

  function renderProducts() {
    const query = elements.search.value.trim().toLocaleLowerCase();
    const filtered = products.filter((product) =>
      `${product.productName} ${product.productId} ${product.categoryName}`.toLocaleLowerCase().includes(query)
    );
    elements.grid.innerHTML = filtered.map((product) => {
      const inCart = cart.get(product._id)?.quantity || 0;
      const available = product.quantity - inCart;
      const image = product.image
        ? `<div class="relative aspect-square w-full overflow-hidden rounded-lg bg-slate-100"><img src="${escapeHtml(product.image)}" alt="" class="h-full w-full rounded-lg object-cover" onerror="this.classList.add('hidden');this.nextElementSibling.classList.remove('hidden')" /><span class="absolute inset-0 hidden grid place-items-center text-3xl text-slate-400">▤</span></div>`
        : '<div class="grid aspect-square w-full place-items-center rounded-lg bg-slate-100 text-3xl text-slate-400">▤</div>';
      return `<button type="button" class="add-product-card group rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-emerald-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-55" data-id="${escapeHtml(product._id)}" ${available <= 0 ? "disabled" : ""}>
        ${image}
        <span class="mt-3 block truncate text-sm font-semibold text-slate-800">${escapeHtml(product.productName)}</span>
        <span class="mt-1 flex items-center justify-between gap-2"><span class="font-bold text-emerald-700">${formatAmount(product.sellingPrice)}</span><span class="text-xs ${available <= 3 ? "font-semibold text-amber-700" : "text-slate-500"}">${available} available</span></span>
      </button>`;
    }).join("");
    document.getElementById("products-count").textContent = `${filtered.length} products available`;
    document.getElementById("products-empty").classList.toggle("hidden", filtered.length > 0);
    elements.grid.classList.toggle("hidden", filtered.length === 0);
  }

  function renderCart() {
    clearError(elements.paymentError);
    const cartEntries = [...cart.values()];
    elements.cart.innerHTML = cartEntries.map(({ product, quantity }) => `
      <div class="flex gap-3 px-5 py-4">
        <div class="min-w-0 flex-1"><p class="truncate text-sm font-semibold text-slate-800">${escapeHtml(product.productName)}</p><p class="mt-1 text-xs text-slate-500">${formatAmount(product.sellingPrice)} each</p>
          <div class="mt-2 flex items-center gap-2"><button type="button" class="cart-decrease grid h-11 w-11 place-items-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50" data-id="${escapeHtml(product._id)}" aria-label="Decrease ${escapeHtml(product.productName)} quantity">−</button><span class="min-w-5 text-center text-sm font-semibold">${quantity}</span><button type="button" class="cart-increase grid h-11 w-11 place-items-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40" data-id="${escapeHtml(product._id)}" aria-label="Increase ${escapeHtml(product.productName)} quantity" ${quantity >= product.quantity ? "disabled" : ""}>＋</button></div>
        </div>
        <div class="flex flex-col items-end justify-between"><span class="text-sm font-semibold text-slate-800">${formatAmount(Math.round(Number(product.sellingPrice) * 100) * quantity / 100)}</span><button type="button" class="cart-remove px-2 text-xs font-medium text-red-600 hover:text-red-700" data-id="${escapeHtml(product._id)}">Remove</button></div>
      </div>`).join("");
    elements.cartEmpty.classList.toggle("hidden", cartEntries.length > 0);
    document.getElementById("clear-cart").classList.toggle("hidden", cartEntries.length === 0);
    const itemCount = cartEntries.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById("cart-subtitle").textContent = itemCount ? `${itemCount} item${itemCount === 1 ? "" : "s"}` : "Your cart is empty";
    elements.cartCount.textContent = `${itemCount} item${itemCount === 1 ? "" : "s"}`;
    document.getElementById("cart-subtotal").textContent = formatAmount(totalCents() / 100);
    document.getElementById("cart-total").textContent = formatAmount(totalCents() / 100);
    elements.mobileCartCount.textContent = String(itemCount);
    elements.mobileCartTotal.textContent = formatAmount(totalCents() / 100);
    updatePaymentSummary();
    renderProducts();
  }

  function updatePaymentSummary() {
    const total = totalCents();
    const received = cents(document.getElementById("amount-received").value);
    const change = received !== null && received >= total ? received - total : 0;
    document.getElementById("change-due").textContent = formatAmount(change / 100);
    const canPay = cart.size > 0 && (paymentMethod === "qr" || (received !== null && received >= total));
    elements.confirm.disabled = !canPay;
    if (paymentMethod === "cash" && received !== null && received < total) {
      showError(elements.paymentError, "Amount received must cover the total.");
    }
  }

  function setPaymentMethod(method) {
    paymentMethod = method;
    clearError(elements.paymentError);
    const isCash = method === "cash";
    document.getElementById("cash-method").className = isCash
      ? "rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"
      : "rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50";
    document.getElementById("qr-method").className = isCash
      ? "rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
      : "rounded-lg border border-emerald-600 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700";
    document.getElementById("cash-method").setAttribute("aria-pressed", String(isCash));
    document.getElementById("qr-method").setAttribute("aria-pressed", String(!isCash));
    document.getElementById("cash-payment").classList.toggle("hidden", !isCash);
    document.getElementById("qr-payment").classList.toggle("hidden", isCash);
    updatePaymentSummary();
  }

  async function loadProducts() {
    try {
      const result = await request("/api/sales/products");
      products = result.products;
      renderProducts();
    } catch (error) {
      showError(elements.error, error.message);
    }
  }

  function showReceipt(result) {
    const sale = result.sale;
    document.getElementById("receipt-sale-id").textContent = sale.saleId;
    document.getElementById("receipt-date").textContent = new Date(sale.saleDate).toLocaleString();
    document.getElementById("receipt-cashier").textContent = cashierName;
    document.getElementById("receipt-items").innerHTML = result.items.map((item) => `
      <div><div class="flex justify-between gap-2"><span class="min-w-0 truncate">${escapeHtml(item.productName)}</span><span>${formatAmount(item.lineTotal)}</span></div><p class="text-xs text-slate-500">${item.quantity} × ${formatAmount(item.unitPrice)}</p></div>`).join("");
    document.getElementById("receipt-subtotal").textContent = formatAmount(sale.totalAmount);
    document.getElementById("receipt-total").textContent = formatAmount(sale.totalAmount);
    const paymentDetails = sale.paymentMethod === "cash"
      ? `<p class="flex justify-between"><span>Payment</span><span>Cash</span></p><p class="flex justify-between"><span>Received</span><span>${formatAmount(sale.amountReceived)}</span></p><p class="flex justify-between font-semibold"><span>Change</span><span>${formatAmount(sale.changeDue)}</span></p>`
      : '<p class="flex justify-between"><span>Payment</span><span>QR Payment</span></p>';
    document.getElementById("receipt-payment-details").innerHTML = paymentDetails;
    elements.receiptModal.classList.remove("hidden");
    elements.receiptModal.classList.add("flex");
  }

  async function confirmPayment() {
    clearError(elements.paymentError);
    elements.confirm.disabled = true;
    elements.confirm.textContent = "Processing…";
    try {
      const body = {
        paymentMethod,
        items: [...cart.values()].map(({ product, quantity }) => ({ productId: product._id, quantity })),
      };
      if (paymentMethod === "cash") body.amountReceived = document.getElementById("amount-received").value;
      const result = await request("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      cart.clear();
      document.getElementById("amount-received").value = "";
      renderCart();
      closeCart();
      await loadProducts();
      showReceipt(result);
    } catch (error) {
      showError(elements.paymentError, error.message);
    } finally {
      elements.confirm.textContent = "Confirm payment";
      updatePaymentSummary();
    }
  }

  elements.search.addEventListener("input", renderProducts);
  elements.openCartButton.addEventListener("click", openCart);
  document.getElementById("close-cart-button").addEventListener("click", () => closeCart(true));
  elements.cartBackdrop.addEventListener("click", () => closeCart(true));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.cartBackdrop.classList.contains("hidden")) closeCart(true);
  });
  elements.grid.addEventListener("click", (event) => {
    const button = event.target.closest(".add-product-card");
    if (!button || button.disabled) return;
    const product = products.find((item) => item._id === button.dataset.id);
    if (!product) return;
    const current = cart.get(product._id);
    if (current) current.quantity += 1;
    else cart.set(product._id, { product, quantity: 1 });
    renderCart();
  });
  elements.cart.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const item = cart.get(button.dataset.id);
    if (!item) return;
    if (button.classList.contains("cart-increase") && item.quantity < item.product.quantity) item.quantity += 1;
    if (button.classList.contains("cart-decrease")) {
      item.quantity -= 1;
      if (item.quantity <= 0) cart.delete(button.dataset.id);
    }
    if (button.classList.contains("cart-remove")) cart.delete(button.dataset.id);
    renderCart();
  });
  document.getElementById("clear-cart").addEventListener("click", () => {
    cart.clear();
    renderCart();
  });
  document.getElementById("cash-method").addEventListener("click", () => setPaymentMethod("cash"));
  document.getElementById("qr-method").addEventListener("click", () => setPaymentMethod("qr"));
  document.getElementById("amount-received").addEventListener("input", () => {
    clearError(elements.paymentError);
    updatePaymentSummary();
  });
  elements.confirm.addEventListener("click", confirmPayment);
  document.getElementById("print-receipt").addEventListener("click", () => window.print());
  document.getElementById("new-sale").addEventListener("click", () => {
    elements.receiptModal.classList.add("hidden");
    elements.receiptModal.classList.remove("flex");
    setPaymentMethod("cash");
  });
  elements.receiptModal.addEventListener("click", (event) => {
    if (event.target === elements.receiptModal) {
      elements.receiptModal.classList.add("hidden");
      elements.receiptModal.classList.remove("flex");
    }
  });

  if (!token) {
    window.location.replace("/login.html");
    return;
  }
  request("/api/auth/me")
    .then(({ user }) => {
      if (!user || !["admin", "cashier"].includes(user.role)) {
        redirectForRole(user?.role);
        return;
      }
      localStorage.setItem("miniMartRole", user.role);
      cashierName = user.fullName;
      document.getElementById("user-name").textContent = user.fullName;
      document.getElementById("user-avatar").textContent = (user.fullName || "C").slice(0, 1).toUpperCase();
      document.getElementById("user-role-label").textContent = user.role;
      if (user.role === "cashier") {
        document.getElementById("dashboard-link").href = "/pos.html";
        document.getElementById("dashboard-link").classList.add("hidden");
        document.getElementById("inventory-link").classList.add("hidden");
      }
      return loadProducts();
    })
    .catch((error) => showError(elements.error, error.message));
})();