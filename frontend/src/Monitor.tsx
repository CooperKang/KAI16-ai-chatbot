import {Button} from '@astryxdesign/core/Button';
import {pixel, proportional, Table} from '@astryxdesign/core/Table';
import type {TableColumn} from '@astryxdesign/core/Table';
import {useState} from 'react';

import type {Model, RequestRecord} from './types';

interface Props {
  records: RequestRecord[];
  models: Model[];
  onClear: () => void;
}

type Row = RequestRecord & Record<string, unknown>;

const NONE = '미제공';
const count = (value: number | null) => value?.toLocaleString('ko-KR') ?? NONE;
const ms = (value: number | null) => (value === null ? NONE : `${count(value)}ms`);
const usd = (value: number | null) => (value === null ? NONE : `$${value.toFixed(6)}`);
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

function Detail({record, nameOf}: {record: RequestRecord; nameOf: (id: string) => string}) {
  const {first_text_ms: first, total_ms: total} = record;
  const isSubstituted = !record.model.startsWith(record.requested_model);
  const reason = record.stop_reason && STOP_REASONS[record.stop_reason];
  const fields: [string, string][] = [
    ['요청 ID', record.request_id ?? NONE],
    ['응답 모델', record.status === 'done' ? record.model : NONE],
    ['입력 토큰', count(record.input_tokens)],
    [
      '출력 토큰',
      count(record.output_tokens) +
        (record.thinking_tokens === null ? '' : ` (추론 ${count(record.thinking_tokens)} 포함)`),
    ],
    ['추정 비용', usd(record.estimated_cost)],
    ['종료 사유', reason ? `${record.stop_reason} (${reason})` : ending(record)],
    ...(record.error ? [['오류', record.error] as [string, string]] : []),
  ];
  return (
    <section className="detail" aria-labelledby="detail-title">
      <h2 id="detail-title">
        {nameOf(record.requested_model)}, {time(record.at)}
      </h2>
      {total === null ? (
        <p className="detail-note">
          {record.status === 'stopped'
            ? '중간에 멈춘 요청이라 서버가 잰 시간과 사용량을 받지 못했습니다. 멈추기 전까지의 토큰은 요금에 포함될 수 있습니다.'
            : '서버가 잰 시간과 사용량을 받지 못한 요청입니다.'}
        </p>
      ) : (
        <>
          <TimeBar record={record} scale={total} />
          <ul className="time-legend">
            {first === null ? (
              <li>
                <i className="time-whole" />
                전체 {ms(total)}
              </li>
            ) : (
              <>
                <li>
                  <i className="time-wait" />
                  첫 본문까지 {ms(first)}
                </li>
                <li>
                  <i className="time-body" />
                  그 뒤 {ms(total - first)}
                </li>
                <li>전체 {ms(total)}</li>
              </>
            )}
          </ul>
          {!record.stream && (
            <p className="detail-note">Stream 모드를 끈 요청은 답변이 한 번에 와서 첫 본문 시간을 잴 수 없습니다.</p>
          )}
        </>
      )}
      <dl className="fields">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {record.status === 'done' && isSubstituted && (
        <p className="detail-note">고른 모델이 거절해 다른 모델이 이어 답했습니다. 단가가 달라 비용을 추정하지 않았습니다.</p>
      )}
    </section>
  );
}

export function Monitor({records, models, onClear}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const nameOf = (id: string) => models.find(model => model.id === id)?.name ?? id;

  if (records.length === 0) {
    return (
      <div className="monitor-empty">
        <h2>아직 기록이 없습니다</h2>
        <p>대화로 돌아가 메시지를 보내면 요청마다 걸린 시간, 토큰 수, 추정 비용이 여기에 쌓입니다.</p>
      </div>
    );
  }

  const selected = records.find(r => r.id === selectedId) ?? records[0];
  const scale = Math.max(...known(records.map(r => r.total_ms)), 1);
  const columns: TableColumn<Row>[] = [
    {
      key: 'at',
      header: '보낸 시각',
      width: pixel(136),
      renderCell: r => (
        <button
          type="button"
          className="record-open"
          aria-pressed={r.id === selected.id}
          aria-label={`${time(r.at)} 요청 자세히 보기`}
          onClick={() => setSelectedId(r.id)}
        >
          {time(r.at)}
        </button>
      ),
    },
    {
      key: 'requested_model',
      header: '모델',
      width: pixel(124),
      renderCell: r => (
        <span className="record-model" data-line={r.requested_model}>
          <i className="jack-hole" />
          {nameOf(r.requested_model)}
        </span>
      ),
    },
    {key: 'first_text_ms', header: '첫 본문', width: pixel(92), align: 'end', renderCell: r => ms(r.first_text_ms)},
    {key: 'total_ms', header: '전체', width: pixel(92), align: 'end', renderCell: r => ms(r.total_ms)},
    {
      key: 'bar',
      header: '시간 비교',
      width: proportional(1, {minWidth: 120}),
      renderCell: r => <TimeBar record={r} scale={scale} />,
    },
    {key: 'input_tokens', header: '입력', width: pixel(76), align: 'end', renderCell: r => count(r.input_tokens)},
    {key: 'output_tokens', header: '출력', width: pixel(76), align: 'end', renderCell: r => count(r.output_tokens)},
    {key: 'estimated_cost', header: '추정 비용', width: pixel(104), align: 'end', renderCell: r => usd(r.estimated_cost)},
    {
      key: 'stop_reason',
      header: '종료 사유',
      width: pixel(124),
      renderCell: r => <span data-error={r.status === 'error'}>{ending(r)}</span>,
    },
  ];

  return (
    <div className="monitor" tabIndex={0} role="region" aria-label="요청 기록">
      <Summary records={records} />
      <Detail record={selected} nameOf={nameOf} />
      <section className="records" aria-label="요청 목록">
        <Table<Row> data={records as Row[]} columns={columns} idKey="id" density="compact" hasHover />
      </section>
      <footer className="monitor-foot">
        <p>
          시간은 우리 서버가 요청을 받은 때부터 잽니다. 추정 비용은 공개 단가로 계산해 실제 청구액과 다를 수 있습니다.
          이 브라우저에서 보낸 최근 200건만 보이며, 대화 내용은 기록하지 않습니다.
        </p>
        <Button label="기록 지우기" variant="secondary" size="sm" onClick={onClear} />
      </footer>
    </div>
  );
}
