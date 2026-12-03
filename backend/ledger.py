import json
from datetime import datetime, timezone
from models import LedgerEvent
from signing import sha256

GENESIS = "0" * 64  # the starting value for the first entry of every pack

# Builds the fingerprint for one journey entry
def _hash(prev, serial, step, location, ts):
    body = json.dumps(
        {"prev": prev, "serial": serial, "step": step, "loc": location, "ts": ts},
        sort_keys=True,
    )
    return sha256(body)

# Adds a new journey entry (for example "distributor" or "pharmacy") to a pack
def append_event(db, serial, step, location):
    last = (db.query(LedgerEvent).filter_by(serial=serial)
              .order_by(LedgerEvent.id.desc()).first())
    prev = last.hash if last else GENESIS
    ts = datetime.now(timezone.utc).isoformat()
    ev = LedgerEvent(serial=serial, step=step, location=location, ts=ts,
                     prev_hash=prev, hash=_hash(prev, serial, step, location, ts))
    db.add(ev)
    db.commit()
    return ev

# Re-checks every entry for a pack. Returns (True, entries) if nothing was edited.
def check_chain(db, serial):
    events = (db.query(LedgerEvent).filter_by(serial=serial)
                .order_by(LedgerEvent.id).all())
    prev = GENESIS
    for e in events:
        if e.prev_hash != prev or _hash(e.prev_hash, e.serial, e.step, e.location, e.ts) != e.hash:
            return False, events
        prev = e.hash
    return True, events