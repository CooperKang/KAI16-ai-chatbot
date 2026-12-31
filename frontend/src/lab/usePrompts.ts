import {useEffect, useState} from 'react';

import {read, write} from '../storage';

const DRAFT = 'lab.system';
const SAVED = 'lab.prompts';

export interface SavedPrompt {
  name: string;
  text: string;
  at: number;
}

function loadSaved(): SavedPrompt[] {
  const saved = read<SavedPrompt[]>(SAVED);
  return Array.isArray(saved) ? saved : [];
}

/** 쓰고 있는 프롬프트와 이름 붙여 저장한 프롬프트. 둘 다 이 브라우저에만 남는다. */
export function usePrompts() {
  const [system, setSystem] = useState(() => read<string>(DRAFT) ?? '');
  const [saved, setSaved] = useState(loadSaved);
  useEffect(() => void write(DRAFT, system), [system]);

  /** 저장 공간에 실제로 쓴 뒤에만 목록을 바꾼다. */
  function store(next: SavedPrompt[]) {
    if (!write(SAVED, next)) return false;
    setSaved(next);
    return true;
  }

  return {
    system,
    setSystem,
    saved,
    /** 다른 탭에서 저장한 것을 지우지 않도록 저장된 목록을 다시 읽어 고친다. 같은 이름은 덮어쓴다. */
    save: (name: string) =>
      store([{name, text: system, at: Date.now()}, ...loadSaved().filter(p => p.name !== name)]),
    remove: (name: string) => store(loadSaved().filter(p => p.name !== name)),
  };
}
