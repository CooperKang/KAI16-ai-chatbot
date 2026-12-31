import type {Limits, Metrics, Model, Reply, SentRequest, Settings, Turn} from './types';

/** 실패한 요청도 서버가 잰 값을 함께 전한다. */
export class ChatError extends Error {
  constructor(message: string, readonly metrics?: Metrics) {
    super(message);
  }
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface Catalog {
  models: Model[];
  fields: string[];
  limits: Limits;
}

export async function fetchModels(): Promise<Catalog> {
  const response = await fetch('/api/models');
  if (!response.ok) throw new Error('모델 목록을 불러오지 못했습니다.');
  return response.json();
}

/** 화면용 출처 번호는 모델에게 다시 보내지 않는다. */
const withoutCitations = (text: string) => text.replace(/ \[\d+\]\(https?:[^)]*\)/g, '');

function toMessages(history: Turn[], question: string): ChatMessage[] {
  const messages = history
    .filter(turn => turn.answer.trim())
    .flatMap<ChatMessage>(turn => [
      {role: 'user', content: turn.question},
      {role: 'assistant', content: withoutCitations(turn.answer)},
    ]);
  return [...messages, {role: 'user', content: question}];
}

/** 모델이 받지 않는 옵션은 요청에서 뺀다. */
export function toBody(model: Model, history: Turn[], question: string, settings: Settings) {
  return {
    model: model.id,
    messages: toMessages(history, question),
    stream: settings.stream,
    max_tokens: settings.maxTokens,
    ...(model.sampling && {
      temperature: settings.temperature,
      top_p: settings.topP,
      top_k: settings.topK,
    }),
  };
}

export async function readError(response: Response): Promise<ChatError> {
  const body = await response.json().catch(() => null);
  return new ChatError(describe(response.status, body?.detail), body?.metrics);
}

function describe(status: number, detail: unknown): string {
  if (typeof detail === 'string') return detail;
  const reason = Array.isArray(detail) ? String(detail[0]?.msg ?? '') : '';
  if (reason.startsWith('Value error, ')) return reason.slice('Value error, '.length);
  if (status === 422) return '대화가 너무 길거나 옵션이 맞지 않습니다. 새 대화를 시작해 주세요.';
  return '서버가 응답하지 않습니다. 잠시 뒤 다시 보내 주세요.';
}

/** 어디로 보낼지. 프롬프트 실험실은 다른 주소와 시스템 지시를 쓴다. */
export interface Route {
  path: string;
  extra?: Record<string, unknown>;
  onRequest?: (sent: SentRequest) => void;
}

export async function sendChat(
  model: Model,
  history: Turn[],
  question: string,
  settings: Settings,
  signal: AbortSignal,
  onText: (text: string) => void,
  onSearch: (query: string) => void,
  route: Route = {path: '/api/chat'},
): Promise<Reply> {
  const response = await fetch(route.path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...toBody(model, history, question, settings), ...route.extra}),
    signal,
  });
  if (!response.ok) throw await readError(response);

  if (!settings.stream) {
    const {text, request, ...reply} = await response.json();
    if (request) route.onRequest?.(request);
    onText(text);
    return reply;
  }

  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines) {
      const event = JSON.parse(line);
      if (event.type === 'text') onText(event.text);
      else if (event.type === 'request') route.onRequest?.(event.request);
      else if (event.type === 'search') onSearch(event.query);
      else if (event.type === 'error') throw new ChatError(event.message, event.metrics);
      else if (event.type === 'done') return event;
    }
  }
  throw new Error('답변이 끝나기 전에 연결이 끊겼습니다. 다시 보내 주세요.');
}
