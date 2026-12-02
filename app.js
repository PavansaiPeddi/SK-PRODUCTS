
"use strict";
/* Srikala Organics — shared storefront code (catalogue, cart, header behaviour) */

const IMAGE_BY_KEYWORD = [
  ["honey", "images/honey.jpg"],
  ["turmeric", "images/turmeric.jpg"],
  ["peanut", "images/peanut.jpg"],
  ["brown rice", "images/Brownrice.jpg"],
];

const PLACEHOLDER_IMAGE = "images/honey.jpg";

/* Sample catalogue, shown only when the live store cannot be reached. */
const fallbackProducts = [
  { id: "demo-honey", demo: true, name: "Pure Honey", price: 299, weight: "500g", stock: 50, description: "Naturally sourced honey with no added sugar.", image_url: "images/honey.jpg" },
  { id: "demo-turmeric", demo: true, name: "Turmeric", price: 149, weight: "250g", stock: 75, description: "Quality turmeric powder for everyday cooking.", image_url: "images/turmeric.jpg" },
  { id: "demo-peanut", demo: true, name: "Peanut Butter", price: 249, weight: "500g", stock: 40, description: "Roasted peanut butter made for everyday use.", image_url: "images/peanut.jpg" },
  { id: "demo-brown rice", demo: true, name: "Brown Rice", price: 199, weight: "1 kg", stock: 40, description: "Minimally processed brown rice.", image_url: "images/Brownrice.jpg" }
];

/* ---------- helpers ---------- */
function safe(s) {
  return String(s ?? "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[m]));
}

function money(n) {
  return "₹" + Number(n || 0).toLocaleString("en-IN");
}

function isDemoId(id) {
  return String(id).startsWith("demo-");
}

function imageByName(name) {
  const n = String(name || "").toLowerCase();
  const hit = IMAGE_BY_KEYWORD.find(([k]) => n.includes(k));
  return hit ? hit[1] : PLACEHOLDER_IMAGE;
}

function productImage(p) {
  return p.image_url || imageByName(p.name);
}

/* ---------- image fallback ---------- */
document.addEventListener("error", e => {
  const img = e.target;
  if (!img || img.tagName !== "IMG") return;

  const step = Number(img.dataset.fb || 0);

  if (step === 0) {
    img.dataset.fb = "1";
    img.src = imageByName(img.alt);
  } else if (step === 1) {
    img.dataset.fb = "2";
    img.src = PLACEHOLDER_IMAGE;
  }
}, true);

/* ---------- toast ---------- */
function toast(message, type) {
  let box = document.getElementById("toast-box");

  if (!box) {
    box = document.createElement("div");
    box.id = "toast-box";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    document.body.appendChild(box);
  }

  const t = document.createElement("div");
  t.className = "toast" + (type === "error" ? " toast-error" : "");
  t.textContent = message;
  box.appendChild(t);

  setTimeout(() => {
    t.classList.add("hide");
    setTimeout(() => t.remove(), 300);
  }, 2600);
}

/* ---------- cart (localStorage) ---------- */
function cart() {
  try {
    const raw = JSON.parse(localStorage.getItem("cart") || "[]");

    if (!Array.isArray(raw)) return [];

    return raw
      .filter(p => p && p.id != null &&
        Number.isFinite(Number(p.price)) &&
        Number(p.quantity) > 0)
      .map(p => ({
        ...p,
        price: Number(p.price),
        quantity: Math.floor(Number(p.quantity)),
        stock: Number(p.stock) || 999
      }));
  } catch (e) {
    return [];
  }
}

function saveCart(c) {
  try {
    localStorage.setItem("cart", JSON.stringify(c));
  } catch (e) {
    toast("Could not save your cart (browser storage is blocked).", "error");
  }

  updateCartCount();
}

function updateCartCount() {
  const n = cart().reduce((s, p) => s + p.quantity, 0);
  document.querySelectorAll(".cart-count").forEach(e => {
    e.textContent = n;
  });
}

function addToCart(p, qty) {
  qty = qty || 1;

  const stock = Number(p.stock);

  if (!(stock > 0)) {
    toast(`${p.name} is out of stock.`, "error");
    return;
  }

  const c = cart();
  const existing = c.find(x => String(x.id) === String(p.id));
  const have = existing ? existing.quantity : 0;

  if (have + qty > stock) {
    toast("Maximum available stock reached.", "error");
    return;
  }

  if (existing) {
    existing.quantity += qty;
    existing.stock = stock;
  } else {
    c.push({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      weight: p.weight || "",
      image_url: productImage(p),
      quantity: qty,
      stock
    });
  }

  saveCart(c);
  toast(`${p.name} added to cart.`);
}

/* ---------- catalogue ---------- */
async function getProducts() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);

  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/products?active=eq.true&select=*&order=name.asc`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`
        },
        signal: ctl.signal
      }
    );

    if (!r.ok) throw new Error(await r.text());

    const data = await r.json();

    if (Array.isArray(data) && data.length) {
      window.srikalaOffline = false;
      return data;
    }
  } catch (e) {
    console.warn("Live products unavailable; showing sample catalogue.", e);
  } finally {
    clearTimeout(timer);
  }

  window.srikalaOffline = true;
  return fallbackProducts;
}

