// check-key.js  - tests your Gemini key without showing it
const alreadySet = Boolean(process.env.GEMINI_API_KEY);   // before .env is read
require("dotenv").config();

const key = (process.env.GEMINI_API_KEY || "").trim();
const model = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();

console.log("Set in Windows before .env was read:", alreadySet ? "YES (this overrides .env!)" : "no");
console.log("Key length:", key.length, "(Google keys are usually about 39)");
console.log("Starts with:", key.slice(0, 4), "(should be AIza)");
console.log("Has space or quote inside:", /[\s"'`]/.test(key) ? "YES - problem" : "no");
console.log("Model name:", model);

fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`, {
  headers: { "x-goog-api-key": key }
})
  .then((r) => {
    if (r.status === 200) console.log("\nRESULT: Key works and the model exists. All good!");
    else if (r.status === 400 || r.status === 403) console.log("\nRESULT: Google REJECTS this key. Make a new key.");
    else if (r.status === 404) console.log("\nRESULT: Key is fine, but the model name is wrong. Change GEMINI_MODEL in .env.");
    else console.log("\nRESULT: Google replied with status", r.status);
  })
  .catch((e) => console.log("\nCould not reach Google. Check your internet:", e.message));