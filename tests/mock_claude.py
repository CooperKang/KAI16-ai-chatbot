"""요금 없이 화면과 백엔드를 확인하는 가짜 Claude API. 정책 내용은 모두 지어낸 예시다.

"한도 오류", "검색 꺼짐", "키 오류", "거절", "잘림", "대체", "깨진 그래프"를 보내면 그 상황을 흉내 낸다.
"""

import asyncio
import json
from urllib.parse import quote

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse

mock = FastAPI()
requests: list[dict] = []

HEADERS = {"request-id": "req_mock_0001"}
SAMPLING = {"temperature", "top_p", "top_k"}

# 분야: (정책, 다른 분야의 관련 정책과 그 분야)
SAMPLES = {
    "혼인": (["예시 신혼 특별공급", "예시 혼인 세액공제"], [("예시 신생아 특례대출", "주택")]),
    "출산·육아": (["예시 부모급여", "예시 첫만남이용권"], [("예시 신생아 특례대출", "주택")]),
    "청년": (["예시 청년 월세 지원", "예시 청년 자산형성 계좌"], [("예시 국민취업 지원", "취업")]),
    "주택": (["예시 신생아 특례대출", "예시 청년 전세 대출"], [("예시 청년 월세 지원", "청년")]),
    "취업": (["예시 국민취업 지원", "예시 내일배움카드"], [("예시 실업급여", "실업")]),
    "실업": (["예시 실업급여"], [("예시 내일배움카드", "취업")]),
}


def error(status: int, kind: str, message: str) -> JSONResponse:
    return JSONResponse(
        {"type": "error", "error": {"type": kind, "message": message}}, status, HEADERS
    )


def content_for(last: str) -> list[dict]:
    picked = [field for field in SAMPLES if field in last or last in field] or ["청년"]
    policies, links, results = [], [], []
    for field in picked:
        own, related = SAMPLES[field]
        for name, where in [(name, field) for name in own] + related:
            if name not in [p["name"] for p in policies]:
                url = f"https://www.example.go.kr/policy/{quote(name)}"
                results.append({"type": "web_search_result", "url": url, "title": f"{name} 안내", "encrypted_content": "x", "page_age": None})
                policies.append({"name": name, "field": where, "summary": f"{where} 분야를 돕는 가짜 정책", "url": url})
        links += [{"from": own[0], "to": name, "why": "함께 신청 가능"} for name, _ in related]
    news_url = f"https://news.example.com/{quote(picked[0])}(1)"
    results.append({"type": "web_search_result", "url": news_url, "title": f"{picked[0]} 정책 내년부터 달라진다", "encrypted_content": "x", "page_age": None})
    graph = {
        "policies": policies,
        "news": [
            {"title": "옮겨 적은 제목", "url": news_url, "about": [policies[0]["name"]]},
            {"title": "지어낸 기사", "url": "https://fake.example.com", "about": [policies[0]["name"]]},
        ],
        "links": links,
    }
    tail = json.dumps(graph, ensure_ascii=False)
    if last == "깨진 그래프":
        tail = tail[:40]

    def cite(url: str) -> list[dict]:
        return [{"type": "web_search_result_location", "url": url, "title": next(r["title"] for r in results if r["url"] == url), "encrypted_index": "x", "cited_text": "예시"}]

    blocks: list[dict] = [
        {"type": "server_tool_use", "id": "srvtoolu_1", "name": "web_search", "input": {"query": f"{picked[0]} 정책 2026"}},
        {"type": "web_search_tool_result", "tool_use_id": "srvtoolu_1", "content": results},
    ]
    for policy in policies[:3]:
        blocks += [
            {"type": "text", "text": f"### {policy['name']}\n\n"},
            {"type": "text", "text": "만 19세부터 34세까지 신청할 수 있는 가짜 정책입니다.", "citations": cite(policy["url"])},
            {"type": "text", "text": "\n\n- **대상:** 예시 조건을 채운 사람\n- **신청:** 예시 누리집\n\n"},
        ]
    blocks += [
        {"type": "text", "text": "최근 기사에 따르면 내년부터 기준이 바뀝니다.", "citations": cite(news_url)},
        {"type": "text", "text": f"\n\n지금 나이와 소득이 어떻게 되나요?\n\n<graph>{tail}</graph>"},
    ]
    return blocks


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
    if last == "검색 꺼짐":
        return error(400, "invalid_request_error", "Web search is not enabled for this organization")
    if last == "키 오류":
        return error(401, "authentication_error", "invalid x-api-key SECRET")

    blocks = content_for(last)
    stop = "refusal" if last == "거절" else "max_tokens" if last == "잘림" else "end_turn"
    # 실제 API처럼 일부 모델은 날짜가 붙은 이름으로, 대체 응답은 다른 모델 이름으로 돌아온다.
    served = "claude-opus-4-8" if last == "대체" else body["model"]
    if served == "claude-haiku-4-5":
        served += "-20251001"
    usage = {
        "input_tokens": 9000,
        "output_tokens": 800,
        "server_tool_use": {"web_search_requests": 1, "web_fetch_requests": 0},
    }
    if "output_config" in body:
        usage["output_tokens_details"] = {"thinking_tokens": 60}
    message = {
        "id": "msg_mock", "type": "message", "role": "assistant", "model": served,
        "content": [], "stop_reason": None, "stop_sequence": None,
        "usage": {"input_tokens": 900, "output_tokens": 1},
    }
    if not body.get("stream"):
        return JSONResponse(message | {"content": blocks, "stop_reason": stop, "usage": usage}, headers=HEADERS)

    async def events():
        def sse(data: dict) -> str:
            return f"event: {data['type']}\ndata: {json.dumps(data)}\n\n"

        def delta(index: int, value: dict) -> str:
            return sse({"type": "content_block_delta", "index": index, "delta": value})

        yield sse({"type": "message_start", "message": message})
        for i, block in enumerate(blocks):
            if block["type"] == "text":
                yield sse({"type": "content_block_start", "index": i, "content_block": {"type": "text", "text": ""}})
                for at in range(0, len(block["text"]), 5):
                    await asyncio.sleep(0.004)
                    yield delta(i, {"type": "text_delta", "text": block["text"][at : at + 5]})
                for citation in block.get("citations", []):
                    yield delta(i, {"type": "citations_delta", "citation": citation})
            elif block["type"] == "server_tool_use":
                yield sse({"type": "content_block_start", "index": i, "content_block": block | {"input": {}}})
                yield delta(i, {"type": "input_json_delta", "partial_json": json.dumps(block["input"])})
            else:
                await asyncio.sleep(0.3)
                yield sse({"type": "content_block_start", "index": i, "content_block": block})
            yield sse({"type": "content_block_stop", "index": i})
        yield sse({"type": "message_delta", "delta": {"stop_reason": stop, "stop_sequence": None}, "usage": usage})
        yield sse({"type": "message_stop"})

    return StreamingResponse(events(), media_type="text/event-stream", headers=HEADERS)
