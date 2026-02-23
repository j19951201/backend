/**
 * Caffe Store — Frontend
 * - Fetches menu from /api/menu
 * - Cart management
 * - Order submission to /api/orders
 */

'use strict';

// ── State ───────────────────────────────────────────────────────────────
const cart = new Map(); // id -> { ...product, qty }

// ── DOM helpers ─────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const menuGrid       = $('menuGrid');
const cartBtn        = $('cartBtn');
const cartCount      = $('cartCount');
const cartDrawer     = $('cartDrawer');
const cartOverlay    = $('cartOverlay');
const closeCartBtn   = $('closeCart');
const cartItemsEl    = $('cartItems');
const cartTotalEl    = $('cartTotal');
const orderForm      = $('orderForm');
const submitOrderBtn = $('submitOrderBtn');
const formCartSummary= $('formCartSummary');
const formError      = $('formError');
const orderConfirm   = $('orderConfirm');
const hamburger      = $('hamburger');

// ── Cart helpers ────────────────────────────────────────────────────────
function cartTotal() {
  let t = 0;
  cart.forEach(item => { t += item.price * item.qty; });
  return t;
}

function cartItemCount() {
  let n = 0;
  cart.forEach(item => { n += item.qty; });
  return n;
}

function updateCartUI() {
  const count = cartItemCount();
  cartCount.textContent = count;
  cartBtn.setAttribute('aria-label', `Open cart – ${count} item${count === 1 ? '' : 's'}`);

  // Drawer items
  if (count === 0) {
    cartItemsEl.innerHTML = '<p class="empty-msg">Your cart is empty.</p>';
  } else {
    cartItemsEl.innerHTML = '';
    cart.forEach(item => {
      const div = document.createElement('div');
      div.className = 'cart-item';
      div.innerHTML = `
        <span class="ci-emoji">${item.emoji}</span>
        <div class="ci-info">
          <div class="ci-name">${escHtml(item.name)}</div>
          <div class="ci-price">$${item.price.toFixed(2)} each</div>
        </div>
        <div class="ci-controls">
          <button class="qty-btn" data-id="${item.id}" data-action="dec" aria-label="Decrease quantity">−</button>
          <span class="qty-val">${item.qty}</span>
          <button class="qty-btn" data-id="${item.id}" data-action="inc" aria-label="Increase quantity">+</button>
        </div>`;
      cartItemsEl.appendChild(div);
    });
  }

  cartTotalEl.textContent = `$${cartTotal().toFixed(2)}`;

  // Form cart summary
  updateFormSummary();

  // Enable/disable submit button
  const hasItems = count > 0;
  submitOrderBtn.disabled = !hasItems;
}

function updateFormSummary() {
  if (cart.size === 0) {
    formCartSummary.innerHTML = '<span class="empty-cart-msg">No items in cart yet — add some from the menu above!</span>';
    return;
  }
  let html = '';
  cart.forEach(item => {
    html += `<div class="form-cart-item">
      <span>${item.emoji} ${escHtml(item.name)} × ${item.qty}</span>
      <span>$${(item.price * item.qty).toFixed(2)}</span>
    </div>`;
  });
  html += `<div class="form-cart-total"><span>Total</span><strong>$${cartTotal().toFixed(2)}</strong></div>`;
  formCartSummary.innerHTML = html;
}

function addToCart(product) {
  if (cart.has(product.id)) {
    cart.get(product.id).qty += 1;
  } else {
    cart.set(product.id, { ...product, qty: 1 });
  }
  updateCartUI();
}

function changeQty(id, delta) {
  if (!cart.has(id)) return;
  const item = cart.get(id);
  item.qty += delta;
  if (item.qty <= 0) cart.delete(id);
  updateCartUI();
}

// ── Cart drawer ─────────────────────────────────────────────────────────
function openCart() {
  cartDrawer.classList.add('open');
  cartOverlay.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  cartDrawer.classList.remove('open');
  cartOverlay.classList.remove('open');
  document.body.style.overflow = '';
}

cartBtn.addEventListener('click', openCart);
closeCartBtn.addEventListener('click', closeCart);
cartOverlay.addEventListener('click', closeCart);

