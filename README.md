# DUKAAN BOL

**Dukaan Bol** is a voice-first smart shop assistant for small Indian kirana shopkeepers. It helps them record daily sales, customer credit (udhaar), expenses, and received payments by speaking naturally in Hindi, Telugu, English, Hinglish, or regional Indian languages.

Instead of typing into a complicated accounting app, a shopkeeper can simply tap the mic and say:

> “Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar.”

Dukaan Bol transcribes the voice note via **Wispr Flow**, parses the transaction details, reads them back for confirmation, saves the entry in a SQLite digital ledger, and tracks pending customer balances with one-tap WhatsApp reminders.

---

## Problem

Small kirana shopkeepers often maintain daily sales and customer credit in paper notebooks, leading to:

- Missed or forgotten sales and udhaar entries
- Manual calculation mistakes during busy hours
- Lost track of how many days customer dues have been pending
- Time-consuming end-of-day accounting across Cash, UPI, and Udhaar
- Difficulty querying business performance quickly without going through pages of records

Dukaan Bol solves this by turning natural spoken language into a structured, offline-resilient digital khata.

---

## Solution

Dukaan Bol enables shopkeepers to record entries and ask business questions hands-free.

### Key Capabilities

- **Voice Transaction Recording:** Record `SALE`, `UDHAAR`, `PAYMENT`, and `EXPENSE` entries in Hindi, Telugu, English, Hinglish, Bengali, Marathi, Tamil, or Gujarati.
- **Voice Confirmation & Readback (TTS):** Shows what the microphone heard, displays a preview/edit card, and speaks back the entry in Hindi/selected language before saving.
- **Ask Anything (Business Q&A):** Ask natural questions (e.g., *"Aaj kitna bikri hua?"* or *"Kiske paise pending hain?"*) powered by **Google Gemini** with a built-in deterministic SQLite fallback.
- **Customer Credit & Aging Tracking:** Automatically resolves similar customer names (e.g., *"Sharma"* → *"Sharma Uncle"*), clears oldest udhaar first (FIFO), and shows aging badges (`din se baaki`).
- **WhatsApp Khata & Payment Reminders:** Send customizable WhatsApp payment reminders with shopkeeper approval, plus manage scheduled payment and stock reminders.
- **Multi-Language UI & Voice Settings:** Dedicated settings windows for switching both the app interface language (Hinglish, Hindi, English) and spoken voice language.
- **Weekly, Monthly & All-Time Reports:** Real-time breakdown of total sales, cash, UPI, new udhaar, payments received, expenses, daily sales, and top-selling items.
- **Offline-First Queue & Auto-Sync:** Saves entries locally in `localStorage` when offline and automatically syncs them to the backend when internet returns, with one-tap Undo for online entries.

### Example Voice Flow

1. The shopkeeper taps the microphone on the Home screen.
2. The shopkeeper says: *“Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar.”*
3. Dukaan Bol records 16kHz WAV audio, transcribes it via **Wispr Flow**, and extracts:
   - **Entry Type:** `UDHAAR`
   - **Customer:** Sharma Uncle
   - **Item:** Chawal
   - **Quantity:** 2 kg
   - **Amount:** ₹480
   - **Payment Mode:** Udhaar
   - **Status:** Pending
4. The app displays the confirmation card and speaks: *“Sharma Uncle ko 2 kg chawal, 480 rupaye udhaar. Sahi hai?”*
5. The shopkeeper taps **Haan** (or **Edit** to adjust).
6. The app saves the entry to SQLite, updates Sharma Uncle’s pending balance, and offers an **Undo** option.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (16kHz WAV Recorder + Web Speech TTS) |
| Voice Transcription | **Wispr Flow REST API** (`WISPR_ENDPOINT`) |
| Natural Language Parser | Custom rule-based multilingual parser (`parser.js`) |
| Business Q&A | **Google Gemini API** (`gemini.js`) + SQLite rule-based fallback |
| Backend | Node.js, Express.js |
| Database | SQLite (`node:sqlite` built-in `DatabaseSync`) |
| Deployment | Docker & Docker Compose |

---

## Project Structure

