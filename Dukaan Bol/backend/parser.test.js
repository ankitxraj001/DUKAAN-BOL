// Run with:  node parser.test.js
const { parseTranscript } = require("./parser");

const tests = [
  ["Sharma uncle ko do kilo chawal udhaar pe diya, ek sau bees rupaye", { entry_type: "UDHAAR", customer_name: "Sharma Uncle", quantity: "2 kg", item: "Chawal", amount: 120 }],
  ["ek sau bees rupaye", { entry_type: "SALE", amount: 120 }],
  ["bijli ka kharcha 500 rupaye", { intent: "RECORD", entry_type: "EXPENSE", amount: 500, item: "Bijli" }],
  ["Sharma ko chawal udhaar de diye 200 rupaye", { entry_type: "UDHAAR", customer_name: "Sharma", amount: 200 }],
  ["Sharma ko 2 kg chawal udhaar", { entry_type: "UDHAAR", amount: 0, missing_field: "amount", quantity: "2 kg" }],
  ["2 gulab jamun 40 rupaye cash", { entry_type: "SALE", quantity: "1 unit", item: "Gulab Jamun", amount: 40 }],
  ["1 ltr dudh 60 rupaye upi", { entry_type: "SALE", payment_mode: "UPI", quantity: "1 L", item: "Dudh", amount: 60 }],
  ["aaj Sharma ko 2 kg aata 90 rupaye udhaar", { entry_type: "UDHAAR", customer_name: "Sharma", item: "Aata", amount: 90 }],
  ["Sharma ji ke 200 baaki hain", { entry_type: "UDHAAR", customer_name: "Sharma", amount: 200 }],
  ["Ramesh ne 500 rupaye de diye", { entry_type: "PAYMENT", customer_name: "Ramesh", amount: 500 }],
  ["Ramesh ne 300 udhaar de diye", { entry_type: "PAYMENT", customer_name: "Ramesh", amount: 300 }],
  ["Ramesh ne udhaar liya 150 rupaye", { entry_type: "UDHAAR", customer_name: "Ramesh", amount: 150 }],
  ["aaj kitna bikri hua", { intent: "QUERY" }],
  ["kiske paise pending hain", { intent: "QUERY" }],
  ["Sharma ka kitna pending hai", { intent: "QUERY" }],
  ["Is hafte sabse zyada kya becha", { intent: "QUERY" }],
  ["summary sunao", { intent: "QUERY" }],
  ["500 ki bikri hui", { entry_type: "SALE", amount: 500 }],
  ["dedh sau rupaye", { amount: 150 }],
  ["do hazaar paanch sau rupaye ka kharcha", { entry_type: "EXPENSE", amount: 2500 }],
  ["Lakshmi aunty ne 400 UPI se jama kiye", { entry_type: "PAYMENT", customer_name: "Lakshmi Aunty", payment_mode: "UPI", amount: 400 }],
  ["teen kilo chawal paanch sau rupaye", { entry_type: "SALE", quantity: "3 kg", item: "Chawal", amount: 500 }],
  ["शर्मा को दो किलो चावल उधार सौ रुपये", { entry_type: "UDHAAR", customer_name: "शर्मा", quantity: "2 kg", item: "चावल", amount: 100 }],
  ["Ravi anna ke baaki 300 likh do", { entry_type: "UDHAAR", customer_name: "Ravi Anna", amount: 300 }],
  ["Sharma ko 100 rupaye ka chawal diya", { entry_type: "SALE", customer_name: "Sharma", item: "Chawal", amount: 100 }],
  ["2kg cheeni 100 rupaye", { entry_type: "SALE", quantity: "2 kg", item: "Cheeni", amount: 100 }],
  ["petrol ka kharcha 300 diya", { entry_type: "EXPENSE", item: "Petrol", amount: 300 }],
  ["Ramesh ki appu 200 rupayalu", { entry_type: "UDHAAR", customer_name: "Ramesh", amount: 200 }],
  ["Das ko 50 rupaye ka maal diya", { entry_type: "SALE", customer_name: "Das", amount: 50 }],
  ["Sharma ko 200 udhaar de do", { entry_type: "UDHAAR", customer_name: "Sharma", amount: 200 }],
  ["Rs 1,200 ka bijli bill", { entry_type: "EXPENSE", amount: 1200 }],
];

let pass = 0;
for (const [say, expect] of tests) {
  const got = parseTranscript(say);
  const bad = Object.entries(expect).filter(([k, v]) => got[k] !== v);
  if (!bad.length) { pass++; console.log("PASS", say); }
  else {
    console.log("FAIL", say);
    bad.forEach(([k, v]) => console.log(`     ${k}: expected ${JSON.stringify(v)} but got ${JSON.stringify(got[k])}`));
  }
}
console.log(`\n${pass}/${tests.length} passed`);