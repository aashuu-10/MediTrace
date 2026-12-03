import hashlib, hmac, os
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

SECRET = os.getenv("MT_SECRET", "dev-only-change-me")  # a secret key for login tokens
ITER = 200_000  # how hard it is to guess a password (higher = safer, slower)
bearer = HTTPBearer()

# Turns a password into a scrambled form that can be stored safely
def hash_password(pw: str) -> str:
    salt = os.urandom(16).hex()
    h = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), ITER).hex()
    return f"{salt}${h}"

# Checks a typed password against the stored scrambled form
def check_password(pw: str, stored: str) -> bool:
    salt, h = stored.split("$")
    test = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), ITER).hex()
    return hmac.compare_digest(test, h)

# Creates a login token that lasts 8 hours
def make_token(username: str, role: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=8)
    return jwt.encode({"sub": username, "role": role, "exp": exp}, SECRET, algorithm="HS256")

# Used on protected API routes. Only allows users with one of the given roles.
def require_role(*roles):
    def checker(creds: HTTPAuthorizationCredentials = Depends(bearer)):
        try:
            payload = jwt.decode(creds.credentials, SECRET, algorithms=["HS256"])
        except jwt.PyJWTError:
            raise HTTPException(401, "Invalid or expired token")
        if payload["role"] not in roles:
            raise HTTPException(403, "Your role cannot do this")
        return payload
    return checker