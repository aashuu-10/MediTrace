import hashlib, os
from functools import lru_cache
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.exceptions import InvalidSignature

KEY_DIR = "keys"
PRIV_PATH = os.path.join(KEY_DIR, "manufacturer_private.pem")
PUB_PATH = os.path.join(KEY_DIR, "manufacturer_public.pem")

# Creates the manufacturer's key pair the first time it's needed
def ensure_keys():
    os.makedirs(KEY_DIR, exist_ok=True)
    if os.path.exists(PRIV_PATH):
        return
    key = ec.generate_private_key(ec.SECP256R1())
    with open(PRIV_PATH, "wb") as f:
        f.write(key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        ))
    with open(PUB_PATH, "wb") as f:
        f.write(key.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        ))

@lru_cache
def _priv():
    ensure_keys()
    with open(PRIV_PATH, "rb") as f:
        return serialization.load_pem_private_key(f.read(), password=None)

@lru_cache
def _pub():
    ensure_keys()
    with open(PUB_PATH, "rb") as f:
        return serialization.load_pem_public_key(f.read())

# Turns text into a fingerprint (SHA-256 hash)
def sha256(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()

def _msg(serial, batch_code, product_id) -> bytes:
    return f"{serial}|{batch_code}|{product_id}".encode()

# Factory side: signs a pack's details with the PRIVATE key
def sign_pack(serial, batch_code, product_id) -> str:
    return _priv().sign(_msg(serial, batch_code, product_id), ec.ECDSA(hashes.SHA256())).hex()

# App side: checks the signature with the PUBLIC key
def verify_pack_signature(serial, batch_code, product_id, sig_hex) -> bool:
    try:
        _pub().verify(bytes.fromhex(sig_hex), _msg(serial, batch_code, product_id),
                      ec.ECDSA(hashes.SHA256()))
        return True
    except (InvalidSignature, ValueError):
        return False