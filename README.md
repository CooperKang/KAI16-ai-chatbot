# 교환대

대화 중에 Claude 모델을 바꿔 가며 쓰는 챗봇입니다. 백엔드는 FastAPI, 화면은 React입니다.

## 로컬 실행

`.env`에 `ANTHROPIC_API_KEY`를 넣고 실행한 뒤 http://127.0.0.1:8000 을 엽니다.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app:app --reload
```

화면은 `dist/`에 빌드되어 있어 Node 없이도 열립니다. 화면을 고쳤다면 다시 빌드합니다.

```bash
npm --prefix frontend install
npm --prefix frontend run build
```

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

화면 위쪽의 "개발자 모드"를 누르면 요청별 모델, 첫 본문까지 걸린 시간, 전체 응답 시간, 토큰 수, 추정 비용, 종료 사유가 보입니다.

- 화면에는 그 브라우저에서 보낸 최근 200건만 나옵니다. 기록은 브라우저에 저장됩니다.
- 모든 방문자의 요청은 서버 로그에 `"event": "chat_request"`로 한 줄씩 남습니다. Vercel에서는 프로젝트의 Logs에서 `chat_request`로 검색합니다.
- 대화 원문과 키는 어느 쪽에도 남기지 않습니다. 알 수 없는 값은 "미제공"입니다.
- 추정 비용은 `app.py`의 `MODELS`에 적은 단가로 계산합니다. 단가가 바뀌면 거기서 고칩니다.

## 구조

- `app.py`: API와 모델 목록, 요청 크기 제한
- `frontend/src`: 화면 소스
- `dist`: 빌드된 화면
- `tests`: 테스트와 가짜 Claude API

그림은 [Hairline](https://github.com/lucasmarkes/hairline)(MIT), 부품은 [Astryx](https://github.com/meta/astryx)(MIT)를 씁니다. 화면은 [Hallmark](https://github.com/nutlope/hallmark)(MIT)의 Werkstatt 테마와 [Unslop](https://github.com/heydamir/unslop)(Damir Sokolovsky, CC BY 4.0)의 원칙을 바탕으로 만들었습니다.
