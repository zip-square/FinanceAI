"""Google Gemini AI integration using the official google-genai SDK."""

from __future__ import annotations

import json
import logging
import time
from typing import Any, Callable, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel, ValidationError as PydanticValidationError

from app.config import Settings, get_settings
from app.utils.error_handlers import ExternalServiceError, RateLimitError

logger = logging.getLogger("garment_connect.gemini")

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class GeminiResult(BaseModel):
    """Container holding a validated structured response and token telemetry."""

    parsed: Any
    model_used: str
    token_usage: dict[str, int]


class GeminiService:
    """Wrapper around google.genai.Client providing structured outputs, retries, timeouts, and function calling."""

    def __init__(
        self,
        settings: Settings | None = None,
        client: Any | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._client = client

    @property
    def model_name(self) -> str:
        return self._settings.GEMINI_MODEL

    @property
    def is_configured(self) -> bool:
        return bool(self._client is not None or self._settings.is_gemini_configured)

    def _get_client(self) -> Any:
        if self._client is not None:
            return self._client
        api_key = self._settings.get_secret("GEMINI_API_KEY")
        if not api_key:
            raise ExternalServiceError(
                "Gemini API key is not configured on the backend.",
                status_code=503,
            )
        timeout_ms = int(self._settings.GEMINI_TIMEOUT_SECONDS * 1000)
        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )
        return self._client

    @staticmethod
    def _extract_token_usage(response: Any) -> dict[str, int]:
        usage = getattr(response, "usage_metadata", None)
        if usage is None:
            return {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        prompt_tokens = int(getattr(usage, "prompt_token_count", 0) or 0)
        completion_tokens = int(getattr(usage, "candidates_token_count", 0) or 0)
        total_tokens = int(getattr(usage, "total_token_count", prompt_tokens + completion_tokens) or 0)
        return {
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": total_tokens,
        }

    @staticmethod
    def _is_rate_limit_error(exc: Exception) -> bool:
        msg = str(exc).lower()
        return "429" in msg or "resource_exhausted" in msg or "rate limit" in msg or "quota" in msg

    @staticmethod
    def _is_transient_error(exc: Exception) -> bool:
        msg = str(exc).lower()
        return (
            GeminiService._is_rate_limit_error(exc)
            or "503" in msg
            or "unavailable" in msg
            or "timeout" in msg
            or "timed out" in msg
        )

    @staticmethod
    def _is_model_not_found_error(exc: Exception) -> bool:
        msg = str(exc).lower()
        return "404" in msg or "not_found" in msg or "no longer available" in msg

    @staticmethod
    def _build_config(
        *,
        model: str,
        system_prompt: str,
        temperature: float,
        max_output_tokens: int,
        response_schema: type[SchemaT],
        tools: Any,
    ) -> types.GenerateContentConfig:
        kwargs: dict[str, Any] = {
            "system_instruction": system_prompt,
            "temperature": temperature,
            "max_output_tokens": max_output_tokens,
            "response_mime_type": "application/json",
            "response_schema": response_schema,
            "tools": tools,
        }
        # Disable extended thinking on 2.5 flash models for fast interactive responses
        if "2.5-flash" in model:
            kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
        return types.GenerateContentConfig(**kwargs)

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_schema: type[SchemaT],
        temperature: float = 0.2,
        max_output_tokens: int = 2048,
        tool_handlers: dict[str, Callable[..., dict[str, Any]]] | None = None,
        tool_declarations: list[types.FunctionDeclaration] | None = None,
    ) -> tuple[SchemaT, dict[str, int], str]:
        """Call Gemini with structured JSON schema output, fast model fallback, retries, and validation."""
        client = self._get_client()

        tools = [types.Tool(function_declarations=tool_declarations)] if tool_declarations else None

        candidate_models: list[str] = [self.model_name]
        for fb in ("gemini-3.1-flash-lite", "gemini-2.5-flash"):
            if fb not in candidate_models:
                candidate_models.append(fb)

        contents: Any = user_prompt
        last_exc: Exception | None = None
        response: Any = None
        active_model = self.model_name
        total_usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}

        for model_idx, candidate_model in enumerate(candidate_models):
            active_model = candidate_model
            config = self._build_config(
                model=candidate_model,
                system_prompt=system_prompt,
                temperature=temperature,
                max_output_tokens=max_output_tokens,
                response_schema=response_schema,
                tools=tools,
            )
            model_not_found = False

            for attempt in range(1, self._settings.GEMINI_MAX_RETRIES + 1):
                try:
                    response = client.models.generate_content(
                        model=candidate_model,
                        contents=contents,
                        config=config,
                    )
                    usage = self._extract_token_usage(response)
                    for k in total_usage:
                        total_usage[k] += usage[k]

                    function_calls = getattr(response, "function_calls", None) or []
                    if function_calls and tool_handlers:
                        tool_responses = []
                        for fc in function_calls:
                            fn_name = getattr(fc, "name", "")
                            fn_args = dict(getattr(fc, "args", {}) or {})
                            handler = tool_handlers.get(fn_name)
                            if handler is None:
                                result_payload = {"error": f"Unknown tool: {fn_name}"}
                            else:
                                result_payload = handler(**fn_args)
                            tool_responses.append(
                                types.Part.from_function_response(
                                    name=fn_name,
                                    response=result_payload,
                                )
                            )
                        follow_up_contents = [
                            types.Content(role="user", parts=[types.Part.from_text(text=user_prompt)]),
                            response.candidates[0].content,
                            types.Content(role="user", parts=tool_responses),
                        ]
                        response = client.models.generate_content(
                            model=candidate_model,
                            contents=follow_up_contents,
                            config=self._build_config(
                                model=candidate_model,
                                system_prompt=system_prompt,
                                temperature=temperature,
                                max_output_tokens=max_output_tokens,
                                response_schema=response_schema,
                                tools=None,
                            ),
                        )
                        usage2 = self._extract_token_usage(response)
                        for k in total_usage:
                            total_usage[k] += usage2[k]
                    break
                except Exception as exc:
                    last_exc = exc
                    logger.warning(
                        "Gemini call model=%s attempt %d/%d failed (%s)",
                        candidate_model,
                        attempt,
                        self._settings.GEMINI_MAX_RETRIES,
                        type(exc).__name__,
                    )
                    if self._is_model_not_found_error(exc) and model_idx < len(candidate_models) - 1:
                        model_not_found = True
                        break
                    if not self._is_transient_error(exc) or attempt >= self._settings.GEMINI_MAX_RETRIES:
                        if self._is_rate_limit_error(exc):
                            raise RateLimitError(
                                "Gemini AI rate limit reached. Please try again shortly."
                            ) from exc
                        raise ExternalServiceError(
                            "Gemini AI analysis request failed."
                        ) from exc
                    time.sleep(min(2 ** (attempt - 1), 2))

            if response is not None:
                break
            if not model_not_found:
                break

        if response is None:
            raise ExternalServiceError("Gemini AI returned no response.") from last_exc

        parsed = self._parse_response(response, response_schema)
        return parsed, total_usage, active_model

    @staticmethod
    def _parse_response(response: Any, response_schema: type[SchemaT]) -> SchemaT:
        parsed_obj = getattr(response, "parsed", None)
        if isinstance(parsed_obj, response_schema):
            return parsed_obj
        if isinstance(parsed_obj, dict):
            return response_schema.model_validate(parsed_obj)

        raw_text = (getattr(response, "text", None) or "").strip()
        if not raw_text:
            raise ExternalServiceError("Gemini AI returned an empty response payload.")

        # Strip optional markdown code fences if a mocked or fallback response includes them
        if raw_text.startswith("```"):
            lines = raw_text.splitlines()
            if len(lines) >= 3:
                raw_text = "\n".join(lines[1:-1]).strip()

        try:
            data = json.loads(raw_text)
            return response_schema.model_validate(data)
        except (json.JSONDecodeError, PydanticValidationError) as exc:
            logger.error("Gemini structured output validation failed: %s", type(exc).__name__)
            raise ExternalServiceError(
                "Gemini AI response did not match the expected structured schema."
            ) from exc
