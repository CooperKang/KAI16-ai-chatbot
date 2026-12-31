"""프롬프트 실험실: 시스템 지시를 바꿔 보는 로컬 전용 화면과 API.

.vercelignore에 있어 배포본에는 이 파일이 없다. 파일이 있더라도 이 컴퓨터에서 온 요청만 받는다.
"""

import os
from pathlib import Path
from typing import Annotated, Any
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import Field

from app import ChatRequest, build_params, respond
from policy import MAX_SEARCHES, SEARCH_PRICE, guide

LOOPBACK = {"127.0.0.1", "::1", "localhost"}
HOSTED = ("VERCEL", "VERCEL_ENV", "VERCEL_URL", "VERCEL_REGION")
PROXIED = ("forwarded", "x-forwarded-for", "x-forwarded-host", "x-real-ip", "x-vercel-id")
MAX_SYSTEM_CHARS = 20_000


def local_only(request: Request) -> None:
    """이 컴퓨터의 브라우저에서 직접 온 요청이 아니면 없는 주소처럼 답한다."""
    origin = request.headers.get("origin")
    is_local = (
        not any(os.environ.get(name) for name in HOSTED)
        and not any(name in request.headers for name in PROXIED)
        and request.client is not None
        and request.client.host in LOOPBACK
        # 다른 사이트가 도메인을 127.0.0.1로 돌려 부르는 것도 막는다.
        and request.url.hostname in LOOPBACK
        and (origin is None or urlsplit(origin).hostname in LOOPBACK)
    )
    if not is_local:
        raise HTTPException(404)


class LabRequest(ChatRequest):
    system: Annotated[str, Field(max_length=MAX_SYSTEM_CHARS)] = ""


router = APIRouter(dependencies=[Depends(local_only)])
pages = StaticFiles(directory=Path(__file__).parent / "dist-lab", check_dir=False)


def visible(params: dict[str, Any], stream: bool) -> dict[str, Any]:
    """Claude API로 보내는 값. 키는 SDK가 헤더에 따로 넣으므로 여기에 없다."""
    params = params | ({"stream": True} if stream else {})
    rest = {k: v for k, v in params.items() if k not in ("system", "messages", "tools", "extra_body", "extra_headers")}
    return {
        "system": params["system"],
        "messages": params["messages"],
        "tools": params["tools"],
        "options": rest | params.get("extra_body", {}),
    }


@router.get("/api/lab/config")
async def config() -> dict[str, Any]:
    return {
        "guide": guide(),
        "max_system_chars": MAX_SYSTEM_CHARS,
        "search": {"price": SEARCH_PRICE, "max_uses": MAX_SEARCHES},
    }


@router.post("/api/lab/preview")
async def preview(req: LabRequest) -> dict[str, Any]:
    return visible(build_params(req, req.system), req.stream)


@router.post("/api/lab/chat")
async def lab_chat(req: LabRequest) -> Response:
    params = build_params(req, req.system)
    return await respond(req, params, sent=visible(params, req.stream))


@router.get("/lab")
@router.get("/lab/{path:path}")
async def page(request: Request, path: str = "") -> Response:
    if not (Path(pages.directory) / "lab.html").is_file():
        raise HTTPException(404, "실험실 화면이 없습니다. npm --prefix frontend run build를 먼저 실행하세요.")
    return await pages.get_response(path or "lab.html", request.scope)
