"""
DriveGuard AI — DVR Credential Encryption Helper (stdlib Encrypt-then-MAC)
Encrypts DVR passwords at rest without adding external pip dependencies.

Key source priority:
  1. DVR_CREDENTIAL_KEY environment variable (recommended in production)
  2. settings.JWT_SECRET with domain-separated PBKDF2-HMAC-SHA256 derivation

Format: enc:v1$<nonce_b64>$<ciphertext_b64>$<hmac_b64>
"""
import base64
import hashlib
import hmac
import os
import secrets

from backend.app.core.config import settings

_ENVELOPE_PREFIX = "enc:v1$"
_PBKDF2_ITERATIONS = 100_000


def _derive_keys(salt: bytes) -> tuple[bytes, bytes]:
    master = (os.getenv("DVR_CREDENTIAL_KEY") or settings.JWT_SECRET).encode("utf-8")
    material = hashlib.pbkdf2_hmac(
        "sha256",
        b"driveguard-dvr-credentials:" + master,
        salt,
        _PBKDF2_ITERATIONS,
        dklen=64,
    )
    return material[:32], material[32:]


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(8, "big")).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a secret string using Encrypt-then-MAC (SHA-256 CTR + HMAC-SHA256)."""
    if not plaintext:
        return ""
    nonce = secrets.token_bytes(16)
    enc_key, mac_key = _derive_keys(nonce)
    raw = plaintext.encode("utf-8")
    stream = _keystream(enc_key, nonce, len(raw))
    ciphertext = bytes(a ^ b for a, b in zip(raw, stream))
    tag = hmac.new(mac_key, b"v1" + nonce + ciphertext, hashlib.sha256).digest()
    return (
        f"{_ENVELOPE_PREFIX}"
        f"{base64.urlsafe_b64encode(nonce).decode('ascii')}$"
        f"{base64.urlsafe_b64encode(ciphertext).decode('ascii')}$"
        f"{base64.urlsafe_b64encode(tag).decode('ascii')}"
    )


def decrypt_secret(stored: str) -> str:
    """Decrypt a secret envelope created by encrypt_secret()."""
    if not stored:
        return ""
    if not stored.startswith(_ENVELOPE_PREFIX):
        # Legacy plaintext fallback (re-encrypted on next update)
        return stored

    body = stored[len(_ENVELOPE_PREFIX):]
    parts = body.split("$")
    if len(parts) != 3:
        raise ValueError("Stored DVR credential envelope is malformed")

    try:
        nonce = base64.urlsafe_b64decode(parts[0].encode("ascii"))
        ciphertext = base64.urlsafe_b64decode(parts[1].encode("ascii"))
        expected_tag = base64.urlsafe_b64decode(parts[2].encode("ascii"))
    except Exception as exc:
        raise ValueError("Stored DVR credential envelope cannot be decoded") from exc

    enc_key, mac_key = _derive_keys(nonce)
    actual_tag = hmac.new(mac_key, b"v1" + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(actual_tag, expected_tag):
        raise ValueError(
            "Unable to decrypt DVR password. Check DVR_CREDENTIAL_KEY / JWT_SECRET configuration."
        )

    stream = _keystream(enc_key, nonce, len(ciphertext))
    plaintext = bytes(a ^ b for a, b in zip(ciphertext, stream))
    return plaintext.decode("utf-8")


def is_encrypted(stored: str) -> bool:
    return bool(stored) and stored.startswith(_ENVELOPE_PREFIX)
