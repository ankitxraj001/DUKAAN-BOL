const express = require("express");
const router = express.Router();
const db = require("../db");

// Today's dashboard & summary metrics
router.get("/summary", (req, res) => {
  const entries = db.prepare(`SELECT * FROM entries ORDER BY id DESC`).all();
  const customers = db.prepare(`SELECT * FROM customers ORDER BY pending_balance DESC, name ASC`).all();

  let totalSales = 0, cash = 0, upi = 0, newUdhaar = 0, payments = 0, expenses = 0;

  for (const e of entries) {
    if (e.entry_type === "SALE") {
      totalSales += e.amount;
      if (e.payment_mode === "UPI") upi += e.amount;
      else cash += e.amount;
    } else if (e.entry_type === "UDHAAR") {
      totalSales += e.amount;
      newUdhaar += e.amount;
    } else if (e.entry_type === "PAYMENT") {
      payments += e.amount;
      if (e.payment_mode === "UPI") upi += e.amount;
      else cash += e.amount;
    } else if (e.entry_type === "EXPENSE") {
      expenses += e.amount;
    }
  }

  const pendingTotal = customers.reduce((sum, c) => sum + (c.pending_balance || 0), 0);

  res.json({
    totalSales,
    cash,
    upi,
    newUdhaar,
    payments,
    expenses,
    pendingTotal,
    customers,
    entries
  });
});

// Create entry (Sale, Udhaar, Expense, Payment)
router.post("/entries", (req, res) => {
  const {
    entry_type = "SALE",
    customer_name = "Walk-in Customer",
    item = "General Item",
    quantity = "1 unit",
    amount,
    payment_mode = "Cash"
  } = req.body || {};

  const numAmount = parseFloat(amount);
  if (isNaN(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: "Valid amount is required." });
  }

  const status = entry_type === "UDHAAR" ? "Pending" : "Paid";
  const cleanName = (customer_name || "Walk-in Customer").trim();

  const insert = db.prepare(`
    INSERT INTO entries (entry_type, customer_name, item, quantity, amount, payment_mode, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const info = insert.run(entry_type, cleanName, item, quantity, numAmount, payment_mode, status);

  let updatedPending = 0;
  if (entry_type === "UDHAAR" || entry_type === "PAYMENT") {
    const existing = db.prepare(`SELECT * FROM customers WHERE LOWER(name) = LOWER(?)`).get(cleanName);
    if (!existing) {
      updatedPending = entry_type === "UDHAAR" ? numAmount : 0;
      db.prepare(`INSERT INTO customers (name, pending_balance) VALUES (?, ?)`).run(cleanName, updatedPending);
    } else {
      updatedPending = entry_type === "UDHAAR"
        ? existing.pending_balance + numAmount
        : Math.max(0, existing.pending_balance - numAmount);
      db.prepare(`UPDATE customers SET pending_balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
        .run(updatedPending, existing.id);
    }
  }

  res.status(201).json({
    id: info.lastInsertRowid,
    entry_type,
    customer_name: cleanName,
    item,
    quantity,
    amount: numAmount,
    payment_mode,
    status,
    pending_balance: updatedPending
  });
});

// Delete an entry and recalculate balance if needed
router.delete("/entries/:id", (req, res) => {
  const entry = db.prepare(`SELECT * FROM entries WHERE id = ?`).get(req.params.id);
  if (!entry) return res.status(404).json({ error: "Entry not found" });

  db.prepare(`DELETE FROM entries WHERE id = ?`).run(req.params.id);

  if (entry.entry_type === "UDHAAR" || entry.entry_type === "PAYMENT") {
    const cust = db.prepare(`SELECT * FROM customers WHERE LOWER(name) = LOWER(?)`).get(entry.customer_name);
    if (cust) {
      const nextBal = entry.entry_type === "UDHAAR"
        ? Math.max(0, cust.pending_balance - entry.amount)
        : cust.pending_balance + entry.amount;
      db.prepare(`UPDATE customers SET pending_balance = ? WHERE id = ?`).run(nextBal, cust.id);
    }
  }

  res.json({ deleted: true });
});

// Get single customer credit history
router.get("/customers/:name", (req, res) => {
  const name = req.params.name;
  const customer = db.prepare(`SELECT * FROM customers WHERE LOWER(name) = LOWER(?)`).get(name);
  const history = db.prepare(`SELECT * FROM entries WHERE LOWER(customer_name) = LOWER(?) ORDER BY id DESC`).all(name);
  res.json({ customer: customer || { name, pending_balance: 0, phone: "" }, history });
});

// Update customer phone number
router.put("/customers/:name/phone", (req, res) => {
  const { phone = "" } = req.body || {};
  db.prepare(`UPDATE customers SET phone = ? WHERE LOWER(name) = LOWER(?)`).run(phone.trim(), req.params.name);
  res.json({ updated: true });
});

// Answer natural-language voice questions
router.post("/ask", (req, res) => {
  const q = ((req.body && req.body.question) || "").toLowerCase();
  const entries = db.prepare(`SELECT * FROM entries`).all();
  const customers = db.prepare(`SELECT * FROM customers WHERE pending_balance > 0 ORDER BY pending_balance DESC`).all();

  let totalSales = 0, cash = 0, upi = 0, udhaar = 0, expenses = 0;
  const itemCounts = {};

  for (const e of entries) {
    if (e.entry_type === "SALE") {
      totalSales += e.amount;
      if (e.payment_mode === "UPI") upi += e.amount; else cash += e.amount;
      itemCounts[e.item] = (itemCounts[e.item] || 0) + 1;
    } else if (e.entry_type === "UDHAAR") {
      totalSales += e.amount;
      udhaar += e.amount;
      itemCounts[e.item] = (itemCounts[e.item] || 0) + 1;
    } else if (e.entry_type === "EXPENSE") {
      expenses += e.amount;
    }
  }

  let answer = "";
  if (q.includes("kharcha") || q.includes("expense")) {
    answer = `Aaj ka total kharcha ₹${expenses} hai.`;
  } else if (q.includes("cash")) {
    answer = `Aaj cash ₹${cash} aaya hai.`;
  } else if (q.includes("kiske") || (q.includes("pending") && !q.includes("ka kitna"))) {
    answer = customers.length
      ? `Pending udhaar: ${customers.map(c => `${c.name} ₹${c.pending_balance}`).join(", ")}.`
      : "Abhi kisi ka udhaar pending nahi hai.";
  } else if (q.includes("sabse zyada") || q.includes("top")) {
    const top = Object.entries(itemCounts).sort((a, b) => b[1] - a[1])[0];
    answer = top ? `Sabse zyada "${top[0]}" becha gaya hai (${top[1]} baar).` : "Abhi koi sale record nahi hui hai.";
  } else if (q.includes("pending")) {
    const matched = customers.find(c => q.includes(c.name.toLowerCase()));
    answer = matched
      ? `${matched.name} ka ₹${matched.pending_balance} pending hai.`
      : "Is customer ka koi pending balance nahi mila.";
  } else {
    answer = `Aaj ki total bikri ₹${totalSales} hai. Cash ₹${cash}, UPI ₹${upi}, aur udhaar ₹${udhaar}.`;
  }

  res.json({ answer });
});

// Reset all local data
router.post("/reset", (req, res) => {
  db.prepare(`DELETE FROM entries`).run();
  db.prepare(`DELETE FROM customers`).run();
  res.json({ reset: true });
});

module.exports = router;