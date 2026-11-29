// parser.js
// Turns spoken Hindi / Hinglish / Telugu-English / English text into a ledger entry.
//
// Steps (read the code in this order):
//   1. preprocess        -> clean the text (Devanagari digits, "Rs 120", "2kg")
//   2. normalizeNumbers  -> "ek sau bees" becomes "120"
//   3. is it a question? -> QUERY  (otherwise RECORD)
//   4. amount + quantity
//   5. entry type (SALE / UDHAAR / PAYMENT / EXPENSE) + payment mode
//   6. customer name + item

// ---------- Word lists ----------

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

// Hindi words written in Devanagari -> Roman, so the same rules work for both scripts
const DEVANAGARI_WORDS = {
  "एक": "ek", "दो": "do", "तीन": "teen", "चार": "char", "पांच": "paanch", "पाँच": "paanch",
  "छह": "chhe", "छः": "chhe", "सात": "saat", "आठ": "aath", "नौ": "nau", "दस": "das",
  "बीस": "bees", "तीस": "tees", "चालीस": "chalis", "पचास": "pachaas", "सत्तर": "sattar",
  "अस्सी": "assi", "नब्बे": "nabbe", "सौ": "sau", "हज़ार": "hazaar", "हजार": "hazaar",
  "डेढ़": "dedh", "डेढ": "dedh", "ढाई": "dhai", "आधा": "aadha",
  "उधार": "udhaar", "रुपये": "rupaye", "रुपए": "rupaye", "रूपये": "rupaye", "रुपया": "rupaye",
  "किलो": "kilo", "ग्राम": "gram", "लीटर": "litre", "पैकेट": "packet",
  "को": "ko", "ने": "ne", "का": "ka", "की": "ki", "के": "ke",
  "दिया": "diya", "दिए": "diye", "जमा": "jama", "खर्चा": "kharcha", "बिल": "bill",
  "कैश": "cash", "यूपीआई": "upi", "वापस": "wapas", "बाकी": "baaki"
};

// Small numbers (Hindi, English, a few Telugu). "saath" (60) is handled separately,
// because it also means "with" (it counts as 60 only before a unit or "rupaye").
const NUMBER_WORDS = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, chah: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, ikkis: 21,
  baees: 22, teis: 23, chaubis: 24, pachchis: 25, pachis: 25, pachees: 25, chhabbis: 26,
  sattais: 27, atthais: 28, untis: 29, tees: 30, chalis: 40, pachaas: 50, pachas: 50,
  sattar: 70, assi: 80, nabbe: 90,
  dedh: 1.5, dhai: 2.5, dhaai: 2.5, aadha: 0.5, adha: 0.5, half: 0.5,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  okati: 1, rendu: 2, moodu: 3, nalugu: 4, aidu: 5, aaru: 6, yedu: 7, enimidi: 8,
  tommidi: 9, padi: 10, iruvai: 20, muppai: 30, yabhai: 50
};

const MULTIPLIERS = {
  sau: 100, hundred: 100, vanda: 100,
  hazaar: 1000, hajar: 1000, thousand: 1000, veyyi: 1000,
  lakh: 100000, lac: 100000
};

const UNITS = {
  kg: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg",
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g",
  l: "L", ltr: "L", ltrs: "L", liter: "L", liters: "L", litre: "L", litres: "L",
  ml: "ml", packet: "packets", packets: "packets", pkt: "packets", pkts: "packets",
  pcs: "pcs", pc: "pcs", piece: "pcs", pieces: "pcs", dozen: "dozen", darjan: "dozen",
  bottle: "bottles", bottles: "bottles", botal: "bottles"
};

const RUPEE_WORDS = new Set(["rupaye", "rupees", "rupee", "rupay", "rupayalu", "rs"]);

const QUESTION_WORDS = ["kitna", "kitne", "kitni", "kiska", "kiske", "kiski", "kaun", "kya",
  "kab", "batao", "bata", "dikhao", "dikha", "sunao", "summary", "how", "what", "who", "show"];
