import {useEffect, useRef, useState} from 'react';

import {ChatError, sendChat} from '../api';
import {DEFAULT_SETTINGS, read, write} from '../storage';
import type {Model, Turn} from '../types';
import {DEFAULT_QUESTIONS} from './questions';

const KEY = 'lab.compare';

export type Side = 'a' | 'b';
export const SIDES: Side[] = ['a', 'b'];

export interface Question {
  id: string;
  text: string;
}

export interface Result extends Partial<Pick<Turn, 'error' | 'searching' | 'sources' | 'result'>> {
  status: 'waiting' | Turn['status'];
  answer: string;
}

/** 실행할 때의 프롬프트와 질문을 함께 남겨, 나중에 고쳐도 무엇의 결과인지 알 수 있다. */
export interface Run {
  at: number;
  model: string;
  prompts: Record<Side, {name: string; text: string}>;
  /** number는 질문 목록에서의 번호. 이 값이 생기기 전에 저장한 결과에는 없다. */
  items: ({id: string; number?: number; question: string} & Record<Side, Result>)[];
}

interface State {
  prompts: Record<Side, string>;
  model: string;
  questions: Question[];
  run: Run | null;
}

const toQuestion = (text: string): Question => ({id: crypto.randomUUID(), text});
const WAITING: Result = {status: 'waiting', answer: ''};

function load(system: string, model: string): State {
  const saved = read<State>(KEY);
  if (!saved) return {prompts: {a: '', b: system}, model, questions: DEFAULT_QUESTIONS.map(toQuestion), run: null};
  // 실행 도중 창을 닫았다면 받던 답변은 멈춘 것으로 되살린다.
  const revive = (result: Result): Result => (result.status === 'running' ? {...result, status: 'stopped'} : result);
  return {
    ...saved,
    run: saved.run && {...saved.run, items: saved.run.items.map(i => ({...i, a: revive(i.a), b: revive(i.b)}))},
  };
}

/** 아직 답을 받지 못한 요청의 수 */
export const unfinished = (run: Run) =>
  run.items.flatMap(item => SIDES.map(side => item[side])).filter(result => result.status !== 'done').length;

export function useCompare(system: string, defaultModel: string) {
  const [state, setState] = useState(() => load(system, defaultModel));
  const [isRunning, setRunning] = useState(false);
  const [isSaved, setSaved] = useState(true);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    const save = () => setSaved(write(KEY, state));
    const timer = setTimeout(save, 300);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', save);
    };
  }, [state]);

  const patch = (change: Partial<State>) => setState(old => ({...old, ...change}));

  function patchResult(id: string, side: Side, change: (old: Result) => Partial<Result>) {
    setState(old => ({
      ...old,
      run: old.run && {
        ...old.run,
        items: old.run.items.map(i => (i.id === id ? {...i, [side]: {...i[side], ...change(i[side])}} : i)),
      },
    }));
  }

  async function ask(run: Run, item: Run['items'][number], side: Side, model: Model, signal: AbortSignal) {
    const update = (change: (old: Result) => Partial<Result>) => patchResult(item.id, side, change);
    update(() => ({...WAITING, status: 'running', error: undefined, sources: undefined, result: undefined}));
    try {
      // 이전 대화 없이 보내고, 시스템 프롬프트 말고는 모두 같은 기본 설정을 쓴다.
      const {sources, metrics} = await sendChat(
        model,
        [],
        item.question,
        DEFAULT_SETTINGS,
        signal,
        text => update(old => ({answer: old.answer + text, searching: undefined})),
        searching => update(() => ({searching})),
        {path: '/api/lab/chat', extra: {system: run.prompts[side].text}},
      );
      update(() => ({status: 'done', sources, result: metrics}));
    } catch (error) {
      const message = error instanceof TypeError ? '서버에 연결하지 못했습니다.' : (error as Error).message;
      update(() =>
        signal.aborted
          ? {status: 'stopped'}
          : {status: 'error', error: message, result: error instanceof ChatError ? error.metrics : undefined},
      );
    }
  }

  /** 질문은 차례로, 한 질문의 A와 B는 같은 조건이 되도록 함께 보낸다. */
  async function execute(run: Run, model: Model) {
    if (controller.current) return;
    const {signal} = (controller.current = new AbortController());
    setRunning(true);
    patch({run});
    for (const item of run.items) {
      if (signal.aborted) break;
      await Promise.all(
        SIDES.filter(side => item[side].status !== 'done').map(side => ask(run, item, side, model, signal)),
      );
    }
    controller.current = null;
    setRunning(false);
  }

  return {
    ...state,
    isRunning,
    isSaved,
    setPrompt: (side: Side, text: string) => setState(old => ({...old, prompts: {...old.prompts, [side]: text}})),
    setModel: (model: string) => patch({model}),
    addQuestion: () => patch({questions: [...state.questions, toQuestion('')]}),
    restoreQuestions: () => patch({questions: DEFAULT_QUESTIONS.map(toQuestion)}),
    editQuestion: (id: string, text: string) =>
      patch({questions: state.questions.map(q => (q.id === id ? {...q, text} : q))}),
    removeQuestion: (id: string) => patch({questions: state.questions.filter(q => q.id !== id)}),
    start(model: Model, names: Record<Side, string>) {
      const {a, b} = state.prompts;
      void execute(
        {
          at: Date.now(),
          model: model.id,
          prompts: {a: {name: names.a, text: a}, b: {name: names.b, text: b}},
          items: state.questions
            .map((q, index) => ({id: q.id, number: index + 1, question: q.text.trim(), a: WAITING, b: WAITING}))
            .filter(item => item.question),
        },
        model,
      );
    },
    /** 받은 답변은 두고, 실패했거나 멈춘 것만 같은 프롬프트로 다시 보낸다. */
    resume: (model: Model) => state.run && void execute(state.run, model),
    stop: () => controller.current?.abort(),
  };
}
