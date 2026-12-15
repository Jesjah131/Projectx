import { useEffect, useState } from 'react';
import type { Reason } from '../domain/types.ts';
import { Icon } from './icons.tsx';

const reasons: [Reason, string][] = [['locked', 'Låst'], ['closed', 'Stängt'], ['dirty', 'Ofräscht'], ['gone', 'Fanns inte']];

/** En fråga, ett tryck, och det går alltid att strunta i den. */
export function AskBar({ name, onVote, onClose }: { name: string; onVote(value: 1 | -1, reason?: Reason): Promise<void>; onClose(): void }) {
  const [step, setStep] = useState<'ask' | 'why' | 'thanks' | 'failed'>('ask');
  useEffect(() => {
    if (step !== 'thanks' && step !== 'failed') return;
    const t = setTimeout(onClose, 2500);
    return () => clearTimeout(t);
  }, [step, onClose]);
  const send = (value: 1 | -1, reason?: Reason) => onVote(value, reason).then(() => setStep('thanks'), () => setStep('failed'));

  if (step === 'thanks' || step === 'failed')
    return <p className="toast" role="status">{step === 'thanks' ? 'Tack! Det hjälper nästa person.' : 'Svaret gick inte att spara.'}</p>;
  if (step === 'why')
    return (
      <section className="ask why" aria-label="Vad var fel?">
        <div className="row"><b>Vad var fel?</b><button className="link" onClick={() => send(-1)}>Hoppa över</button></div>
        <div className="grid">{reasons.map(([r, label]) => <button key={r} className="soft" onClick={() => send(-1, r)}>{label}</button>)}</div>
      </section>
    );
  return (
    <section className="ask" aria-label="Fråga om ditt senaste besök">
      <p><b>{name}</b><br />Var det bra?</p>
      <button className="soft icon" aria-label="Tumme upp" onClick={() => send(1)}><Icon name="up" /></button>
      <button className="soft icon" aria-label="Tumme ner" onClick={() => setStep('why')}><Icon name="up" flip /></button>
      <button className="icon" aria-label="Stäng frågan" onClick={onClose}><Icon name="close" size={18} /></button>
    </section>
  );
}
