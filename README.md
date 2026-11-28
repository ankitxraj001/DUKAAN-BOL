# DUKAAN BOL

**Dukaan Bol** is a voice-first business assistant for small Indian kirana shopkeepers. It helps them record daily sales, customer credit (udhaar), expenses, and received payments by speaking naturally in Hindi, Telugu, English, or Hinglish.

Instead of typing into a complicated app, a shopkeeper can simply say:

> “Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar.”

Dukaan Bol understands the entry, asks for confirmation, saves it in a digital ledger, and tracks the pending payment.

## PROBLEM

Small kirana shopkeepers often maintain sales and customer credit in paper notebooks. This can lead to:

- Missed sales entries
- Calculation mistakes
- Forgotten customer dues
- Time-consuming end-of-day accounting
- Difficulty tracking cash, UPI, and udhaar separately

Dukaan Bol solves this by turning natural voice input into a structured digital ledger.

## SOLUTION

Dukaan Bol lets a shopkeeper speak naturally and instantly record business transactions.

The app supports:

- Sales entries
- Customer credit / udhaar entries
- Expense entries
- Payment received updates
- Voice questions about daily sales and pending dues
- Daily business summary

### Example voice flow

1. The shopkeeper taps the microphone.
2. The shopkeeper says: “Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar.”
3. Dukaan Bol extracts:
   - Customer: Sharma uncle
   - Item: Chawal
   - Quantity: 2 kg
   - Amount: ₹480
   - Payment type: Udhaar
   - Status: Pending
4. The app asks: “Sharma uncle ko 2 kg chawal, 480 rupaye udhaar. Sahi hai?”
5. The shopkeeper confirms.
6. The app saves the entry and updates Sharma uncle’s pending balance.

## Features

- Voice-first transaction recording
- Support for Hindi, Telugu, English, and Hinglish
- Confirmation before saving an entry
- Digital sales ledger
- Customer credit tracking
- Pending payment tracking
- Expense recording
- Payment received updates
- Daily sales summary
- Simple mobile-friendly interface

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Voice input | Browser Web Speech API |
| Backend | Python FastAPI |
| Database | SQLite |
| AI extraction | Rule-based extraction / optional LLM API |
| Deployment | Docker Compose |

## Project Structure

```text
dukaan-bol/
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── backend/
│   ├── main.py
│   ├── database.py
│   ├── ai.py
│   ├── requirements.txt
│   └── Dockerfile
├── .env.example
├── .gitignore
├── README.md
└── compose.yaml
```

## How to Run

### 1. Clone the repository

```bash
git clone [https://github.com/your-username/dukaan-bol.git](https://github.com/your-username/dukaan-bol.git)
cd dukaan-bol
```

### 2. Create environment file

Copy `.env.example` and create a `.env` file:

```bash
cp .env.example .env
```

Add your API key if required:

```env
OPENAI_API_KEY=your_api_key_here
```

The app should still start and show its main screen even if no API key is set.

### 3. Start with Docker Compose

```bash
docker compose up
```

Then open:

```text
http://localhost:8000
```

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/extract` | Converts spoken text into structured transaction data |
| POST | `/save-entry` | Saves a confirmed sale, udhaar, expense, or payment |
| GET | `/today-summary` | Returns today’s sales, cash, UPI, and pending udhaar |
| GET | `/customers` | Returns customer pending balances |
| POST | `/mark-paid` | Marks a customer payment as received |

## Voice Commands

You can try commands such as:

```text
Sharma uncle ko 2 kg chawal diye, 480 rupaye udhaar.
```

```text
Do kilo aata, 120 rupaye, cash.
```

```text
Aaj kitna bikri hua?
```

```text
Kiske paise pending hain?
```

```text
Sharma uncle ne 480 rupaye de diye.
```

```text
Aaj ka summary sunao.
```

## Error Handling

Dukaan Bol is designed for real shop conditions.

- If speech is unclear, it asks the user to repeat.
- If an amount is uncertain, it asks for confirmation.
- If customer details are missing, it asks a follow-up question.
- If there is no internet, entries are saved locally and synced later.
- Customer data is private and is not shared without user confirmation.

## Future Improvements

- Better Telugu and Hindi accent support
- Offline-first voice recognition
- WhatsApp payment reminders
- Inventory low-stock alerts
- Multi-user access for shop staff
- Advanced business reports

## Team

- ANKIT KUAMR RAJ
- RAHUL HEMBRAM
- SHRUTI KUMARI
- Team SORA

## Hackathon

Built for **India Runs on Voice — Scaler × Wispr Flow Hackathon**.
