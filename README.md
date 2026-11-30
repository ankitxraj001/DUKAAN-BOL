# Dukaan Bol

**Dukaan Bol** is a voice-first smart business assistant built for small Indian kirana shopkeepers. It helps shopkeepers record daily sales, customer credit (*udhaar*), expenses, and received payments simply by speaking naturally in **Hindi, Telugu, English, Hinglish**, and other Indian languages.

Instead of typing into a complex accounting app, a shopkeeper can simply tap the microphone and say:
> *"Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar."*

Dukaan Bol transcribes the speech via **Wispr Flow**, extracts the structured transaction details, asks for confirmation with voice feedback, saves the entry in a local SQLite ledger, and tracks pending customer balances.

---

## Problem

Small kirana shopkeepers frequently track daily sales and customer credit in paper notebooks, leading to:
- Missed sales and *udhaar* entries during rush hours
- Manual calculation mistakes
- Forgotten customer dues and delayed follow-ups
- Time-consuming end-of-day cash/UPI tallying
- Difficulty separating Cash, UPI, and *Udhaar* records

## Solution

Dukaan Bol turns natural spoken commands into a structured digital khata and daily business dashboard:
- **Voice-First Recording:** Record **Sales**, **Udhaar (Credit)**, **Expenses**, and **Payments Received** in seconds
- **Confirmation Before Saving:** Displays and speaks back the extracted entry (*"Sharma uncle ko 2 kg chawal, 480 rupaye udhaar. Sahi hai?"*) with quick Edit and Undo options
- **Customer Khata & Aging:** Tracks per-customer pending dues, days pending, and payment history
- **WhatsApp Reminders & Templates:** Draft and send customized payment reminders directly via WhatsApp (`wa.me`)
- **Shop & Payment Reminders:** Built-in due-date reminder manager inside the **More** settings modal
- **Ask Anything & Reports:** Ask natural questions (*"Aaj kitna bikri hua?"*, *"Kiske paise pending hain?"*) and view Today, Weekly, Monthly, and All-Time reports
- **Offline-Safe Queue:** Saves entries locally when offline and auto-syncs once connectivity returns

---

## Example Voice Flow

1. The shopkeeper taps the microphone on the Home screen.
2. The shopkeeper speaks: *"Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar."*
3. The frontend captures **16 kHz WAV audio** with a live frequency visualizer and sends it to `/api/voice/transcribe` (powered by **Wispr Flow**).
4. Dukaan Bol extracts:
   - **Entry Type:** `UDHAAR`
   - **Customer:** `Sharma uncle`
   - **Item:** `Chawal`
   - **Quantity:** `2 kg`
   - **Amount:** `₹480`
   - **Payment Mode:** `Udhaar`
   - **Status:** `Pending`
5. Dukaan Bol confirms aloud: *"Sharma uncle ko 2 kg chawal, 480 rupaye udhaar. Sahi hai?"*
6. Upon confirmation, the entry is stored in SQLite (`database/dukaan.db`) and Sharma uncle's pending balance is updated.

---

## Features

- **Wispr Flow Voice Transcription:** 16 kHz mono PCM WAV recording with custom shop dictionary context (`udhaar`, `rupaye`, `chawal`, `aata`, and saved customer names)
- **Multilingual UI & Spoken Language Controls:** Switch app interface language (`Hinglish`, `हिंदी`, `English`) and voice recognition/TTS language (`Hindi`, `Hinglish/Mix`, `English`, `Telugu`, `Bengali`, `Marathi`, `Tamil`, `Gujarati`)
- **Interactive More Menu Windows:**
  - **Language Settings:** Configure app UI language and voice/TTS language
  - **WhatsApp Khata & Reminders:** Select pending customers, customize message templates (`{name}`, `{amount}`, `{shop}`), and launch WhatsApp
  - **Payment & Shop Reminders:** Create, track, complete, and delete due-date reminders
  - **Backup & Offline Sync:** View queued offline entries and trigger manual sync
  - **Reset All Shop Data:** Two-step `RESET` confirmation modal to clear ledger entries, balances, and local cache
- **Natural Speech Feedback (TTS):** Converts Hinglish prompts and currency figures into clear Hindi Devanagari pronunciation for browser speech synthesis

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (Web Audio API 16 kHz WAV encoder + Web Speech Synthesis TTS) |
| **Voice Transcription** | Wispr Flow REST API (`WISPR_ENDPOINT` / `WISPR_API_KEY`) |
| **Backend** | Node.js, Express.js |
| **Database** | SQLite (`database/dukaan.db`) |
| **Intent & Entity Parsing** | Rule-based multilingual parser (`backend/parser.js`) |
| **Deployment** | Docker & Docker Compose |

---

## Project Structure

```text
Dukaan Bol/
├── backend/
│   ├── routes/
│   │   ├── ledger.js        # Summary, entries, customers, reports, Q&A, reset APIs
│   │   └── voice.js         # /api/voice/transcribe & /api/voice/parse routes
│   ├── db.js                # SQLite database initialization & schema
│   ├── parser.js            # Multilingual transaction & query intent parser
│   ├── parser.test.js       # Parser unit tests
│   ├── server.js            # Express server & static frontend hosting
│   └── wispr.js             # Wispr Flow REST API client
├── public/
│   ├── index.html           # Mobile-first shopkeeper UI & modal windows
│   ├── style.css            # Responsive styling & modal sheets
│   └── app.js               # Audio capture, TTS, offline queue, UI & modals
├── database/
│   └── dukaan.db            # SQLite database file (created/persisted at runtime)
├── .env                     # Environment variables (Wispr Flow key & endpoint)
├── check-key.js             # Utility script to verify API key configuration
├── Dockerfile               # Node.js 24 container build
├── docker-compose.yml       # Docker Compose service configuration
└── package.json
