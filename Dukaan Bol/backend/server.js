require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

const ledgerRoutes = require("./routes/ledger");
const voiceRoutes = require("./routes/voice");
const { wisprKeyIsSet } = require("./wispr");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "30mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    wispr_key_set: wisprKeyIsSet(),
    time: new Date().toISOString()
  });
});

app.use("/api/ledger", ledgerRoutes);
app.use("/api/voice", voiceRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error_code: "NOT_FOUND", message: "API address nahi mila." });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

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
    ? "Wispr Flow key: set"
    : "Wispr Flow key: NOT set (add WISPR_API_KEY in .env or use Type Entry)");
});