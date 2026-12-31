"""정부 정책 뽀개기: 정책을 검색해 답하고 지식 그래프로 잇는 챗봇의 FastAPI 백엔드."""

import importlib.util
import json
import os
import time
from collections.abc import AsyncIterator
from typing import Annotated, Any, Literal

import anthropic
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, model_validator

from policy import FIELDS, SEARCH_PRICE, SEARCH_TOOL, Answer, system_prompt

load_dotenv()

# 공개 URL이라 누구나 호출할 수 있으므로 요청 한 번의 크기를 제한한다.
MIN_OUTPUT_TOKENS = 256
MAX_OUTPUT_TOKENS = 8192
# 보이지 않는 추론도 이 한도를 쓴다. 실제로 쓴 만큼만 요금이 나오므로 넉넉히 둔다.
DEFAULT_OUTPUT_TOKENS = 8192
MAX_MESSAGES = 60
MAX_TOTAL_CHARS = 40_000

# sampling: temperature, top_p, top_k를 받는 모델인지.
# 4.7 이후 모델은 기본값이 아닌 샘플링 값을 보내면 400을 돌려준다.
# fallback: 안전 분류기가 거절했을 때 서버가 다른 모델로 이어 답할 수 있는지.
MODELS: list[dict[str, Any]] = [
    {
        "id": "claude-haiku-5-5",
        "name": "Haiku 5.5",
        "summary": "가장 저렴하고 빠름",
        "input_price": 0.10,
        "output_price": 0.50,
        "sampling": False,
        "effort": True,
        "fallback": False,
    },
    {
        "id": "claude-sonnet-5-6",
        "name": "Sonnet 5.6",
        "summary": "속도와 성능의 균형",
        "input_price": 2.00,
        "output_price": 10.00,
        "sampling": False,
        "effort": True,
        "fallback": True,
    },
    {
        "id": "claude-opus-5-6",
        "name": "Opus 5.6",
        "summary": "어려운 문제용",
        "input_price": 4.00,
        "output_price": 20.00,
        "sampling": False,
        "effort": True,
        "fallback": True,
    },
    {
        "id": "claude-haiku-4-5",
        "name": "Haiku 4.5",
        "summary": "옵션 설정 가능",
        "input_price": 1.00,
        "output_price": 5.00,
        "sampling": True,
        "effort": False,
        "fallback": False,
    },
]
MODELS_BY_ID = {model["id"]: model for model in MODELS}


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, Field(min_length=1)]


class ChatRequest(BaseModel):
    model: str
    messages: Annotated[list[Message], Field(min_length=1, max_length=MAX_MESSAGES)]
    stream: bool = True
    max_tokens: Annotated[int, Field(ge=MIN_OUTPUT_TOKENS, le=MAX_OUTPUT_TOKENS)] = DEFAULT_OUTPUT_TOKENS
    temperature: Annotated[float, Field(ge=0, le=1)] | None = None
    top_p: Annotated[float, Field(gt=0, le=1)] | None = None
    top_k: Annotated[int, Field(ge=1, le=500)] | None = None

    @model_validator(mode="after")
    def check(self) -> "ChatRequest":
        if self.model not in MODELS_BY_ID:
            raise ValueError("지원하지 않는 모델입니다.")
        if self.messages[0].role != "user" or self.messages[-1].role != "user":
            raise ValueError("대화는 사용자 메시지로 시작하고 끝나야 합니다.")
        if sum(len(m.content) for m in self.messages) > MAX_TOTAL_CHARS:
            raise ValueError("대화가 너무 깁니다. 새 대화를 시작해 주세요.")
        if self.temperature is not None and self.top_p is not None:
            raise ValueError("Temperature와 Top-P는 둘 중 하나만 쓸 수 있습니다.")
        return self


def build_params(req: ChatRequest, system: str = "") -> dict[str, Any]:
    """선택한 모델이 받는 옵션만 담는다. system은 프롬프트 실험실에서만 넘긴다."""
    model = MODELS_BY_ID[req.model]
    params: dict[str, Any] = {
        "model": req.model,
        "max_tokens": req.max_tokens,
        "system": system_prompt(system),
        "tools": [SEARCH_TOOL],
        "messages": [m.model_dump() for m in req.messages],
    }
    if model["effort"]:
        # 생각 토큰도 max_tokens와 요금에 포함되므로 검색한 내용을 정리하는 데는 낮게 둔다.
        params["output_config"] = {"effort": "low"}
    if model["fallback"]:
        params["betas"] = ["server-side-fallback-2026-07-01"]
        params["fallbacks"] = "default"
    if model["sampling"]:
        sampling = {
            key: value
            for key in ("temperature", "top_p", "top_k")
            if (value := getattr(req, key)) is not None
        }
        if sampling:
            # API 버전 2026-10-21(SDK 기본값)은 모든 모델에서 샘플링 값을 거절한다.
            # 이 모델이 샘플링을 받는 이전 버전으로 이 호출만 보낸다.
            params["extra_body"] = sampling
            params["extra_headers"] = {"anthropic-version": "2023-06-01"}
    return params


