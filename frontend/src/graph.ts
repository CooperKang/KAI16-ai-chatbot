import type {PolicyGraph, Session} from './types';

export type NodeKind = 'field' | 'policy' | 'news';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  name: string;
  summary: string;
  url: string | null;
  /** 가장 최근 답변에서 나온 것 */
  isLatest: boolean;
}

export interface GraphLink {
  source: string;
  target: string;
  why: string;
}

export interface Knowledge {
  nodes: GraphNode[];
  links: GraphLink[];
}

/** 띄어쓰기나 가운뎃점만 다른 이름은 같은 정책으로 본다. */
const key = (name: string) => name.toLowerCase().replace(/[\s·ㆍ・()\-]/g, '');

/** 저장된 모든 대화에서 나온 정책과 뉴스를 하나의 그래프로 합친다. 대화를 지우면 그 지식도 빠진다. */
export function buildKnowledge(sessions: Session[]): Knowledge {
  const turns = sessions
    .flatMap(session => session.turns)
    .filter((turn): turn is typeof turn & {graph: PolicyGraph} => !!turn.graph)
    .sort((a, b) => a.at - b.at);
  const nodes = new Map<string, GraphNode>();
  const links = new Map<string, GraphLink>();

  const put = (node: GraphNode) => {
    const old = nodes.get(node.id);
    nodes.set(node.id, {
      ...node,
      summary: node.summary || old?.summary || '',
      url: node.url ?? old?.url ?? null,
    });
  };
  const connect = (source: string, target: string, why: string) => {
    const id = [source, target].sort().join('|');
    links.set(id, {source, target, why: why || links.get(id)?.why || ''});
  };

  turns.forEach((turn, index) => {
    const isLatest = index === turns.length - 1;
    for (const policy of turn.graph.policies) {
      put({id: `f:${policy.field}`, kind: 'field', name: policy.field, summary: '', url: null, isLatest});
      put({id: `p:${key(policy.name)}`, kind: 'policy', name: policy.name, summary: policy.summary, url: policy.url, isLatest});
      connect(`f:${policy.field}`, `p:${key(policy.name)}`, '');
    }
    for (const news of turn.graph.news) {
      put({id: `n:${news.url}`, kind: 'news', name: news.title, summary: '', url: news.url, isLatest});
      for (const name of news.about) connect(`n:${news.url}`, `p:${key(name)}`, '관련 뉴스');
    }
    for (const link of turn.graph.links) {
      const [from, to] = [`p:${key(link.from)}`, `p:${key(link.to)}`];
      if (from !== to) connect(from, to, link.why);
    }
  });
  return {nodes: [...nodes.values()], links: [...links.values()]};
}
