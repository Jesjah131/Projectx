import { useCallback, useEffect, useState } from 'react';
import { contributions } from '../data/index.ts';
import type { Comment, CommentVote } from '../domain/comments.ts';

/** Kommentarerna för ett ställe. Hämtas först när placeId är satt, så att man kan kika runt utan onödiga anrop. */
export function useComments(id: string | null) {
  const placeId = id ?? '';
  /** null = inte hämtade än. */
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try { setComments(await contributions.comments(placeId)); setFailed(false); } catch { setFailed(true); }
  }, [placeId]);

  useEffect(() => {
    if (!placeId) return;
    let current = true;
    contributions.comments(placeId).then((c) => { if (current) { setComments(c); setFailed(false); } }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [placeId]);

  return {
    comments, failed, load,
    add: async (text: string) => { await contributions.addComment(placeId, text); await load(); },
    /** Samma tumme en gång till tar bort den. */
    vote: async (c: Comment, value: CommentVote) => { await contributions.voteComment(placeId, c.id, c.myVote === value ? 0 : value); await load(); },
    remove: async (c: Comment) => { await contributions.deleteComment(placeId, c.id); await load(); },
  };
}
