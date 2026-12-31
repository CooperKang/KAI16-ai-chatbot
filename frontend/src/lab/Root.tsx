import {Button} from '@astryxdesign/core/Button';
import {useEffect, useState, useSyncExternalStore} from 'react';

import {fetchModels} from '../api';
import type {Catalog} from '../api';
import {Compare} from './Compare';
import {Lab} from './Lab';
import {fetchConfig} from './labApi';
import type {LabConfig} from './labApi';
import {usePrompts} from './usePrompts';

const useHash = () =>
  useSyncExternalStore(
    notify => {
      window.addEventListener('hashchange', notify);
      return () => window.removeEventListener('hashchange', notify);
    },
    () => location.hash,
  );

export function Root() {
  const [ready, setReady] = useState<{catalog: Catalog; config: LabConfig} | null>(null);
  const [error, setError] = useState('');
  const prompts = usePrompts();
  const isComparing = useHash() === '#compare';

  const load = () => {
    setError('');
    Promise.all([fetchModels(), fetchConfig()]).then(
      ([catalog, config]) => setReady({catalog, config}),
      (reason: Error) => setError(reason instanceof TypeError ? '서버에 연결하지 못했습니다.' : reason.message),
    );
  };
  useEffect(load, []);

  if (!ready) {
    return (
      <main className="boot">
        <h1 className="sign">프롬프트 실험실</h1>
        <p>{error || '모델 목록을 불러오는 중입니다.'}</p>
        {error && <Button label="다시 불러오기" variant="primary" onClick={load} />}
      </main>
    );
  }

  // 화면을 오가도 받고 있던 답변을 잃지 않도록 둘 다 띄워 두고 하나만 보여 준다.
  return (
    <>
      <div hidden={isComparing}>
        <Lab {...ready} prompts={prompts} />
      </div>
      <div hidden={!isComparing}>
        <Compare {...ready} prompts={prompts} />
      </div>
    </>
  );
}
