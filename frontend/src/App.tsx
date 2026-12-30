import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {ChatComposer} from '@astryxdesign/core/Chat';
import {Drawer} from '@astryxdesign/core/Drawer';
import {IconButton} from '@astryxdesign/core/IconButton';
import {useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';

import {fetchModels} from './api';
import type {Catalog} from './api';
import {buildKnowledge} from './graph';
import {Icon} from './Icon';
import {KnowledgeGraph} from './KnowledgeGraph';
import {ModelSwitch} from './ModelSwitch';
import {Monitor} from './Monitor';
import {Options} from './Options';
import {Sessions, titleOf} from './Sessions';
import {loadSettings, saveSettings} from './storage';
import {Transcript} from './Transcript';
import {Welcome} from './Welcome';
import type {Session} from './types';
import {useChat} from './useChat';
import {useRequests} from './useRequests';

type Panel = 'graph' | 'monitor';
const PANEL_TITLES = {graph: '지식 그래프', monitor: '개발자 모드'};

const WIDE = matchMedia('(min-width: 1181px)');

/** 넓은 화면에서는 패널을 대화 옆에 두고, 좁으면 서랍으로 연다. */
const useWide = () =>
  useSyncExternalStore(
    notify => {
      WIDE.addEventListener('change', notify);
      return () => WIDE.removeEventListener('change', notify);
    },
    () => WIDE.matches,
  );

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [isListOpen, setListOpen] = useState(false);
  const [removing, setRemoving] = useState<Session | null>(null);
  const [panel, setPanel] = useState<Panel | null>(WIDE.matches ? 'graph' : null);
  const [isExpanded, setExpanded] = useState(false);
  const [isClearing, setClearing] = useState(false);
  const isWide = useWide();
  const requests = useRequests();
  const chat = useChat(settings, requests.add);
  const {current} = chat;
  // 글자가 들어올 때마다 그래프를 다시 그리지 않도록 그래프가 달라질 때만 합친다.
  const graphKey = chat.sessions.flatMap(s => s.turns.filter(t => t.graph).map(t => t.id)).join();
  const knowledge = useMemo(() => buildKnowledge(chat.sessions), [graphKey]);

  const load = () => {
    setLoadError(false);
    fetchModels().then(setCatalog, () => setLoadError(true));
  };
  useEffect(load, []);
  useEffect(() => saveSettings(settings), [settings]);

  if (!catalog) {
    return (
      <main className="boot">
        <h1 className="sign">정부 정책 뽀개기</h1>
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
        setListOpen(false);
      }}
      onCreate={() => {
        chat.create();
        setListOpen(false);
      }}
      onRemove={setRemoving}
    />
  );
  const closePanel = () => {
    setPanel(null);
    setExpanded(false);
  };
  const panelBody =
    panel === 'graph' ? (
      <KnowledgeGraph
        knowledge={knowledge}
        onAsk={question => {
          chat.setDraft(question);
          setExpanded(false);
          if (!isWide) closePanel();
        }}
      />
    ) : (
      <Monitor records={requests.records} models={catalog.models} onClear={() => setClearing(true)} />
    );
  const isGraphExpanded = isWide && panel === 'graph' && isExpanded;

  return (
    <div className="shell" data-panel={isWide ? panel : null} data-expanded={isGraphExpanded}>
      <aside className="side" aria-label="대화">
        <h1 className="sign">정부 정책 뽀개기</h1>
        {sessions}
      </aside>

      <main className="main">
        <header className="bar">
          <IconButton className="open-sessions" label="대화 목록 열기" variant="ghost" icon={<Icon name="list" />} onClick={() => setListOpen(true)} />
          <p className="bar-title">{titleOf(current)}</p>
          {(['graph', 'monitor'] as const).map(name => (
            <Button
              key={name}
              label={PANEL_TITLES[name]}
              aria-expanded={panel === name}
              variant="secondary"
              size="sm"
              icon={<Icon name={name === 'graph' ? 'graph' : 'gauge'} />}
              onClick={() => (panel === name ? closePanel() : setPanel(name))}
            />
          ))}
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
              placeholder="궁금한 정책이나 내 상황을 적어 주세요"
            />
          </div>
          <Options model={model} limits={catalog.limits} settings={settings} onChange={setSettings} />
        </div>
      </main>

      {panel && isWide && (
        <aside className="panel" aria-label={PANEL_TITLES[panel]}>
          <PanelHead title={PANEL_TITLES[panel]} onClose={closePanel}>
            {panel === 'graph' && (
              <Button
                label={isExpanded ? '대화와 함께 보기' : '크게 보기'}
                variant="ghost"
                size="sm"
                icon={<Icon name="expand" />}
                onClick={() => setExpanded(!isExpanded)}
              />
            )}
          </PanelHead>
          {panelBody}
        </aside>
      )}

      <Drawer isOpen={isListOpen} onOpenChange={setListOpen} side="start" width={288} label="대화 목록">
        <div className="drawer">
          <PanelHead title="대화" onClose={() => setListOpen(false)} />
          {sessions}
        </div>
      </Drawer>
      <Drawer isOpen={panel !== null && !isWide} onOpenChange={closePanel} side="end" width={360} label={panel ? PANEL_TITLES[panel] : '패널'}>
        {panel && !isWide && (
          <div className="drawer">
            <PanelHead title={PANEL_TITLES[panel]} onClose={closePanel} />
            <div className="drawer-body">{panelBody}</div>
          </div>
        )}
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

function PanelHead({title, onClose, children}: {title: string; onClose: () => void; children?: ReactNode}) {
  return (
    <div className="panel-head">
      <h2>{title}</h2>
      {children}
      <IconButton label="닫기" variant="ghost" icon={<Icon name="close" />} onClick={onClose} />
    </div>
  );
}