const QUERY_TOPICS = ["bikri", "kharcha", "pending", "baaki", "baki", "summary", "hisab", "becha"];

const EXPENSE_WORDS = new Set(["kharcha", "kharch", "kharche", "expense", "expenses", "bill",
  "rent", "kiraya", "bijli", "electricity", "salary", "tankhwah", "petrol", "diesel", "transport"]);

const GENERIC_EXPENSE = new Set(["kharcha", "kharch", "kharche", "expense", "expenses"]);

// Words that clearly mean "customer paid us back"
const PAYMENT_WORDS = ["jama", "wapas", "chukaya", "chukaye", "chuka diye", "chuka diya",
  "bhar diye", "bhar diya", "paid back", "payment received", "payment aaya", "received",
  "vasool", "returned"];
const UDHAAR_WORDS = ["udhaar", "udhar", "uddhar", "credit", "baaki", "baki", "khata",
  "khate", "appu"];
const GIVE_WORDS = ["de diye", "de diya", "diye", "diya", "kiya", "kiye", "bhej diye",
  "bhej diya", "ichanu"];
const TOOK_WORDS = ["liya", "liye", "le liya", "le liye", "le gaye", "le gaya"];
const UPI_WORDS = ["upi", "phonepe", "gpay", "paytm"];

const TITLES = new Set(["uncle", "aunty", "auntie", "anna", "akka", "bhai", "bhaiya", "didi",
  "sir", "madam", "sahab", "babu", "mama", "chacha", "chachi", "mausi", "dada", "dadi"]);

const FILLERS = new Set(["aaj", "kal", "abhi", "subah", "shaam", "raat", "please", "ok",
  "okay", "hey", "hello", "hi", "note", "likh", "likho", "kar", "karo"]);

// Words that are never part of a customer name or an item
const STOP = new Set([...FILLERS, "ko", "ne", "ka", "ki", "ke", "ji", "se", "mein", "me", "par",
  "pe", "hai", "hain", "tha", "thi", "ho", "hua", "hui", "hue", "gaya", "gayi", "gaye",
  "diya", "diye", "de", "dena", "liya", "liye", "le", "lo", "kiya", "kiye", "rupaye",
  "rupees", "rupee", "rupay", "rupayalu", "rs", "cash", "upi", "phonepe", "gpay", "paytm",
  "udhaar", "udhar", "uddhar", "credit", "baaki", "baki", "khata", "khate", "appu", "jama",
  "wapas", "chuka", "chukaya", "paid", "payment", "received", "aur", "bhi", "total", "bikri",
  "becha", "bech", "sale", "the", "a", "an", "of", "to", "for", "on", "at", "in", "is", "was",
  "and", "with", "mujhe", "mera", "meri", "wala", "wali", "aaya", "aayi", "aaye", "ichanu",
  "paise", "paisa", "do", "dedo", "kardo", "saath"]);

// ---------- Small helpers ----------

// lowercase + remove punctuation at the start and end (keeps letters, marks, digits)
const clean = (t) =>
  String(t).toLowerCase().replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "");

const isNum = (w) => /^\d+(\.\d+)?$/.test(w);
const capitalize = (list) =>
  list.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

// Words like "do" also mean "give" in "de do" / "likh do" -> not a number there
const VERB_BEFORE_DO = new Set(["de", "kar", "likh", "dal", "daal", "rakh", "bhej", "kardo"]);

// ---------- Step 1: preprocess ----------

function preprocess(raw) {
  let t = String(raw || "").trim();
  t = t.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS.indexOf(d));
  t = t.replace(/(\d),(\d{3})/g, "$1$2");                       // 1,200 -> 1200
  t = t.replace(/[।|]/g, " ");
  t = t.split(/\s+/).map((tok) => DEVANAGARI_WORDS[tok.replace(/[,.!?]+$/, "")] || tok).join(" ");
  t = t.replace(/(?:₹|\brs\.?)\s*(\d+(?:\.\d+)?)/gi, "$1 rupaye").replace(/₹/g, " rupaye ");
  t = t.replace(/(\d)([a-zA-Z]+)\b/g, "$1 $2");                 // 2kg -> 2 kg
  return t;
}

