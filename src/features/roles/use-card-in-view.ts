import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * For a list beside a column of cards. It marks the card that the window shows
 * the most of, and the first of several. A chosen one stays marked until another
 * shows more of itself, because the last cards cannot reach the top.
 */
export function useCardInView<Id extends string>(ids: Id[]) {
  const cards = useRef(new Map<Id, HTMLElement>());
  const [inView, setInView] = useState<Id | undefined>(ids[0]);
  const [chosen, setChosen] = useState<Id>();

  const update = useEffectEvent(() => {
    const shares = ids.map((id) => shareInView(cards.current.get(id)));
    const most = Math.max(...shares);
    const best = ids.filter((_, index) => shares[index] === most);
    setInView(best.find((id) => id === chosen) ?? best[0]);
  });
  // Every render can add cards, take them away or change their height.
  useEffect(() => update());
  useEffect(() => {
    const onMove = () => update();
    window.addEventListener("scroll", onMove, { passive: true });
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove);
      window.removeEventListener("resize", onMove);
    };
  }, []);

  return {
    inView,
    /** The ref of the box around a card. */
    register: (id: Id) => (box: HTMLElement | null) => {
      if (box) cards.current.set(id, box);
      else cards.current.delete(id);
    },
    /** Goes to the card, with the focus too. */
    choose: (id: Id) => {
      const card = cards.current.get(id);
      card?.scrollIntoView();
      card?.querySelector("h2")?.focus({ preventScroll: true });
      setChosen(id);
    },
  };
}

/** In percent of its height. */
function shareInView(card: HTMLElement | undefined): number {
  if (!card) return 0;
  const { top, bottom, height } = card.getBoundingClientRect();
  const shown = Math.min(bottom, window.innerHeight) - Math.max(top, 0);
  return Math.round((100 * Math.max(shown, 0)) / height);
}
