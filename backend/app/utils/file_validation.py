"""Secure upload file validation, formula-injection sanitization, and temporary file lifecycle."""

from __future__ import annotations

import hashlib
import os
import tempfile
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from fastapi import UploadFile

from app.utils.error_handlers import ValidationError

ALLOWED_EXTENSIONS = {".csv", ".xlsx"}
ALLOWED_MIME_TYPES = {
    ".csv": {
        "text/csv",
        "application/csv",
        "text/plain",
        "application/vnd.ms-excel",
        "application/octet-stream",
    },
    ".xlsx": {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/octet-stream",
    },
}

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_filename(filename: str | None) -> str:
    """Strip directory traversal components and validate filename presence."""
    if not filename or not filename.strip():
        raise ValidationError("Uploaded file must have a valid filename.")
    clean_name = Path(filename.strip()).name
    if not clean_name or clean_name in {".", ".."}:
        raise ValidationError("Invalid uploaded filename.")
    return clean_name


def validate_upload_metadata(
    filename: str | None,
    content_type: str | None,
    size_bytes: int,
    max_size_bytes: int,
) -> tuple[str, str]:
    """Validate extension, MIME type, and file size before processing."""
    clean_name = sanitize_filename(filename)
    ext = Path(clean_name).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(
            f"Unsupported file format '{ext or 'unknown'}'. Allowed formats: .csv, .xlsx.",
            details={"allowed_extensions": sorted(ALLOWED_EXTENSIONS)},
        )

    if size_bytes <= 0:
        raise ValidationError("Uploaded file is empty.")

    if size_bytes > max_size_bytes:
        raise ValidationError(
            f"File size ({size_bytes} bytes) exceeds maximum allowed limit ({max_size_bytes} bytes)."
        )

    normalized_mime = (content_type or "application/octet-stream").split(";")[0].strip().lower()
    if normalized_mime and normalized_mime not in ALLOWED_MIME_TYPES[ext]:
        raise ValidationError(
            f"Invalid MIME type '{normalized_mime}' for {ext} file.",
            details={"allowed_mime_types": sorted(ALLOWED_MIME_TYPES[ext])},
        )

    return clean_name, ext.lstrip(".")


def compute_sha256(data: bytes) -> str:
    """Compute SHA-256 hex digest of uploaded bytes for duplicate detection."""
    return hashlib.sha256(data).hexdigest()


def sanitize_cell_text(value: object) -> str:
    """Neutralize spreadsheet formula-injection payloads in text cells without executing them."""
    if value is None:
        return ""
    text = str(value).strip()
    if text.startswith(FORMULA_PREFIXES):
        # Strip leading formula trigger so downstream exports/AI prompts never execute or interpret formulas
        return text.lstrip("=+-@\t\r ").strip()
    return text


@contextmanager
def temporary_upload_file(content: bytes, suffix: str) -> Iterator[Path]:
    """Write uploaded bytes to an isolated temp file and guarantee cleanup afterwards."""
    tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=f".{suffix.lstrip('.')}")
    tmp_path = Path(tmp_file.name)
    try:
        tmp_file.write(content)
        tmp_file.flush()
        tmp_file.close()
        yield tmp_path
    finally:
        try:
            if not tmp_file.closed:
                tmp_file.close()
        except OSError:
            pass
        try:
            if tmp_path.exists():
                os.unlink(tmp_path)
        except OSError:
            pass


async def read_and_validate_upload(
    upload_file: UploadFile,
    *,
    max_size_bytes: int,
) -> tuple[str, str, bytes, str]:
    """Read UploadFile bytes safely, enforce size/type checks, and return (filename, fmt, bytes, sha256)."""
    content = await upload_file.read(max_size_bytes + 1)
    if len(content) > max_size_bytes:
        raise ValidationError(
            f"Uploaded file exceeds maximum allowed size of {max_size_bytes // (1024 * 1024)} MB."
        )
    clean_name, file_format = validate_upload_metadata(
        upload_file.filename,
        upload_file.content_type,
        len(content),
        max_size_bytes,
    )
    # Basic ZIP magic-byte sanity check for .xlsx (PK\x03\x04) and prevent .xlsm macro archives
    if file_format == "xlsx" and not content.startswith(b"PK"):
        raise ValidationError("Invalid XLSX file structure.")

    return clean_name, file_format, content, compute_sha256(content)
