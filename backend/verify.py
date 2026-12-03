from datetime import timedelta
from db import utcnow
from models import Pack, Batch, Product, ScanLog
from signing import verify_pack_signature, sha256
from ledger import check_chain
from vision import match_score

PASS, WARN, FAIL, SKIP = "pass", "warn", "fail", "skip"
POINTS = {PASS: 20, WARN: 10, FAIL: 0}

def _layer(n, name, status, detail):
    return {"id": n, "name": name, "status": status, "detail": detail}

# Returns the first detail message with the given status (used for the summary)
def _first(layers, status, default=""):
    return next((l["detail"] for l in layers if l["status"] == status), default)

def run_verification(db, serial, sig, seal_code, photo_bytes, city, lat, lng):
    pack = db.get(Pack, serial)
    if pack is None:
        return {"verdict": "RED", "score": 0, "summary": "Code not found in registry",
                "layers": [], "journey": []}

    batch = db.get(Batch, pack.batch_id)
    product = db.get(Product, batch.product_id)
    layers = []

    # ---- Check 4: scan pattern (record this scan, then count recent scans)
    db.add(ScanLog(serial=serial, city=city, lat=lat, lng=lng))
    db.flush()
    since = utcnow() - timedelta(hours=24)
    recent = db.query(ScanLog).filter(ScanLog.serial == serial,
                                      ScanLog.created_at >= since).all()
    cities = {s.city for s in recent if s.city and s.city != "Unknown"}
    n = len(recent)
    if n >= 10 or len(cities) >= 3:
        layers.append(_layer(4, "Scan pattern", FAIL,
                             f"Scanned {n} times in 24h across {len(cities)} city(ies)"))
    elif n >= 4 or len(cities) == 2:
        layers.append(_layer(4, "Scan pattern", WARN,
                             f"Unusual: {n} scans in 24h, {len(cities)} city(ies)"))
    else:
        layers.append(_layer(4, "Scan pattern", PASS, "Normal scan activity"))

    # ---- Check 1: QR signature (was this code made by the manufacturer?)
    if verify_pack_signature(serial, batch.code, product.id, sig):
        layers.append(_layer(1, "QR signature", PASS, "Signed by manufacturer"))
    else:
        layers.append(_layer(1, "QR signature", FAIL,
                             "Signature invalid: not issued by the manufacturer"))

    # ---- Check 2: supply-chain record (is the journey complete and unedited?)
    intact, events = check_chain(db, serial)
    journey = [{"step": e.step, "location": e.location, "time": e.ts} for e in events]
    if not intact:
        layers.append(_layer(2, "Supply chain", FAIL,
                             "Journey record was altered (hash chain broken)"))
    else:
        steps = [e.step for e in events]
        expected = product.expected_route.split(",")
        missing = [s for s in expected if s not in steps]
        if missing:
            layers.append(_layer(2, "Supply chain", WARN, f"Missing step: {', '.join(missing)}"))
        elif steps != expected:
            layers.append(_layer(2, "Supply chain", WARN, "Hand-overs out of order"))
        else:
            layers.append(_layer(2, "Supply chain", PASS, "Full journey recorded"))

    # ---- Check 3: photo vs the real packaging design
    if photo_bytes:
        try:
            score = match_score(product.reference_image, photo_bytes)
            if score >= 50:
                layers.append(_layer(3, "Photo match", PASS,
                                     f"Packaging matches genuine design ({score}%)"))
            elif score >= 25:
                layers.append(_layer(3, "Photo match", WARN,
                                     f"Inconclusive ({score}%): retake in good light"))
            else:
                layers.append(_layer(3, "Photo match", FAIL,
                                     f"Packaging differs from genuine design ({score}%)"))
        except ValueError:
            layers.append(_layer(3, "Photo match", WARN, "Photo unreadable: please retake"))
    else:
        layers.append(_layer(3, "Photo match", SKIP, "No photo provided"))

    # ---- Check 5: one-time seal code (has this seal been used before?)
    if seal_code:
        if sha256(seal_code.upper()) != pack.seal_hash:
            layers.append(_layer(5, "Seal code", FAIL, "Seal code is wrong"))
        elif pack.seal_used:
            layers.append(_layer(5, "Seal code", FAIL,
                                 "Seal already used: pack refilled or cloned"))
        else:
            pack.seal_used = True
            layers.append(_layer(5, "Seal code", PASS, "Seal valid (now marked used)"))
    else:
        layers.append(_layer(5, "Seal code", SKIP, "No seal code entered"))

    # ---- Trust score: average of the checks that actually ran
    applicable = [l for l in layers if l["status"] != SKIP]
    score = round(100 * sum(POINTS[l["status"]] for l in applicable) / (20 * len(applicable)))
    statuses = {l["status"] for l in layers}

    # ---- Final verdict. Never says "safe" unless every check passed.
    if batch.recalled:
        verdict, summary = "RED", "Batch recalled by the manufacturer"
    elif FAIL in statuses:
        verdict, summary = "RED", _first(layers, FAIL)
    elif WARN in statuses:
        verdict, summary = "AMBER", _first(layers, WARN)
    elif not (photo_bytes and seal_code):
        verdict, summary = "AMBER", "Partial check: add a photo and seal code for a full verdict"
    else:
        verdict, summary = "GREEN", "All checks passed"

    db.commit()
    return {"verdict": verdict, "score": score, "summary": summary, "layers": layers,
            "journey": journey, "product": product.name, "batch": batch.code}