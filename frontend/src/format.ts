/** 서버가 주지 않은 값은 0으로 꾸미지 않고 그대로 알린다. */
export const NONE = '미제공';
export const count = (value: number | null) => value?.toLocaleString('ko-KR') ?? NONE;
export const ms = (value: number | null) => (value === null ? NONE : `${count(value)}ms`);
export const usd = (value: number | null) => {
  if (value === null) return NONE;
  return value > 0 && value < 0.0001 ? '$0.0001 미만' : `$${value.toFixed(4)}`;
};
export const time = (at: number) =>
  new Date(at).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