def create_client() -> anthropic.AsyncAnthropic:
    if not os.environ.get("ANTHROPIC_API_KEY", "").strip():
        raise HTTPException(503, "서버에 ANTHROPIC_API_KEY가 설정되지 않았습니다.")
    return anthropic.AsyncAnthropic(timeout=120.0, max_retries=1)


def describe_error(error: anthropic.APIError) -> tuple[int, str]:
    """내부 정보를 드러내지 않고 사용자가 할 일을 알려 준다."""
    if isinstance(error, anthropic.APITimeoutError):
        return 504, "응답 시간이 초과됐습니다. 다시 보내 주세요."
    if isinstance(error, anthropic.APIConnectionError):
        return 502, "Claude API에 연결하지 못했습니다. 잠시 뒤 다시 보내 주세요."
    message = str(error).lower()
    if "usage limit" in message or "credit balance" in message:
        return 402, "이 챗봇의 사용 한도를 모두 썼습니다. 운영자가 한도를 올리거나 초기화될 때까지 쓸 수 없습니다."
    if isinstance(error, anthropic.AuthenticationError):
        return 502, "서버의 API 키가 올바르지 않습니다. 운영자가 키를 확인해야 합니다."
    if isinstance(error, anthropic.PermissionDeniedError):
        return 502, "이 API 키로는 선택한 모델을 쓸 수 없습니다. 다른 모델을 골라 주세요."
    if isinstance(error, anthropic.NotFoundError):
        return 502, "선택한 모델을 찾을 수 없습니다. 다른 모델을 골라 주세요."
    if isinstance(error, anthropic.RateLimitError):
        return 429, "요청이 몰려 있습니다. 잠시 뒤 다시 보내 주세요."
    if isinstance(error, anthropic.BadRequestError) and "web search" in str(error).lower():
        return 503, "웹 검색이 꺼져 있습니다. Claude Console의 Capabilities 설정에서 켜 주세요."
    if isinstance(error, anthropic.BadRequestError):
        return 400, "요청을 처리하지 못했습니다. 옵션을 바꾸거나 새 대화를 시작해 주세요."
    return 502, "Claude API에 문제가 생겼습니다. 잠시 뒤 다시 보내 주세요."


def estimate_cost(requested: str, served: str, usage: Any) -> float | None:
    """목록의 단가로 계산한 추정 비용(달러). 다른 모델이 이어 답했으면 단가를 알 수 없다."""
    # 응답의 모델 이름에는 날짜가 붙기도 한다. 예: claude-haiku-4-5-20251001
    if not served.startswith(requested):
        return None
    price = MODELS_BY_ID[requested]
    return (
        usage.input_tokens * price["input_price"] + usage.output_tokens * price["output_price"]
    ) / 1_000_000 + count_searches(usage) * SEARCH_PRICE


def count_searches(usage: Any) -> int:
    return usage.server_tool_use.web_search_requests if usage.server_tool_use else 0


