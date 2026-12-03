# MediTrace

Medicine pack verification prototype. It checks a pack through five independent layers and gives one clear verdict: GENUINE, DO NOT USE, or INCONCLUSIVE.

> Prototype using simulated data. Built for Paradigm Shift Hackathon 2026, Team Diamond, Problem Statement 12: Counterfeit Medicine Detection.

## The problem

The WHO reports that at least 1 in 10 medicines in low- and middle-income countries are substandard or falsified (WHO fact sheet, December 2024).

## How it works

| # | Check | What it catches |
|---|---|---|
| 1 | QR signature (ECDSA) | Forged or made-up codes |
| 2 | Supply-chain record (hash chain) | Missing or altered journey steps |
| 3 | Photo match (ORB + RANSAC) | Packs that don't look like the real product |
| 4 | Scan pattern | One code scanned many times or in many cities |
| 5 | Seal code | Refilled or reused packs |

A copied QR code can pass Layer 1, because it's a real copy. Layers 4 and 5 catch it. The scratch seal helps detect cloning, but it cannot guarantee authenticity on its own.

## Verdicts

- **GREEN, GENUINE:** all checks pass.
- **RED, DO NOT USE:** any check fails.
- **AMBER, INCONCLUSIVE:** not enough evidence, for example a blurry photo. The app never guesses "safe."

A real pack that isn't registered with MediTrace shows **"Can't confirm."**

## Screenshots

### Login and manufacturer
![Login](docs/screenshots/01-login.png)
![Batches](docs/screenshots/02-batches.png)

### Scan and verify
![Scan QR](docs/screenshots/03-scan-qr.png)
![GENUINE](docs/screenshots/04-genuine.png)
![Pack journey](docs/screenshots/05-journey.png)
![DO NOT USE](docs/screenshots/06-do-not-use.png)
![INCONCLUSIVE](docs/screenshots/07-inconclusive.png)

### Report and regulator
![Report](docs/screenshots/08-report.png)
![Hotspots](docs/screenshots/09-hotspots.png)

### Phone app
![Phone](docs/screenshots/10-phone.png)

## Tech stack

- **Backend:** Python, FastAPI, SQLAlchemy, SQLite, cryptography (ECDSA), OpenCV (ORB + RANSAC)
- **Frontend:** React, Vite, html5-qrcode, PWA
- **Android app:** Capacitor

## Run the backend
