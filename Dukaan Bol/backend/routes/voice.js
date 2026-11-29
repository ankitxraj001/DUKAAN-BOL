const express = require("express");
const router = express.Router();
const { parseTranscript } = require("../parser");

const WISPR_TIMEOUT_MS = 15000; // stop waiting for Wispr after 15 seconds

// Send a clear problem to the app: error_code (for code) + message (shown to the shopkeeper)
function problem(res, status, error_code, message) {
  return res.status(status).json({ error_code, message });
}

router.post("/transcribe", async (req, res) => {
  const apiKey = (process.env.WISPR_API_KEY || "").trim();
  const endpoint = process.env.WISPR_ENDPOINT || "https://platform-api.wisprflow.ai/api/v1/dash/api";
  const { audio, languages, dictionary_context } = req.body || {};

  // Hackathon requirement: never crash if the secret key is missing
  if (!apiKey || apiKey === "your_wispr_flow_api_key_here") {
    return res.status(200).json({
      key_not_set: true,
      message: "Wispr Flow API key not set. Add WISPR_API_KEY in .env or use manual/text input."
    });
  }

  if (!audio || typeof audio !== "string") {
    return problem(res, 400, "NO_AUDIO", "Audio nahi mila. Dobara record karein.");
  }

  // Only accept safe values from the browser
  const langs = Array.isArray(languages)
    ? languages.filter((l) => typeof l === "string" && /^[a-z]{2,3}$/i.test(l)).slice(0, 4)
    : [];
  const dictionary = Array.isArray(dictionary_context)
    ? dictionary_context.filter((w) => typeof w === "string" && w.length <= 40).slice(0, 100)
    : [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WISPR_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        audio,
        language: langs.length ? langs : ["hi", "en", "te"],
        context: {
          app: { type: "other", name: "Dukaan Bol" },
          dictionary_context: dictionary.length ? dictionary : ["udhaar", "rupaye", "chawal", "aata", "bikri"]
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      // The full Wispr error stays in the server terminal. The app gets a short, friendly message.
      const errText = await response.text().catch(() => "");
      console.error(`Wispr error ${response.status}:`, errText.slice(0, 500));

      if (response.status === 401 || response.status === 403) {
        return problem(res, 502, "KEY_INVALID",
          "Wispr API key galat ya expire hai. .env mein key check karein aur server restart karein.");
      }
      if (response.status === 429) {
        return problem(res, 502, "RATE_LIMIT",
          "Wispr ki limit poori ho gayi. Thodi der baad try karein ya Type Entry use karein.");
      }
      if (response.status >= 500) {
        return problem(res, 502, "WISPR_DOWN",
          "Wispr abhi kaam nahi kar raha. Type Entry use karein.");
      }
      return problem(res, 502, "WISPR_REJECTED",
        `Wispr ne request nahi li (code ${response.status}). Server terminal mein details dekhein.`);
    }

    let data;
    try {
      data = await response.json();
    } catch {
      return problem(res, 502, "BAD_REPLY", "Wispr ka jawab samajh nahi aaya. Dobara try karein.");
    }

    const transcript = String(data.text || "").trim();
    if (!("text" in data)) {
      // Helps us learn what Wispr really sends (field names only appear in the terminal)
      console.warn("Wispr replied without a 'text' field. Fields received:", Object.keys(data));
    }
    const parsed = transcript ? parseTranscript(transcript) : null;

    res.json({ transcript, parsed });
  } catch (err) {
    if (err.name === "AbortError") {
      return problem(res, 504, "TIMEOUT",
        "Wispr ne 15 second mein jawab nahi diya. Internet check karein ya Type Entry use karein.");
    }
    console.error("Wispr call failed:", err);
    return problem(res, 502, "NETWORK",
      "Wispr se connect nahi ho paya. Internet check karein ya Type Entry use karein.");
  } finally {
    clearTimeout(timer);
  }
});

// Test the parser with plain text (no microphone needed)
router.post("/parse", (req, res) => {
  const text = String((req.body && req.body.text) || "").trim().slice(0, 500);
  if (!text) {
    return problem(res, 400, "NO_TEXT", "Text is required");
  }
  res.json(parseTranscript(text));
});

module.exports = router;