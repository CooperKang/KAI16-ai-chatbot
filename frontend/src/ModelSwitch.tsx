import type {Model} from './types';

interface Props {
  models: Model[];
  value: string;
  onChange: (id: string) => void;
}

/** 모델마다 잭이 하나씩 있고, 고른 잭에 플러그가 꽂힌다. */
export function ModelSwitch({models, value, onChange}: Props) {
  return (
    <fieldset className="jacks">
      <legend className="sr-only">답할 모델</legend>
      {models.map(model => (
        <label key={model.id} className="jack" data-line={model.id}>
          <input
            type="radio"
            name="model"
            value={model.id}
            checked={model.id === value}
            onChange={() => onChange(model.id)}
          />
          <span className="jack-hole" aria-hidden="true" />
          <span className="jack-text">
            <span className="jack-name">{model.name}</span>
            <span className="jack-summary">{model.summary}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
