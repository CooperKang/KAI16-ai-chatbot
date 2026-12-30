import {Button} from '@astryxdesign/core/Button';
import {Slider} from '@astryxdesign/core/Slider';
import {Switch} from '@astryxdesign/core/Switch';
import {useState} from 'react';

import {Icon} from './Icon';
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
  onChange: (value: number | null) => void;
}

function Sampling({label, tooltip, value, initial, onChange, ...range}: SamplingProps) {
  return (
    <div className="option">
      <Switch
        label={label}
        labelTooltip={tooltip}
        labelPosition="start"
        labelSpacing="spread"
        width="100%"
        value={value !== null}
        onChange={on => onChange(on ? initial : null)}
      />
      {value !== null && (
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

/** 입력창 아래에 접혀 있다가, 옵션을 받는 모델을 골랐을 때만 펼칠 수 있다. */
export function Options({model, limits, settings, onChange}: Props) {
  const [isOpen, setOpen] = useState(false);
  const set = (patch: Partial<Settings>) => onChange({...settings, ...patch});
  const isDisabled = !model.sampling;
  const isShown = isOpen && !isDisabled;

  return (
    <div className="options">
      <div className="options-bar">
        <Button
          label="옵션"
          variant="ghost"
          size="sm"
          icon={<Icon name="sliders" />}
          isDisabled={isDisabled}
          aria-expanded={isShown}
          aria-controls="options-body"
          onClick={() => setOpen(!isOpen)}
        />
        <p>{isDisabled ? 'Haiku 4.5를 고르면 설정할 수 있습니다.' : describe(settings)}</p>
      </div>
      <div id="options-body" className="options-body" hidden={!isShown}>
        <Switch
          label="Stream 모드"
          labelTooltip="켜면 답변이 만들어지는 대로 조금씩 보입니다. 끄면 다 만들어진 뒤 한 번에 보입니다."
          labelPosition="start"
          labelSpacing="spread"
          width="100%"
          value={settings.stream}
          onChange={stream => set({stream})}
        />
        <Slider
          label="최대 출력 토큰"
          labelTooltip="답변 하나에 쓸 수 있는 토큰의 상한입니다. 상한에 닿으면 답변이 중간에 끊깁니다."
          valueDisplay="text"
          formatValue={value => value.toLocaleString('ko-KR')}
          min={limits.min_output_tokens}
          max={limits.max_output_tokens}
          step={256}
          value={settings.maxTokens}
          onChange={(maxTokens: number) => set({maxTokens})}
        />
        <Sampling
          label="Temperature"
          tooltip="다음 토큰을 고를 때의 무작위성입니다. 0에 가까우면 답이 일정하고, 1에 가까우면 다양해집니다. Top-P와 함께 켤 수 없습니다."
          value={settings.temperature}
          initial={1}
          min={0}
          max={1}
          step={0.05}
          onChange={temperature => set({temperature, ...(temperature !== null && {topP: null})})}
        />
        <Sampling
          label="Top-P"
          tooltip="확률이 높은 토큰부터 더해 이 값에 닿을 때까지만 후보로 남깁니다. 낮출수록 뻔한 말을 고릅니다. Temperature와 함께 켤 수 없습니다."
          value={settings.topP}
          initial={0.95}
          min={0.05}
          max={1}
          step={0.05}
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
          onChange={topK => set({topK})}
        />
      </div>
    </div>
  );
}

/** 접어 두어도 지금 값을 알 수 있게 한 줄로 적는다. */
function describe({stream, maxTokens, temperature, topP, topK}: Settings): string {
  return [
    `Stream ${stream ? '켬' : '끔'}`,
    `최대 ${maxTokens.toLocaleString('ko-KR')}토큰`,
    temperature !== null && `Temperature ${temperature}`,
    topP !== null && `Top-P ${topP}`,
    topK !== null && `Top-K ${topK}`,
  ]
    .filter(Boolean)
    .join(', ');
}
