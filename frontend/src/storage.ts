import type {RequestRecord, Session, Settings} from './types';

const SESSIONS = 'switchboard.sessions';
const SETTINGS = 'switchboard.settings';
const REQUESTS = 'switchboard.requests';

export const DEFAULT_SETTINGS: Settings = {
  stream: true,
  maxTokens: 2048,
  temperature: null,
  topP: null,
  topK: null,
};

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간이 없거나 막혀 있어도 대화는 계속할 수 있다.
  }
}

export function newSession(model = 'claude-haiku-5-5'): Session {
  return {id: crypto.randomUUID(), model, draft: '', turns: []};
}

export function loadSessions(): Session[] {
  const saved = read<Session[]>(SESSIONS);
  if (!Array.isArray(saved) || saved.length === 0) return [newSession()];
  // 답변 도중 창을 닫았다면 멈춘 답변으로 되살린다.
  return saved.map(session => ({
    ...session,
    turns: session.turns.map(turn =>
      turn.status === 'running' ? {...turn, status: 'stopped'} : turn,
    ),
  }));
}

export const saveSessions = (sessions: Session[]) => write(SESSIONS, sessions);
export const loadSettings = (): Settings => ({...DEFAULT_SETTINGS, ...read<Settings>(SETTINGS)});
export const saveSettings = (settings: Settings) => write(SETTINGS, settings);

export function loadRequests(): RequestRecord[] {
  const saved = read<RequestRecord[]>(REQUESTS);
  return Array.isArray(saved) ? saved : [];
}

export const saveRequests = (records: RequestRecord[]) => write(REQUESTS, records);
