import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Selector} from '@astryxdesign/core/Selector';
import {TextArea} from '@astryxdesign/core/TextArea';
import {useState} from 'react';

import type {usePrompts} from './usePrompts';

interface Props {
  label: string;
  text: string;
  prompts: ReturnType<typeof usePrompts>;
  maxLength: number;
  onChange: (text: string) => void;
}

const GUIDE = 'guide';
const DRAFT = 'draft';
const CUSTOM = 'custom';

/** 글과 같은 프롬프트를 찾아 이름을 붙인다. */
function choicesFor(text: string, {system, saved}: Props['prompts']) {
  const choices = [
    {value: GUIDE, label: '기존 프롬프트', text: ''},
    ...saved.map(p => ({value: `saved:${p.name}`, label: p.name, text: p.text})),
  ];
  if (system.trim() && !saved.some(p => p.text === system))
    choices.push({value: DRAFT, label: '대화 화면에서 쓰던 프롬프트', text: system});
  let current = text.trim() ? choices.find(c => c.text === text) : choices[0];
  if (!current) choices.push((current = {value: CUSTOM, label: '직접 입력', text}));
  return {choices, current};
}

export const nameOfPrompt = (text: string, prompts: Props['prompts']) => choicesFor(text, prompts).current.label;

export function PromptPick({label, text, prompts, maxLength, onChange}: Props) {
  const [next, setNext] = useState<string | null>(null);
  const {choices, current} = choicesFor(text, prompts);

  return (
    <section className="compare-prompt" aria-label={label}>
      <h2>{label}</h2>
      <Selector
        label={`${label} 선택`}
        isLabelHidden
        width="100%"
        value={current.value}
        options={choices.map(({value, label}) => ({value, label}))}
        onChange={value => {
          const picked = choices.find(c => c.value === value)!.text;
          if (picked === text) return;
          // 직접 쓴 글은 어디에도 저장되어 있지 않으므로 먼저 묻는다.
          if (current.value === CUSTOM) setNext(picked);
          else onChange(picked);
        }}
      />
      <TextArea
        label={`${label} 내용`}
        isLabelHidden
        value={text}
        onChange={onChange}
        rows={7}
        maxLength={maxLength}
        width="100%"
        placeholder="비워 두면 policy.py의 기존 프롬프트를 씁니다. 직접 쓰거나 위에서 고르세요."
      />
      <AlertDialog
        isOpen={next !== null}
        onOpenChange={isOpen => !isOpen && setNext(null)}
        title={`${label}에 쓴 내용을 바꿀까요?`}
        description="직접 쓴 내용은 저장되지 않아 되돌릴 수 없습니다."
        cancelLabel="취소"
        actionLabel="바꾸기"
        onAction={() => {
          if (next !== null) onChange(next);
          setNext(null);
        }}
      />
    </section>
  );
}
