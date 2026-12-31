import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useState} from 'react';

import {Icon} from '../Icon';
import type {LabConfig} from './labApi';
import type {usePrompts} from './usePrompts';

interface Props {
  config: LabConfig;
  prompts: ReturnType<typeof usePrompts>;
}

interface Pending {
  title: string;
  description: string;
  action: string;
  run: () => void;
}

export function PromptEditor({config, prompts}: Props) {
  const {system, setSystem, saved, save, remove} = prompts;
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);

  const trimmed = name.trim();
  const isEmpty = !system.trim();
  const isTaken = saved.some(p => p.name === trimmed);
  const isKept = isEmpty || system === config.guide || saved.some(p => p.text === system);

  /** 저장하지 않은 글이 사라질 때만 먼저 묻는다. */
  function replaceWith(text: string, nextName: string, done: string) {
    const run = () => {
      setSystem(text);
      setName(nextName);
      setMessage(done);
    };
    if (isKept) return run();
    setPending({
      title: '저장하지 않은 프롬프트를 지울까요?',
      description: '지금 쓴 내용은 저장되지 않아 되돌릴 수 없습니다.',
      action: '지우고 계속',
      run,
    });
  }

  function store() {
    const run = () =>
      setMessage(save(trimmed) ? `“${trimmed}” 저장함` : '저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.');
    if (!isTaken) return run();
    setPending({
      title: `“${trimmed}”을 덮어쓸까요?`,
      description: '전에 이 이름으로 저장한 프롬프트가 지금 쓴 내용으로 바뀝니다.',
      action: '덮어쓰기',
      run,
    });
  }

  return (
    <div className="lab-editor">
      <p className="lab-state" data-custom={!isEmpty}>
        {isEmpty ? '비어 있어 policy.py의 기존 프롬프트를 씁니다.' : '기존 역할과 답하는 방법 대신 이 프롬프트를 씁니다.'}
      </p>
      <TextArea
        label="시스템 프롬프트"
        isLabelHidden
        description="다음에 보내는 메시지부터 적용됩니다. 오늘 날짜와 지식 그래프 형식은 서버가 뒤에 붙입니다."
        value={system}
        onChange={text => {
          setSystem(text);
          setMessage('');
        }}
        placeholder="예: 당신은 신혼부부를 돕는 상담사입니다. 두 문장으로 답하세요."
        rows={16}
        maxLength={config.max_system_chars}
        width="100%"
      />
      <div className="lab-actions">
        <Button label="초기화" variant="secondary" size="sm" isDisabled={!system} onClick={() => replaceWith('', '', '초기화함')} />
        <Button
          label="기존 프롬프트 가져오기"
          variant="secondary"
          size="sm"
          isDisabled={system === config.guide}
          onClick={() => replaceWith(config.guide, '', '기존 프롬프트를 가져옴')}
        />
      </div>

      <form
        className="lab-save"
        onSubmit={event => {
          event.preventDefault();
          if (trimmed && !isEmpty) store();
        }}
      >
        <TextInput label="저장할 이름" value={name} onChange={setName} placeholder="예: 신혼부부용 짧은 답" width="100%" />
        <Button type="submit" label="저장" variant="primary" isDisabled={!trimmed || isEmpty} />
      </form>
      <p className="lab-message" role="status">
        {message}
      </p>

      <section className="lab-saved" aria-label="저장한 프롬프트">
        <h3>저장한 프롬프트</h3>
        {saved.length === 0 ? (
          <p className="lab-message">아직 없습니다. 이름을 적고 저장하면 이 브라우저에 남습니다.</p>
        ) : (
          <ul>
            {saved.map(p => (
              <li key={p.name}>
                <span className="lab-name" title={p.name}>
                  {p.name}
                </span>
                {p.text === system && <span className="lab-message">사용 중</span>}
                <Button
                  label="불러오기"
                  aria-label={`${p.name} 불러오기`}
                  variant="ghost"
                  size="sm"
                  isDisabled={p.text === system}
                  onClick={() => replaceWith(p.text, p.name, `“${p.name}” 불러옴`)}
                />
                <IconButton
                  label={`${p.name} 삭제`}
                  variant="ghost"
                  size="sm"
                  icon={<Icon name="trash" />}
                  onClick={() =>
                    setPending({
                      title: `“${p.name}”을 삭제할까요?`,
                      description: '저장한 프롬프트가 지워지며 되돌릴 수 없습니다.',
                      action: '삭제',
                      run: () => {
                        remove(p.name);
                        setMessage(`“${p.name}” 삭제함`);
                      },
                    })
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <AlertDialog
        isOpen={pending !== null}
        onOpenChange={isOpen => !isOpen && setPending(null)}
        title={pending?.title ?? ''}
        description={pending?.description ?? ''}
        cancelLabel="취소"
        actionLabel={pending?.action ?? ''}
        onAction={() => {
          pending?.run();
          setPending(null);
        }}
      />
    </div>
  );
}
