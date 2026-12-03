import csv, os
import cv2
import numpy as np
import qrcode
from db import engine, Base, SessionLocal
from models import User, Product, Batch
from auth import hash_password
from services import create_batch, handover

# Draws a fake "genuine" pack picture. Replace it with a real pack photo later.
def make_reference(path):
    rng = np.random.default_rng(1)
    img = np.full((600, 800, 3), 255, np.uint8)
    cv2.rectangle(img, (40, 40), (760, 560), (30, 120, 200), -1)
    cv2.putText(img, "PARACETAMOL", (80, 200), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (255, 255, 255), 4)
    cv2.putText(img, "500 mg  10 tablets", (80, 300), cv2.FONT_HERSHEY_SIMPLEX, 1.2, (255, 255, 255), 3)
    cv2.circle(img, (650, 450), 60, (0, 200, 120), -1)
    cv2.rectangle(img, (100, 400), (300, 500), (255, 255, 0), 4)
    for _ in range(300):  # random dots give the photo checker more detail to match
        x, y = rng.integers(60, 740), rng.integers(60, 540)
        color = tuple(int(c) for c in rng.integers(0, 255, 3))
        cv2.circle(img, (int(x), int(y)), int(rng.integers(2, 7)), color, -1)
    cv2.imwrite(path, img)

# Saves a list of packs: a CSV (serial, seal code, QR text) and one QR image per pack
def save_printout(batch_code, issued):
    os.makedirs("printed", exist_ok=True)
    with open(f"printed/{batch_code}_manifest.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["serial", "seal_code", "qr_payload"])
        w.writeheader()
        for item in issued:
            w.writerow({"serial": item["serial"], "seal_code": item["seal_code"],
                        "qr_payload": item["qr"]})
            qrcode.make(item["qr"]).save(f"printed/{item['serial']}.png")

def main():
    Base.metadata.create_all(bind=engine)
    os.makedirs("assets", exist_ok=True)
    db = SessionLocal()

    # 1. Test users
    if db.query(User).count() == 0:
        for name, pw, role in [("maker", "maker123", "manufacturer"),
                               ("distro", "distro123", "distributor"),
                               ("pharma", "pharma123", "pharmacy"),
                               ("regulator", "reg123", "regulator")]:
            db.add(User(username=name, password_hash=hash_password(pw), role=role))
        db.commit()

    # 2. One sample medicine
    if db.query(Product).count() == 0:
        ref = "assets/paracetamol_ref.png"
        make_reference(ref)
        db.add(Product(id=1, name="Paracetamol 500mg", manufacturer="Demo Pharma",
                       reference_image=ref,
                       expected_route="factory,distributor,pharmacy"))
        db.commit()

    # 3. Batch B001: a complete journey (factory, distributor, pharmacy)
    if not db.query(Batch).filter_by(code="B001").first():
        save_printout("B001", create_batch(db, "B001", 1, 5))
        handover(db, "B001", "distributor", "Mumbai Hub")
        handover(db, "B001", "pharmacy", "Jalpaiguri Pharmacy")

    # 4. Batch B002: distributor step skipped on purpose, to test the "missing step" warning
    if not db.query(Batch).filter_by(code="B002").first():
        save_printout("B002", create_batch(db, "B002", 1, 5))
        handover(db, "B002", "pharmacy", "Siliguri Pharmacy")

    db.close()
    print("Seeded. Logins: maker/maker123, distro/distro123, pharma/pharma123, regulator/reg123")

if __name__ == "__main__":
    main()