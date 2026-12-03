import os, uuid
from fastapi import FastAPI, Depends, HTTPException, Form, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.orm import Session

import models  # noqa: registers the tables
from db import engine, Base, get_db
from models import User, Batch, Report
from auth import check_password, make_token, require_role
from services import create_batch, handover
from verify import run_verification
from signing import ensure_keys

# Create the database tables and the signing keys if they don't exist yet
Base.metadata.create_all(bind=engine)
ensure_keys()
os.makedirs("uploads", exist_ok=True)

app = FastAPI(title="MediTrace API")
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_methods=["*"], allow_headers=["*"])

# Turns text into a number, or None if it isn't a number
def _to_float(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None

# ---------- Login ----------
@app.post("/auth/login")
def login(username: str = Form(...), password: str = Form(...),
          db: Session = Depends(get_db)):
    user = db.query(User).filter_by(username=username).first()
    if not user or not check_password(password, user.password_hash):
        raise HTTPException(401, "Bad credentials")
    return {"access_token": make_token(user.username, user.role), "role": user.role}

# ---------- Manufacturer and supply chain ----------
@app.post("/batches")
def new_batch(code: str = Form(...), product_id: int = Form(...), count: int = Form(...),
              user=Depends(require_role("manufacturer")), db: Session = Depends(get_db)):
    try:
        packs = create_batch(db, code, product_id, count)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"batch": code, "packs": packs,
            "note": "Seal codes are shown ONCE. Print them now; only hashes are stored."}

@app.post("/batches/{code}/handover")
def new_handover(code: str, step: str = Form(...), location: str = Form(...),
                 user=Depends(require_role("manufacturer", "distributor", "pharmacy")),
                 db: Session = Depends(get_db)):
    if user["role"] != "manufacturer" and step != user["role"]:
        raise HTTPException(403, "You can only record your own hand-over step")
    try:
        n = handover(db, code, step, location)
    except ValueError as e:
        raise HTTPException(404, str(e))
    return {"recorded_for_packs": n}

@app.post("/batches/{code}/recall")
def recall(code: str, user=Depends(require_role("manufacturer")),
           db: Session = Depends(get_db)):
    b = db.query(Batch).filter_by(code=code).first()
    if not b:
        raise HTTPException(404, "Batch not found")
    b.recalled = True
    db.commit()
    return {"recalled": code}

# Manufacturer dashboard: list every batch and its recall status
@app.get("/batches")
def list_batches(user=Depends(require_role("manufacturer")),
                 db: Session = Depends(get_db)):
    rows = db.query(Batch).order_by(Batch.code).all()
    return [{"code": b.code, "recalled": bool(b.recalled)} for b in rows]

# Public list of recalled batches. The phone saves this for offline checks.
@app.get("/sync/recalled")
def recalled_list(db: Session = Depends(get_db)):
    return [b.code for b in db.query(Batch).filter_by(recalled=True).all()]

# ---------- Public: check a pack ----------
@app.post("/verify")
async def verify(
    qr_payload: str = Form(...),
    seal_code: str = Form(""),
    city: str = Form(""),
    lat: str = Form(""),
    lng: str = Form(""),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    parts = qr_payload.strip().split("|")
    if len(parts) != 3 or parts[0] != "MT":
        raise HTTPException(400, "Malformed QR payload")
    _, serial, sig = parts
    photo_bytes = await photo.read() if photo and photo.filename else None
    return run_verification(db, serial, sig, seal_code.strip() or None, photo_bytes,
                            city or "Unknown", _to_float(lat), _to_float(lng))

# ---------- Public: report a suspect pack ----------
@app.post("/reports")
async def report(
    serial: str = Form(""), city: str = Form(""), lat: str = Form(""), lng: str = Form(""),
    note: str = Form(""), photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    photo_path = None
    if photo and photo.filename:
        photo_path = f"uploads/{uuid.uuid4().hex}.jpg"
        with open(photo_path, "wb") as f:
            f.write(await photo.read())
    r = Report(serial=serial or None, city=city or "Unknown",
               lat=_to_float(lat), lng=_to_float(lng), note=note, photo_path=photo_path)
    db.add(r)
    db.commit()
    return {"report_id": r.id, "message": "Thank you. Report received."}

# ---------- Regulator ----------
@app.get("/reports/hotspots")
def hotspots(user=Depends(require_role("regulator")), db: Session = Depends(get_db)):
    rows = (db.query(Report.city, func.count(Report.id))
              .group_by(Report.city).order_by(func.count(Report.id).desc()).all())
    return [{"city": c, "reports": n} for c, n in rows]