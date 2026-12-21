# CheckFirst — AI scam-message triage

Paste a suspicious WhatsApp/SMS/email message. CheckFirst scores it 0–100 and,
more importantly, shows **why**: evidence-quoted safety signals, link/domain
analysis, the words the text model weighed, and concrete next actions.
Built for ForgeHacks December 2026, AI + Cybersecurity track.

## Why
In Indonesia, bank-OTP phishing, fake-courier APKs, and prize scams arrive
daily — often to parents and grandparents. A score alone doesn't teach
anything; evidence does. And nobody should paste a private message (maybe
containing an OTP) into a cloud AI to check it.

## How it works (honest AI)
- **Text model:** multinomial Naive Bayes trained in-browser at load on a
  small embedded labelled corpus (English + Indonesian scam/legit messages).
  Per-word log-odds are shown, so the model is explainable.
- **Safety signals:** deterministic checks a word model can't see — OTP /
  password / seed-phrase requests, APK pushes, urgency threats, transfer-fee
  asks, prize bait, secrecy, ID requests.
- **Link analysis:** official-domain allowlist for major Indonesian/global
  brands, lookalike detection via Levenshtein edit distance, shorteners,
  raw IPs, punycode, throwaway TLDs, subdomain tricks.
- **Redacted report:** one-click copy/download with OTPs, phone and account
  numbers auto-hidden — safe to forward as a warning or bank report.

No LLM, no API key, no network. Vanilla HTML/CSS/JS, zero dependencies,
fully offline. It is a triage aid, not a guarantee: always verify money or
credential requests through official channels you find yourself.

## Run
Open `index.html` in any browser (or serve the folder statically).
Presets: `?preset=bank|courier|prize|legit`.

## Tests
`node tests/logic.test.js` — 16 tests (scam/legit separation, domain
lookalikes, redaction, report, score bounds).

## AI disclosure
Built solo by Fahrezi Galib, college student in Indonesia, during the
ForgeHacks build window, with the Muse AI coding agent — disclosed here.
The AI inside the product is the Naive Bayes classifier described above;
no external AI service is called.

MIT License.
