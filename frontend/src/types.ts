export interface Model {
  id: string;
  name: string;
  summary: string;
  input_price: number;
  output_price: number;
  sampling: boolean;
}

export interface Limits {
  min_output_tokens: number;
  max_output_tokens: number;
}

/** 서버가 잰 요청 한 건. 알 수 없는 값은 null이다. */
export interface Metrics {
  request_id: string | null;
  requested_model: string;
  model: string;
  stream: boolean;
  first_text_ms: number | null;
  total_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  thinking_tokens: number | null;
  stop_reason: string | null;
  estimated_cost: number | null;
  error: string | null;
}

/** 개발자 모드의 기록 한 줄. 대화 내용은 담지 않는다. */
export interface RequestRecord extends Metrics {
  id: string;
  at: number;
  status: 'done' | 'stopped' | 'error';
}

/** 질문 하나와 그 답. 답한 모델이 함께 남는다. */
export interface Turn {
  id: string;
  model: string;
  question: string;
  answer: string;
  status: 'running' | 'done' | 'stopped' | 'error';
  error?: string;
  result?: Metrics;
}

export interface Session {
  id: string;
  model: string;
  draft: string;
  turns: Turn[];
}

export interface Settings {
  stream: boolean;
  maxTokens: number;
  temperature: number | null;
  topP: number | null;
  topK: number | null;
}
