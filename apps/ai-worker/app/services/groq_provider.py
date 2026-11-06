import logging
from typing import Any

import httpx

from app.core.config import settings
from app.schemas.assistant import ChatMessage

logger = logging.getLogger(__name__)

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"


async def synthesize_with_groq(
    system_instruction: str,
    user_content: str,
    conversation_history: list[ChatMessage],
) -> tuple[str, str] | None:
    """Call Groq API using OpenAI-compatible chat completions endpoint.

    Returns a tuple of (answer_text, model_name) on success, or None on failure.
    """
    if not settings.GROQ_API_KEY or settings.GROQ_API_KEY.strip() == "":
        logger.info("GROQ_API_KEY not configured, skipping Groq provider")
        return None

    # Candidate models in priority order
    candidate_models = [
        settings.GROQ_MODEL,
        "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
    ]
    models_to_try: list[str] = []
    for m in candidate_models:
        if m and m not in models_to_try:
            models_to_try.append(m)

    # Format messages array
    messages: list[dict[str, str]] = [
        {"role": "system", "content": system_instruction},
    ]

    for msg in conversation_history[-4:]:
        role = "assistant" if msg.role == "assistant" else "user"
        messages.append({"role": role, "content": msg.content})

    messages.append({"role": "user", "content": user_content})

    headers = {
        "Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}",
        "Content-Type": "application/json",
    }

    last_error: Exception | None = None
    timeout = httpx.Timeout(15.0, connect=5.0)

    for model_name in models_to_try:
        payload: dict[str, Any] = {
            "model": model_name,
            "messages": messages,
            "temperature": 0.3,
            "max_tokens": 2048,
        }

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                res = await client.post(
                    GROQ_API_URL,
                    headers=headers,
                    json=payload,
                )

            if res.status_code == 200:
                data = res.json()
                choices = data.get("choices", [])
                if choices and len(choices) > 0:
                    first_choice = choices[0]
                    if isinstance(first_choice, dict):
                        message_obj = first_choice.get("message", {})
                        if isinstance(message_obj, dict):
                            content = message_obj.get("content", "")
                            if isinstance(content, str) and content.strip():
                                logger.info(
                                    f"Successfully synthesized response with Groq {model_name}"
                                )
                                return (content.strip(), f"groq/{model_name}")

                logger.warning(
                    f"Groq {model_name} returned 200 but empty choices. Trying next model..."
                )
            else:
                logger.warning(
                    f"Groq {model_name} HTTP {res.status_code}: {res.text}. "
                    "Trying next candidate..."
                )
        except Exception as e:
            last_error = e
            logger.warning(
                f"Error calling Groq model {model_name}: {e}. Trying next candidate model..."
            )

    logger.warning(f"All Groq candidate models failed. Last error: {last_error}")
    return None
