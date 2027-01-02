import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Markdown} from '@astryxdesign/core/Markdown';
import {TextArea} from '@astryxdesign/core/TextArea';
import {useState, useSyncExternalStore} from 'react';

import type {Catalog} from '../api';
import {count, ms, NONE, time, usd} from '../format';
import {Icon} from '../Icon';
import {ModelSwitch} from '../ModelSwitch';
import {Sources, SOURCES_NOTE} from '../Sources';
import type {LabConfig} from './labApi';
import {LabHead} from './LabHead';
import {nameOfPrompt, PromptPick} from './PromptPick';
import {SIDES, unfinished, useCompare} from './useCompare';
import type {Question, Result, Run} from './useCompare';
import type {usePrompts} from './usePrompts';

interface Props {
  catalog: Catalog;
  config: LabConfig;
  prompts: ReturnType<typeof usePrompts>;
}

const LETTERS = {a: 'A', b: 'B'};

/** 한 줄로 쌓는 폭. lab.css와 같은 값을 쓴다. */
const narrow = matchMedia('(max-width: 820px)');
const useNarrow = () =>
  useSyncExternalStore(
    notify => {
      narrow.addEventListener('change', notify);
      return () => narrow.removeEventListener('change', notify);
    },
    () => narrow.matches,
  );