class Meter:
    """요청 한 건의 시간과 사용량. 대화 원문과 키는 담지 않는다."""

    def __init__(self, req: ChatRequest):
        self.started = time.perf_counter()
        self.data: dict[str, Any] = {
            "request_id": None,
            "requested_model": req.model,
            "model": req.model,
            "stream": req.stream,
            "first_text_ms": None,
            "total_ms": None,
            "input_tokens": None,
            "output_tokens": None,
            "thinking_tokens": None,
            "searches": None,
            "stop_reason": None,
            "estimated_cost": None,
            "error": None,
        }

    def elapsed(self) -> int:
        return round((time.perf_counter() - self.started) * 1000)

    def first_text(self) -> None:
        if self.data["first_text_ms"] is None:
            self.data["first_text_ms"] = self.elapsed()

    def finish(self, message: Any, request_id: str | None) -> dict[str, Any]:
        usage = message.usage
        details = usage.output_tokens_details
        self.data |= {
            "request_id": request_id,
            "model": message.model,
            "total_ms": self.elapsed(),
            "input_tokens": usage.input_tokens,
            "output_tokens": usage.output_tokens,
            "thinking_tokens": details.thinking_tokens if details else None,
            "searches": count_searches(usage),
            "stop_reason": message.stop_reason,
            "estimated_cost": estimate_cost(self.data["requested_model"], message.model, usage),
        }
        return self.data

    def fail(self, error: anthropic.APIError) -> dict[str, Any]:
        self.data |= {
            "request_id": getattr(error, "request_id", None),
            "total_ms": self.elapsed(),
            "error": f"{type(error).__name__} {getattr(error, 'status_code', '')}".strip(),
        }
        return self.data

    def log(self) -> None:
        # 표준 출력에 한 줄로 남기면 Vercel의 Runtime Logs에서 모든 방문자의 요청을 볼 수 있다.
        print(json.dumps({"event": "chat_request", **self.data}), flush=True)


app = FastAPI(title="정부 정책 뽀개기", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/api/models")
async def list_models() -> dict[str, Any]:
    return {
        "models": MODELS,
        "fields": FIELDS,
        "limits": {
            "min_output_tokens": MIN_OUTPUT_TOKENS,
            "max_output_tokens": MAX_OUTPUT_TOKENS,
        },
    }


@app.post("/api/chat")
async def chat(req: ChatRequest):
    return await respond(req, build_params(req))


async def respond(req: ChatRequest, params: dict[str, Any], sent: dict[str, Any] | None = None):
    """sent가 있으면 답변과 함께 돌려준다. 실험실에서 실제로 보낸 내용을 보여 줄 때 쓴다."""
    client = create_client()
    meter = Meter(req)
    extra = {"request": sent} if sent else {}

    if req.stream:
        return StreamingResponse(
            stream_chat(client, params, meter, extra),
            media_type="application/x-ndjson",
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )

    try:
        async with client:
            message = await client.beta.messages.create(**params)
    except anthropic.APIError as error:
        status, detail = describe_error(error)
        return JSONResponse({"detail": detail, "metrics": meter.fail(error), **extra}, status)
    else:
        answer = Answer()
        text = ""
        for block in message.content:
            if block.type == "text":
                text += answer.add_text(block.text)
            text += answer.add_block(block)
        text += answer.finish()
        return {
            "text": text,
            "sources": answer.sources,
            "graph": answer.graph(),
            "metrics": meter.finish(message, message._request_id),
            **extra,
        }
    finally:
        meter.log()


async def stream_chat(
    client: anthropic.AsyncAnthropic, params: dict[str, Any], meter: Meter, extra: dict[str, Any]
) -> AsyncIterator[str]:
    """한 줄에 JSON 하나씩: search와 text가 이어지고 done 또는 error로 끝난다."""

    def line(event: dict[str, Any]) -> str:
        return json.dumps(event, ensure_ascii=False) + "\n"

    answer = Answer()
    try:
        if extra:
            yield line({"type": "request", **extra})
        async with client, client.beta.messages.stream(**params) as stream:
            async for event in stream:
                text = ""
                if event.type == "text":
                    text = answer.add_text(event.text)
                elif event.type == "content_block_stop":
                    block = event.content_block
                    text = answer.add_block(block)
                    if block.type == "server_tool_use" and isinstance(block.input, dict):
                        yield line({"type": "search", "query": str(block.input.get("query", ""))})
                if text:
                    meter.first_text()
                    yield line({"type": "text", "text": text})
            message = await stream.get_final_message()
            metrics = meter.finish(message, stream.request_id)
        if rest := answer.finish():
            yield line({"type": "text", "text": rest})
        yield line({
            "type": "done",
            "sources": answer.sources,
            "graph": answer.graph(),
            "metrics": metrics,
        })
    except anthropic.APIError as error:
        yield line({"type": "error", "message": describe_error(error)[1], "metrics": meter.fail(error)})
    finally:
        # 사용자가 중간에 멈춰도 남긴다. 이때 total_ms는 비어 있다.
        meter.log()


# 프롬프트 실험실은 로컬에만 있다. 배포본에서는 .vercelignore가 lab.py를 뺀다.
if importlib.util.find_spec("lab"):
    from lab import router as lab_router

    app.include_router(lab_router)

# 빌드한 화면. API 경로를 먼저 확인하고, 없으면 여기서 찾는다.
app.frontend("/", directory="dist")
