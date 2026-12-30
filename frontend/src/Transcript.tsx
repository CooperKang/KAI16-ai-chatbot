import {Button} from '@astryxdesign/core/Button';
import {ChatMessage, ChatMessageBubble, ChatMessageList} from '@astryxdesign/core/Chat';
import {Markdown} from '@astryxdesign/core/Markdown';
import {useEffect, useRef} from 'react';

import type {Model, Turn} from './types';

interface Props {
  turns: Turn[];
  models: Model[];
  onRetry: () => void;
}

function noticeFor(turn: Turn): string | null {
  if (turn.status === 'error') return turn.error ?? null;
  if (turn.status === 'stopped') return '답변을 멈췄습니다.';
  if (turn.result?.stop_reason === 'max_tokens')
    return turn.answer.trim()
      ? '최대 출력 토큰에 닿아 답변이 끊겼습니다. 이어서 써 달라고 보내 보세요.'
      : '답변을 쓰기 전에 최대 출력 토큰에 닿았습니다. 분야를 줄여 다시 물어보세요.';
  if (turn.result?.stop_reason === 'pause_turn')
    return '검색이 길어져 답변이 중간에 멈췄습니다. 다시 보내 보세요.';
  if (turn.result?.stop_reason === 'refusal')
    return '모델이 이 요청에는 답하지 않았습니다. 질문을 바꿔 보세요.';
  return null;
}

export function Transcript({turns, models, onRetry}: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const isPinned = useRef(true);
  // 응답의 모델 이름에는 날짜가 붙기도 한다. 예: claude-haiku-4-5-20251001
  const nameOf = (id: string) => models.find(model => id.startsWith(model.id))?.name ?? id;
  const last = turns.at(-1);

  // 맨 아래를 보고 있을 때만 새 글자를 따라 내려간다.
  useEffect(() => {
    if (isPinned.current) scroller.current?.scrollTo({top: scroller.current.scrollHeight});
  }, [turns]);

  useEffect(() => {
    isPinned.current = true;
    scroller.current?.scrollTo({top: scroller.current.scrollHeight});
  }, [last?.id]);

  return (
    <div
      ref={scroller}
      className="transcript"
      tabIndex={0}
      role="region"
      aria-label="대화 내용"
      onScroll={event => {
        const el = event.currentTarget;
        isPinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
    >
      <ChatMessageList align="top" gap={0} isStreaming={last?.status === 'running'} className="turns">
        {turns.map(turn => {
          const notice = noticeFor(turn);
          const answeredBy = nameOf(turn.result?.model ?? turn.model);
          return (
            <article key={turn.id} className="turn">
              <ChatMessage sender="user">
                <ChatMessageBubble>
                  <p className="question">{turn.question}</p>
                </ChatMessageBubble>
              </ChatMessage>
              <div className="answer">
                <p className="answer-by">{answeredBy}</p>
                {turn.answer && (
                  <Markdown headingLevelStart={1} isStreaming={turn.status === 'running'}>
                    {turn.answer}
                  </Markdown>
                )}
                {turn.status === 'running' && !turn.answer && (
                  <p className="waiting">{turn.searching ? `“${turn.searching}” 검색 중` : '연결 중'}</p>
                )}
                {notice && (
                  <div className="notice" data-error={turn.status === 'error'}>
                    <p>{notice}</p>
                    {turn === last && <Button label="다시 보내기" size="sm" onClick={onRetry} />}
                  </div>
                )}
                {!!turn.sources?.length && (
                  <section className="sources" aria-label="출처">
                    <h3>출처</h3>
                    <ol>
                      {turn.sources.map(source => (
                        <li key={source.url}>
                          <a href={source.url} target="_blank" rel="noreferrer">
                            {source.title}
                          </a>{' '}
                          <span>{new URL(source.url).hostname}</span>
                        </li>
                      ))}
                    </ol>
                    <p>AI가 검색해 정리한 내용입니다. 신청 전에 공식 누리집에서 조건을 확인하세요.</p>
                  </section>
                )}
                {turn.result?.input_tokens != null && turn.result.output_tokens != null && (
                  <p className="usage">
                    입력 {turn.result.input_tokens.toLocaleString('ko-KR')}토큰, 출력{' '}
                    {turn.result.output_tokens.toLocaleString('ko-KR')}토큰
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </ChatMessageList>
    </div>
  );
}
