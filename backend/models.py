from sqlalchemy import Column, Integer, String, Boolean, Float, DateTime, ForeignKey, Text
from db import Base, utcnow

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    username = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)  # manufacturer | distributor | pharmacy | regulator

class Product(Base):
    __tablename__ = "products"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    manufacturer = Column(String)
    reference_image = Column(String)      # path to a photo of the genuine pack
    expected_route = Column(String)       # e.g. "factory,distributor,pharmacy"

class Batch(Base):
    __tablename__ = "batches"
    id = Column(Integer, primary_key=True)
    code = Column(String, unique=True, nullable=False)   # e.g. "B001"
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    recalled = Column(Boolean, default=False)

class Pack(Base):
    __tablename__ = "packs"
    serial = Column(String, primary_key=True)            # e.g. "B001-00001-A1B2C3"
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=False)
    seal_hash = Column(String, nullable=False)           # hash of the seal code (never the plain code)
    seal_used = Column(Boolean, default=False)
    signature = Column(String, nullable=False)           # digital signature (hex)

class LedgerEvent(Base):
    """Journey events. Each row's hash includes the previous row's hash,
    so editing an old row breaks the chain."""
    __tablename__ = "ledger_events"
    id = Column(Integer, primary_key=True)
    serial = Column(String, ForeignKey("packs.serial"), index=True, nullable=False)
    step = Column(String, nullable=False)                # factory | distributor | pharmacy
    location = Column(String, nullable=False)
    ts = Column(String, nullable=False)
    prev_hash = Column(String, nullable=False)
    hash = Column(String, nullable=False)

class ScanLog(Base):
    __tablename__ = "scan_logs"
    id = Column(Integer, primary_key=True)
    serial = Column(String, index=True, nullable=False)
    city = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    created_at = Column(DateTime, default=utcnow)

class Report(Base):
    __tablename__ = "reports"
    id = Column(Integer, primary_key=True)
    serial = Column(String)
    city = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    note = Column(Text)
    photo_path = Column(String)
    created_at = Column(DateTime, default=utcnow)