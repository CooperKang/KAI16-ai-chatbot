import {Slider} from '@astryxdesign/core/Slider';
import {Switch} from '@astryxdesign/core/Switch';

import type {Limits, Model, Settings} from './types';

interface Props {
  model: Model;
  limits: Limits;
  settings: Settings;
  onChange: (settings: Settings) => void;
}

interface SamplingProps {
  label: string;
  tooltip: string;
  value: number | null;
  initial: number;
  min: number;
  max: number;
  step: number;
  isDisabled: boolean;
  onChange: (value: number | null) => void;
}

function Sampling({label, tooltip, value, initial, isDisabled, onChange, ...range}: SamplingProps) {
  return (
    <div className="option">
      <Switch
        label={label}
        labelTooltip={tooltip}
        labelPosition="start"
        labelSpacing="spread"
        width="100%"
        value={!isDisabled && value !== null}
        isDisabled={isDisabled}
        onChange={on => onChange(on ? initial : null)}
      />
      {!isDisabled && value !== null && (
        <Slider
          label={`${label} 값`}
          isLabelHidden
          valueDisplay="text"
          value={value}
          onChange={onChange}
          {...range}
        />
      )}
    </div>
  );
}

export function Options({model, limits, settings, onChange}: Props) {
  const set = (patch: Partial<Settings>) => onChange({...settings, ...patch});
  const isDisabled = !model.sampling;

  return (
    <div className="options">
      <div className="option">
        <Switch
          label="Stream 모드"
          labelTooltip="켜면 답변이 만들어지는 대로 조금씩 보입니다. 끄면 다 만들어진 뒤 한 번에 보입니다."
          labelPosition="start"
          labelSpacing="spread"
          width="100%"
          value={settings.stream}
          onChange={stream => set({stream})}
        />
      </div>
      <div className="option">
        <Slider
          label="최대 출력 토큰"
          labelTooltip="답변 하나에 쓸 수 있는 토큰의 상한입니다. 모델이 생각하는 데 쓴 토큰도 포함되고, 상한에 닿으면 답변이 중간에 끊깁니다."
          valueDisplay="text"
          formatValue={value => value.toLocaleString('ko-KR')}
          min={limits.min_output_tokens}
          max={limits.max_output_tokens}
          step={256}
          value={settings.maxTokens}
          onChange={(maxTokens: number) => set({maxTokens})}
        />
      </div>

      <section className="option-group" aria-labelledby="sampling-title">
        <h3 id="sampling-title">샘플링</h3>
        <p>
          {isDisabled
            ? '지금 고른 모델은 이 옵션을 받지 않습니다. Haiku 4.5로 바꾸면 조절할 수 있습니다.'
            : '끈 항목은 모델의 기본값을 씁니다. Temperature와 Top-P는 하나만 켤 수 있습니다.'}
        </p>
        <Sampling
          label="Temperature"
          tooltip="다음 토큰을 고를 때의 무작위성입니다. 0에 가까우면 답이 일정하고, 1에 가까우면 다양해집니다."
          value={settings.temperature}
          initial={1}
          min={0}
          max={1}
          step={0.05}
          isDisabled={isDisabled}
          onChange={temperature =>
            set({temperature, ...(temperature !== null && {topP: null})})
          }
        />
        <Sampling
          label="Top-P"
          tooltip="확률이 높은 토큰부터 더해 이 값에 닿을 때까지만 후보로 남깁니다. 낮출수록 뻔한 말을 고릅니다."
          value={settings.topP}
          initial={0.95}
          min={0.05}
          max={1}
          step={0.05}
          isDisabled={isDisabled}
          onChange={topP => set({topP, ...(topP !== null && {temperature: null})})}
        />
        <Sampling
          label="Top-K"
          tooltip="확률이 높은 순서로 이 개수만큼만 후보로 남깁니다. 1이면 항상 가장 유력한 토큰을 고릅니다."
          value={settings.topK}
          initial={40}
          min={1}
          max={500}
          step={1}
          isDisabled={isDisabled}
          onChange={topK => set({topK})}
        />
      </section>
    </div>
  );
}
