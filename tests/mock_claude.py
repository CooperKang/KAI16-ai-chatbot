"""과금 없이 확인하기 위한 가짜 Claude API. 실제 API의 옵션 거절 규칙을 흉내 낸다.

    uvicorn tests.mock_claude:mock --port 8899
    ANTHROPIC_BASE_URL=http://127.0.0.1:8899 ANTHROPIC_API_KEY=mock uvicorn app:app
"""

import asyncio
import json

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

mock = FastAPI()
requests: list[dict] = []
HEADERS = {"request-id": "req_mock_0001"}
SAMPLING = {"temperature", "top_p", "top_k"}


def error(status: int, kind: str, message: str) -> JSONResponse:
    return JSONResponse(
        {"type": "error", "error": {"type": kind, "message": message}}, status, HEADERS
    )


def reply_for(body: dict) -> str:
    users = [m["content"] for m in body["messages"] if m["role"] == "user"]
    return (
        f"사용자 메시지 {len(users)}개를 받았습니다. 첫 메시지는 **{users[0][:30]}** 입니다.\n\n"
        "1. 야근 404 라면\n2. 새벽 두 시 국물\n3. 불 꺼진 골목\n\n"
        "두 번째 이름은 밤늦게 문을 여는 가게라는 점이 바로 드러납니다. "
        "간판 글자가 짧아 멀리서도 읽기 쉽습니다.\n\n"
        '```python\nnames = ["야근 404 라면", "새벽 두 시 국물"]\nprint(names[1])\n```\n'
    )


@mock.post("/v1/messages")
async def messages(request: Request):
    body = await request.json()
    version = request.headers["anthropic-version"]
    requests.append({"body": body, "version": version, "beta": request.headers.get("anthropic-beta")})
    last = body["messages"][-1]["content"]

    if sent := SAMPLING & body.keys():
        if version == "2026-10-21" or body["model"] != "claude-haiku-4-5":
            return error(400, "invalid_request_error", f"{sent} not supported")
        if {"temperature", "top_p"} <= sent:
            return error(400, "invalid_request_error", "use only one of temperature, top_p")
    if body["model"] == "claude-haiku-4-5" and "output_config" in body:
        return error(400, "invalid_request_error", "effort not supported")
    if last == "한도 오류":
        return error(400, "invalid_request_error", "You have reached your specified API usage limits.")
    if last == "키 오류":
        return error(401, "authentication_error", "invalid x-api-key SECRET")

    text = reply_for(body)
    stop = "refusal" if last == "거절" else "max_tokens" if last == "잘림" else "end_turn"
    # 실제 API처럼 일부 모델은 날짜가 붙은 이름으로, 대체 응답은 다른 모델 이름으로 돌아온다.
    served = "claude-opus-4-8" if last == "대체" else body["model"]
    if served == "claude-haiku-4-5":
        served += "-20251001"
    usage = {"output_tokens": 180}
    if "output_config" in body:
        usage["output_tokens_details"] = {"thinking_tokens": 60}
    message = {
        "id": "msg_mock", "type": "message", "role": "assistant", "model": served,
        "content": [], "stop_reason": None, "stop_sequence": None,
        "usage": {"input_tokens": 42, "output_tokens": 1},
    }
    if not body.get("stream"):
        return JSONResponse(message | {
            "content": [{"type": "text", "text": text}], "stop_reason": stop,
            "usage": {"input_tokens": 42} | usage,
        }, headers=HEADERS)

    async def events():
        def sse(data: dict) -> str:
            return f"event: {data['type']}\ndata: {json.dumps(data)}\n\n"

        yield sse({"type": "message_start", "message": message})
        await asyncio.sleep(0.05)
        yield sse({"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}})
        for i in range(0, len(text), 4):
            await asyncio.sleep(0.02)
            yield sse({"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": text[i : i + 4]}})
        yield sse({"type": "content_block_stop", "index": 0})
        yield sse({"type": "message_delta", "delta": {"stop_reason": stop, "stop_sequence": None}, "usage": usage})
        yield sse({"type": "message_stop"})

    return StreamingResponse(events(), media_type="text/event-stream", headers=HEADERS)
