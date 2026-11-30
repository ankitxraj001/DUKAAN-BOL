// backend/routes/ledger.js
const express = require("express");
const router = express.Router();
const db = require("../db");

function money(n) {
  return `₹${Math.round(Number(n || 0)).toLocaleString("en-IN")}`;
}

function startOfTodaySql() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d} 00:00:00`;
}

function startOfRangeSql(range) {
  const now = new Date();
  if (range === "all") return "1970-01-01 00:00:00";
  if (range === "month") {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}-01 00:00:00`;
  }
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const y = weekAgo.getFullYear();
  const m = String(weekAgo.getMonth() + 1).padStart(2, "0");
  const d = String(weekAgo.getDate()).padStart(2, "0");
  return `${y}-${m}-${d} 00:00:00`;
}

function computeSummary() {
  const todayStart = startOfTodaySql();
  const entries = db.prepare("SELECT * FROM entries ORDER BY id DESC").all();
  const customers = db.prepare("SELECT * FROM customers ORDER BY pending_balance DESC, name ASC").all();

  let totalSales = 0;
  let cash = 0;
  let upi = 0;
  let newUdhaar = 0;
  let payments = 0;
  let expenses = 0;

  for (const e of entries) {
    const isToday = String(e.created_at || "") >= todayStart;
    const amt = Number(e.amount || 0);
    if (!isToday) continue;

    if (e.entry_type === "SALE") {
      totalSales += amt;
      if (e.payment_mode === "UPI") upi += amt;
      else cash += amt;
    } else if (e.entry_type === "UDHAAR") {
      newUdhaar += amt;
    } else if (e.entry_type === "PAYMENT") {
      payments += amt;
      if (e.payment_mode === "UPI") upi += amt;
      else cash += amt;
    } else if (e.entry_type === "EXPENSE") {
      expenses += amt;
    }
  }

  const pendingTotal = customers.reduce((sum, c) => sum + Math.max(0, Number(c.pending_balance || 0)), 0);

  return {
    totalSales,
    cash,
    upi,
    newUdhaar,
    payments,
    expenses,
    pendingTotal,
    customers,
    entries
  };
}

router.get("/summary", (req, res) => {
  try {
    res.json(computeSummary());
  } catch (err) {
    console.error("Summary error:", err);
    res.status(500).json({ error: "Failed to load summary" });
  }
});

router.post("/entries", (req, res) => {
  try {
    const body = req.body || {};
    const entry_type = String(body.entry_type || "SALE").toUpperCase();
    const customer_name = String(body.customer_name || "Walk-in Customer").trim() || "Walk-in Customer";
    const item = String(body.item || "General Item").trim() || "General Item";
    const quantity = String(body.quantity || "1 unit").trim() || "1 unit";
    const amount = Number(body.amount || 0);
    const payment_mode = String(body.payment_mode || (entry_type === "UDHAAR" ? "Udhaar" : "Cash"));

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: "Amount must be greater than 0" });
    }

    const status = entry_type === "UDHAAR" ? "Pending" : "Paid";

    const existingCust = db.prepare("SELECT * FROM customers WHERE name = ?").get(customer_name);
    let pendingBalance = existingCust ? Number(existingCust.pending_balance || 0) : 0;

    if (entry_type === "UDHAAR") {
      pendingBalance = Math.max(0, pendingBalance + amount);
    } else if (entry_type === "PAYMENT") {
      pendingBalance = Math.max(0, pendingBalance - amount);
    }

    if (!existingCust) {
      db.prepare("INSERT INTO customers (name, phone, pending_balance) VALUES (?, ?, ?)").run(
        customer_name,
        "",
        pendingBalance
      );
    } else {
      db.prepare("UPDATE customers SET pending_balance = ? WHERE name = ?").run(
        pendingBalance,
        customer_name
      );
    }

    const info = db
      .prepare(
        "INSERT INTO entries (entry_type, customer_name, item, quantity, amount, payment_mode, status) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .run(entry_type, customer_name, item, quantity, amount, payment_mode, status);

    const saved = db.prepare("SELECT * FROM entries WHERE id = ?").get(info.lastInsertRowid);
    res.status(201).json({ ...saved, pending_balance: pendingBalance });
  } catch (err) {
    console.error("Create entry error:", err);
    res.status(500).json({ error: "Failed to save entry" });
  }
});

router.delete("/entries/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    const entry = db.prepare("SELECT * FROM entries WHERE id = ?").get(id);
    if (!entry) return res.status(404).json({ error: "Entry not found" });

    const cust = db.prepare("SELECT * FROM customers WHERE name = ?").get(entry.customer_name);
    if (cust) {
      let nextBal = Number(cust.pending_balance || 0);
      if (entry.entry_type === "UDHAAR") nextBal = Math.max(0, nextBal - Number(entry.amount || 0));
      if (entry.entry_type === "PAYMENT") nextBal = Math.max(0, nextBal + Number(entry.amount || 0));
      db.prepare("UPDATE customers SET pending_balance = ? WHERE name = ?").run(nextBal, entry.customer_name);
    }

    db.prepare("DELETE FROM entries WHERE id = ?").run(id);
    res.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error("Delete entry error:", err);
    res.status(500).json({ error: "Failed to delete entry" });
  }
});

