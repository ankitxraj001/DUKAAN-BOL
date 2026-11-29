require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

const ledgerRoutes = require("./routes/ledger");
const voiceRoutes = require("./routes/voice");

const app = express();
const PORT = process.env.PORT || 3000;

function wisprKeyIsSet() {
  const key = (process.env.WISPR_API_KEY || "").trim();
  return Boolean(key) && key !== "your_wispr_flow_api_key_here";
}

app.use(cors());
app.use(express.json({ limit: "30mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

// Quick check: open http://localhost:3000/api/health to see if the server is alive
app.get("/api/health", (req, res) => {
  res.json({ ok: true, wispr_key_set: wisprKeyIsSet(), time: new Date().toISOString() });
});

app.use("/api/ledger", ledgerRoutes);
app.use("/api/voice", voiceRoutes);

// A wrong /api address now returns a clear JSON message (not the web page)
app.use("/api", (req, res) => {
  res.status(404).json({ error_code: "NOT_FOUND", message: "API address nahi mila." });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

// If anything crashes, the app still gets a JSON message it can read
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error("Server error:", err.message);

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error_code: "TOO_BIG",
      message: "Recording bahut badi hai. Chhota bolkar dobara try karein."
    });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error_code: "BAD_JSON", message: "Request galat format mein thi." });
  }
  res.status(500).json({ error_code: "SERVER_ERROR", message: "Server mein problem aayi. Dobara try karein." });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Dukaan Bol running at http://localhost:${PORT}`);
  console.log(wisprKeyIsSet()
    ? "Wispr key: set"
    : "Wispr key: NOT set (voice will ask you to use Type Entry)");
});