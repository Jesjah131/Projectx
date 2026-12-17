export type CommentVote = 1 | -1 | 0;

export interface Comment {
  id: string;
  text: string;
  likes: number;
  dislikes: number;
  /** Min egen tumme. 0 = ingen. */
  myVote: CommentVote;
  /** Skrev jag den? Egna kommentarer kan tas bort men inte röstas på. */
  mine: boolean;
  /** Millisekunder sedan 1970. */
  at: number;
}

/** Samma gränser finns i supabase/schema.sql. */
export const MAX_COMMENT = 200;
const link = /https?:\/\/|www\./i;

export const cleanComment = (text: string) => text.replace(/\s+/g, ' ').trim();

/** null = går bra att spara. */
export function commentProblem(text: string): string | null {
  const t = cleanComment(text);
  if (t.length > MAX_COMMENT) return `Högst ${MAX_COMMENT} tecken.`;
  if (link.test(t)) return 'Länkar går inte att lägga in.';
  return null;
}

/** Flest tummar upp först, vid lika färst tummar ner, sedan nyast. Den första visas direkt på kortet. */
export const sortComments = (comments: Comment[]) => [...comments].sort((a, b) => b.likes - a.likes || a.dislikes - b.dislikes || b.at - a.at);