export function Compare({catalog, config, prompts}: Props) {
  const compare = useCompare(prompts.system, catalog.models[0].id);
  const [removing, setRemoving] = useState<Question | null>(null);
  const isNarrow = useNarrow();
  const {questions, run, isRunning} = compare;
  const findModel = (id: string) => catalog.models.find(m => m.id === id) ?? catalog.models[0];
  const model = findModel(compare.model);

  const asked = questions.filter(q => q.text.trim()).length;
  const blanks = questions.length - asked;
  const calls = asked * SIDES.length;
  const searchFee = (n: number) => `$${(n * config.search.max_uses * config.search.price).toFixed(2)}`;
  const isTooLong = SIDES.some(side => compare.prompts[side].length > config.max_system_chars);
  const isSame = compare.prompts.a.trim() === compare.prompts.b.trim();
  const left = run ? unfinished(run) : 0;

  const runPanel = (
    <div className="compare-run">
      <dl>
        <div>
          <dt>API 호출</dt>
          <dd>
            {calls}회 <span>(질문 {asked}개를 A와 B로)</span>
          </dd>
        </div>
        <div>
          <dt>예상 웹 검색 요금</dt>
          <dd>
            최대 {searchFee(calls)} <span>(1회 ${config.search.price})</span>
          </dd>
        </div>
      </dl>
      <p className="lab-message">
        토큰 요금은 따로 듭니다.
        {run && !isRunning && ' 실행하면 지난 결과가 새 결과로 바뀝니다.'}
      </p>
      {isTooLong && <p className="lab-error">시스템 프롬프트가 너무 깁니다. {count(config.max_system_chars)}자까지 쓸 수 있습니다.</p>}
      {isSame && !isTooLong && <p className="lab-message">지금은 A와 B의 프롬프트가 같습니다.</p>}
      {isRunning ? (
        <Button label={`멈추기 (${left}개 남음)`} variant="secondary" size="lg" width="100%" onClick={compare.stop} />
      ) : (
        <Button
          label={`${calls}회 호출해 비교 실행`}
          variant="primary"
          size="lg"
          width="100%"
          isDisabled={calls === 0 || isTooLong}
          onClick={() =>
            compare.start(model, {
              a: nameOfPrompt(compare.prompts.a, prompts),
              b: nameOfPrompt(compare.prompts.b, prompts),
            })
          }
        />
      )}
    </div>
  );

  return (
    <div className="lab compare">
      <aside className="compare-setup" aria-label="비교 설정">
        <div className="compare-scroll">
          <LabHead mode="compare" />
          <section>
            <h2>모델</h2>
            <div className="board">
              <ModelSwitch models={catalog.models} value={model.id} onChange={compare.setModel} />
            </div>
          </section>
          <section>
            <h2>
              테스트 질문 {asked}개{blanks > 0 && <span className="compare-blanks"> (빈 칸 {blanks}개 제외)</span>}
            </h2>
            <ol className="compare-questions">
              {questions.map((question, index) => (
                <li key={question.id}>
                  <TextArea
                    label={`질문 ${index + 1}`}
                    value={question.text}
                    onChange={text => compare.editQuestion(question.id, text)}
                    rows={3}
                    width="100%"
                  />
                  <IconButton
                    label={`질문 ${index + 1} 삭제`}
                    variant="ghost"
                    size="sm"
                    icon={<Icon name="trash" />}
                    onClick={() => (question.text.trim() ? setRemoving(question) : compare.removeQuestion(question.id))}
                  />
                </li>
              ))}
            </ol>
            <div className="lab-actions">
              <Button label="질문 추가" variant="secondary" size="sm" icon={<Icon name="plus" />} onClick={compare.addQuestion} />
              {questions.length === 0 && (
                <Button label="기본 질문 다시 넣기" variant="secondary" size="sm" onClick={compare.restoreQuestions} />
              )}
            </div>
          </section>
        </div>

        {!isNarrow && runPanel}
      </aside>

      <main className="compare-main">
        <div className="compare-pair">
          {SIDES.map(side => (
            <PromptPick
              key={side}
              label={`프롬프트 ${LETTERS[side]}`}
              text={compare.prompts[side]}
              prompts={prompts}
              maxLength={config.max_system_chars}
              onChange={text => compare.setPrompt(side, text)}
            />
          ))}
        </div>

        {isNarrow && runPanel}

        {!run ? (
          <p className="compare-empty">
            실행하면 질문마다 A와 B의 답변이 여기에 나옵니다. 실행 버튼을 누르기 전에는 API를 호출하지 않습니다.
          </p>
        ) : (
          <div className="compare-results">
            <header className="compare-about">
              <h2>비교 결과</h2>
              <p>
                {time(run.at)}, {findModel(run.model).name}
              </p>
              {!isRunning && left > 0 && (
                <Button
                  label={`못 받은 ${left}개만 다시 실행 (검색 최대 ${searchFee(left)})`}
                  variant="secondary"
                  size="sm"
                  onClick={() => compare.resume(findModel(run.model))}
                />
              )}
              {!compare.isSaved && (
                <p className="lab-error">브라우저 저장 공간이 부족해 결과를 저장하지 못했습니다. 새로고침하면 사라집니다.</p>
              )}
            </header>
            <div className="compare-pair compare-names">
              {SIDES.map(side => (
                <p key={side}>
                  {LETTERS[side]}. {run.prompts[side].name}
                </p>
              ))}
            </div>
            <div className="compare-pair">
              {SIDES.map(side => (
                <UsedPrompt key={side} letter={LETTERS[side]} prompt={run.prompts[side]} results={run.items.map(i => i[side])} />
              ))}
            </div>
            {run.items.map((item, index) => (
              <section key={item.id} className="compare-item" aria-label={`질문 ${item.number ?? index + 1} 결과`}>
                <h3>
                  <b>{item.number ?? index + 1}.</b> {item.question}
                </h3>
                <div className="compare-pair">
                  {SIDES.map(side => (
                    <ResultView key={side} title={`${LETTERS[side]}. ${run.prompts[side].name}`} result={item[side]} model={run.model} isRunning={isRunning} />
                  ))}
                </div>
              </section>
            ))}
            <p className="lab-message">
              {SOURCES_NOTE} 시간은 이 컴퓨터의 서버가 잽니다. 추정 비용은 공개 단가로 계산한 토큰과 웹 검색 요금이라 실제 청구액과 다를 수 있습니다.
            </p>
          </div>
        )}
      </main>

      <AlertDialog
        isOpen={removing !== null}
        onOpenChange={isOpen => !isOpen && setRemoving(null)}
        title="이 질문을 삭제할까요?"
        description={removing ? `“${removing.text.slice(0, 60)}” 질문을 되돌릴 수 없습니다. 지난 비교 결과는 남습니다.` : ''}
        cancelLabel="취소"
        actionLabel="삭제"
        onAction={() => {
          if (removing) compare.removeQuestion(removing.id);
          setRemoving(null);
        }}
      />
    </div>
  );
}

