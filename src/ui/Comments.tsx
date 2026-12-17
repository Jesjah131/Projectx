import { useState, type FormEvent } from 'react';
import { cleanComment, commentProblem, MAX_COMMENT, type Comment } from '../domain/comments.ts';
import { ago } from '../domain/status.ts';
import type { useComments } from '../hooks/useComments.ts';
import { Icon } from './icons.tsx';

type Api = ReturnType<typeof useComments>;

function CommentRow({ comment: c, api, onError }: { comment: Comment; api: Api; onError(failed: boolean): void }) {
  const [busy, setBusy] = useState(false);
  const run = (action: () => Promise<void>) => {
    setBusy(true);
    onError(false);
    void action().catch(() => onError(true)).finally(() => setBusy(false));
  };
  const thumbs = [[1, c.likes, 'Tumme upp'], [-1, c.dislikes, 'Tumme ner']] as const;
  return (
    <div className="comment">
      <p>{c.text}</p>
      <div className="row">
        <span className="muted">{c.mine ? 'Din kommentar, ' : ''}{ago(c.at, Date.now())}</span>
        <span className="thumbs">
          {thumbs.map(([value, count, label]) => c.mine
            ? <span key={value} className="count" role="img" aria-label={`${label}: ${count}`}><Icon name="up" size={18} flip={value < 0} />{count}</span>
            : <button key={value} className="thumb" aria-pressed={c.myVote === value} disabled={busy} aria-label={`${label}, ${count}`} onClick={() => run(() => api.vote(c, value))}>
                <Icon name="up" size={18} flip={value < 0} />{count}
              </button>)}
          {c.mine && <button className="link" disabled={busy} onClick={() => run(() => api.remove(c))}>Ta bort</button>}
        </span>
      </div>
    </div>
  );
}

const ErrorText = () => <p className="notice" role="alert">Det gick inte att spara. Försök igen senare.</p>;

/** Kommentaren med flest tummar upp, direkt på kortet, och knappar för att läsa alla eller skriva. */
export function TopComment({ api, onOpen }: { api: Api; onOpen(write: boolean): void }) {
  const [error, setError] = useState(false);
  const { comments, failed } = api;
  const top = comments?.[0];
  return <>
    {top && <CommentRow key={top.id} comment={top} api={api} onError={setError} />}
    {error && <ErrorText />}
    {failed && <p className="muted">Kommentarer gick inte att hämta.</p>}
    <div className="row">
      {top && <button className="outline" onClick={() => onOpen(false)}>Läs alla ({comments.length})</button>}
      <button className="outline" onClick={() => onOpen(true)}><Icon name="plus" size={18} />Lägg till kommentar</button>
    </div>
  </>;
}

/** Alla kommentarer och ett fält för att skriva en egen. */
export function CommentList({ api, write }: { api: Api; write: boolean }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const { comments, failed } = api;
  const problem = commentProblem(text);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = cleanComment(text);
    if (!clean || problem || busy) return;
    setBusy(true);
    setError(false);
    void api.add(clean).then(() => setText(''), () => setError(true)).finally(() => setBusy(false));
  };
  return <>
    <div className="comments">
      {comments?.map((c) => <CommentRow key={c.id} comment={c} api={api} onError={setError} />)}
      {comments?.length === 0 && <p className="muted">Inga kommentarer än. Skriv det du själv hade velat veta.</p>}
      {!comments && !failed && <p role="status">Hämtar kommentarer …</p>}
      {failed && <p className="notice" role="alert">Kommentarer gick inte att hämta. <button className="link" onClick={() => void api.load()}>Försök igen</button></p>}
    </div>
    <form className="write" onSubmit={submit}>
      <CommentField id="comment" label="Skriv en kommentar" value={text} onChange={setText} autoFocus={write} />
      {error && <ErrorText />}
      <button className="primary" disabled={busy || !cleanComment(text) || Boolean(problem)}>{busy ? 'Sparar …' : 'Skicka'}</button>
    </form>
  </>;
}

export function CommentField({ id, label, value, onChange, autoFocus = false }: { id: string; label: string; value: string; onChange(v: string): void; autoFocus?: boolean }) {
  const problem = commentProblem(value);
  return <>
    <label htmlFor={id}>{label}</label>
    <textarea id={id} autoFocus={autoFocus} rows={2} maxLength={MAX_COMMENT} value={value} onChange={(e) => onChange(e.target.value)}
      placeholder="Till exempel: koden står på kvittot" aria-describedby={`${id}-hint`} />
    <p className={problem ? 'notice' : 'muted'} id={`${id}-hint`}>{problem ?? 'Syns för alla. Skriv inget om dig själv eller andra personer.'}</p>
  </>;
}
