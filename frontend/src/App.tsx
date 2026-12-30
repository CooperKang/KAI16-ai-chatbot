import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {ChatComposer} from '@astryxdesign/core/Chat';
import {Drawer} from '@astryxdesign/core/Drawer';
import {IconButton} from '@astryxdesign/core/IconButton';
import {useEffect, useState} from 'react';

import {fetchModels} from './api';
import {Icon} from './Icon';
import {ModelSwitch} from './ModelSwitch';
import {Opening} from './Opening';
import {Monitor} from './Monitor';
import {Options} from './Options';
import {Sessions, titleOf} from './Sessions';
import {loadSettings, saveSettings} from './storage';
import {Transcript} from './Transcript';
import type {Limits, Model, Session} from './types';
import {useChat} from './useChat';
import {useRequests} from './useRequests';

export function App() {
  const [catalog, setCatalog] = useState<{models: Model[]; limits: Limits} | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [drawer, setDrawer] = useState<'sessions' | 'options' | null>(null);
  const [removing, setRemoving] = useState<Session | null>(null);
  const [isMonitoring, setMonitoring] = useState(false);
  const [isClearing, setClearing] = useState(false);
  const requests = useRequests();
  const chat = useChat(settings, requests.add);
  const {current} = chat;

  const load = () => {
    setLoadError(false);
    fetchModels().then(setCatalog, () => setLoadError(true));
  };
  useEffect(load, []);
  useEffect(() => saveSettings(settings), [settings]);

  if (!catalog) {
    return (
      <main className="boot">
        <h1 className="sign">교환대</h1>
        {loadError ? (
          <>
            <p>서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인한 뒤 다시 불러오세요.</p>
            <Button label="다시 불러오기" variant="primary" onClick={load} />
          </>
        ) : (
          <p>모델 목록을 불러오는 중입니다.</p>
        )}
      </main>
    );
  }

  const model = catalog.models.find(m => m.id === current.model) ?? catalog.models[0];
  const isRunning = current.turns.at(-1)?.status === 'running';

  const sessions = (
    <Sessions
      sessions={chat.sessions}
      currentId={current.id}
      onSelect={id => {
        chat.select(id);
        setMonitoring(false);
        setDrawer(null);
      }}
      onCreate={() => {
        chat.create();
        setMonitoring(false);
        setDrawer(null);
      }}
      onRemove={setRemoving}
    />
  );
  const options = (
    <Options model={model} limits={catalog.limits} settings={settings} onChange={setSettings} />
  );

  return (
    <div className="shell" data-monitoring={isMonitoring}>
      <aside className="side" aria-label="대화">
        <h1 className="sign">교환대</h1>
        {sessions}
      </aside>

      <main className="main">
        <header className="bar">
          <IconButton className="open-sessions" label="대화 목록 열기" variant="ghost" icon={<Icon name="list" />} onClick={() => setDrawer('sessions')} />
          <p className="bar-title">{isMonitoring ? '요청 기록' : titleOf(current)}</p>
          <Button
            label={isMonitoring ? '대화로 돌아가기' : '개발자 모드'}
            variant="secondary"
            size="sm"
            icon={<Icon name={isMonitoring ? 'close' : 'gauge'} />}
            onClick={() => setMonitoring(!isMonitoring)}
          />
          <IconButton className="open-options" label="옵션 열기" variant="ghost" icon={<Icon name="sliders" />} onClick={() => setDrawer('options')} />
        </header>

        {isMonitoring ? (
          <Monitor records={requests.records} models={catalog.models} onClear={() => setClearing(true)} />
        ) : current.turns.length === 0 ? (
          <Opening onPick={chat.setDraft} />
        ) : (
          <Transcript key={current.id} turns={current.turns} models={catalog.models} onRetry={() => chat.retry(model)} />
        )}

        {!isMonitoring && <div className="dock">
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
              placeholder={`${model.name}에 보낼 메시지`}
            />
          </div>
        </div>}
      </main>

      <aside className="panel" aria-label="옵션">
        <h2>옵션</h2>
        {options}
      </aside>

      <Drawer isOpen={drawer === 'sessions'} onOpenChange={() => setDrawer(null)} side="start" width={288} label="대화 목록">
        <div className="drawer">
          <DrawerHead title="대화" onClose={() => setDrawer(null)} />
          {sessions}
        </div>
      </Drawer>
      <Drawer isOpen={drawer === 'options'} onOpenChange={() => setDrawer(null)} side="end" width={320} label="옵션">
        <div className="drawer">
          <DrawerHead title="옵션" onClose={() => setDrawer(null)} />
          {options}
        </div>
      </Drawer>

      <AlertDialog
        isOpen={isClearing}
        onOpenChange={setClearing}
        title="요청 기록을 모두 지울까요?"
        description="이 브라우저에 남은 기록이 지워지며 되돌릴 수 없습니다. 대화는 그대로 남습니다."
        cancelLabel="취소"
        actionLabel="기록 지우기"
        onAction={() => {
          requests.clear();
          setClearing(false);
        }}
      />
      <AlertDialog
        isOpen={removing !== null}
        onOpenChange={isOpen => !isOpen && setRemoving(null)}
        title="이 대화를 삭제할까요?"
        description={removing ? `"${titleOf(removing)}" 대화가 지워지며 되돌릴 수 없습니다.` : ''}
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

function DrawerHead({title, onClose}: {title: string; onClose: () => void}) {
  return (
    <div className="drawer-head">
      <h2>{title}</h2>
      <IconButton label="닫기" variant="ghost" icon={<Icon name="close" />} onClick={onClose} />
    </div>
  );
}
