const express = require("express");
const router = express.Router();
const db = require("../db");

const ENTRY_TYPES = ["SALE", "UDHAAR", "PAYMENT", "EXPENSE"];

// ---------- India time ----------
// The database stores time in UTC. India is UTC + 5:30, so we shift by 5h30m
// before asking "is this entry from today?".
const IST = `'+5 hours', '+30 minutes'`;
const TODAY_WHERE = `date(created_at, ${IST}) = date('now', ${IST})`;
const WEEK_WHERE = `date(created_at, ${IST}) >= date('now', ${IST}, '-6 days')`;

// ---------- Small helpers ----------
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Run several database steps together: either all succeed, or none are saved.
function inTransaction(fn) {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

// Add up sales, cash, UPI, udhaar, payments and expenses for a list of entries
function totalsFor(entries) {
  const t = { totalSales: 0, cash: 0, upi: 0, newUdhaar: 0, payments: 0, expenses: 0 };
  for (const e of entries) {
    if (e.entry_type === "SALE") {
      t.totalSales += e.amount;
      if (e.payment_mode === "UPI") t.upi += e.amount; else t.cash += e.amount;
    } else if (e.entry_type === "UDHAAR") {
      t.totalSales += e.amount;
      t.newUdhaar += e.amount;
    } else if (e.entry_type === "PAYMENT") {
      t.payments += e.amount;
      if (e.payment_mode === "UPI") t.upi += e.amount; else t.cash += e.amount;
    } else if (e.entry_type === "EXPENSE") {
      t.expenses += e.amount;
    }
  }
  for (const k of Object.keys(t)) t[k] = round2(t[k]);
  return t;
}

// ---------- Customer balance ----------
// Balance is always calculated from the entries (udhaar minus payments).
// So deleting an entry can never leave a wrong balance behind.
function recalcBalance(name) {
  const row = db.prepare(`
    SELECT COALESCE(SUM(CASE entry_type WHEN 'UDHAAR' THEN amount WHEN 'PAYMENT' THEN -amount ELSE 0 END), 0) AS bal
    FROM entries WHERE LOWER(customer_name) = LOWER(?)
  `).get(name);
  return Math.max(0, round2(row.bal));
}

// Date of the oldest udhaar that is still unpaid.
// Payments clear the oldest udhaar first (like a real khata book).
function oldestPendingAt(name) {
  const rows = db.prepare(`
    SELECT entry_type, amount, created_at FROM entries
    WHERE LOWER(customer_name) = LOWER(?) AND entry_type IN ('UDHAAR', 'PAYMENT')
    ORDER BY id ASC
  `).all(name);
  let paid = rows.filter((r) => r.entry_type === "PAYMENT").reduce((s, r) => s + r.amount, 0);
  for (const r of rows) {
    if (r.entry_type !== "UDHAAR") continue;
    if (paid >= r.amount) { paid -= r.amount; continue; }
    return r.created_at;
  }
  return null;
}

// ---------- Matching customer names ----------
// Voice spells names differently each time ("Sharma" / "Sharma Uncle" / "Sharama").
// We try to reuse the customer that already exists, but only when the match is safe.
const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
const wordsOf = (s) => String(s || "").toLowerCase().split(/\s+/).filter(Boolean);

function withinOneEdit(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function resolveCustomerName(typed) {
  const all = db.prepare(`SELECT name FROM customers`).all().map((r) => r.name);
  const t = norm(typed);
  if (!t) return typed;

  // 1) same name (ignoring capitals, spaces and dots)
  const exact = all.find((n) => norm(n) === t);
  if (exact) return exact;

  // 2) "Sharma" -> "Sharma Uncle" (only if exactly one customer starts with it)
  const typedWords = wordsOf(typed);
  const longer = all.filter((n) => {
    const w = wordsOf(n);
    return w.length > typedWords.length && typedWords.every((x, i) => w[i] === x);
  });
  if (longer.length === 1) return longer[0];

  // 3) one letter different ("Sharama" -> "Sharma"), only for names of 5+ letters
  if (t.length >= 5) {
    const close = all.filter((n) => withinOneEdit(norm(n), t));
    if (close.length === 1) return close[0];
  }
  return typed;
}

// ---------- Today's dashboard and summary ----------
router.get("/summary", (req, res) => {
  const todayEntries = db.prepare(`SELECT * FROM entries WHERE ${TODAY_WHERE}`).all();
  const entries = db.prepare(`SELECT * FROM entries ORDER BY id DESC LIMIT 1000`).all();
  const customers = db.prepare(`SELECT * FROM customers ORDER BY pending_balance DESC, name ASC`).all()
    .map((c) => ({ ...c, oldest_pending_at: c.pending_balance > 0 ? oldestPendingAt(c.name) : null }));

  const pendingTotal = round2(customers.reduce((sum, c) => sum + (c.pending_balance || 0), 0));

  res.json({ ...totalsFor(todayEntries), pendingTotal, customers, entries });
});

// ---------- Create entry (Sale, Udhaar, Expense, Payment) ----------
router.post("/entries", (req, res) => {
  try {
    const body = req.body || {};
    const entry_type = String(body.entry_type || "SALE").toUpperCase();
    if (!ENTRY_TYPES.includes(entry_type)) {
      return res.status(400).json({ error: "entry_type must be SALE, UDHAAR, PAYMENT or EXPENSE." });
    }

    const numAmount = round2(parseFloat(body.amount));
    if (!(numAmount > 0)) return res.status(400).json({ error: "Valid amount is required." });

    const item = String(body.item || "General Item").trim().slice(0, 80) || "General Item";
    const quantity = String(body.quantity || "1 unit").trim().slice(0, 40) || "1 unit";
    const payment_mode = String(body.payment_mode || "Cash").trim().slice(0, 20) || "Cash";
    const typedName = String(body.customer_name || "").trim().slice(0, 60)
      || (entry_type === "EXPENSE" ? "Shop Expense" : "Walk-in Customer");
    const status = entry_type === "UDHAAR" ? "Pending" : "Paid";

    const saved = inTransaction(() => {
      const skipMatch = entry_type === "EXPENSE" || typedName === "Walk-in Customer";
      const name = skipMatch ? typedName : resolveCustomerName(typedName);

      const info = db.prepare(`
        INSERT INTO entries (entry_type, customer_name, item, quantity, amount, payment_mode, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(entry_type, name, item, quantity, numAmount, payment_mode, status);

      let pending = 0;
      if (entry_type === "UDHAAR" || entry_type === "PAYMENT") {
        const existing = db.prepare(`SELECT id FROM customers WHERE LOWER(name) = LOWER(?)`).get(name);
        if (!existing) db.prepare(`INSERT INTO customers (name, pending_balance) VALUES (?, 0)`).run(name);
        pending = recalcBalance(name);
        db.prepare(`UPDATE customers SET pending_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE LOWER(name) = LOWER(?)`)
          .run(pending, name);
      }
      return { id: Number(info.lastInsertRowid), name, pending };
    });

    res.status(201).json({
      id: saved.id,
      entry_type,
      customer_name: saved.name,
      item,
      quantity,
      amount: numAmount,
      payment_mode,
      status,
      pending_balance: saved.pending
    });
  } catch (err) {
    console.error("POST /entries failed:", err);
    res.status(500).json({ error: "Could not save the entry." });
  }
});

// ---------- Delete an entry (this is what Undo uses) ----------
router.delete("/entries/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    const entry = db.prepare(`SELECT * FROM entries WHERE id = ?`).get(id);
    if (!entry) return res.status(404).json({ error: "Entry not found" });

    inTransaction(() => {
      db.prepare(`DELETE FROM entries WHERE id = ?`).run(id);
      if (entry.entry_type === "UDHAAR" || entry.entry_type === "PAYMENT") {
        db.prepare(`UPDATE customers SET pending_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE LOWER(name) = LOWER(?)`)
          .run(recalcBalance(entry.customer_name), entry.customer_name);
      }
    });
    res.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /entries failed:", err);
    res.status(500).json({ error: "Could not delete the entry." });
  }
});

// ---------- One customer and their history ----------
router.get("/customers/:name", (req, res) => {
  const name = req.params.name;
  const customer = db.prepare(`SELECT * FROM customers WHERE LOWER(name) = LOWER(?)`).get(name);
  const history = db.prepare(`SELECT * FROM entries WHERE LOWER(customer_name) = LOWER(?) ORDER BY id DESC`).all(name);
  res.json({
    customer: customer
      ? { ...customer, oldest_pending_at: customer.pending_balance > 0 ? oldestPendingAt(customer.name) : null }
      : { name, pending_balance: 0, phone: "" },
    history
  });
});

// ---------- Save a customer's phone number ----------
router.put("/customers/:name/phone", (req, res) => {
  const phone = String((req.body && req.body.phone) || "").trim().slice(0, 20);
  db.prepare(`UPDATE customers SET phone = ? WHERE LOWER(name) = LOWER(?)`).run(phone, req.params.name);
  res.json({ updated: true });
});

// ---------- Answer spoken questions ----------
router.post("/ask", (req, res) => {
  const q = String((req.body && req.body.question) || "").toLowerCase();
  const today = totalsFor(db.prepare(`SELECT * FROM entries WHERE ${TODAY_WHERE}`).all());
  const allCustomers = db.prepare(`SELECT * FROM customers ORDER BY pending_balance DESC`).all();
  const pendingList = allCustomers.filter((c) => c.pending_balance > 0);

  let answer = "";
  const named = allCustomers.find((c) => norm(c.name).length >= 3 && q.includes(c.name.toLowerCase()));

  if (named) {
    answer = named.pending_balance > 0
      ? `${named.name} ka ₹${named.pending_balance} pending hai.`
      : `${named.name} ka koi pending balance nahi hai.`;
  } else if (q.includes("kharcha") || q.includes("expense")) {
    answer = `Aaj ka total kharcha ₹${today.expenses} hai.`;
  } else if (q.includes("upi")) {
    answer = `Aaj UPI se ₹${today.upi} aaya hai.`;
  } else if (q.includes("cash")) {
    answer = `Aaj cash ₹${today.cash} aaya hai.`;
  } else if (q.includes("kiske") || q.includes("kiska") || q.includes("pending") || q.includes("baaki")) {
    answer = pendingList.length
      ? `Pending udhaar: ${pendingList.map((c) => `${c.name} ₹${c.pending_balance}`).join(", ")}.`
      : "Abhi kisi ka udhaar pending nahi hai.";
  } else if (q.includes("sabse zyada") || q.includes("top") || q.includes("becha")) {
    const week = db.prepare(`SELECT item FROM entries WHERE entry_type IN ('SALE', 'UDHAAR') AND ${WEEK_WHERE}`).all();
    const counts = {};
    for (const e of week) counts[e.item] = (counts[e.item] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    answer = top ? `Is hafte sabse zyada "${top[0]}" becha gaya hai (${top[1]} baar).` : "Is hafte koi sale record nahi hui hai.";
  } else {
    answer = `Aaj ki total bikri ₹${today.totalSales} hai. Cash ₹${today.cash}, UPI ₹${today.upi}, aur udhaar ₹${today.newUdhaar}.`;
  }

  res.json({ answer });
});

// ---------- Reset all local data ----------
router.post("/reset", (req, res) => {
  inTransaction(() => {
    db.prepare(`DELETE FROM entries`).run();
    db.prepare(`DELETE FROM customers`).run();
  });
  res.json({ reset: true });
});

module.exports = router;