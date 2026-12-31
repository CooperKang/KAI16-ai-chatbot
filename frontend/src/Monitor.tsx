import {Button} from '@astryxdesign/core/Button';
import {useState} from 'react';

import type {Model, RequestRecord} from './types';

interface Props {
  records: RequestRecord[];
  models: Model[];
  onClear: () => void;
}

const NONE = '미제공';
const count = (value: number | null) => value?.toLocaleString('ko-KR') ?? NONE;
const ms = (value: number | null) => (value === null ? NONE : `${count(value)}ms`);
const usd = (value: number | null) => {
  if (value === null) return NONE;
  return value > 0 && value < 0.0001 ? '$0.0001 미만' : `$${value.toFixed(4)}`;
};
const time = (at: number) =>
  new Date(at).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

const STOP_REASONS: Record<string, string> = {
  end_turn: '답변 완료',
  max_tokens: '출력 상한 도달',
  refusal: '모델이 거절',
  model_context_window_exceeded: '문맥 길이 초과',
};

function ending(record: RequestRecord): string {
  if (record.status === 'stopped') return '사용자가 멈춤';
  if (record.status === 'error') return '오류';
  return record.stop_reason ?? NONE;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

const known = (values: (number | null)[]) => values.filter(value => value !== null);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** 첫 본문까지와 그 뒤를 나눈 막대. scale은 막대가 꽉 차는 시간이다. */
function TimeBar({record, scale}: {record: RequestRecord; scale: number}) {
  const {first_text_ms: first, total_ms: total} = record;
  if (total === null) return null;
  const width = (value: number) => `${(value / Math.max(scale, 1)) * 100}%`;
  const label =
    first === null
      ? `전체 ${ms(total)}`
      : `첫 본문까지 ${ms(first)}, 그 뒤 ${ms(total - first)}`;
  return (
    <span className="time-bar" role="img" aria-label={label} title={label}>
      <span className={first === null ? 'time-whole' : 'time-wait'} style={{width: width(first ?? total)}} />
      {first !== null && <span className="time-body" style={{width: width(total - first)}} />}
    </span>
  );
}

function Summary({records}: {records: RequestRecord[]}) {
  const costs = known(records.map(r => r.estimated_cost));
  const unknown = records.length - costs.length;
  return (
    <dl className="summary">
      <div>
        <dt>요청</dt>
        <dd>{count(records.length)}건</dd>
      </div>
      <div>
        <dt>첫 본문까지(중앙값)</dt>
        <dd>{ms(median(known(records.map(r => r.first_text_ms))))}</dd>
      </div>
      <div>
        <dt>전체 응답(중앙값)</dt>
        <dd>{ms(median(known(records.map(r => r.total_ms))))}</dd>
      </div>
      <div>
        <dt>입력과 출력 토큰</dt>
        <dd>
          {count(sum(known(records.map(r => r.input_tokens))))} / {count(sum(known(records.map(r => r.output_tokens))))}
        </dd>
      </div>
      <div>
        <dt>추정 비용 합계{unknown > 0 && `(${unknown}건 제외)`}</dt>
        <dd>{costs.length ? usd(sum(costs)) : NONE}</dd>
      </div>
    </dl>
  );
}

function Detail({record}: {record: RequestRecord}) {
  const isSubstituted = !record.model.startsWith(record.requested_model);
  const reason = record.stop_reason && STOP_REASONS[record.stop_reason];
  const fields: [string, string][] = [
    ['요청 ID', record.request_id ?? NONE],
    ['응답 모델', record.status === 'done' ? record.model : NONE],
    ['출력 중 추론 토큰', count(record.thinking_tokens)],
    ['웹 검색', record.searches == null ? NONE : `${record.searches}회`],
    ['Stream 모드', record.stream ? '켬' : '끔'],
    ['종료 사유', reason ? `${record.stop_reason} (${reason})` : ending(record)],
    ...(record.error ? [['오류', record.error] as [string, string]] : []),
  ];
  return (
    <div className="detail">
      <dl className="fields">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {record.total_ms === null && (
        <p>
          {record.status === 'stopped'
            ? '중간에 멈춰 서버가 잰 시간과 사용량을 받지 못했습니다. 멈추기 전까지의 토큰은 요금에 포함될 수 있습니다.'
            : '서버가 잰 시간과 사용량을 받지 못했습니다.'}
        </p>
      )}
      {record.total_ms !== null && !record.stream && (
        <p>Stream 모드를 끈 요청은 답변이 한 번에 와서 첫 본문 시간을 잴 수 없습니다.</p>
      )}
      {record.status === 'done' && isSubstituted && (
        <p>고른 모델이 거절해 다른 모델이 이어 답했습니다. 단가가 달라 비용을 추정하지 않았습니다.</p>
      )}
    </div>
  );
}

export function Monitor({records, models, onClear}: Props) {
  // 고르기 전에는 가장 최근 요청을 펼쳐 둔다. 빈 문자열은 모두 접은 상태다.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const nameOf = (id: string) => models.find(model => model.id === id)?.name ?? id;

  if (records.length === 0) {
    return (
      <p className="monitor-note">
        아직 기록이 없습니다. 메시지를 보내면 요청마다 걸린 시간, 토큰 수, 추정 비용이 여기에 쌓입니다.
      </p>
    );
  }

  const openId = selectedId ?? records[0].id;
  const scale = Math.max(...known(records.map(r => r.total_ms)), 1);

  return (
    <div className="monitor">
      <Summary records={records} />
      <ul className="time-legend">
        <li>
          <i className="time-wait" />첫 본문까지
        </li>
        <li>
          <i className="time-body" />그 뒤
        </li>
      </ul>
      <ul className="records">
        {records.map(r => {
          const isOpen = r.id === openId;
          return (
            <li key={r.id}>
              <button
                type="button"
                className="record"
                aria-expanded={isOpen}
                onClick={() => setSelectedId(isOpen ? '' : r.id)}
              >
                <span className="record-head">
                  <b>{nameOf(r.requested_model)}</b>
                  <span className="record-end" data-error={r.status === 'error'}>{ending(r)}</span>
                  <time>{time(r.at)}</time>
                </span>
                <TimeBar record={r} scale={scale} />
                <span className="record-values">
                  <span>첫 본문 {ms(r.first_text_ms)}</span>
                  <span>전체 {ms(r.total_ms)}</span>
                  <span>입력 {count(r.input_tokens)}</span>
                  <span>출력 {count(r.output_tokens)}</span>
                  <span>추정 {usd(r.estimated_cost)}</span>
                </span>
              </button>
              {isOpen && <Detail record={r} />}
            </li>
          );
        })}
      </ul>
      <p className="monitor-note">
        시간은 우리 서버가 요청을 받은 때부터 잽니다. 추정 비용은 토큰과 웹 검색(1회 $0.01)의 공개 단가로 계산해 실제 청구액과 다를 수 있습니다.
        이 브라우저에서 보낸 최근 200건만 보이며, 대화 내용은 기록하지 않습니다.
      </p>
      <Button label="기록 지우기" variant="secondary" size="sm" onClick={onClear} />
    </div>
  );
}
