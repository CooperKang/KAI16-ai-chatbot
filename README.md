# 정부 정책 뽀개기

혼인, 출산, 청년, 주택, 취업 같은 관심 분야를 고르면 지금 시행 중인 정책을 웹에서 찾아 출처와 함께 설명하고, 같이 보면 좋은 정책과 뉴스를 지식 그래프로 이어 주는 챗봇입니다. 백엔드는 FastAPI, 화면은 React, 모델은 Claude API를 씁니다.

- 그래프는 이 브라우저에 저장된 모든 대화에서 모읍니다. 대화를 지우면 그 대화에서 나온 지식도 빠집니다.
- 그래프의 정책과 뉴스에 달린 링크는 실제 검색 결과에 있던 주소만 남깁니다. 관계와 요약은 모델이 정리한 것이니 신청 전에 공식 누리집에서 확인하세요.

## 로컬 실행

`.env`에 `ANTHROPIC_API_KEY`를 넣고 실행한 뒤 http://127.0.0.1:8000 을 엽니다.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app:app --reload
```

웹 검색이 [Claude Console 설정](https://platform.claude.com/settings/capabilities)에서 켜져 있어야 합니다.

화면은 `dist/`에 빌드되어 있어 Node 없이도 열립니다. 화면을 고쳤다면 다시 빌드합니다.

```bash
npm --prefix frontend install
npm --prefix frontend run build
```

## 옵션

입력창 아래의 "옵션"은 Haiku 4.5를 골랐을 때만 열립니다. 다른 모델은 Stream을 켠 채 최대 출력 4,096토큰으로 요청합니다.

## 요금

웹 검색은 1회 0.01달러이고 답변 하나에 최대 2회까지 합니다. 검색 결과도 입력 토큰으로 계산되므로 단가가 높은 모델일수록 차이가 큽니다. 검색 횟수는 `policy.py`의 `MAX_SEARCHES`에서 바꿉니다.

## 테스트

가짜 Claude API를 쓰므로 요금이 들지 않습니다.

```bash
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest
```

## 배포

`main` 브랜치에 푸시하면 Vercel이 자동으로 Production에 배포합니다. 화면을 고쳤다면 먼저 빌드해서 바뀐 `dist/`도 함께 커밋하세요. Vercel은 화면을 다시 빌드하지 않습니다.

Vercel이 `app.py`와 `requirements.txt`를 보고 FastAPI로 인식합니다. `dist/`가 함께 올라가야 하므로 배포 전에 화면을 빌드해 두세요. `ANTHROPIC_API_KEY`는 Vercel의 Production 환경변수에 직접 등록합니다.

## 개발자 모드

화면 위쪽의 "개발자 모드"를 누르면 대화 오른쪽에 패널이 열리고, 요청별 모델, 첫 본문까지 걸린 시간, 전체 응답 시간, 토큰 수, 웹 검색 횟수, 추정 비용, 종료 사유가 보입니다.

- 화면에는 그 브라우저에서 보낸 최근 200건만 나옵니다. 기록은 브라우저에 저장됩니다.
- 모든 방문자의 요청은 서버 로그에 `"event": "chat_request"`로 한 줄씩 남습니다. Vercel에서는 프로젝트의 Logs에서 `chat_request`로 검색합니다.
- 대화 원문과 키는 어느 쪽에도 남기지 않습니다. 알 수 없는 값은 "미제공"입니다.
- 추정 비용은 `app.py`의 `MODELS`에 적은 단가로 계산합니다. 단가가 바뀌면 거기서 고칩니다.

## 구조

- `app.py`: API와 모델 목록, 요청 크기 제한
- `policy.py`: 정책 답변 지시문, 웹 검색 설정, 출처와 그래프 정리
- `frontend/src`: 화면 소스
- `dist`: 빌드된 화면
- `tests`: 테스트와 가짜 Claude API

그림은 [Hairline](https://github.com/lucasmarkes/hairline)(MIT), 부품은 [Astryx](https://github.com/meta/astryx)(MIT)를 씁니다. 화면은 [Hallmark](https://github.com/nutlope/hallmark)(MIT)의 Werkstatt 테마와 [Unslop](https://github.com/heydamir/unslop)(Damir Sokolovsky, CC BY 4.0)의 원칙을 바탕으로 만들었습니다.
