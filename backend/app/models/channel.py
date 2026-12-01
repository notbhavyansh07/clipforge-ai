import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import Column, String, DateTime, Text, Boolean, JSON
from backend.app.core.database import Base
from cryptography.fernet import Fernet


def _encrypt_token(token: str, key: bytes) -> bytes:
    """Encrypt a refresh token using Fernet."""
    f = Fernet(key)
    return f.encrypt(token.encode())


def _decrypt_token(encrypted: bytes, key: bytes) -> str:
    """Decrypt a refresh token using Fernet."""
    f = Fernet(key)
    return f.decrypt(encrypted).decode()


class Channel(Base):
    __tablename__ = "channels"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    platform = Column(String(50), default="youtube")  # youtube, instagram, tiktok
    channel_title = Column(String(255), nullable=True)
    channel_id = Column(String(255), nullable=True)
    niche = Column(String(100), nullable=True)  # e.g., "gaming", "tech", "entertainment"
    access_token = Column(Text, nullable=True)
    refresh_token_enc = Column(Text, nullable=True)  # encrypted
    token_expiry = Column(DateTime, nullable=True)
    is_active = Column(Boolean, default=True)
    daily_slots_json = Column(JSON, nullable=True)  # {"1": "13:30", "2": "18:00", "3": "21:30"}
    instagram_account_id = Column(String(128), nullable=True)  # IG Business Account ID
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    @property
    def refresh_token(self) -> Optional[str]:
        if self.refresh_token_enc:
            key = __import__("os").getenv("FERNET_KEY", "").encode()
            if key:
                try:
                    return _decrypt_token(self.refresh_token_enc, key)
                except Exception:
                    pass
        return None

    @refresh_token.setter
    def refresh_token(self, value: Optional[str]):
        key = __import__("os").getenv("FERNET_KEY", "").encode()
        if key and value:
            self.refresh_token_enc = _encrypt_token(value, key)
        else:
            self.refresh_token_enc = None