// ---------- Step 2: number words -> digits ----------

function evalRun(run) {
  let total = 0, current = 0;
  for (const part of run) {
    if (part.m === 100) current = (current || 1) * 100;          // "ek sau" = 100
    else if (part.m) { total += (current || 1) * part.m; current = 0; } // "do hazaar"
    else current += part.n;
  }
  return total + current;
}

function normalizeNumbers(text) {
  const tokens = String(text).split(/\s+/).filter(Boolean);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const run = [];
    let j = i;
    while (j < tokens.length) {
      const w = clean(tokens[j]);
      const next = j + 1 < tokens.length ? clean(tokens[j + 1]) : "";
      const prev = run[run.length - 1];
      if (MULTIPLIERS[w] !== undefined) run.push({ m: MULTIPLIERS[w] });
      else if (NUMBER_WORDS[w] !== undefined) run.push({ n: NUMBER_WORDS[w] });
      else if (w === "saath" && (UNITS[next] || RUPEE_WORDS.has(next))) run.push({ n: 60 });
      else if (isNum(w) && !UNITS[next] && (MULTIPLIERS[next] !== undefined || (prev && prev.m))) {
        run.push({ n: parseFloat(w) });                           // "2 sau" or "ek sau 20"
      } else break;
      j++;
    }
    if (!run.length) { out.push(tokens[i]); i++; continue; }

    const first = clean(tokens[i]);
    const after = j < tokens.length ? clean(tokens[j]) : "";
    const before = i > 0 ? clean(tokens[i - 1]) : "";
    const single = run.length === 1 && run[0].n !== undefined;
    const looksLikeName = single && (after === "ko" || after === "ne");   // "Das ko ..."
    const verbDo = first === "do" && run.length === 1 && VERB_BEFORE_DO.has(before);
    if (looksLikeName || verbDo) { out.push(tokens[i]); i++; continue; }

    out.push(String(evalRun(run)));
    i = j;
  }
  return out.join(" ");
}

// ---------- Step 6 helper: find the customer name ----------

function findName(words, type) {
  let idx = words.findIndex((w) => w === "ko" || w === "ne");
  if (idx === -1 && (type === "UDHAAR" || type === "PAYMENT")) {
    idx = words.findIndex((w) => w === "ka" || w === "ki" || w === "ke");
  }
  if (idx <= 0) return null;

  const nameIdx = [];
  const consumed = new Set([idx]);
  for (let k = idx - 1; k >= 0 && nameIdx.length < 3; k--) {
    const w = words[k];
    if (w === "ji") { consumed.add(k); continue; }               // "Sharma ji" -> "Sharma"
    if (!/^[\p{L}\p{M}]+$/u.test(w) || STOP.has(w) || UNITS[w]) break;
    nameIdx.unshift(k);
  }
  if (!nameIdx.length) return null;

  // In the middle of a sentence keep only 1 word (or 2 if the last one is a title)
  let lead = 0;
  while (lead < words.length && FILLERS.has(words[lead])) lead++;
  if (nameIdx[0] > lead) {
    const last = words[nameIdx[nameIdx.length - 1]];
    const keep = nameIdx.length >= 2 && TITLES.has(last) ? 2 : 1;
    nameIdx.splice(0, nameIdx.length - keep);
  }
  nameIdx.forEach((k) => consumed.add(k));
  return { name: capitalize(nameIdx.map((k) => words[k])), consumed };
}

// ---------- Main function ----------

