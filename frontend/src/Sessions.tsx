import {Button} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';

import {Icon} from './Icon';
import type {Session} from './types';
import {pickedFields} from './Welcome';

interface Props {
  sessions: Session[];
  currentId: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRemove: (session: Session) => void;
}

export function titleOf({turns}: Session) {
  if (!turns[0]) return '새 대화';
  const {question} = turns[0];
  return pickedFields(question) ?? question.slice(0, 60);
}

export function Sessions({sessions, currentId, onSelect, onCreate, onRemove}: Props) {
  return (
    <div className="sessions">
      <Button label="새 대화" variant="primary" size="lg" width="100%" icon={<Icon name="plus" />} onClick={onCreate} />
      <nav aria-label="대화 목록">
        <ul>
          {sessions.map(session => (
            <li key={session.id} className="session" data-current={session.id === currentId}>
              <button
                type="button"
                className="session-open"
                aria-current={session.id === currentId ? 'true' : undefined}
                onClick={() => onSelect(session.id)}
              >
                {titleOf(session)}
              </button>
              <IconButton
                className="session-remove"
                label={`${titleOf(session)} 삭제`}
                variant="ghost"
                size="sm"
                icon={<Icon name="trash" />}
                onClick={() => onRemove(session)}
              />
            </li>
          ))}
        </ul>
      </nav>
      <p className="sessions-note">대화는 이 브라우저에만 저장됩니다. 보낸 내용은 답변을 만들기 위해 Claude API로 전달됩니다.</p>
    </div>
  );
}
