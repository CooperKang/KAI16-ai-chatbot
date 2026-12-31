import json

import pytest
from fastapi.testclient import TestClient

import app as backend
import lab
import policy
from tests import mock_claude
from tests.test_app import ask, client, events  # noqa: F401

LOCAL = {"base_url": "http://127.0.0.1:8000", "client": ("127.0.0.1", 50000)}
ENDPOINTS = [("GET", "/lab"), ("GET", "/api/lab/config"), ("POST", "/api/lab/preview"), ("POST", "/api/lab/chat")]
CUSTOM = "너는 {해적}이다. 그래프는 만들지 마."


@pytest.fixture
def local(client, monkeypatch):  # noqa: F811
    for name in lab.HOSTED:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-SECRET")
    return TestClient(backend.app, **LOCAL)


def body(**extra):
    return {"model": "claude-haiku-5-5", "messages": [{"role": "user", "content": "청년"}], "stream": False} | extra


def status(client, method, path, **kwargs):  # noqa: F811
    return client.request(method, path, json=body() if method == "POST" else None, **kwargs).status_code


@pytest.mark.parametrize("system", ["", "  \n"])
def test_blank_system_sends_the_same_request_as_the_public_chat(local, system):
    ask(local, "청년")
    local.post("/api/lab/chat", json=body(system=system))
    public, tried = (r["body"] for r in mock_claude.requests)
    assert public == tried
    assert public["system"].startswith(policy.guide(f"오늘은 {public['system'].split('오늘은 ')[1].split('입니다')[0]}입니다."))


@pytest.mark.parametrize("stream", [True, False])
def test_custom_system_replaces_the_guide_but_keeps_date_graph_and_search(local, stream):
    response = local.post("/api/lab/chat", json=body(system=CUSTOM, stream=stream))
    result = events(response)[-1] if stream else response.json()
    assert len(result["graph"]["policies"]) == 3
    sent = mock_claude.requests[0]["body"]
    assert sent["system"].startswith(CUSTOM)
    assert "답하는 방법" not in sent["system"] and "정부 정책 뽀개기" not in sent["system"]
    assert "오늘은 " in sent["system"] and policy.OPEN in sent["system"]
    assert sent["tools"] == [policy.SEARCH_TOOL]


@pytest.mark.parametrize("model", list(backend.MODELS_BY_ID))
@pytest.mark.parametrize("stream", [True, False])
def test_shown_request_is_what_the_api_received(local, model, stream):
    asked = body(system=CUSTOM, model=model, stream=stream, top_k=10)
    response = local.post("/api/lab/chat", json=asked)
    shown = events(response)[0]["request"] if stream else response.json()["request"]
    received = dict(mock_claude.requests[0]["body"])
    options = shown.pop("options")
    # betas는 본문이 아니라 헤더로 간다.
    options.pop("betas", None)
    assert shown | options == received
    preview = local.post("/api/lab/preview", json=asked).json()
    preview["options"].pop("betas", None)
    assert preview == shown | {"options": options}
    assert len(mock_claude.requests) == 1


def test_public_chat_cannot_change_the_system(local):
    ask(local, "청년", system=CUSTOM)
    assert mock_claude.requests[0]["body"]["system"] == policy.system_prompt()
    assert "request" not in ask(local, "청년").json()


@pytest.mark.parametrize("method,path", ENDPOINTS)
def test_lab_is_hidden_unless_the_request_is_local(local, monkeypatch, method, path):
    if path != "/lab":
        assert status(local, method, path) == 200
    for headers in (
        {"host": "evil.example.com"},
        {"origin": "https://evil.example.com"},
        {"x-forwarded-for": "127.0.0.1"},
        {"forwarded": "for=127.0.0.1"},
        {"x-vercel-id": "icn1::x"},
    ):
        assert status(local, method, path, headers=headers) == 404
    outside = TestClient(backend.app, base_url="http://127.0.0.1:8000", client=("192.168.0.7", 50000))
    assert status(outside, method, path) == 404
    monkeypatch.setenv("VERCEL", "1")
    assert status(local, method, path) == 404


def test_page_needs_a_build_and_stays_in_its_folder(local, monkeypatch, tmp_path):
    monkeypatch.setattr(lab, "pages", lab.StaticFiles(directory=tmp_path, check_dir=False))
    assert local.get("/lab").status_code == 404
    (tmp_path / "lab.html").write_text("실험실")
    assert local.get("/lab").text == "실험실"
    assert local.get("/lab/%2e%2e/%2e%2e/.env").status_code == 404


def test_key_and_prompt_stay_out_of_replies_and_logs(local, capsys):
    replies = local.get("/api/lab/config").text
    for text in ("청년", "키 오류"):
        for stream in (True, False):
            messages = [{"role": "user", "content": text}]
            replies += local.post("/api/lab/chat", json=body(system=CUSTOM, messages=messages, stream=stream)).text
    out = capsys.readouterr().out
    assert "SECRET" not in replies + out
    assert "해적" not in out and "청년" not in out
    assert all(json.loads(line)["event"] == "chat_request" for line in out.splitlines())


def test_long_system_is_refused(local):
    assert local.post("/api/lab/chat", json=body(system="가" * (lab.MAX_SYSTEM_CHARS + 1))).status_code == 422
    assert mock_claude.requests == []


def test_compared_requests_differ_only_in_the_system(local):
    """비교 화면이 A와 B를 보내는 방식: 이전 대화 없이 같은 질문에 시스템 프롬프트만 다르다."""
    for system in ("", CUSTOM):
        local.post("/api/lab/chat", json=body(system=system, stream=True))
    a, b = (dict(r["body"]) for r in mock_claude.requests)
    assert a.pop("system") != b.pop("system")
    assert a == b
    assert len(a["messages"]) == 1 and a["tools"] == [policy.SEARCH_TOOL]


def test_config_tells_the_search_fee(local):
    assert local.get("/api/lab/config").json()["search"] == {"price": policy.SEARCH_PRICE, "max_uses": policy.MAX_SEARCHES}
