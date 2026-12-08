(() => {
  const token = localStorage.getItem("miniMartToken");
  if (!token) {
    window.location.replace("/login.html");
    return;
  }

  const elements = {
    tableBody: document.getElementById("products-table-body"),
    loading: document.getElementById("loading-state"),
    empty: document.getElementById("empty-state"),
    search: document.getElementById("product-search"),
    filter: document.getElementById("category-filter"),
    productModal: document.getElementById("product-modal"),
    categoriesModal: document.getElementById("categories-modal"),
    confirmModal: document.getElementById("confirm-modal"),
    productForm: document.getElementById("product-form"),
    categoryForm: document.getElementById("category-form"),
    categoryList: document.getElementById("categories-list"),
    pageError: document.getElementById("page-error"),
    toast: document.getElementById("toast"),
  };
  let products = [];
  let categories = [];
  let pendingDelete = null;
  let toastTimer;

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const formatPrice = (value) => Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const displayDate = (value) => value ? new Date(value).toLocaleDateString() : "—";
  const showError = (element, message) => {
    element.textContent = message;
    element.classList.remove("hidden");
  };
  const clearError = (element) => {
    element.textContent = "";
    element.classList.add("hidden");
  };
  const notify = (message) => {
    elements.toast.textContent = message;
    elements.toast.classList.remove("hidden");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.add("hidden"), 3000);
  };
  const api = async (url, options = {}) => {
    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(url, { ...options, headers });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      throw new Error("Your session has expired. Please sign in again.");
    }
    if (response.status === 403) {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      throw new Error("Administrator access is required.");
    }
    if (!response.ok) throw new Error(payload.message || "The request could not be completed.");
    return payload;
  };

  function setModal(modal, open) {
    modal.classList.toggle("hidden", !open);
    modal.classList.toggle("flex", open);
  }

  function renderCategories() {
    const options = categories.map((category) => `<option value="${escapeHtml(category._id)}">${escapeHtml(category.name)}</option>`).join("");
    elements.filter.innerHTML = `<option value="">All categories</option>${options}`;
    const selected = document.getElementById("product-category").value;
    document.getElementById("product-category").innerHTML = `<option value="">Choose a category</option>${options}`;
    if (selected) document.getElementById("product-category").value = selected;
    document.getElementById("total-categories").textContent = categories.length;
    renderCategoryList();
  }

  function renderCategoryList() {
    if (!categories.length) {
      elements.categoryList.innerHTML = '<p class="p-4 text-sm text-slate-500">No categories yet. Add one above.</p>';
      return;
    }
    elements.categoryList.innerHTML = categories.map((category) => `
      <div class="flex items-center justify-between gap-3 p-3">
        <div class="min-w-0"><p class="truncate text-sm font-medium text-slate-800">${escapeHtml(category.name)}</p><p class="truncate text-xs text-slate-500">${escapeHtml(category.description || "No description")}</p></div>
        <div class="flex shrink-0 gap-2"><button class="edit-category rounded-md px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" data-id="${escapeHtml(category._id)}">Edit</button><button class="delete-category rounded-md px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50" data-id="${escapeHtml(category._id)}" data-name="${escapeHtml(category.name)}">Delete</button></div>
      </div>`).join("");
  }

  function renderProducts() {
    const searchTerm = elements.search.value.trim().toLocaleLowerCase();
    const categoryId = elements.filter.value;
    const filtered = products.filter((product) => {
      const category = product.categoryId && typeof product.categoryId === "object" ? product.categoryId : null;
      const matchesSearch = `${product.productName} ${product.productId} ${category?.name || ""}`.toLocaleLowerCase().includes(searchTerm);
      return matchesSearch && (!categoryId || category?._id === categoryId);
    });
    elements.tableBody.innerHTML = filtered.map((product) => {
      const category = product.categoryId && typeof product.categoryId === "object" ? product.categoryId : {};
      const image = product.image
        ? `<span class="relative block h-10 w-10 shrink-0"><img src="${escapeHtml(product.image)}" alt="" class="h-10 w-10 rounded-lg object-cover" onerror="this.classList.add('hidden');this.nextElementSibling.classList.remove('hidden')" /><span class="absolute inset-0 hidden grid place-items-center rounded-lg bg-slate-100 text-slate-400">▦</span></span>`
        : '<span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">▦</span>';
      const stockClass = Number(product.quantity) <= 5 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700";
      return `<tr class="hover:bg-slate-50">
        <td class="px-5 py-3"><div class="flex items-center gap-3">${image}<div class="min-w-0"><p class="max-w-56 truncate font-semibold text-slate-800">${escapeHtml(product.productName)}</p><p class="max-w-56 truncate text-xs text-slate-500" title="${escapeHtml(product.productId)}">ID: ${escapeHtml(product.productId)}</p></div></div></td>
        <td class="px-4 py-3 text-slate-600">${escapeHtml(category.name || "—")}</td><td class="px-4 py-3 text-slate-600">${formatPrice(product.purchasePrice)}</td><td class="px-4 py-3 font-medium text-slate-800">${formatPrice(product.sellingPrice)}</td>
        <td class="px-4 py-3"><span class="rounded-full px-2.5 py-1 text-xs font-semibold ${stockClass}">${escapeHtml(product.quantity)}</span></td><td class="px-4 py-3 text-slate-600">${displayDate(product.expirationDate)}</td>
        <td class="px-5 py-3"><div class="flex justify-end gap-2"><button class="edit-product rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50" data-id="${escapeHtml(product._id)}">Edit</button><button class="delete-product rounded-md px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50" data-id="${escapeHtml(product._id)}" data-name="${escapeHtml(product.productName)}">Delete</button></div></td>
      </tr>`;
    }).join("");
    elements.loading.classList.add("hidden");
    elements.empty.classList.toggle("hidden", filtered.length > 0);
    elements.tableBody.classList.toggle("hidden", filtered.length === 0);
    document.getElementById("total-products").textContent = products.length;
    document.getElementById("low-stock-count").textContent = products.filter((product) => Number(product.quantity) <= 5).length;
  }

  async function loadData() {
    clearError(elements.pageError);
    try {
      const [productData, categoryData] = await Promise.all([
        api("/api/products"),
        api("/api/categories"),
      ]);
      products = productData.products;
      categories = categoryData.categories;
      renderCategories();
      renderProducts();
    } catch (error) {
      showError(elements.pageError, error.message);
      elements.loading.classList.add("hidden");
    }
  }

  function resetProductForm() {
    elements.productForm.reset();
    document.getElementById("product-id").value = "";
    document.getElementById("product-modal-title").textContent = "Add product";
    document.getElementById("save-product-button").textContent = "Save product";
    const preview = document.getElementById("image-preview");
    preview.src = "";
    preview.classList.add("hidden");
    document.getElementById("image-preview-label").textContent = "No image selected";
    clearError(document.getElementById("product-form-error"));
  }

  function openProductForm(product = null) {
    resetProductForm();
    if (product) {
      document.getElementById("product-modal-title").textContent = "Edit product";
      document.getElementById("save-product-button").textContent = "Save changes";
      document.getElementById("product-id").value = product._id;
      document.getElementById("product-name").value = product.productName;
      document.getElementById("product-category").value = product.categoryId?._id || "";
      document.getElementById("purchase-price").value = product.purchasePrice;
      document.getElementById("selling-price").value = product.sellingPrice;
      document.getElementById("product-quantity").value = product.quantity;
      document.getElementById("expiration-date").value = product.expirationDate ? new Date(product.expirationDate).toISOString().slice(0, 10) : "";
      if (product.image) {
        const preview = document.getElementById("image-preview");
        preview.src = product.image;
        preview.classList.remove("hidden");
        document.getElementById("image-preview-label").textContent = "Current image (choose a file to replace it)";
      }
    }
    setModal(elements.productModal, true);
    document.getElementById("product-name").focus();
  }

  function openDeleteConfirmation(target) {
    pendingDelete = target;
    document.getElementById("confirm-title").textContent = target.kind === "product" ? "Delete product?" : "Delete category?";
    document.getElementById("confirm-message").textContent = target.kind === "product"
      ? `“${target.name}” will be permanently deleted.`
      : `“${target.name}” will be deleted. Categories assigned to products cannot be removed.`;
    clearError(document.getElementById("confirm-error"));
    setModal(elements.confirmModal, true);
  }

  document.getElementById("add-product-button").addEventListener("click", () => {
    if (!categories.length) {
      notify("Add a category before creating a product.");
      setModal(elements.categoriesModal, true);
      return;
    }
    openProductForm();
  });
  document.getElementById("manage-categories-button").addEventListener("click", () => setModal(elements.categoriesModal, true));
  document.querySelectorAll(".close-modal").forEach((button) => button.addEventListener("click", () => {
    setModal(elements.productModal, false);
    setModal(elements.categoriesModal, false);
    setModal(elements.confirmModal, false);
  }));
  [elements.productModal, elements.categoriesModal, elements.confirmModal].forEach((modal) => modal.addEventListener("click", (event) => {
    if (event.target === modal) setModal(modal, false);
  }));
  elements.search.addEventListener("input", renderProducts);
  elements.filter.addEventListener("change", renderProducts);

  document.getElementById("product-image").addEventListener("change", (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const preview = document.getElementById("image-preview");
    preview.src = URL.createObjectURL(file);
    preview.classList.remove("hidden");
    document.getElementById("image-preview-label").textContent = file.name;
  });

  elements.productForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorElement = document.getElementById("product-form-error");
    clearError(errorElement);
    const productId = document.getElementById("product-id").value;
    const body = new FormData(elements.productForm);
    body.delete("productName");
    body.append("productName", document.getElementById("product-name").value.trim());
    if (!body.get("expirationDate")) body.delete("expirationDate");
    const saveButton = document.getElementById("save-product-button");
    saveButton.disabled = true;
    try {
      const result = await api(productId ? `/api/products/${encodeURIComponent(productId)}` : "/api/products", {
        method: productId ? "PUT" : "POST",
        body,
      });
      setModal(elements.productModal, false);
      notify(result.warning || (productId ? "Product updated." : "Product added."));
      await loadData();
    } catch (error) {
      showError(errorElement, error.message);
    } finally {
      saveButton.disabled = false;
    }
  });

  elements.categoryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorElement = document.getElementById("category-form-error");
    clearError(errorElement);
    const id = document.getElementById("category-id").value;
    const body = {
      name: document.getElementById("category-name").value.trim(),
      description: document.getElementById("category-description").value.trim(),
    };
    try {
      await api(id ? `/api/categories/${encodeURIComponent(id)}` : "/api/categories", {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      elements.categoryForm.reset();
      document.getElementById("category-id").value = "";
      document.getElementById("cancel-category-edit").classList.add("hidden");
      await loadData();
      notify(id ? "Category updated." : "Category added.");
    } catch (error) {
      showError(errorElement, error.message);
    }
  });

  elements.categoryList.addEventListener("click", (event) => {
    const editButton = event.target.closest(".edit-category");
    if (editButton) {
      const category = categories.find((item) => item._id === editButton.dataset.id);
      if (!category) return;
      document.getElementById("category-id").value = category._id;
      document.getElementById("category-name").value = category.name;
      document.getElementById("category-description").value = category.description || "";
      document.getElementById("cancel-category-edit").classList.remove("hidden");
      clearError(document.getElementById("category-form-error"));
      document.getElementById("category-name").focus();
      return;
    }
    const deleteButton = event.target.closest(".delete-category");
    if (deleteButton) openDeleteConfirmation({ kind: "category", id: deleteButton.dataset.id, name: deleteButton.dataset.name });
  });

  document.getElementById("cancel-category-edit").addEventListener("click", () => {
    elements.categoryForm.reset();
    document.getElementById("category-id").value = "";
    document.getElementById("cancel-category-edit").classList.add("hidden");
    clearError(document.getElementById("category-form-error"));
  });

  elements.tableBody.addEventListener("click", (event) => {
    const editButton = event.target.closest(".edit-product");
    if (editButton) {
      const product = products.find((item) => item._id === editButton.dataset.id);
      if (product) openProductForm(product);
      return;
    }
    const deleteButton = event.target.closest(".delete-product");
    if (deleteButton) openDeleteConfirmation({ kind: "product", id: deleteButton.dataset.id, name: deleteButton.dataset.name });
  });

  document.getElementById("cancel-delete").addEventListener("click", () => setModal(elements.confirmModal, false));
  document.getElementById("confirm-delete").addEventListener("click", async () => {
    if (!pendingDelete) return;
    const button = document.getElementById("confirm-delete");
    button.disabled = true;
    try {
      const endpoint = pendingDelete.kind === "product" ? "/api/products" : "/api/categories";
      await api(`${endpoint}/${encodeURIComponent(pendingDelete.id)}`, { method: "DELETE" });
      const deletedKind = pendingDelete.kind;
      pendingDelete = null;
      setModal(elements.confirmModal, false);
      await loadData();
      notify(deletedKind === "product" ? "Product deleted." : "Category deleted.");
    } catch (error) {
      showError(document.getElementById("confirm-error"), error.message);
    } finally {
      button.disabled = false;
    }
  });

  api("/api/auth/me").then(({ user }) => {
    if (!user || user.role !== "admin") {
      localStorage.removeItem("miniMartToken");
      localStorage.removeItem("miniMartRole");
      window.location.replace("/login.html");
      return;
    }
    document.getElementById("user-name").textContent = user.fullName;
    document.getElementById("user-avatar").textContent = (user.fullName || "A").slice(0, 1).toUpperCase();
    loadData().then(() => {
      const action = new URLSearchParams(window.location.search).get("action");
      if (action === "categories") setModal(elements.categoriesModal, true);
      if (action === "add" && categories.length) openProductForm();
    });
  }).catch((error) => showError(elements.pageError, error.message));
})();