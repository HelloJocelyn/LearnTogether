import base64
import json
import logging
import os
import uuid
from pathlib import Path
from typing import Any, Optional

from .checkin_config import resolve_daily_hero_openai_api_key

logger = logging.getLogger("uvicorn.error")

_BACKEND_ROOT = Path(__file__).resolve().parent.parent
PRACTICE_DIR = Path(os.getenv("PRACTICE_IMAGE_DIR", str(_BACKEND_ROOT / "data" / "practice_images")))

_EXT_BY_TYPE = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
}

MAX_BYTES = 12 * 1024 * 1024


def path_for_stored_filename(name: str) -> Path:
  PRACTICE_DIR.mkdir(parents=True, exist_ok=True)
  return PRACTICE_DIR / name


def save_practice_image(*, content_type: Optional[str], data: bytes) -> str:
  if not data:
    raise ValueError("image is empty")
  if len(data) > MAX_BYTES:
    raise ValueError("image too large (max 12MB)")
  ct = (content_type or "").split(";")[0].strip().lower()
  if ct not in _EXT_BY_TYPE:
    raise ValueError("image must be JPEG, PNG, or WebP (convert HEIC to JPEG first)")
  filename = f"{uuid.uuid4().hex}{_EXT_BY_TYPE[ct]}"
  path_for_stored_filename(filename).write_bytes(data)
  return filename


def delete_practice_image(filename: Optional[str]) -> None:
  if not filename:
    return
  try:
    path_for_stored_filename(filename).unlink(missing_ok=True)
  except OSError:
    pass


_SYSTEM_PROMPT = (
  "You are a patient tutor reviewing a photo of a student's finished exercise set. "
  "Read the questions and the student's handwritten or typed answers. "
  "If the photo contains printed answers or a marking, use them; otherwise judge correctness yourself. "
  "Reply in the language the exercises are written in, unless a language is requested. "
  "Return strict JSON only with keys: "
  "subject (string, short), "
  "summary (string, 1-3 sentences overall assessment), "
  "total_questions (integer or null), "
  "correct_count (integer or null), "
  "score_percent (integer 0-100 or null), "
  "mistakes (array of objects: question (string), student_answer (string), "
  "correct_answer (string), explanation (string)), "
  "weak_points (array of short strings), "
  "suggestions (array of short, actionable strings). "
  "If the image is unreadable or is not an exercise set, set summary to say so and leave the rest empty or null. "
  "Never invent questions that are not visible."
)


def analyze_practice_image(*, data: bytes, content_type: str, language: str = "") -> dict[str, Any]:
  """Send the photo to an OpenAI vision model and return the parsed analysis dict."""
  from openai import OpenAI

  api_key = resolve_daily_hero_openai_api_key()
  if not api_key:
    raise RuntimeError("OpenAI API key is not configured (set OPENAI_API_KEY or Settings)")

  model = os.getenv("OPENAI_VISION_MODEL", "gpt-4o")
  ct = content_type.split(";")[0].strip().lower()
  data_url = f"data:{ct};base64,{base64.b64encode(data).decode('ascii')}"
  user_text = "Analyze my exercise results."
  if language.strip():
    user_text += f" Reply in: {language.strip()[:40]}."

  client = OpenAI(api_key=api_key)
  resp = client.chat.completions.create(
    model=model,
    response_format={"type": "json_object"},
    messages=[
      {"role": "system", "content": _SYSTEM_PROMPT},
      {
        "role": "user",
        "content": [
          {"type": "text", "text": user_text},
          {"type": "image_url", "image_url": {"url": data_url, "detail": "high"}},
        ],
      },
    ],
    temperature=0.2,
    timeout=120,
  )
  raw = (resp.choices[0].message.content or "").strip()
  parsed = json.loads(raw)
  if not isinstance(parsed, dict):
    raise ValueError("model returned non-object JSON")
  return parsed
