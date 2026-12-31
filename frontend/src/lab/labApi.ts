import {readError, toBody} from '../api';
import type {Model, SentRequest, Settings, Turn} from '../types';

export interface LabConfig {
  /** policy.py의 역할과 답하는 방법 */
  guide: string;
  max_system_chars: number;
  /** 웹 검색 1회 요금(달러)과 요청 하나의 최대 횟수 */
  search: {price: number; max_uses: number};
}

export async function fetchConfig(): Promise<LabConfig> {
  const response = await fetch('/api/lab/config');
  if (!response.ok) throw new Error('실험실은 로컬 서버에서만 열립니다.');
  return response.json();
}

/** Claude에 보내지 않고, 보낼 내용만 서버에서 만들어 온다. */
export async function fetchPreview(
  model: Model,
  history: Turn[],
  question: string,
  settings: Settings,
  system: string,
  signal: AbortSignal,
): Promise<SentRequest> {
  const response = await fetch('/api/lab/preview', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...toBody(model, history, question, settings), system}),
    signal,
  });
  if (!response.ok) throw await readError(response);
  return response.json();
}
