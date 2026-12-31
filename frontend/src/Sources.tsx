import type {Source} from './types';

export function Sources({sources}: {sources?: Source[]}) {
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
      <p>AI가 검색해 정리한 내용입니다. 신청 전에 공식 누리집에서 조건을 확인하세요.</p>
    </section>
  );
}
