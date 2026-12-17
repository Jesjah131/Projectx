import { useRef, useState, type PointerEvent } from 'react';
import { distanceM, formatDistance, walkMinutes } from '../domain/geo.ts';
import { restriction, shortRestriction } from '../domain/places.ts';
import type { LatLng } from '../domain/types.ts';
import { useComments } from '../hooks/useComments.ts';
import type { PlaceWithStatus } from '../hooks/usePlaces.ts';
import { CommentList, TopComment } from './Comments.tsx';

const kindText = { toilet: 'Toalett', urinal: 'Pissoar, bara stående', outdoor: 'Utomhus' };
/** Så långt måste man dra innan panelen byter läge. */
const DRAG_PX = 24;

interface Props {
  place: PlaceWithStatus;
  from: LatLng | null;
  /** Liten panel så att kartan syns, eller hela informationen. */
  expanded: boolean;
  onExpand(expanded: boolean): void;
  onRoute(): void;
  onRate(): void;
  /** Kommentarerna öppnas: kortet ska inte byta ställe medan man skriver. */
  onOpen(): void;
}

export function PlaceCard({ place: p, from, expanded, onExpand, onRoute, onRate, onOpen }: Props) {
  const [open, setOpen] = useState<'read' | 'write' | null>(null);
  const comments = useComments(expanded || open ? p.id : null);
  const startY = useRef<number | null>(null);
  const dragged = useRef(false);

  const down = (e: PointerEvent) => { startY.current = e.clientY; dragged.current = false; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (startY.current === null) return;
    const dy = e.clientY - startY.current;
    if (Math.abs(dy) < DRAG_PX) return;
    dragged.current = true;
    startY.current = e.clientY; // man kan ångra sig och dra tillbaka i samma rörelse
    onExpand(dy < 0);
  };
  const up = () => { startY.current = null; };

  const d = from && distanceM(from, p);
  const limit = restriction(p);
  const facts = [
    p.pee && p.poo ? 'Kiss och bajs' : p.poo ? 'Bara bajs' : 'Bara kiss',
    p.access === 'customers' || p.fee ? null : p.fee === false ? 'Gratis' : 'Pris okänt',
    p.wheelchair ? 'Rullstol' : null,
    p.changingTable ? 'Skötbord' : null,
  ].filter(Boolean);

  if (open) return (
    <section className="card" aria-label={`Kommentarer om ${p.name}`}>
      <div className="row"><h1>{p.name}</h1><button className="link" onClick={() => setOpen(null)}>Tillbaka</button></div>
      <CommentList api={comments} write={open === 'write'} />
    </section>
  );
  return (
    <section className="card sheet" aria-label={p.name}>
      <div className="grip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={() => { if (!dragged.current) onExpand(!expanded); dragged.current = false; }}>
        <button className="handle" aria-expanded={expanded} aria-label={expanded ? 'Visa mindre' : 'Visa mer'} />
        <div className="row top">
          <div><h1>{p.name}</h1><p className="muted">{kindText[p.kind]}{!expanded && limit && <b> · {shortRestriction(p)}</b>}</p></div>
          {d != null && <div className="far"><strong>ca {walkMinutes(d)} min</strong><p className="muted">{formatDistance(d)}</p></div>}
        </div>
      </div>
      {!expanded && p.status.level === 'warning' && <p className="status warning">{p.status.text}</p>}
      <div className={`more${expanded ? ' open' : ''}`} inert={!expanded}>
        <div className="details">
          <p className="facts">{facts.map((f) => <span key={f as string}>{f}</span>)}</p>
          {limit && <p className="notice"><b>{limit}</b></p>}
          {!limit && p.kind !== 'outdoor' && p.access === 'unknown' && <p className="muted">Vi vet inte om den är öppen för alla.</p>}
          {p.kind === 'outdoor' && <p className="notice"><b>Du går på eget ansvar.</b> Tips från en användare. Att kissa ute kan vara förbjudet och ge böter. Följ lagen, lokala regler och markägarens önskemål.</p>}
          {p.openingHours && <p className="muted">Öppettider: {p.openingHours}</p>}
          <p className={`status ${p.status.level}`}>{p.status.text}</p>
          <TopComment api={comments} onOpen={(write) => { onOpen(); setOpen(write ? 'write' : 'read'); }} />
        </div>
      </div>
      <div className="row">
        {/* Utomhus måste texten om eget ansvar synas innan man kan gå vidare. */}
        {p.kind === 'outdoor' && !expanded
          ? <button className="primary" onClick={() => onExpand(true)}>Läs innan du går</button>
          : <button className="primary" onClick={onRoute}>{p.kind === 'outdoor' ? 'Jag förstår, visa vägen' : 'Visa vägen'}</button>}
        {expanded ? <button className="soft" onClick={onRate}>Var det bra?</button>
          : p.kind !== 'outdoor' && <button className="soft" onClick={() => onExpand(true)}>Mer info</button>}
      </div>
    </section>
  );
}