interface UsedPromptProps {
  letter: string;
  prompt: Run['prompts']['a'];
  results: Result[];
}

function UsedPrompt({letter, prompt, results}: UsedPromptProps) {
  const costs = results.map(r => r.result?.estimated_cost).filter(cost => cost != null);
  const total = costs.reduce((sum, cost) => sum + cost, 0);
  const missing = results.length - costs.length;
  return (
    <div className="compare-used">
      <p className="compare-side">
        {letter}. {prompt.name}
      </p>
      <p className="lab-message">
        추정 비용 합계 {costs.length ? usd(total) : NONE}
        {costs.length > 0 && missing > 0 && ` (${missing}개 제외)`}
      </p>
      {prompt.text.trim() && (
        <details className="lab-part">
          <summary>실행한 프롬프트 보기</summary>
          <pre tabIndex={0}>{prompt.text}</pre>
        </details>
      )}
    </div>
  );
}

function noticeFor({status, error, answer, result}: Result, isRunning: boolean): string | null {
  if (status === 'waiting') return isRunning ? '차례를 기다리는 중' : '실행하지 않았습니다.';
  if (status === 'stopped') return '중간에 멈췄습니다. 멈추기 전까지의 토큰은 요금에 포함될 수 있습니다.';
  if (status === 'error') return error ?? '오류가 났습니다.';
  if (result?.stop_reason === 'max_tokens') return '최대 출력 토큰에 닿아 답변이 끊겼습니다.';
  if (result?.stop_reason === 'pause_turn') return '검색이 길어져 답변이 중간에 멈췄습니다.';
  if (result?.stop_reason === 'refusal') return '모델이 이 요청에는 답하지 않았습니다.';
  if (status === 'done' && !answer.trim()) return '답변이 비어 있습니다.';
  return null;
}

interface ResultProps {
  title: string;
  result: Result;
  model: string;
  isRunning: boolean;
}

function ResultView({title, result: outcome, model, isRunning}: ResultProps) {
  const {status, answer, searching, sources, result} = outcome;
  const notice = noticeFor(outcome, isRunning);
  const isOver = status !== 'waiting' && status !== 'running';
  const values: [label: string, value: string, isMain?: boolean][] = [
    ['첫 본문', ms(result?.first_text_ms ?? null)],
    ['전체 응답', ms(result?.total_ms ?? null), true],
    ['입력 토큰', count(result?.input_tokens ?? null)],
    ['출력 토큰', count(result?.output_tokens ?? null)],
    ['웹 검색', result?.searches == null ? NONE : `${result.searches}회`],
    ['추정 비용', usd(result?.estimated_cost ?? null), true],
  ];
  return (
    <article className="answer compare-answer" aria-label={`${title} 답변`}>
      <h4 className="compare-side">{title}</h4>
      {isOver && (
        <dl className="compare-values">
          {values.map(([label, value, isMain]) => (
            <div key={label} data-main={isMain}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {result && status === 'done' && !result.model.startsWith(model) && (
        <p className="lab-message">고른 모델이 거절해 {result.model}이 이어 답했습니다.</p>
      )}
      {answer && (
        <Markdown headingLevelStart={3} isStreaming={status === 'running'}>
          {answer}
        </Markdown>
      )}
      {status === 'running' && !answer && <p className="waiting">{searching ? `“${searching}” 검색 중` : '연결 중'}</p>}
      {notice && (
        <div className="notice" data-error={status === 'error'}>
          <p>{notice}</p>
        </div>
      )}
      {status === 'done' && !sources?.length ? <p className="lab-message">출처 없음</p> : <Sources sources={sources} hasNote={false} />}
    </article>
  );
}
