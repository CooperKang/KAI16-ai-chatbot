import {Button} from '@astryxdesign/core/Button';
import {Settle} from '@lucasmarkes/hairline/react';
import {useLayoutEffect, useRef, useState} from 'react';
import type {PointerEvent} from 'react';

import type {GraphNode, Knowledge, NodeKind} from './graph';
import {labelOf, useLayout} from './useLayout';

interface Props {
  knowledge: Knowledge;
  onAsk: (question: string) => void;
}

const KINDS: Record<NodeKind, string> = {field: '분야', policy: '정책', news: '뉴스'};

export function KnowledgeGraph({knowledge, onAsk}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const {nodes, links} = knowledge;

  if (nodes.length === 0) {
    return (
      <div className="graph-empty">
        <Settle theme="light" intensity={0.7} label="흩어진 조각이 하나의 연결도로 모이는 그림" />
        <p>대화에서 찾은 정책과 뉴스가 여기에 이어집니다. 새로 물을 때마다 그래프가 자랍니다.</p>
      </div>
    );
  }

  const byId = new Map(nodes.map(node => [node.id, node]));
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const neighbors = selected
    ? links
        .filter(l => l.source === selected.id || l.target === selected.id)
        .map(l => ({node: byId.get(l.source === selected.id ? l.target : l.source)!, why: l.why}))
    : [];
  const count = (kind: NodeKind) => nodes.filter(node => node.kind === kind).length;

  return (
    <div className="graph">
      <ul className="graph-legend">
        {(Object.keys(KINDS) as NodeKind[]).map(kind => (
          <li key={kind} data-kind={kind}>
            <i />
            {KINDS[kind]} {count(kind)}
          </li>
        ))}
      </ul>

      <Canvas
        knowledge={knowledge}
        selectedId={selected?.id ?? null}
        near={new Set(neighbors.map(n => n.node.id))}
        onSelect={id => setSelectedId(id === selectedId ? null : id)}
      />

      {selected ? (
        <section className="graph-detail" aria-live="polite">
          <h3 data-kind={selected.kind}>{selected.name}</h3>
          {selected.summary && <p>{selected.summary}</p>}
          {selected.url && (
            <a href={selected.url} target="_blank" rel="noreferrer">
              {selected.kind === 'news' ? '기사 보기' : '근거 자료 보기'} ({new URL(selected.url).hostname})
            </a>
          )}
          <ul>
            {neighbors.map(({node, why}) => (
              <li key={node.id}>
                <button type="button" onClick={() => setSelectedId(node.id)}>
                  {node.name}
                </button>
                <span>{why || KINDS[node.kind]}</span>
              </li>
            ))}
          </ul>
          <Button label="이어서 물어보기" size="sm" variant="secondary" onClick={() => onAsk(questionFor(selected))} />
        </section>
      ) : (
        <p className="graph-note">점을 누르면 이어진 정책과 근거 자료가 보입니다. 끌어서 옮길 수도 있습니다.</p>
      )}

      <details className="graph-list">
        <summary>목록으로 보기</summary>
        {nodes
          .filter(node => node.kind === 'field')
          .map(field => (
            <section key={field.id}>
              <h3>{field.name}</h3>
              <ul>
                {links
                  .filter(l => l.source === field.id)
                  .map(l => byId.get(l.target)!)
                  .map(policy => (
                    <li key={policy.id}>
                      <button type="button" onClick={() => setSelectedId(policy.id)}>
                        {policy.name}
                      </button>
                      <span>{policy.summary}</span>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
      </details>
    </div>
  );
}

function questionFor({kind, name}: GraphNode): string {
  if (kind === 'field') return `${name} 분야에서 아직 다루지 않은 정책을 더 알려 줘.`;
  if (kind === 'news') return `“${name}” 기사와 관련해 정책이 어떻게 바뀌는지 알려 줘.`;
  return `${name}의 신청 자격과 방법을 자세히 알려 줘.`;
}

interface CanvasProps {
  knowledge: Knowledge;
  selectedId: string | null;
  near: Set<string>;
  onSelect: (id: string) => void;
}

/** 가장 작은 글자(12px)가 11px보다 작아지지 않는 배율. 더 줄여야 들어가면 스크롤한다. */
const MIN_SCALE = 0.92;

function Canvas({knowledge: {nodes, links}, ...props}: CanvasProps) {
  const {selectedId, near, onSelect} = props;
  const svg = useRef<SVGSVGElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const press = useRef<{id: string; x: number; y: number; moved: boolean} | null>(null);
  const {placed, drag} = useLayout({nodes, links});

  // 점이 적을 때 지나치게 커지지 않도록 최소 크기를 둔다.
  const all = [...placed.values()];
  const left = Math.min(-210, ...all.map(n => n.x - n.width / 2 - 14));
  const right = Math.max(210, ...all.map(n => n.x + n.width / 2 + 14));
  const top = Math.min(-170, ...all.map(n => n.y - n.height / 2 - 14));
  const bottom = Math.max(170, ...all.map(n => n.y + n.height / 2 + 14));

  // 그래프가 틀보다 크면 가운데부터 보여 준다.
  const isPlaced = all.length > 0;
  useLayoutEffect(() => {
    const el = frame.current!;
    el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2);
  }, [isPlaced]);

  function toPoint(event: PointerEvent) {
    const matrix = svg.current!.getScreenCTM()!.inverse();
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
  }

  return (
    <div ref={frame} className="graph-canvas">
      <svg
        ref={svg}
        style={{minWidth: (right - left) * MIN_SCALE, minHeight: (bottom - top) * MIN_SCALE}}
        viewBox={`${left} ${top} ${right - left} ${bottom - top}`}
        role="group"
        aria-label="정책 지식 그래프"
        onPointerMove={event => {
          const start = press.current;
          if (!start) return;
          if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
          start.moved = true;
          drag(start.id, toPoint(event));
        }}
        onPointerUp={() => {
          const start = press.current;
          press.current = null;
          if (start?.moved) drag(start.id, null);
          else if (start) onSelect(start.id);
        }}
        onPointerCancel={() => {
          if (press.current) drag(press.current.id, null);
          press.current = null;
        }}
      >
        {links.map(link => {
          const [a, b] = [placed.get(link.source), placed.get(link.target)];
          if (!a || !b) return null;
          const isOn = link.source === selectedId || link.target === selectedId;
          return (
            <line
              key={`${link.source}|${link.target}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              data-kind={link.source.startsWith('p:') ? 'related' : 'belongs'}
              data-dim={selectedId !== null && !isOn}
            />
          );
        })}
        {nodes.map(node => {
          const at = placed.get(node.id);
          if (!at) return null;
          const isSelected = node.id === selectedId;
          return (
            <g
              key={node.id}
              className="node"
              transform={`translate(${at.x} ${at.y})`}
              data-kind={node.kind}
              data-latest={node.isLatest}
              data-dim={selectedId !== null && !isSelected && !near.has(node.id)}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${KINDS[node.kind]} ${node.name}`}
              onPointerDown={event => {
                event.currentTarget.ownerSVGElement!.setPointerCapture(event.pointerId);
                press.current = {id: node.id, x: event.clientX, y: event.clientY, moved: false};
              }}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onSelect(node.id);
              }}
            >
              <title>{node.name}</title>
              {node.kind === 'news' ? (
                <>
                  <rect className="node-hit" x={-at.width / 2} y={-14} width={at.width} height={at.height} />
                  <circle r={7} />
                  <text y={22}>{labelOf(node)}</text>
                </>
              ) : (
                <>
                  <rect x={-at.width / 2} y={-at.height / 2} width={at.width} height={at.height} />
                  <text y={5}>{labelOf(node)}</text>
                </>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
