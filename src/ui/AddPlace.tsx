import { useState, type FormEvent } from 'react';
import type { Access, Kind, LatLng, Place } from '../domain/types.ts';
import { isShared } from '../data/index.ts';
import { searchAddress, type Address } from '../data/geocode.ts';
import { cleanComment, commentProblem } from '../domain/comments.ts';
import { CommentField } from './Comments.tsx';
import { Icon, PIN } from './icons.tsx';

type Draft = Omit<Place, 'id' | 'source'>;

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange(v: T): void }) {
  return (
    <fieldset><legend>{label}</legend>
      <div className="chips">{options.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}</div>
    </fieldset>
  );
}

/** Nålen sitter fast mitt på skärmen; man flyttar kartan under den. */
export const AddPin = () => <svg className="addpin" viewBox="0 0 44 56" aria-hidden="true"><path d={PIN} /></svg>;

/** Flyttar kartan till en adress, för den som lägger till ett ställe i efterhand. */
export function AddressSearch({ near, onPick }: { near: LatLng; onPick(p: LatLng): void }) {
  const [text, setText] = useState('');
  const [hits, setHits] = useState<Address[] | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || state === 'busy') return;
    setState('busy');
    try { setHits(await searchAddress(text, near)); setState('idle'); } catch { setHits(null); setState('failed'); }
  };
  return (
    <header>
      <form className="search" role="search" onSubmit={submit}><Icon name="search" />
        <input type="search" enterKeyHint="search" aria-label="Sök adress eller plats" placeholder="Sök adress eller plats" value={text}
          onChange={(e) => { setText(e.target.value); setHits(null); setState('idle'); }} />
        <button className="link" disabled={state === 'busy'}>{state === 'busy' ? 'Söker' : 'Sök'}</button>
      </form>
      {state === 'failed' && <p className="notice" role="alert">Adressökningen svarar inte. Dra i kartan i stället.</p>}
      {hits && (hits.length ? <ul className="hits">{hits.map((h) =>
        <li key={`${h.lat},${h.lng}`}><button onClick={() => { onPick(h); setHits(null); }}>{h.label}</button></li>)}</ul>
        : <p className="notice" role="status">Ingen träff. Prova gata och stad.</p>)}
    </header>
  );
}

export function AddPlace({ at, onSave, onCancel }: { at: LatLng; onSave(p: Draft, comment: string): Promise<void>; onCancel(): void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('toilet');
  const [use, setUse] = useState<'both' | 'pee' | 'poo'>('both');
  const [rule, setRule] = useState<Access | 'fee'>('open');
  const [comment, setComment] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (state === 'busy' || !name.trim() || commentProblem(comment)) return;
    setState('busy');
    const peeOnly = kind === 'urinal';
    onSave({
      ...at, name: name.trim(), kind,
      pee: peeOnly || use !== 'poo', poo: !peeOnly && use !== 'pee',
      access: rule === 'fee' ? 'open' : rule,
      // "Vet inte" får inte bli gratis, och en gästtoalett kräver ofta köp.
      fee: rule === 'fee' ? true : rule === 'unknown' || rule === 'customers' ? null : false,
      wheelchair: null, changingTable: null,
    }, cleanComment(comment)).catch(() => setState('failed'));
  };

  return (
    <form className="card add" onSubmit={submit}>
      <div className="row"><h1>Lägg till ett ställe</h1><button type="button" className="link" onClick={onCancel}>Avbryt</button></div>
      <p className="muted">Dra kartan under nålen eller sök en adress. Du behöver inte vara på plats.</p>
      <label htmlFor="name">Vad ska stället heta?</label>
      <input id="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Till exempel caféet vid torget" />
      <Choice<Kind> label="Vad är det?" value={kind} onChange={setKind} options={[['toilet', 'Toalett'], ['urinal', 'Pissoar'], ['outdoor', 'Utomhus']]} />
      {kind !== 'urinal' && <Choice<'both' | 'pee' | 'poo'> label="Vad passar det för?" value={use} onChange={setUse} options={[['pee', 'Kiss'], ['poo', 'Bajs'], ['both', 'Båda']]} />}
      {kind !== 'outdoor' && <Choice<Access | 'fee'> label="Finns det något krav?" value={rule} onChange={setRule} options={[['open', 'Inget'], ['fee', 'Kostar'], ['customers', 'För gäster'], ['code', 'Kod'], ['unknown', 'Vet inte']]} />}
      <CommentField id="note" label="Något mer man bör veta? (frivilligt)" value={comment} onChange={setComment} />
      {!isShared && <p className="muted">Testläge: stället sparas bara i den här webbläsaren.</p>}
      {state === 'failed' && <p className="notice" role="alert">Det gick inte att spara. Försök igen.</p>}
      <button className="primary" disabled={state === 'busy'}>{state === 'busy' ? 'Sparar …' : 'Lägg till stället'}</button>
    </form>
  );
}