router.get("/customers/:name", (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    const customer = db.prepare("SELECT * FROM customers WHERE name = ?").get(name) || {
      name,
      phone: "",
      pending_balance: 0
    };
    const history = db
      .prepare("SELECT * FROM entries WHERE customer_name = ? ORDER BY id DESC")
      .all(name);
    res.json({ customer, history });
  } catch (err) {
    console.error("Customer detail error:", err);
    res.status(500).json({ error: "Failed to load customer details" });
  }
});

router.put("/customers/:name/phone", (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    const phone = String((req.body && req.body.phone) || "").trim();
    const existing = db.prepare("SELECT * FROM customers WHERE name = ?").get(name);
    if (!existing) {
      db.prepare("INSERT INTO customers (name, phone, pending_balance) VALUES (?, ?, 0)").run(name, phone);
    } else {
      db.prepare("UPDATE customers SET phone = ? WHERE name = ?").run(phone, name);
    }
    res.json({ ok: true, name, phone });
  } catch (err) {
    console.error("Save phone error:", err);
    res.status(500).json({ error: "Failed to save phone" });
  }
});

router.get("/report", (req, res) => {
  try {
    const range = ["week", "month", "all"].includes(req.query.range) ? req.query.range : "week";
    const startSql = startOfRangeSql(range);
    const entries = db.prepare("SELECT * FROM entries WHERE created_at >= ? ORDER BY id DESC").all(startSql);
    const customers = db.prepare("SELECT * FROM customers").all();

    let totalSales = 0;
    let cash = 0;
    let upi = 0;
    let newUdhaar = 0;
    let payments = 0;
    let expenses = 0;
    const dayMap = new Map();
    const itemMap = new Map();

    for (const e of entries) {
      const amt = Number(e.amount || 0);
      const dayKey = String(e.created_at || "").slice(0, 10);

      if (e.entry_type === "SALE") {
        totalSales += amt;
        if (e.payment_mode === "UPI") upi += amt;
        else cash += amt;
        if (dayKey) dayMap.set(dayKey, (dayMap.get(dayKey) || 0) + amt);

        const itemKey = String(e.item || "General Item").trim() || "General Item";
        const prev = itemMap.get(itemKey) || { item: itemKey, times: 0, amount: 0 };
        prev.times += 1;
        prev.amount += amt;
        itemMap.set(itemKey, prev);
      } else if (e.entry_type === "UDHAAR") {
        newUdhaar += amt;
      } else if (e.entry_type === "PAYMENT") {
        payments += amt;
        if (e.payment_mode === "UPI") upi += amt;
        else cash += amt;
      } else if (e.entry_type === "EXPENSE") {
        expenses += amt;
      }
    }

    const pendingTotal = customers.reduce((sum, c) => sum + Math.max(0, Number(c.pending_balance || 0)), 0);
    const labelMap = {
      week: "Pichhle 7 din ki report",
      month: "Is mahine ki report",
      all: "Sampoorna dukaan report"
    };

    const days = [...dayMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, sales]) => ({ day, sales }));

    const topItems = [...itemMap.values()]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    res.json({
      range,
      label: labelMap[range],
      totalSales,
      cash,
      upi,
      newUdhaar,
      payments,
      expenses,
      pendingTotal,
      days,
      topItems
    });
  } catch (err) {
    console.error("Report error:", err);
    res.status(500).json({ error: "Failed to build report" });
  }
});

router.post("/ask", (req, res) => {
  try {
    const q = String((req.body && req.body.question) || "").toLowerCase();
    const s = computeSummary();

    if (q.includes("pending") || q.includes("baaki") || q.includes("baki") || q.includes("udhaar") || q.includes("kiske")) {
      const dueCusts = (s.customers || []).filter(c => Number(c.pending_balance || 0) > 0);
      if (!dueCusts.length) {
        return res.json({ answer: `Abhi kisi ka udhaar pending nahi hai. Total pending ${money(0)} hai.` });
      }
      const list = dueCusts
        .slice(0, 5)
        .map(c => `${c.name} (${money(c.pending_balance)})`)
        .join(", ");
      return res.json({
        answer: `Total pending ${money(s.pendingTotal)} hai. Baaki customers: ${list}.`
      });
    }

    if (q.includes("cash")) {
      return res.json({ answer: `Aaj cash ${money(s.cash)} aaya hai.` });
    }

    if (q.includes("upi")) {
      return res.json({ answer: `Aaj UPI se ${money(s.upi)} aaya hai.` });
    }

    if (q.includes("kharcha") || q.includes("expense")) {
      return res.json({ answer: `Aaj ka total kharcha ${money(s.expenses)} hai.` });
    }

    return res.json({
      answer: `Aaj ki total bikri ${money(s.totalSales)} hai. Cash ${money(s.cash)}, UPI ${money(s.upi)}, kharcha ${money(s.expenses)}, aur total pending ${money(s.pendingTotal)} hai.`
    });
  } catch (err) {
    console.error("Ask error:", err);
    res.status(500).json({ error: "Failed to answer question" });
  }
});

router.post("/reset", (req, res) => {
  try {
    db.exec("DELETE FROM entries; DELETE FROM customers;");
    res.json({ ok: true });
  } catch (err) {
    console.error("Reset error:", err);
    res.status(500).json({ error: "Failed to reset ledger" });
  }
});

module.exports = router;