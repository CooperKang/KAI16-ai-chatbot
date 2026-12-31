import {useEffect, useRef, useState} from 'react';

import {ChatError, sendChat} from './api';
import type {Route} from './api';
import {DEFAULT_SETTINGS, loadSessions, newSession, saveSessions} from './storage';
import type {Model, Session, Settings, Turn} from './types';
import type {useRequests} from './useRequests';

type AddRecord = ReturnType<typeof useRequests>['add'];

/** storageKey와 route는 프롬프트 실험실이 사용자 화면과 대화를 섞지 않으려고 넘긴다. */
export function useChat(settings: Settings, record?: AddRecord, storageKey?: string, route?: (sessionId: string) => Route) {
  const [sessions, setSessions] = useState(() => loadSessions(storageKey));
  const [currentId, setCurrentId] = useState(sessions[0].id);
  const running = useRef(new Map<string, AbortController>());
  const current = sessions.find(session => session.id === currentId) ?? sessions[0];

  useEffect(() => {
    // 글자가 들어올 때마다 쓰지 않도록 잠깐 모았다가 저장한다.
    const timer = setTimeout(() => saveSessions(sessions, storageKey), 300);
    return () => clearTimeout(timer);
  }, [sessions]);

  useEffect(() => {
    const flush = () => saveSessions(sessions, storageKey);
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [sessions]);

  function patchSession(id: string, patch: Partial<Session>) {
    setSessions(all => all.map(s => (s.id === id ? {...s, ...patch} : s)));
  }

  function patchTurn(sessionId: string, turnId: string, patch: (turn: Turn) => Partial<Turn>) {
    setSessions(all =>
      all.map(s =>
        s.id !== sessionId
          ? s
          : {...s, turns: s.turns.map(t => (t.id === turnId ? {...t, ...patch(t)} : t))},
      ),
    );
  }

  async function run(session: Session, history: Turn[], question: string, model: Model) {
    if (running.current.has(session.id)) return;
    // 옵션을 설정할 수 없는 모델에는 숨은 값을 쓰지 않고 기본값을 쓴다.
    const applied = model.sampling ? settings : DEFAULT_SETTINGS;
    const controller = new AbortController();
    running.current.set(session.id, controller);

    const turn: Turn = {
      id: crypto.randomUUID(),
      at: Date.now(),
      model: model.id,
      question,
      answer: '',
      status: 'running',
    };
    patchSession(session.id, {turns: [...history, turn]});
    const base = {at: turn.at, stream: applied.stream, requested_model: model.id};

    try {
      const {sources, graph, metrics} = await sendChat(
        model,
        history,
        question,
        applied,
        controller.signal,
        text => patchTurn(session.id, turn.id, t => ({answer: t.answer + text, searching: undefined})),
        searching => patchTurn(session.id, turn.id, () => ({searching})),
        route?.(session.id),
      );
      patchTurn(session.id, turn.id, () => ({status: 'done', sources, graph, result: metrics}));
      record?.({...base, status: 'done'}, metrics);
    } catch (error) {
      const message = error instanceof TypeError ? '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.' : (error as Error).message;
      patchTurn(session.id, turn.id, () =>
        controller.signal.aborted ? {status: 'stopped'} : {status: 'error', error: message},
      );
      record?.(
        {...base, status: controller.signal.aborted ? 'stopped' : 'error'},
        error instanceof ChatError ? error.metrics : undefined,
      );
    } finally {
      running.current.delete(session.id);
    }
  }

  return {
    sessions,
    current,
    select: setCurrentId,
    setDraft: (draft: string) => patchSession(current.id, {draft}),
    setModel: (model: string) => patchSession(current.id, {model}),
    send(question: string, model: Model) {
      if (running.current.has(current.id)) return;
      patchSession(current.id, {draft: ''});
      void run(current, current.turns, question, model);
    },
    /** 마지막 질문을 지금 꽂힌 모델로 다시 보낸다. */
    retry(model: Model) {
      const last = current.turns.at(-1);
      if (last) void run(current, current.turns.slice(0, -1), last.question, model);
    },
    stop: () => running.current.get(current.id)?.abort(),
    create() {
      const empty = sessions.find(s => s.turns.length === 0);
      const session = empty ?? newSession(current.model);
      if (!empty) setSessions([session, ...sessions]);
      setCurrentId(session.id);
    },
    remove(id: string) {
      running.current.get(id)?.abort();
      const rest = sessions.filter(s => s.id !== id);
      const next = rest.length ? rest : [newSession(current.model)];
      setSessions(next);
      if (id === current.id) setCurrentId(next[0].id);
    },
  };
}
