// Extracts structured JSON from Hindi, Hinglish, Telugu-English, and English speech

function normalizeNumbers(text) {
  const wordMap = {
    ek: "1", do: "2", teen: "3", char: "4", paanch: "5",
    sau: "100", fifty: "50", pachaas: "50", hazaar: "1000"
  };
  return text.replace(/\b(ek|do|teen|char|paanch|fifty|pachaas)\b/gi, (m) => wordMap[m.toLowerCase()] || m);
}

function parseTranscript(rawText) {
  const text = normalizeNumbers((rawText || "").trim());
  const lower = text.toLowerCase();

  // Detect question intent
  if (
    lower.includes("bikri") ||
    lower.includes("kitna") ||
    lower.includes("kiske") ||
    lower.includes("pending") ||
    lower.includes("kharcha") ||
    lower.includes("sabse zyada") ||
    lower.includes("summary")
  ) {
    return { intent: "QUERY", rawText: text };
  }

  // Extract amount (prefer number near rupaye/rs/₹, else last number)
  let amount = 0;
  const rupeeMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs\.?|₹)/i);
  const allNums = text.match(/\d+(?:\.\d+)?/g) || [];
  if (rupeeMatch) {
    amount = parseFloat(rupeeMatch[1]);
  } else if (allNums.length > 0) {
    amount = parseFloat(allNums[allNums.length - 1]);
  }

  // Extract quantity (e.g., 2 kg, 1 ltr, 2 packets)
  const qtyMatch = text.match(/(\d+(?:\.\d+)?\s*(?:kg|kilo|g|gm|gram|l|ltr|liter|litre|packets?|pcs|pieces?))/i);
  const quantity = qtyMatch ? qtyMatch[1].trim() : "1 unit";

  // Detect entry type & payment mode
  let entry_type = "SALE";
  let payment_mode = "Cash";
  let status = "Paid";

  if (lower.includes("bill") || lower.includes("expense") || lower.includes("kharcha") || lower.includes("rent") || lower.includes("electricity")) {
    entry_type = "EXPENSE";
    payment_mode = lower.includes("upi") ? "UPI" : "Cash";
    status = "Paid";
  } else if (lower.includes("de diye") || lower.includes("jama") || lower.includes("paid back") || lower.includes("payment received")) {
    entry_type = "PAYMENT";
    payment_mode = lower.includes("upi") ? "UPI" : "Cash";
    status = "Paid";
  } else if (lower.includes("udhaar") || lower.includes("udhar") || lower.includes("credit")) {
    entry_type = "UDHAAR";
    payment_mode = "Udhaar";
    status = "Pending";
  } else if (lower.includes("upi") || lower.includes("phonepe") || lower.includes("gpay") || lower.includes("paytm")) {
    entry_type = "SALE";
    payment_mode = "UPI";
    status = "Paid";
  }

  // Extract customer name (words before "ko", "ki", or "ne")
  let customer_name = "";
  const nameMatch = text.match(/^([a-zA-Z\u0900-\u097F\u0C00-\u0C7F\s]+?)\s+(?:ko|ki|ne)\b/i);
  if (nameMatch) {
    customer_name = nameMatch[1].trim();
  }

  // Extract item name
  let item = "";
  if (entry_type === "EXPENSE") {
    item = text.replace(/aaj|diya|rupaye|rs\.?|\d+/gi, "").trim() || "Shop Expense";
  } else if (entry_type === "PAYMENT") {
    item = "Udhaar Payment";
  } else {
    const afterQty = qtyMatch
      ? text.slice(text.indexOf(qtyMatch[0]) + qtyMatch[0].length).split(/,|diye|rupaye|rs|udhaar|cash|upi|\d+/i)[0].trim()
      : "";
    item = afterQty || text.replace(/udhaar|cash|upi|rupaye|diye|\d+/gi, "").trim() || "General Item";
  }

  // Flag missing customer on Udhaar/Payment
  const missing_field = (entry_type === "UDHAAR" || entry_type === "PAYMENT") && !customer_name
    ? "customer_name"
    : (!amount ? "amount" : null);

  return {
    intent: "RECORD",
    entry_type,
    customer_name: customer_name || (entry_type === "EXPENSE" ? "Shop Expense" : "Walk-in Customer"),
    item,
    quantity,
    amount,
    payment_mode,
    status,
    missing_field,
    rawText: text
  };
}

module.exports = { parseTranscript };