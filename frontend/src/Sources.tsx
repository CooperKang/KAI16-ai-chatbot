import type {Source} from './types';

export const SOURCES_NOTE = 'AI가 검색해 정리한 내용입니다. 신청 전에 공식 누리집에서 조건을 확인하세요.';

interface Props {
  sources?: Source[];
  /** 답변이 여럿이면 끄고 SOURCES_NOTE를 한 번만 보여 준다. */
  hasNote?: boolean;
}

export function Sources({sources, hasNote = true}: Props) {
  if (!sources?.length) return null;
  return (
    <section className="sources" aria-label="출처">
      <h3>출처</h3>
      <ol>
        {sources.map(source => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer">
              {source.title}
            </a>{' '}
            <span>{new URL(source.url).hostname}</span>
          </li>
        ))}
      </ol>
      {hasNote && <p>{SOURCES_NOTE}</p>}
    </section>
  );
}