```text
dukaan-bol/
├── backend/
│   ├── db.js                # SQLite schema & connection (customers, entries)
│   ├── gemini.js            # Gemini Q&A helper with fallback models
│   ├── parser.js            # Multilingual number, item, customer & intent parser
│   ├── parser.test.js       # Unit tests for voice transcript parsing
│   ├── server.js            # Express server, static hosting & health check
│   ├── wispr.js             # Wispr Flow API audio transcription client
│   └── routes/
│       ├── ledger.js        # Summary, entries, customers, reports, ask & reset APIs
│       └── voice.js         # Audio transcription & text parse endpoints
├── public/
│   ├── index.html           # Mobile-first multi-screen UI & settings modals
│   ├── style.css            # Responsive kirana-themed UI & modal styles
│   └── app.js               # Audio capture, TTS, i18n, offline sync & modal logic
├── database/
│   └── dukaan.db            # Auto-created SQLite database file
├── .env                     # Environment configuration
├── Dockerfile
├── docker-compose.yml
└── package.json
```

---

## How to Run

### 1. Clone the repository

```bash
git clone https://github.com/ankitxraj001/DUKAAN-BOL.git
cd DUKAAN-BOL
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
PORT=3000
WISPR_API_KEY=your_wispr_flow_api_key_here
WISPR_ENDPOINT=https://platform-api.wisprflow.ai/api/v1/dash/api

GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.8-flash
```

> The app starts and works even without API keys set—shopkeepers can use **Type Entry** and built-in Q&A immediately.

### 3. Run locally with Node.js

```bash
npm install
npm start
```

Open in your browser:

```text
http://localhost:3000
```

### 4. Or run with Docker Compose

```bash
docker compose up --build
```

---

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Checks server status and whether Wispr Flow API key is configured |
| POST | `/api/voice/transcribe` | Transcribes 16kHz base64 WAV audio via Wispr Flow and parses the entry |
| POST | `/api/voice/parse` | Parses plain text commands into structured transaction JSON |
| GET | `/api/ledger/summary` | Returns today's sales, cash, UPI, udhaar, expenses, customers & recent entries |
| POST | `/api/ledger/entries` | Saves a confirmed sale, udhaar, expense, or payment entry |
| DELETE | `/api/ledger/entries/:id` | Deletes an entry (used for Undo and history management) |
| GET | `/api/ledger/customers/:name` | Returns a customer's profile, pending balance, and transaction history |
| PUT | `/api/ledger/customers/:name/phone` | Saves or updates a customer's WhatsApp phone number |
| GET | `/api/ledger/report?range=` | Returns `today`, `week`, `month`, or `all` financial & top-item reports |
| POST | `/api/ledger/ask` | Answers natural-language business questions using Gemini + SQLite data |
| POST | `/api/ledger/reset` | Clears all entries and customer balances |

---

## Voice Commands

Try speaking commands such as:

```text
Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar.
```

```text
Do kilo aata, 120 rupaye, cash.
```

```text
1 ltr dudh 60 rupaye upi.
```

```text
Bijli ka kharcha 500 rupaye.
```

```text
Sharma uncle ne 480 rupaye de diye.
```

```text
Aaj kitna bikri hua?
```

```text
Kiske paise pending hain?
```

---

## Error Handling & Offline Safety

- **Short or Unclear Audio:** Detects recordings shorter than 0.5 seconds or empty transcripts and prompts the user to speak again.
- **API Fallback:** Gracefully handles missing keys, rate limits, or timeouts with clear messages and instant fallback to **Type Entry** or rule-based answers.
- **Missing Fields:** If a customer name (for Udhaar/Payment) or amount is missing, automatically opens the confirmation screen in Edit mode.
- **Offline Queue:** Stores entries locally when offline and auto-syncs once connectivity returns.
- **Shopkeeper Approval:** WhatsApp messages are previewed and confirmed by the shopkeeper before opening WhatsApp.

---

## Team

- **Ankit Kumar Raj**
- **Rahul Hembram**
- **Shruti Kumari**
- **Team SORA**

## Hackathon

Built for **India Runs on Voice — Scaler × Wispr Flow Hackathon**.
