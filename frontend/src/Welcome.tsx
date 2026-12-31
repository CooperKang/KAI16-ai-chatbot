import {Button} from '@astryxdesign/core/Button';
import {useState} from 'react';

interface Props {
  fields: string[];
  onStart: (question: string) => void;
}

const PICKED_ENDING = ' 분야에서 지금 시행 중인 주요 정책을 알려 줘. 같이 보면 좋은 정책도 이어서 보여 줘.';

/** 분야를 골라 시작한 질문이면 고른 분야만 돌려준다. */
export const pickedFields = (question: string) =>
  question.endsWith(PICKED_ENDING) ? question.slice(0, -PICKED_ENDING.length) : null;

/** 챗봇이 먼저 관심 분야를 묻는다. */
export function Welcome({fields, onStart}: Props) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (field: string) =>
    setPicked(all => (all.includes(field) ? all.filter(f => f !== field) : [...all, field]));

  return (
    <div className="welcome">
      <h2>어떤 분야가 궁금하세요?</h2>
      <p>고른 분야에서 지금 시행 중인 정책을 찾고, 같이 보면 좋은 정책과 뉴스까지 이어 드립니다.</p>
      <div className="fields-pick" role="group" aria-label="관심 분야">
        {fields.map(field => (
          <button key={field} type="button" aria-pressed={picked.includes(field)} onClick={() => toggle(field)}>
            {field}
          </button>
        ))}
      </div>
      <Button
        label="고른 분야 알아보기"
        variant="primary"
        size="lg"
        isDisabled={picked.length === 0}
        onClick={() => onStart(picked.join(', ') + PICKED_ENDING)}
      />
      <p className="welcome-hint">
        상황을 직접 적어도 됩니다. 예를 들어 “내년에 결혼하는데 전세 대출을 받을 수 있을까?”처럼 물어보세요.
      </p>
    </div>
  );
}