// qty buttons inside drawer (event delegation)
cartItemsEl.addEventListener('click', e => {
  const btn = e.target.closest('.qty-btn');
  if (!btn) return;
  const id     = parseInt(btn.dataset.id, 10);
  const action = btn.dataset.action;
  changeQty(id, action === 'inc' ? 1 : -1);
});

// ── Hamburger nav ────────────────────────────────────────────────────────
hamburger.addEventListener('click', () => {
  const links = document.querySelector('.nav-links');
  links.classList.toggle('open');
});

// ── Fetch & render menu ──────────────────────────────────────────────────
let allProducts = [];

async function loadMenu() {
  try {
    const res = await fetch('/api/menu');
    allProducts = await res.json();
    renderMenu('all');
  } catch {
    menuGrid.innerHTML = '<p style="text-align:center;color:crimson">Could not load menu. Please refresh.</p>';
  }
}

function renderMenu(cat) {
  const filtered = cat === 'all' ? allProducts : allProducts.filter(p => p.category === cat);
  if (filtered.length === 0) {
    menuGrid.innerHTML = '<p style="text-align:center;color:var(--text-light);padding:2rem">No items in this category.</p>';
    return;
  }
  menuGrid.innerHTML = filtered.map(p => `
    <div class="menu-card">
      <div class="card-emoji">${p.emoji}</div>
      <div class="card-body">
        <div class="card-name">${escHtml(p.name)}</div>
        <div class="card-desc">${escHtml(p.description)}</div>
        <div class="card-footer">
          <span class="card-price">$${p.price.toFixed(2)}</span>
          <button class="add-btn" data-id="${p.id}" aria-label="Add ${escHtml(p.name)} to cart">Add +</button>
        </div>
      </div>
    </div>`).join('');
}

// Category filter tabs
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    renderMenu(tab.dataset.cat);
  });
});

// "Add +" button (event delegation on menu grid)
menuGrid.addEventListener('click', e => {
  const btn = e.target.closest('.add-btn');
  if (!btn) return;
  const id = parseInt(btn.dataset.id, 10);
  const product = allProducts.find(p => p.id === id);
  if (product) {
    addToCart(product);
    // Quick feedback
    btn.textContent = 'Added ✓';
    btn.style.background = '#4caf50';
    setTimeout(() => {
      btn.textContent = 'Add +';
      btn.style.background = '';
    }, 900);
  }
});

// ── Order form ───────────────────────────────────────────────────────────
orderForm.addEventListener('submit', async e => {
  e.preventDefault();
  formError.classList.add('hidden');

  const name  = $('custName').value.trim();
  const email = $('custEmail').value.trim();

  if (!name) {
    showFormError('Please enter your name.');
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showFormError('Please enter a valid email address.');
    return;
  }
  if (cart.size === 0) {
    showFormError('Your cart is empty. Add items from the menu first.');
    return;
  }

  const items = [];
  cart.forEach(item => items.push({ id: item.id, qty: item.qty }));

  submitOrderBtn.disabled = true;
  submitOrderBtn.textContent = 'Placing order…';

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: name, email, items }),
    });
    const data = await res.json();
    if (!res.ok) {
      showFormError(data.error || 'Something went wrong. Please try again.');
      return;
    }
    // Success
    cart.clear();
    updateCartUI();
    orderForm.reset();
    orderConfirm.classList.remove('hidden');
    orderConfirm.innerHTML = `
      <strong>🎉 Order placed!</strong> Thank you, ${escHtml(data.customerName)}!<br/>
      <small>Order ID: <code>${data.id}</code> · Total: <strong>$${data.total.toFixed(2)}</strong></small>`;
    orderConfirm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch {
    showFormError('Network error. Please check your connection and try again.');
  } finally {
    submitOrderBtn.disabled = cart.size === 0;
    submitOrderBtn.textContent = 'Submit Order';
  }
});

function showFormError(msg) {
  formError.textContent = msg;
  formError.classList.remove('hidden');
  submitOrderBtn.disabled = false;
  submitOrderBtn.textContent = 'Submit Order';
}

// ── Utility ──────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── Init ──────────────────────────────────────────────────────────────────
loadMenu();
