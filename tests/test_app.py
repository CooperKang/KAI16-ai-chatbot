import json

import anthropic
import httpx2
import pytest
from fastapi.testclient import TestClient

import app as backend
from tests import mock_claude


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    mock_claude.requests.clear()
    real = anthropic.AsyncAnthropic

    def fake(**kwargs):
        http = anthropic.DefaultAsyncHttpxClient(transport=httpx2.ASGITransport(app=mock_claude.mock))
        return real(base_url="http://mock", http_client=http, **kwargs)

    monkeypatch.setattr(backend.anthropic, "AsyncAnthropic", fake)
    return TestClient(backend.app)


def ask(client, text="안녕", **options):
    body = {"model": "claude-haiku-5-5", "messages": [{"role": "user", "content": text}], "stream": False}
    return client.post("/api/chat", json=body | options)


def events(response):
    return [json.loads(line) for line in response.text.splitlines()]


@pytest.mark.parametrize("model", list(backend.MODELS_BY_ID))
@pytest.mark.parametrize("stream", [True, False])
def test_every_model_answers(client, model, stream):
    response = ask(client, model=model, stream=stream)
    assert response.status_code == 200
    if stream:
        got = events(response)
        assert sum(e["type"] == "text" for e in got) > 10
        assert got[-1]["type"] == "done"
        metrics = got[-1]["metrics"]
        assert 0 < metrics["first_text_ms"] < metrics["total_ms"]
    else:
        assert "야근 404 라면" in response.json()["text"]
        metrics = response.json()["metrics"]
        assert metrics["first_text_ms"] is None
    price = backend.MODELS_BY_ID[model]
    assert metrics["estimated_cost"] == pytest.approx((42 * price["input_price"] + 180 * price["output_price"]) / 1e6)
    assert metrics["request_id"] == "req_mock_0001"
    assert (metrics["input_tokens"], metrics["output_tokens"], metrics["stop_reason"]) == (42, 180, "end_turn")
    assert metrics["thinking_tokens"] == (None if model == "claude-haiku-4-5" else 60)


def test_cost_is_unknown_when_another_model_answered(client):
    metrics = ask(client, "대체", model="claude-opus-5-6").json()["metrics"]
    assert metrics["model"] == "claude-opus-4-8"
    assert metrics["estimated_cost"] is None


@pytest.mark.parametrize("stream", [True, False])
def test_log_has_metrics_but_no_conversation(client, capsys, stream):
    ask(client, "비밀 질문", stream=stream)
    out = capsys.readouterr().out
    assert json.loads(out)["output_tokens"] == 180
    assert "비밀" not in out and "라면" not in out


def test_multi_turn_history_is_sent(client):
    history = [
        {"role": "user", "content": "이름 추천"},
        {"role": "assistant", "content": "1, 2, 3"},
        {"role": "user", "content": "두 번째로"},
    ]
    ask(client, messages=history)
    assert mock_claude.requests[0]["body"]["messages"] == history


def test_unsupported_sampling_is_left_out(client):
    assert ask(client, temperature=0.2, top_k=10).status_code == 200
    assert not mock_claude.SAMPLING & mock_claude.requests[0]["body"].keys()


def test_supported_sampling_is_sent(client):
    assert ask(client, model="claude-haiku-4-5", temperature=0.2, top_k=10, max_tokens=512).status_code == 200
    sent = mock_claude.requests[0]
    assert (sent["body"]["temperature"], sent["body"]["top_k"], sent["body"]["max_tokens"]) == (0.2, 10, 512)
    assert sent["version"] == "2023-06-01"


@pytest.mark.parametrize(
    "bad",
    [
        {"model": "gpt-5"},
        {"messages": []},
        {"messages": [{"role": "assistant", "content": "x"}]},
        {"max_tokens": 100_000},
        {"temperature": 0.5, "top_p": 0.5},
        {"messages": [{"role": "user", "content": "가" * 40_001}]},
    ],
)
def test_bad_requests_never_reach_the_api(client, bad):
    assert ask(client, **bad).status_code == 422
    assert mock_claude.requests == []


def test_errors_are_readable_and_hide_details(client):
    assert ask(client, "한도 오류").status_code == 402
    got = events(ask(client, "키 오류", stream=True))
    assert got[-1]["type"] == "error"
    assert "SECRET" not in json.dumps(got)
    assert got[-1]["metrics"]["error"] == "AuthenticationError 401"


def test_missing_key(client, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY")
    assert ask(client).status_code == 503
