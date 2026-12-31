import {useId} from 'react';

import type {Model} from './types';

interface Props {
  models: Model[];
  value: string;
  onChange: (id: string) => void;
}

export function ModelSwitch({models, value, onChange}: Props) {
  const group = useId();
  return (
    <fieldset className="models">
      <legend className="sr-only">답할 모델</legend>
      {models.map(model => (
        <label key={model.id} className="model" title={model.summary}>
          <input
            type="radio"
            name={group}
            value={model.id}
            checked={model.id === value}
            onChange={() => onChange(model.id)}
          />
          {model.name}
        </label>
      ))}
    </fieldset>
  );
}
