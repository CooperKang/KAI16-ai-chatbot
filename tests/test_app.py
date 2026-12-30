import json

import anthropic
import httpx2
import pytest
from fastapi.testclient import TestClient

import app as backend
import policy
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
        assert got[0] == {"type": "search", "query": "청년 정책 2026"}
        text = "".join(e["text"] for e in got if e["type"] == "text")
        result = got[-1]
        assert got[-1]["type"] == "done"
        metrics = got[-1]["metrics"]
        assert 0 < metrics["first_text_ms"] < metrics["total_ms"]
    else:
        result = response.json()
        text, metrics = result["text"], result["metrics"]
        assert metrics["first_text_ms"] is None
    # 그래프 데이터는 글에 보이지 않고, 인용한 곳에는 번호가 붙는다.
    assert "graph" not in text and "policies" not in text and text.endswith("되나요?\n\n")
    assert "가짜 정책입니다. [1](https://www.example.go.kr/" in text
    assert len(result["sources"]) == 4
    assert len(result["graph"]["policies"]) == 3
    price = backend.MODELS_BY_ID[model]
    assert metrics["estimated_cost"] == pytest.approx((9000 * price["input_price"] + 800 * price["output_price"]) / 1e6 + 0.01)
    assert metrics["searches"] == 1
    assert metrics["request_id"] == "req_mock_0001"
    assert (metrics["input_tokens"], metrics["output_tokens"], metrics["stop_reason"]) == (9000, 800, "end_turn")
    assert metrics["thinking_tokens"] == (None if model == "claude-haiku-4-5" else 60)


def test_cost_is_unknown_when_another_model_answered(client):
    metrics = ask(client, "대체", model="claude-opus-5-6").json()["metrics"]
    assert metrics["model"] == "claude-opus-4-8"
    assert metrics["estimated_cost"] is None


@pytest.mark.parametrize("stream", [True, False])
def test_log_has_metrics_but_no_conversation(client, capsys, stream):
    ask(client, "비밀 질문", stream=stream)
    out = capsys.readouterr().out
    assert json.loads(out)["output_tokens"] == 800
    assert "비밀" not in out and "가짜" not in out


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


def test_graph_keeps_only_urls_from_the_search(client):
    graph = ask(client, "청년").json()["graph"]
    assert [n["title"] for n in graph["news"]] == ["청년 정책 내년부터 달라진다"]
    assert graph["links"] == [{"from": "예시 청년 월세 지원", "to": "예시 국민취업 지원", "why": "함께 신청 가능"}]


def test_parentheses_in_source_urls_do_not_break_links(client):
    assert "%281%29)" in ask(client, "청년").json()["text"]


@pytest.mark.parametrize("stream", [True, False])
def test_broken_graph_keeps_the_answer(client, stream):
    response = ask(client, "깨진 그래프", stream=stream)
    got = events(response)[-1] if stream else response.json()
    assert got["graph"] is None
    assert "<graph" not in response.text


@pytest.mark.parametrize(
    "data",
    [[], {}, {"policies": "x"}, {"policies": [{"name": 1, "field": "청년"}]}, {"policies": [{"name": "가", "field": "외교"}]}],
)
def test_odd_graph_data_is_dropped(data):
    assert policy.clean_graph(data, {}) is None


def test_odd_graph_values_are_dropped():
    data = {
        "policies": [{"name": "가", "field": "청년", "url": "javascript:alert(1)"}],
        "news": [{"title": "나", "url": {}, "about": [{}]}],
        "links": [{"from": "가", "to": {}}, {"from": "가", "to": "없음"}],
    }
    graph = policy.clean_graph(data, {"javascript:alert(1)": "x"})
    assert graph == {"policies": [{"name": "가", "field": "청년", "summary": "", "url": None}], "news": [], "links": []}


def test_text_that_only_looks_like_the_marker_is_shown():
    answer = policy.Answer()
    assert answer.add_text("소득 <gr") + answer.add_text("eat>") + answer.add_text(" 끝 <") + answer.finish() == "소득 <great> 끝 <"


def test_every_request_can_search_with_a_limit(client):
    ask(client)
    body = mock_claude.requests[0]["body"]
    assert body["tools"][0]["max_uses"] == policy.MAX_SEARCHES
    assert "년" in body["system"] and "{" + "today" not in body["system"]


def test_disabled_web_search_says_where_to_turn_it_on(client):
    response = ask(client, "검색 꺼짐")
    assert response.status_code == 503
    assert "Capabilities" in response.json()["detail"]


def test_default_leaves_room_for_thinking(client):
    response = client.post("/api/chat", json={"model": "claude-haiku-5-5", "messages": [{"role": "user", "content": "청년"}]})
    assert response.status_code == 200
    assert mock_claude.requests[-1]["body"]["max_tokens"] == 8192
