import hashlib
import os
import shutil
from typing import Optional
from backend.app.core.config import settings


class ObjectStorageService:
    """Local persistent clips storage with optional S3/R2 upload."""

    @classmethod
    def ensure_clip_local(cls, clip_id: str, preferred_path: Optional[str] = None) -> Optional[str]:
        """Return a local clip path, restoring it from configured object storage if needed."""
        if preferred_path and not preferred_path.startswith(("http://", "https://")) and os.path.isfile(preferred_path):
            return preferred_path
        destination = os.path.join(settings.CLIPS_DIR, f"{clip_id}.mp4")
        if os.path.isfile(destination):
            return destination
        if not (settings.S3_ENDPOINT_URL and settings.S3_BUCKET and settings.S3_ACCESS_KEY and settings.S3_SECRET_KEY):
            return None
        try:
            import boto3
            os.makedirs(os.path.dirname(destination) or ".", exist_ok=True)
            client = boto3.client(
                "s3",
                endpoint_url=settings.S3_ENDPOINT_URL,
                aws_access_key_id=settings.S3_ACCESS_KEY,
                aws_secret_access_key=settings.S3_SECRET_KEY,
                region_name=settings.S3_REGION or "auto",
            )
            client.download_file(settings.S3_BUCKET, f"clips/{clip_id}.mp4", destination)
            return destination if os.path.isfile(destination) else None
        except Exception as exc:
            print(f"[ObjectStorage] Clip restore failed for {clip_id}: {exc}")
            return None

    @staticmethod
    def hash_file(path: str) -> Optional[str]:
        if not path or not os.path.exists(path):
            return None
        digest = hashlib.sha256()
        with open(path, "rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    @classmethod
    def persist_clip(cls, source_path: str, clip_id: str) -> dict:
        os.makedirs(settings.CLIPS_DIR, exist_ok=True)
        dest_mp4 = os.path.join(settings.CLIPS_DIR, f"{clip_id}.mp4")
        if os.path.abspath(source_path) != os.path.abspath(dest_mp4):
            shutil.copy2(source_path, dest_mp4)

        public_url = f"/static/clips/{clip_id}.mp4"
        remote_url = cls._maybe_upload(dest_mp4, f"clips/{clip_id}.mp4")
        return {
            "local_path": dest_mp4,
            "public_url": remote_url or public_url,
            "mp4_hash": cls.hash_file(dest_mp4),
        }

    @classmethod
    def persist_thumbnail(cls, source_path: str, clip_id: str) -> dict:
        os.makedirs(settings.CLIPS_DIR, exist_ok=True)
        dest = os.path.join(settings.CLIPS_DIR, f"{clip_id}_thumb.jpg")
        if os.path.exists(source_path) and os.path.abspath(source_path) != os.path.abspath(dest):
            shutil.copy2(source_path, dest)
        remote_url = cls._maybe_upload(dest, f"thumbs/{clip_id}_thumb.jpg") if os.path.exists(dest) else None
        return {
            "local_path": dest if os.path.exists(dest) else source_path,
            "public_url": remote_url or f"/static/clips/{clip_id}_thumb.jpg",
        }

    @staticmethod
    def _maybe_upload(local_path: str, key: str) -> Optional[str]:
        endpoint = settings.S3_ENDPOINT_URL
        bucket = settings.S3_BUCKET
        access = settings.S3_ACCESS_KEY
        secret = settings.S3_SECRET_KEY
        if not (endpoint and bucket and access and secret and os.path.exists(local_path)):
            return None
        try:
            import boto3
            client = boto3.client(
                "s3",
                endpoint_url=endpoint,
                aws_access_key_id=access,
                aws_secret_access_key=secret,
                region_name=settings.S3_REGION or "auto",
            )
            extra = {"ContentType": "video/mp4" if key.endswith(".mp4") else "image/jpeg"}
            client.upload_file(local_path, bucket, key, ExtraArgs=extra)
            public_base = settings.S3_PUBLIC_BASE_URL.rstrip("/") if settings.S3_PUBLIC_BASE_URL else f"{endpoint.rstrip('/')}/{bucket}"
            return f"{public_base}/{key}"
        except Exception as exc:
            print(f"[ObjectStorage] Upload skipped: {exc}")
            return None
