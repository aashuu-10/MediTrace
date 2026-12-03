import secrets, string
from models import Product, Batch, Pack
from signing import sign_pack, sha256
from ledger import append_event

# Makes a random 12-character seal code, such as "K7QX2M9PD4TA"
def _seal_code() -> str:
    alphabet = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(12))

# Creates a batch: one signed QR and one seal code for each pack.
# The seal codes are returned only once, so they can be printed.
def create_batch(db, code, product_id, count):
    if not db.get(Product, product_id):
        raise ValueError("Unknown product")
    if db.query(Batch).filter_by(code=code).first():
        raise ValueError("Batch already exists")

    batch = Batch(code=code, product_id=product_id, recalled=False)
    db.add(batch)
    db.flush()

    issued = []
    for i in range(count):
        serial = f"{code}-{i+1:05d}-{secrets.token_hex(3).upper()}"
        seal = _seal_code()
        sig = sign_pack(serial, code, product_id)
        db.add(Pack(serial=serial, batch_id=batch.id,
                    seal_hash=sha256(seal), signature=sig))
        issued.append({"serial": serial, "seal_code": seal, "qr": f"MT|{serial}|{sig}"})
    db.commit()

    # Every new pack starts its journey at the factory
    for item in issued:
        append_event(db, item["serial"], "factory", "Factory")
    return issued

# Records a hand-over (distributor or pharmacy) for every pack in a batch
def handover(db, batch_code, step, location):
    batch = db.query(Batch).filter_by(code=batch_code).first()
    if not batch:
        raise ValueError("Batch not found")
    packs = db.query(Pack).filter_by(batch_id=batch.id).all()
    for p in packs:
        append_event(db, p.serial, step, location)
    return len(packs)