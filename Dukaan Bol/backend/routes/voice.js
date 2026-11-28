const express = require("express");
const router = express.Router();
const { parseTranscript } = require("../parser");

router.post("/transcribe", async (req, res) => {
  const apiKey = (process.env.WISPR_API_KEY || "").trim();
  const endpoint = process.env.WISPR_ENDPOINT || "https://platform-api.wisprflow.ai/api/v1/dash/api";
  const { audio, languages, dictionary_context } = req.body || {};

  // Hackathon requirement: never crash if secret key is missing
  if (!apiKey || apiKey === "your_wispr_flow_api_key_here") {
    return res.status(200).json({
      key_not_set: true,
      message: "Wispr Flow API key not set. Add WISPR_API_KEY in .env or use manual/text input."
    });
  }

  if (!audio) {
    return res.status(400).json({ error: "Missing base64 16kHz WAV audio." });
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        audio,
        language: languages && languages.length ? languages : ["hi", "en", "te"],
        context: {
          app: { type: "other", name: "Dukaan Bol" },
          dictionary_context: dictionary_context || ["udhaar", "rupaye", "chawal", "aata", "bikri"]
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: `Wispr Flow API error: ${errText}` });
    }

    const data = await response.json();
    const transcript = (data.text || "").trim();
    const parsed = transcript ? parseTranscript(transcript) : null;

    res.json({ transcript, parsed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/parse", (req, res) => {
  const { text } = req.body || {};
  if (!text || !text.trim()) {
    return res.status(400).json({ error: "Text is required" });
  }
  res.json(parseTranscript(text));
});

module.exports = router;