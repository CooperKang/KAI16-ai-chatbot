import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {useEffect, useState} from 'react';

import type {Model, SentRequest, Session, Settings} from '../types';
import {fetchPreview} from './labApi';

interface Props {
  model: Model;
  session: Session;
  settings: Settings;
  system: string;
  /** 이 대화에서 마지막으로 보낸 요청. 새로고침하면 사라진다. */
  sent?: SentRequest;
}

const EXAMPLE = '(입력창에 쓴 메시지)';

export function RequestView({model, session, settings, system, sent}: Props) {
  const [view, setView] = useState(sent ? 'sent' : 'next');
  const [next, setNext] = useState<SentRequest | null>(null);
  const [error, setError] = useState('');
  const question = session.draft.trim();
  const isRunning = session.turns.at(-1)?.status === 'running';

  useEffect(() => {
    if (view !== 'next' || isRunning) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchPreview(model, session.turns, question || EXAMPLE, settings, system, controller.signal).then(
        request => {
          setNext(request);
          setError('');
        },
        (reason: Error) => !controller.signal.aborted && setError(reason.message),
      );
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [view, isRunning, model, session.turns, question, settings, system]);

  // 고치고 있으면 다음에 보낼 내용을, 보낸 직후에는 실제로 보낸 내용을 보여 준다.
  useEffect(() => setView('next'), [system]);
  useEffect(() => {
    if (question) setView('next');
  }, [question]);
  useEffect(() => {
    if (sent) setView('sent');
  }, [sent]);

  const shown = view === 'sent' ? sent : next;
  return (
    <div className="lab-request">
      <SegmentedControl label="볼 요청" value={view} onChange={setView} layout="fill">
        <SegmentedControlItem value="next" label="다음에 보낼 내용" />
        <SegmentedControlItem value="sent" label="마지막으로 보낸 내용" />
      </SegmentedControl>
      {view === 'next' && error && <p className="lab-error">{error}</p>}
      {view === 'next' && !question && (
        <p className="lab-message">입력창이 비어 있어 예시 메시지로 보여 줍니다.</p>
      )}
      {!shown && view === 'sent' && (
        <p className="lab-message">이 대화에서 보낸 요청이 없습니다. 새로고침 전에 보낸 내용도 여기에 남지 않습니다.</p>
      )}
      {shown && !(view === 'next' && error) && (
        <>
          <Part name="system" note={`${shown.system.length.toLocaleString('ko-KR')}자`} text={shown.system} />
          <Part name="messages" note={`${shown.messages.length}개`} text={JSON.stringify(shown.messages, null, 2)} />
          <Part name="tools" note={`${shown.tools.length}개`} text={JSON.stringify(shown.tools, null, 2)} />
          <Part name="그 밖의 값" note="모델과 옵션" text={JSON.stringify(shown.options, null, 2)} isClosed />
          <p className="lab-message">API 키는 여기에 나오지 않습니다.</p>
        </>
      )}
    </div>
  );
}

function Part({name, note, text, isClosed}: {name: string; note: string; text: string; isClosed?: boolean}) {
  return (
    <details className="lab-part" open={!isClosed}>
      <summary>
        <b>{name}</b> <span>{note}</span>
      </summary>
      <pre tabIndex={0}>{text}</pre>
    </details>
  );
}
