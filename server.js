/**
 * Caffe Store — Express backend
 * - Serves static files from /public
 * - REST API: GET /api/menu, POST /api/orders
 * - In-memory order store (swap for DB in production)
 */
const express = require('express');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 8080;

// ── Rate limiters ─────────────────────────────────────────────────────────────
const generalLimiter = rateLimit({ windowMs: 60_000, max: 100, standardHeaders: true, legacyHeaders: false });
const orderLimiter   = rateLimit({ windowMs: 60_000, max: 10,  standardHeaders: true, legacyHeaders: false });

app.use(generalLimiter);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Menu data ─────────────────────────────────────────────────────────────────
const menu = [
  { id: 1,  category: 'coffee', name: 'Espresso',        description: 'Rich and bold single shot.',              price: 2.50, emoji: '☕' },
  { id: 2,  category: 'coffee', name: 'Cappuccino',      description: 'Espresso with steamed milk foam.',        price: 3.80, emoji: '☕' },
  { id: 3,  category: 'coffee', name: 'Caffe Latte',     description: 'Espresso with velvety steamed milk.',     price: 4.20, emoji: '🥛' },
  { id: 4,  category: 'coffee', name: 'Americano',       description: 'Espresso diluted with hot water.',        price: 3.00, emoji: '☕' },
  { id: 5,  category: 'coffee', name: 'Flat White',      description: 'Double espresso with micro-foam milk.',   price: 4.00, emoji: '☕' },
  { id: 6,  category: 'coffee', name: 'Mocha',           description: 'Espresso, chocolate & steamed milk.',     price: 4.50, emoji: '🍫' },
  { id: 7,  category: 'cold',   name: 'Iced Latte',      description: 'Espresso over ice with cold milk.',       price: 4.80, emoji: '🧊' },
  { id: 8,  category: 'cold',   name: 'Cold Brew',       description: '12-hour slow-steeped cold coffee.',       price: 4.50, emoji: '🧊' },
  { id: 9,  category: 'cold',   name: 'Frappuccino',     description: 'Blended iced coffee with cream.',         price: 5.50, emoji: '🥤' },
  { id: 10, category: 'food',   name: 'Croissant',       description: 'Buttery, flaky French pastry.',           price: 2.80, emoji: '🥐' },
  { id: 11, category: 'food',   name: 'Blueberry Muffin',description: 'Moist muffin bursting with berries.',     price: 3.20, emoji: '🫐' },
  { id: 12, category: 'food',   name: 'Cheesecake Slice',description: 'Creamy New York-style cheesecake.',       price: 4.90, emoji: '🍰' },
];

// ── In-memory orders ───────────────────────────────────────────────────────────
const orders = [];

// ── API routes ────────────────────────────────────────────────────────────────
app.get('/health', (_, res) => res.json({ ok: true }));

app.get('/api/menu', (_, res) => res.json(menu));

app.post('/api/orders', orderLimiter, (req, res) => {
  const { customerName, email, items } = req.body;

  if (!customerName || !email || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'customerName, email and items are required.' });
  }

  for (const item of items) {
    const product = menu.find(m => m.id === item.id);
    if (!product) {
      return res.status(400).json({ error: `Unknown product id: ${item.id}` });
    }
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      return res.status(400).json({ error: 'Each item must have a positive integer qty.' });
    }
  }

  const enriched = items.map(item => {
    const product = menu.find(m => m.id === item.id);
    return { ...product, qty: item.qty, subtotal: +(product.price * item.qty).toFixed(2) };
  });

  const total = enriched.reduce((sum, i) => sum + i.subtotal, 0);

  const order = {
    id: uuidv4(),
    customerName,
    email,
    items: enriched,
    total: +total.toFixed(2),
    status: 'received',
    createdAt: new Date().toISOString(),
  };

  orders.push(order);
  res.status(201).json(order);
});

app.get('/api/orders', (_, res) => res.json(orders));

// ── SPA fallback ──────────────────────────────────────────────────────────────
app.get('*', (_, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log(`Caffe Store running on http://localhost:${PORT}`));
