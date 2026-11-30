// backend/routes/voice.js (Wispr Flow transcription route)
const express = require("express");
const router = express.Router();
const { parseTranscript } = require("../parser");
const { wisprKeyIsSet, transcribeAudio } = require("../wispr");

function problem(res, status, error_code, message) {
  return res.status(status).json({ error_code, message });
}

const FRIENDLY = {
  KEY_INVALID: [502, "Wispr Flow API key galat hai. .env mein WISPR_API_KEY check karein aur server restart karein."],
  RATE_LIMIT:  [502, "Wispr Flow limit poori ho gayi. Thodi der baad try karein ya Type Entry use karein."],
  WISPR_DOWN:  [502, "Wispr Flow abhi kaam nahi kar raha. Type Entry use karein."],
  TIMEOUT:     [504, "Wispr Flow ne 20 second mein jawab nahi diya. Internet check karein ya Type Entry use karein."],
  BAD_REPLY:   [502, "Wispr Flow ka jawab samajh nahi aaya. Dobara try karein."],
  REJECTED:    [502, "Wispr Flow ne request nahi li. Server terminal mein details dekhein."],
  NETWORK:     [502, "Wispr Flow se connect nahi ho paya. Internet check karein ya Type Entry use karein."]
};

router.post("/transcribe", async (req, res) => {
  const { audio, languages, dictionary_context } = req.body || {};

  if (!wisprKeyIsSet()) {
    return res.status(200).json({
      key_not_set: true,
      message: "Wispr Flow API key not set. Add WISPR_API_KEY in .env or use Type Entry."
    });
  }

  if (!audio || typeof audio !== "string") {
    return problem(res, 400, "NO_AUDIO", "Audio nahi mila. Dobara record karein.");
  }

  const langs = Array.isArray(languages)
    ? languages.filter((l) => typeof l === "string" && /^[a-z]{2,3}$/i.test(l)).slice(0, 4)
    : [];
  const words = Array.isArray(dictionary_context)
    ? dictionary_context.filter((w) => typeof w === "string" && w.length <= 40).slice(0, 100)
    : [];

  try {
    const transcript = await transcribeAudio(audio, langs.length ? langs : ["hi", "en"], words);
    const parsed = transcript ? parseTranscript(transcript) : null;
    res.json({ transcript, parsed });
  } catch (err) {
    console.error("Wispr Flow voice failed:", err.wisprCode || "", err.message);
    const code = err.wisprCode || "NETWORK";
    const [status, message] = FRIENDLY[code] || FRIENDLY.NETWORK;
    return problem(res, status, code, message);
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