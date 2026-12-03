import csv
import json
import requests
from PIL import Image

BASE = "http://localhost:8000"
CITY = "Kolkata"
LAT = "22.57"
LNG = "88.36"
GENUINE_PHOTO = "assets/paracetamol_ref.png"
WRONG_PHOTO = "wrong_photo.png"


def load_rows(path):
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def send_verify(qr_payload, seal_code, photo_path=None):
    data = {
        "qr_payload": qr_payload,
        "seal_code": seal_code,
        "city": CITY,
        "lat": LAT,
        "lng": LNG,
    }
    if photo_path is None:
        r = requests.post(f"{BASE}/verify", data=data)
    else:
        with open(photo_path, "rb") as photo:
            r = requests.post(f"{BASE}/verify", data=data, files={"photo": photo})
    return r.json()


def tamper_signature(qr_payload):
    head, sig = qr_payload.rsplit("|", 1)
    new_last = "1" if sig[-1] == "0" else "0"
    return head + "|" + sig[:-1] + new_last


results = []


def run(number, name, expected, result):
    verdict = str(result.get("verdict", "UNKNOWN")).upper()
    ok = verdict == expected
    results.append(ok)
    status = "PASS" if ok else "MISMATCH"
    print(f"{number}. {name}: expected {expected}, got {verdict} -> {status}")
    print("   Response:", json.dumps(result))


def main():
    Image.new("RGB", (400, 300), (200, 30, 30)).save(WRONG_PHOTO)

    b001 = load_rows("printed/B001_manifest.csv")
    b002 = load_rows("printed/B002_manifest.csv")

    # 1. Genuine pack with photo
    row = b001[0]
    run(1, "Genuine pack", "GREEN",
        send_verify(row["qr_payload"], row["seal_code"], GENUINE_PHOTO))

    # 2. No photo
    row = b001[1]
    run(2, "No photo", "AMBER",
        send_verify(row["qr_payload"], row["seal_code"]))

    # 3. Reused seal (row 1 seal used again)
    row = b001[0]
    run(3, "Reused seal", "RED",
        send_verify(row["qr_payload"], row["seal_code"], GENUINE_PHOTO))

    # 4. Forged QR signature
    row = b001[2]
    run(4, "Forged QR signature", "RED",
        send_verify(tamper_signature(row["qr_payload"]), row["seal_code"], GENUINE_PHOTO))

    # 5. Wrong photo
    row = b001[3]
    run(5, "Wrong photo", "RED",
        send_verify(row["qr_payload"], row["seal_code"], WRONG_PHOTO))

    # 6. Recalled batch
    login = requests.post(f"{BASE}/auth/login",
                          data={"username": "maker", "password": "maker123"})
    token = login.json()["access_token"]
    requests.post(f"{BASE}/batches/B002/recall",
                  headers={"Authorization": f"Bearer {token}"})
    row = b002[0]
    run(6, "Recalled batch", "RED",
        send_verify(row["qr_payload"], row["seal_code"], GENUINE_PHOTO))

    print(f"\n{sum(results)} of {len(results)} matched expected results.")


if __name__ == "__main__":
    main()