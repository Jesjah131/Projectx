import type { Reason, Vote } from './types.ts';

const DAY = 86_400_000;
/** Reglerna för självsanering. Ändra här, inte i gränssnittet. */
export const rules = { hideAfterVoters: 3, hideWindowDays: 30, staleAfterDays: 60 };

const reasonText: Record<Reason, string> = {
  locked: 'låst', closed: 'stängt', dirty: 'ofräscht', gone: 'borta',
};

export interface Status {
  level: 'ok' | 'warning' | 'unknown';
  text: string;
  hidden: boolean;
  up: number;
  down: number;
}

export function ago(at: number, now: number): string {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((start(now) - start(at)) / DAY);
  if (days <= 0) return 'i dag';
  if (days === 1) return 'i går';
  return `för ${days} dagar sedan`;
}

export function summarize(votes: Vote[], now: number): Status {
  const up = votes.filter((v) => v.value === 1).length;
  const down = votes.length - up;
  const lastUp = Math.max(0, ...votes.filter((v) => v.value === 1).map((v) => v.at));
  // Bara klagomål som kommit efter senaste bekräftelsen räknas. Ofräscht döljer inte stället.
  const problems = votes.filter((v) => v.value === -1 && v.at > lastUp && now - v.at < rules.hideWindowDays * DAY);
  const unusable = problems.filter((v) => v.reason && v.reason !== 'dirty');
  const hidden = new Set(unusable.map((v) => v.voter)).size >= rules.hideAfterVoters;
  const last = problems.reduce<Vote | null>((a, v) => (!a || v.at > a.at ? v : a), null);

  if (last) {
    const what = last.reason ? reasonText[last.reason] : 'tumme ner';
    return { level: 'warning', text: `Osäkert. Någon svarade "${what}" ${ago(last.at, now)}.`, hidden, up, down };
  }
  if (lastUp && now - lastUp < rules.staleAfterDays * DAY)
    return { level: 'ok', text: `Funkar. Bekräftat ${ago(lastUp, now)}.`, hidden, up, down };
  return { level: 'unknown', text: lastUp ? 'Ej bekräftat på länge.' : 'Inte bekräftat än.', hidden, up, down };
}

/** Högst en röst per telefon, ställe och dag: en ny röst ersätter dagens gamla. */
export function addVote(votes: Vote[], vote: Vote): Vote[] {
  const day = (t: number) => new Date(t).toDateString();
  return [
    ...votes.filter((v) => !(v.placeId === vote.placeId && v.voter === vote.voter && day(v.at) === day(vote.at))),
    vote,
  ];
}
