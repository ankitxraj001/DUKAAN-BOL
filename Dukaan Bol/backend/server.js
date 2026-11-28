require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

const ledgerRoutes = require("./routes/ledger");
const voiceRoutes = require("./routes/voice");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "30mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

app.use("/api/ledger", ledgerRoutes);
app.use("/api/voice", voiceRoutes);

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Dukaan Bol running at http://localhost:${PORT}`);
});