function productCard(p) {
  const out = !(Number(p.stock) > 0);

  return `
    <article class="product-card">
      <a class="product-img"
         href="product.html?id=${encodeURIComponent(p.id)}"
         aria-label="View ${safe(p.name)}">
        <img src="${safe(productImage(p))}"
             alt="${safe(p.name)}"
             loading="lazy"
             width="300"
             height="225">
      </a>

      <div class="product-body">
        <h3>${safe(p.name)}</h3>
        <div class="weight">${safe(p.weight || "")}</div>
        <p class="desc">${safe(p.description || "Quality everyday essential.")}</p>

        <div class="price-row">
          <span class="price">${money(p.price)}</span>
          <span class="stock${out ? " out" : ""}">
            ${out ? "Out of stock" : Number(p.stock) + " in stock"}
          </span>
        </div>

        <div class="card-actions">
          <a class="small-btn"
             href="product.html?id=${encodeURIComponent(p.id)}">View</a>

          <button class="add-btn"
                  type="button"
                  data-id="${safe(p.id)}"
                  ${out ? "disabled" : ""}>
            ${out ? "Sold out" : "Add to cart"}
          </button>
        </div>
      </div>
    </article>`;
}

async function loadProducts() {
  const box = document.getElementById("products");
  if (!box) return;

  const products = await getProducts();
  box.innerHTML = products.map(productCard).join("");

  box.addEventListener("click", e => {
    const b = e.target.closest(".add-btn");
    if (!b) return;

    const p = products.find(x => String(x.id) === String(b.dataset.id));

    if (p) {
      const before = cart().reduce((sum, item) => sum + item.quantity, 0);

      addToCart(p);

      const after = cart().reduce((sum, item) => sum + item.quantity, 0);

      if (after > before) {
        flyToCart(p, b);
      }
    }
  });

  const note = document.getElementById("offline-note");
  if (note) note.hidden = !window.srikalaOffline;
}

/* ---------- header ---------- */
function setupHeader() {
  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem("srikala_user") || "null");
    } catch (e) {
      return null;
    }
  })();

  document.querySelectorAll("[data-account-link]").forEach(a => {
    a.textContent = user ? "My Account" : "Login";
    a.setAttribute("href", user ? "account.html" : "auth.html");
  });

  const btn = document.getElementById("menu-btn");
  const nav = document.getElementById("mobile-nav");

  if (btn && nav) {
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "✕" : "☰";
    });

    nav.addEventListener("click", e => {
      if (e.target.closest("a")) {
        nav.classList.remove("open");
        btn.setAttribute("aria-expanded", "false");
        btn.textContent = "☰";
      }
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setupHeader();
  updateCartCount();
  loadProducts();
});

