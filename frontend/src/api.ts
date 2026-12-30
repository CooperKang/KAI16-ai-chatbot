import type {Limits, Metrics, Model, Settings, Turn} from './types';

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

export async function fetchModels(): Promise<{models: Model[]; limits: Limits}> {
  const response = await fetch('/api/models');
  if (!response.ok) throw new Error('모델 목록을 불러오지 못했습니다.');
  return response.json();
}

function toMessages(history: Turn[], question: string): ChatMessage[] {
  const messages = history
    .filter(turn => turn.answer.trim())
    .flatMap<ChatMessage>(turn => [
      {role: 'user', content: turn.question},
      {role: 'assistant', content: turn.answer},
    ]);
  return [...messages, {role: 'user', content: question}];
}

/** 모델이 받지 않는 옵션은 요청에서 뺀다. */
function toBody(model: Model, history: Turn[], question: string, settings: Settings) {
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

async function readError(response: Response): Promise<ChatError> {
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

export async function sendChat(
  model: Model,
  history: Turn[],
  question: string,
  settings: Settings,
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<Metrics> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(toBody(model, history, question, settings)),
    signal,
  });
  if (!response.ok) throw await readError(response);

  if (!settings.stream) {
    const {text, metrics} = await response.json();
    onText(text);
    return metrics;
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
      else if (event.type === 'error') throw new ChatError(event.message, event.metrics);
      else if (event.type === 'done') return event.metrics;
    }
  }
  throw new Error('답변이 끝나기 전에 연결이 끊겼습니다. 다시 보내 주세요.');
}
