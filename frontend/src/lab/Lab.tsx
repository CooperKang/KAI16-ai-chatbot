import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {ChatComposer} from '@astryxdesign/core/Chat';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Selector} from '@astryxdesign/core/Selector';
import {useEffect, useMemo, useState} from 'react';

import type {Catalog} from '../api';
import {buildKnowledge} from '../graph';
import {Icon} from '../Icon';
import {KnowledgeGraph} from '../KnowledgeGraph';
import {ModelSwitch} from '../ModelSwitch';
import {Options} from '../Options';
import {titleOf} from '../Sessions';
import {loadSettings, saveSettings} from '../storage';
import {Transcript} from '../Transcript';
import type {SentRequest, Session} from '../types';
import {useChat} from '../useChat';
import {Welcome} from '../Welcome';
import type {LabConfig} from './labApi';
import {LabHead} from './LabHead';
import {PromptEditor} from './PromptEditor';
import {RequestView} from './RequestView';
import type {usePrompts} from './usePrompts';

// 사용자 화면의 대화와 그래프에 섞이지 않게 따로 저장한다.
const SESSIONS = 'lab.sessions';
const SETTINGS = 'lab.settings';

interface Props {
  catalog: Catalog;
  config: LabConfig;
  prompts: ReturnType<typeof usePrompts>;
}

export function Lab({catalog, config, prompts}: Props) {
  const [settings, setSettings] = useState(() => loadSettings(SETTINGS));
  const [removing, setRemoving] = useState<Session | null>(null);
  const [sent, setSent] = useState<Record<string, SentRequest>>({});
  const chat = useChat(settings, undefined, SESSIONS, sessionId => ({
    path: '/api/lab/chat',
    extra: {system: prompts.system},
    onRequest: request => setSent(all => ({...all, [sessionId]: request})),
  }));
  const {current} = chat;
  const graphKey = chat.sessions.flatMap(s => s.turns.filter(t => t.graph).map(t => t.id)).join();
  const knowledge = useMemo(() => buildKnowledge(chat.sessions), [graphKey]);

  useEffect(() => saveSettings(settings, SETTINGS), [settings]);

  const model = catalog.models.find(m => m.id === current.model) ?? catalog.models[0];
  const isRunning = current.turns.at(-1)?.status === 'running';

  return (
    <div className="lab">
      <aside className="lab-prompt" aria-labelledby="lab-prompt-title">
        <LabHead mode="chat" />
        <h2 id="lab-prompt-title">시스템 프롬프트</h2>
        <PromptEditor config={config} prompts={prompts} />
      </aside>

      <main className="main">
        <header className="bar">
          <div className="lab-sessions">
            <Selector
              label="대화"
              isLabelHidden
              size="sm"
              width="100%"
              value={current.id}
              onChange={chat.select}
              options={chat.sessions.map(session => ({value: session.id, label: titleOf(session)}))}
            />
          </div>
          <IconButton label="이 대화 삭제" variant="ghost" size="sm" icon={<Icon name="trash" />} onClick={() => setRemoving(current)} />
          <Button label="새 대화" variant="primary" size="sm" icon={<Icon name="plus" />} onClick={chat.create} />
        </header>

        {current.turns.length === 0 ? (
          <Welcome key={current.id} fields={catalog.fields} onStart={question => chat.send(question, model)} />
        ) : (
          <Transcript key={current.id} turns={current.turns} models={catalog.models} onRetry={() => chat.retry(model)} />
        )}

        <div className="dock">
          <div className="board">
            <ModelSwitch models={catalog.models} value={model.id} onChange={chat.setModel} />
            <ChatComposer
              key={current.id}
              elevation="none"
              value={current.draft}
              onChange={chat.setDraft}
              onSubmit={text => text.trim() && chat.send(text.trim(), model)}
              isStopShown={isRunning}
              onStop={chat.stop}
              placeholder="프롬프트를 시험할 메시지를 적어 주세요"
            />
          </div>
          <Options model={model} limits={catalog.limits} settings={settings} onChange={setSettings} />
        </div>
      </main>

      <div className="lab-result" data-empty={knowledge.nodes.length === 0}>
        <section aria-labelledby="lab-request-title">
          <h2 id="lab-request-title">전송 내용</h2>
          <RequestView
            key={current.id}
            model={model}
            session={current}
            settings={settings}
            system={prompts.system}
            sent={sent[current.id]}
          />
        </section>
        <section aria-labelledby="lab-graph-title">
          <h2 id="lab-graph-title">지식 그래프</h2>
          <KnowledgeGraph knowledge={knowledge} onAsk={chat.setDraft} />
        </section>
      </div>

      <AlertDialog
        isOpen={removing !== null}
        onOpenChange={isOpen => !isOpen && setRemoving(null)}
        title="이 대화를 삭제할까요?"
        description={removing ? `"${titleOf(removing)}" 대화와 여기서 쌓인 그래프가 지워지며 되돌릴 수 없습니다.` : ''}
        cancelLabel="취소"
        actionLabel="삭제"
        onAction={() => {
          if (removing) chat.remove(removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
}