/* ---------- Srikala Cart Popup ---------- */
function setupCartPopup() {
  const cartLink = document.querySelector(".cart-pill");
  if (!cartLink) return;

  const overlay = document.createElement("div");
  overlay.id = "cart-popup";
  overlay.className = "cart-overlay";
  overlay.setAttribute("aria-hidden", "true");

  overlay.innerHTML = `
    <section class="cart-modal" role="dialog"
      aria-modal="true" aria-labelledby="cart-title">

      <div class="cart-modal-head">
        <h2 id="cart-title">Your Shopping Cart</h2>
        <button type="button" class="cart-close"
          aria-label="Close cart">×</button>
      </div>

      <div class="cart-popup-items"></div>

      <div class="cart-popup-footer">
        <div class="cart-total">
          <span>Total</span>
          <strong class="cart-popup-total">₹0</strong>
        </div>

        <a href="cart.html" class="btn primary cart-checkout">
          View Cart & Checkout →
        </a>
      </div>
    </section>
  `;

  document.body.appendChild(overlay);

  const itemsBox = overlay.querySelector(".cart-popup-items");
  const totalBox = overlay.querySelector(".cart-popup-total");

  function renderPopup() {
    const items = cart();
    itemsBox.replaceChildren();

    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "cart-empty";
      empty.textContent = "Your cart is empty. Start shopping!";
      itemsBox.appendChild(empty);
    }

    let total = 0;

    items.forEach(item => {
      total += item.price * item.quantity;

      const row = document.createElement("div");
      row.className = "cart-popup-item";

      const img = document.createElement("img");
      img.src = productImage(item);
      img.alt = item.name;

      const details = document.createElement("div");
      details.className = "cart-popup-details";

      const name = document.createElement("strong");
      name.textContent = item.name;

      const price = document.createElement("p");
      price.textContent = money(item.price);

      const controls = document.createElement("div");
      controls.className = "cart-quantity";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.dataset.action = "minus";
      minus.dataset.id = item.id;

      const quantity = document.createElement("span");
      quantity.textContent = item.quantity;

      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.dataset.action = "plus";
      plus.dataset.id = item.id;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.className = "cart-remove";
      remove.dataset.action = "remove";
      remove.dataset.id = item.id;

      controls.append(minus, quantity, plus, remove);
      details.append(name, price, controls);
      row.append(img, details);
      itemsBox.appendChild(row);
    });

    totalBox.textContent = money(total);
  }

  function openPopup() {
    renderPopup();
    overlay.classList.add("active");
    overlay.setAttribute("aria-hidden", "false");
    document.body.classList.add("cart-popup-open");
    overlay.querySelector(".cart-close").focus();
  }

  function closePopup() {
    overlay.classList.remove("active");
    overlay.setAttribute("aria-hidden", "true");
    document.body.classList.remove("cart-popup-open");
    cartLink.focus();
  }

  cartLink.addEventListener("click", event => {
    event.preventDefault();
    openPopup();
  });

  overlay.querySelector(".cart-close").addEventListener(
    "click", closePopup
  );

  overlay.addEventListener("click", event => {
    if (event.target === overlay) closePopup();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && overlay.classList.contains("active")) {
      closePopup();
    }
  });

  itemsBox.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;
    const items = cart();
    const item = items.find(p => String(p.id) === String(id));

    if (!item) return;

    if (action === "plus") {
      if (item.quantity >= item.stock) {
        toast("Maximum available stock reached.", "error");
        return;
      }
      item.quantity++;
    }

    if (action === "minus") {
      item.quantity--;

      if (item.quantity <= 0) {
        const index = items.indexOf(item);
        items.splice(index, 1);
      }
    }

    if (action === "remove") {
      const index = items.indexOf(item);
      items.splice(index, 1);
    }

    saveCart(items);
    renderPopup();
  });
}

/* ---------- Product flying animation ---------- */
function flyToCart(product, button) {
  const cartIcon = document.querySelector(".cart-pill");

  const image = button.closest(".product-card")
    ?.querySelector(".product-img img");

  if (!cartIcon || !image) return;

  const start = image.getBoundingClientRect();
  const end = cartIcon.getBoundingClientRect();

  if (!start.width || !start.height) return;

  const flyer = document.createElement("img");

  flyer.src = image.currentSrc || image.src;
  flyer.alt = "";
  flyer.className = "flying-product";

  Object.assign(flyer.style, {
    position: "fixed",
    left: `${start.left}px`,
    top: `${start.top}px`,
    width: `${start.width}px`,
    height: `${start.height}px`,
    zIndex: "10000",
    objectFit: "contain",
    pointerEvents: "none",
    margin: "0"
  });

  document.body.appendChild(flyer);

  const x = end.left + end.width / 2 -
    (start.left + start.width / 2);

  const y = end.top + end.height / 2 -
    (start.top + start.height / 2);

  const animation = flyer.animate(
    [
      {
        transform: "translate(0, 0) scale(1)",
        opacity: 1
      },
      {
        transform: `translate(${x * 0.5}px, ${y * 0.5 - 100}px) scale(0.55)`,
        opacity: 1,
        offset: 0.55
      },
      {
        transform: `translate(${x}px, ${y}px) scale(0.08)`,
        opacity: 0
      }
    ],
    {
      duration: 1000,
      easing: "cubic-bezier(.2,.8,.2,1)",
      fill: "forwards"
    }
  );

  animation.onfinish = () => {
    flyer.remove();

    cartIcon.classList.remove("cart-bounce");
    void cartIcon.offsetWidth;
    cartIcon.classList.add("cart-bounce");

    setTimeout(() => {
      cartIcon.classList.remove("cart-bounce");
    }, 500);
  };

  animation.oncancel = () => flyer.remove();
}

/* ---------- Initialize cart popup ---------- */
document.addEventListener("DOMContentLoaded", setupCartPopup);
