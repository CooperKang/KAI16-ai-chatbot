import {Patch} from '@lucasmarkes/hairline/react';

const STARTERS = [
  '심야 라면집 이름을 세 개 추천해 줘',
  '토큰이 무엇인지 비유로 설명해 줘',
  '파이썬 리스트에서 중복을 없애는 코드를 써 줘',
];

export function Opening({onPick}: {onPick: (text: string) => void}) {
  return (
    <div className="opening">
      <div className="opening-text">
        <h2>어느 모델에 연결할까요?</h2>
        <p>아래에서 모델을 고르고 말을 거세요. 대화 도중에 바꿔 꽂아도 앞의 내용이 이어집니다.</p>
        <ul className="starters">
          {STARTERS.map(text => (
            <li key={text}>
              <button type="button" onClick={() => onPick(text)}>
                {text}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <Patch className="opening-figure" theme="light" intensity={0.7} label="케이블이 꽂힌 교환대 그림. 포인터를 대면 케이블이 들립니다." />
    </div>
  );
}
