export type Mode = 'chat' | 'compare';

const LINKS: {mode: Mode; href: string; label: string}[] = [
  {mode: 'chat', href: '#chat', label: '대화로 시험'},
  {mode: 'compare', href: '#compare', label: 'A와 B 비교'},
];

export function LabHead({mode}: {mode: Mode}) {
  return (
    <div className="lab-head">
      <h1 className="sign">프롬프트 실험실</h1>
      <nav aria-label="실험실 화면">
        {LINKS.map(link => (
          <a key={link.mode} href={link.href} aria-current={link.mode === mode ? 'page' : undefined}>
            {link.label}
          </a>
        ))}
        <a href="/">사용자 화면</a>
      </nav>
    </div>
  );
}
