// backend/wispr.js
// Talks to Wispr Flow REST API using WISPR_ENDPOINT and WISPR_API_KEY from .env.

const DEFAULT_WISPR_ENDPOINT = "https://platform-api.wisprflow.ai/api/v1/dash/api";

function wisprApiKey() {
  return (process.env.WISPR_API_KEY || "").trim();
}

function wisprApiUrl() {
  return (
    process.env.WISPR_ENDPOINT ||
    process.env.WISPR_API_URL ||
    DEFAULT_WISPR_ENDPOINT
  ).trim();
}

function wisprKeyIsSet() {
  const key = wisprApiKey();
  return Boolean(key) && key !== "your_wispr_flow_api_key_here" && key !== "your_wispr_api_key_here";
}

function fail(code, message) {
  const err = new Error(message);
  err.wisprCode = code;
  return err;
}

async function transcribeAudio(base64Wav, languages = [], knownWords = [], timeoutMs = 20000) {
  if (!wisprKeyIsSet()) {
    throw fail("KEY_NOT_SET", "WISPR_API_KEY is not configured");
  }

  const cleanBase64 = String(base64Wav || "")
    .replace(/^data:audio\/[^;]+;base64,/i, "")
    .trim();

  const body = {
    audio: cleanBase64,
    language: Array.isArray(languages) && languages.length ? languages : ["hi", "en"],
    context: {
      app: { name: "Dukaan Bol", type: "other" },
      dictionary_context: Array.isArray(knownWords) ? knownWords : []
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(wisprApiUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${wisprApiKey()}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error(`Wispr Flow error ${response.status}:`, errText.slice(0, 300));
      if (response.status === 401 || response.status === 403) {
        throw fail("KEY_INVALID", "Wispr Flow API key is invalid or unauthorized");
      }
      if (response.status === 429) {
        throw fail("RATE_LIMIT", "Wispr Flow rate limit reached");
      }
      if (response.status >= 500) {
        throw fail("WISPR_DOWN", "Wispr Flow service is temporarily unavailable");
      }
      throw fail("REJECTED", `Wispr Flow rejected the request (${response.status})`);
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw fail("BAD_REPLY", "Wispr Flow response was not valid JSON");
    }

    const transcript = String(data?.text ?? data?.transcript ?? "").trim();
    return transcript;
  } catch (err) {
    if (err.wisprCode) throw err;
    if (err.name === "AbortError") {
      throw fail("TIMEOUT", "Wispr Flow transcription timed out");
    }
    throw fail("NETWORK", err.message || "Network error talking to Wispr Flow");
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { wisprKeyIsSet, transcribeAudio };