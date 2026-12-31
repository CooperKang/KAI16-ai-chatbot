import type {RequestRecord, Session, Settings} from './types';

const SESSIONS = 'switchboard.sessions';
const SETTINGS = 'policy.settings';
const REQUESTS = 'switchboard.requests';

export const DEFAULT_SETTINGS: Settings = {
  stream: true,
  maxTokens: 8192,
  temperature: null,
  topP: null,
  topK: null,
};

export function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** 저장했으면 true */
export function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // 저장 공간이 없거나 막혀 있어도 대화는 계속할 수 있다.
    return false;
  }
}

export function newSession(model = 'claude-haiku-5-5'): Session {
  return {id: crypto.randomUUID(), model, draft: '', turns: []};
}

export function loadSessions(key = SESSIONS): Session[] {
  const saved = read<Session[]>(key);
  if (!Array.isArray(saved) || saved.length === 0) return [newSession()];
  // 답변 도중 창을 닫았다면 멈춘 답변으로 되살린다.
  return saved.map(session => ({
    ...session,
    turns: session.turns.map(turn =>
      turn.status === 'running' ? {...turn, status: 'stopped'} : turn,
    ),
  }));
}

export const saveSessions = (sessions: Session[], key = SESSIONS) => void write(key, sessions);
export const loadSettings = (key = SETTINGS): Settings => ({...DEFAULT_SETTINGS, ...read<Settings>(key)});
export const saveSettings = (settings: Settings, key = SETTINGS) => void write(key, settings);

export function loadRequests(): RequestRecord[] {
  const saved = read<RequestRecord[]>(REQUESTS);
  return Array.isArray(saved) ? saved : [];
}

export const saveRequests = (records: RequestRecord[]) => void write(REQUESTS, records);