function parseTranscript(rawText) {
  const raw = String(rawText || "").trim();
  const words = normalizeNumbers(preprocess(raw)).split(/\s+/).map(clean).filter(Boolean);
  const joined = ` ${words.join(" ")} `;
  const has = (list) => list.some((w) => joined.includes(` ${w} `));

  const hasDigit = words.some(isNum);
  const hasRupee = words.some((w) => RUPEE_WORDS.has(w));

  // 3) Question or entry?  "500 ka kharcha" has a number -> entry.  "aaj kitna bikri" -> question.
  if ((has(QUESTION_WORDS) && !hasRupee) || (!hasDigit && has(QUERY_TOPICS))) {
    return { intent: "QUERY", rawText: raw };
  }

  // 4) Quantity ("2 kg") and amount
  let quantity = "1 unit";
  const qtyNumIdx = new Set();
  const qtyUnitIdx = new Set();
  words.forEach((w, i) => {
    if (isNum(w) && UNITS[words[i + 1]]) {
      qtyNumIdx.add(i);
      qtyUnitIdx.add(i + 1);
      if (quantity === "1 unit") quantity = `${w} ${UNITS[words[i + 1]]}`;
    }
  });

  let amount = 0;
  const marked = [];
  words.forEach((w, i) => {
    if (RUPEE_WORDS.has(w) && i > 0 && isNum(words[i - 1])) marked.push(parseFloat(words[i - 1]));
  });
  if (marked.length) {
    amount = marked[marked.length - 1];                          // number next to "rupaye"
  } else {
    const loose = words.map((w, i) => (isNum(w) && !qtyNumIdx.has(i) ? parseFloat(w) : null))
      .filter((n) => n !== null);
    if (loose.length) amount = loose[loose.length - 1];          // never the quantity
  }

  // 5) Entry type + payment mode (order matters!)
  const hasNe = words.includes("ne");
  let entry_type = "SALE";
  if (words.some((w) => EXPENSE_WORDS.has(w))) {
    entry_type = "EXPENSE";
  } else if (has(PAYMENT_WORDS)) {
    entry_type = "PAYMENT";
  } else if (has(UDHAAR_WORDS)) {
    // "Ramesh ne 300 udhaar de diye" = he paid back.  "Ramesh ne udhaar liya" = he took credit.
    entry_type = hasNe && has(GIVE_WORDS) && !has(TOOK_WORDS) ? "PAYMENT" : "UDHAAR";
  } else if (hasNe && has(GIVE_WORDS)) {
    entry_type = "PAYMENT";
  }

  let payment_mode = "Cash";
  if (entry_type === "UDHAAR") payment_mode = "Udhaar";
  else if (has(UPI_WORDS)) payment_mode = "UPI";
  const status = entry_type === "UDHAAR" ? "Pending" : "Paid";

  // 6) Customer name and item
  const found = entry_type === "EXPENSE" ? null : findName(words, entry_type);
  const customer_name = found ? found.name : "";
  const skip = found ? found.consumed : new Set();

  let item;
  if (entry_type === "PAYMENT") {
    item = "Udhaar Payment";
  } else {
    const itemWords = words.filter((w, i) =>
      !skip.has(i) && !isNum(w) && !qtyUnitIdx.has(i) && !STOP.has(w) &&
      !(entry_type === "EXPENSE" && GENERIC_EXPENSE.has(w))
    ).slice(0, 4);
    item = itemWords.length ? capitalize(itemWords) : (entry_type === "EXPENSE" ? "Shop Expense" : "General Item");
  }

  const needsCustomer = entry_type === "UDHAAR" || entry_type === "PAYMENT";
  const missing_field = needsCustomer && !customer_name ? "customer_name" : (!amount ? "amount" : null);

  return {
    intent: "RECORD",
    entry_type,
    customer_name: customer_name || (entry_type === "EXPENSE" ? "Shop Expense" : (needsCustomer ? "" : "Walk-in Customer")),
    item,
    quantity,
    amount,
    payment_mode,
    status,
    missing_field,
    rawText: raw
  };
}

module.exports = { parseTranscript, normalizeNumbers };
