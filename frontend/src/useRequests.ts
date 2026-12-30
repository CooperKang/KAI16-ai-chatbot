import {useEffect, useState} from 'react';

import {loadRequests, saveRequests} from './storage';
import type {Metrics, RequestRecord} from './types';

const MAX_RECORDS = 200;

export function useRequests() {
  const [records, setRecords] = useState(loadRequests);
  useEffect(() => saveRequests(records), [records]);

  return {
    records,
    clear: () => setRecords([]),
    /** 최근 기록이 앞에 온다. 멈춘 요청은 서버의 값을 받지 못해 비어 있다. */
    add(
      base: Pick<RequestRecord, 'at' | 'status' | 'stream' | 'requested_model'>,
      metrics?: Metrics,
    ) {
      const record: RequestRecord = {
        request_id: null,
        model: base.requested_model,
        first_text_ms: null,
        total_ms: null,
        input_tokens: null,
        output_tokens: null,
        thinking_tokens: null,
        searches: null,
        stop_reason: null,
        estimated_cost: null,
        error: null,
        ...metrics,
        ...base,
        id: crypto.randomUUID(),
      };
      setRecords(all => [record, ...all].slice(0, MAX_RECORDS));
    },
  };
}
