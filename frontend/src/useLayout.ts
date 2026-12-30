import {forceLink, forceManyBody, forceSimulation, forceX, forceY} from 'd3-force';
import type {Simulation, SimulationLinkDatum, SimulationNodeDatum} from 'd3-force';
import {useEffect, useRef, useState} from 'react';

import type {GraphNode, Knowledge} from './graph';

export interface Placed extends SimulationNodeDatum {
  id: string;
  width: number;
  height: number;
  x: number;
  y: number;
}

const LABEL_LIMIT = {field: 12, policy: 16, news: 12};
export const labelOf = ({name, kind}: GraphNode) =>
  name.length > LABEL_LIMIT[kind] ? `${name.slice(0, LABEL_LIMIT[kind])}…` : name;

/** 한글은 한 글자가 글자 크기만큼, 나머지는 그 절반쯤 차지한다. */
function sizeOf(node: GraphNode) {
  const font = node.kind === 'field' ? 15 : node.kind === 'policy' ? 13 : 12;
  const text = [...labelOf(node)].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e80 ? 1 : 0.58), 0) * font;
  return {width: text + (node.kind === 'news' ? 4 : 20), height: node.kind === 'news' ? 36 : 28};
}

/** 이름표가 겹치면 덜 겹친 방향으로 밀어낸다. */
function separate(nodes: Placed[]) {
  const gap = 10;
  const push = () => {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const [a, b] = [nodes[i], nodes[j]];
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const overX = (a.width + b.width) / 2 + gap - Math.abs(dx);
        const overY = (a.height + b.height) / 2 + gap - Math.abs(dy);
        if (overX <= 0 || overY <= 0) continue;
        if (overX < overY) {
          a.x -= (Math.sign(dx) * overX) / 2;
          b.x += (Math.sign(dx) * overX) / 2;
        } else {
          a.y -= (Math.sign(dy) * overY) / 2;
          b.y += (Math.sign(dy) * overY) / 2;
        }
      }
    }
  };
  // 한 쌍을 떼면 옆 쌍이 다시 겹칠 수 있어 몇 번 되풀이한다.
  return () => {
    for (let round = 0; round < 4; round++) push();
  };
}

/** 그래프가 자라도 이미 있던 점은 제자리 근처에 남는다. */
export function useLayout({nodes, links}: Knowledge) {
  const [placed, setPlaced] = useState<Placed[]>([]);
  const last = useRef(new Map<string, Placed>());
  const simulation = useRef<Simulation<Placed, SimulationLinkDatum<Placed>>>(null);

  useEffect(() => {
    const isFirst = last.current.size === 0;
    const all: Placed[] = nodes.map((node, index) => {
      const near = links
        .filter(l => l.source === node.id || l.target === node.id)
        .map(l => last.current.get(l.source === node.id ? l.target : l.source))
        .find(Boolean);
      const old = last.current.get(node.id);
      const angle = index * 2.4;
      return {
        id: node.id,
        ...sizeOf(node),
        x: old?.x ?? (near?.x ?? 0) + Math.cos(angle) * (near ? 40 : 90),
        y: old?.y ?? (near?.y ?? 0) + Math.sin(angle) * (near ? 40 : 90),
      };
    });
    last.current = new Map(all.map(node => [node.id, node]));

    const sim = forceSimulation(all)
      .alphaDecay(0.05)
      .force('link', forceLink<Placed, SimulationLinkDatum<Placed>>(links.map(l => ({...l}))).id(n => n.id).distance(120).strength(0.4))
      .force('charge', forceManyBody().strength(-420).distanceMax(420))
      .force('x', forceX(0).strength(0.1))
      .force('y', forceY(0).strength(0.04))
      .force('separate', separate(all))
      .stop();
    simulation.current = sim;

    const show = () => setPlaced([...all]);
    // 처음 열 때는 다 놓인 모습부터 보여 주고, 대화로 늘어난 점만 움직여 자리를 잡는다.
    if (isFirst || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // 이름표를 밀어내는 힘은 점이 서로 지나가지 못하게 막으므로, 선을 먼저 푼 뒤에 건다.
      sim.force('separate', null).tick(150);
      sim.force('separate', separate(all)).alpha(0.3).tick(120);
      show();
      sim.on('tick', show);
    } else {
      sim.on('tick', show).restart();
    }
    return () => {
      sim.stop();
    };
  }, [nodes, links]);

  return {
    placed: new Map(placed.map(node => [node.id, node])),
    drag(id: string, point: {x: number; y: number} | null) {
      const node = last.current.get(id);
      if (!node) return;
      node.fx = point?.x ?? null;
      node.fy = point?.y ?? null;
      simulation.current?.alphaTarget(point ? 0.2 : 0).restart();
    },
  };
}
