// A shelf of cards to choose from, each with a small picture and a star for favourites. The page has two: cameras and light programs.
export interface Card { name: string; picture: HTMLCanvasElement }
export interface ShelfOptions {
  box: HTMLElement;
  /** Names in the order to show them now. */
  order(): string[];
  starred(name: string): boolean;
  star(name: string): boolean;
  pick(name: string): void;
  /** A card has come into sight and its picture is missing or out of date. */
  wanted(card: Card): void;
}
export const PICTURE = { width: 256, height: 160 };

export function shelf({ box, order, starred, star, pick, wanted }: ShelfOptions) {
  const cards = new Map<string, Card & { card: HTMLElement; button: HTMLButtonElement; fresh: boolean; seen: boolean }>();
  const ask = (c: { fresh: boolean; seen: boolean } & Card) => { if (c.seen && !c.fresh) { c.fresh = true; wanted(c); } };
  const sight = new IntersectionObserver(list => { for (const e of list) { const c = cards.get((e.target as HTMLElement).dataset.name!)!; c.seen = e.isIntersecting; ask(c); } });
  for (const name of order()) {
    const card = document.createElement('div'), button = document.createElement('button'), picture = document.createElement('canvas'), text = document.createElement('span'), fav = document.createElement('button');
    card.className = 'card'; card.dataset.name = name; Object.assign(picture, PICTURE); picture.setAttribute('aria-hidden', 'true'); text.textContent = name; button.className = 'pick'; button.dataset.k = name; button.setAttribute('aria-pressed', 'false'); button.append(picture, text); button.onclick = () => pick(name);
    const mark = (on: boolean) => { fav.setAttribute('aria-pressed', String(on)); }; fav.className = 'fav'; fav.setAttribute('aria-label', `Favourite: ${name}`); fav.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.500 2.600 5.600 6.100.7-4.500 4.200 1.200 6-5.400-3-5.400 3 1.200-6-4.500-4.200 6.100-.7z"/></svg>'; mark(starred(name)); fav.onclick = () => mark(star(name));
    card.append(button, fav); cards.set(name, { name, picture, card, button, fresh: false, seen: false }); sight.observe(card);
  }
  /** Puts the favourites first. Not while someone is choosing them, or the cards would jump away under their finger. */
  function sort() { box.append(...order().map(n => cards.get(n)!.card)); } sort();
  let chosen = '';
  return {
    sort,
    /** Marks the one that is on now, or none. */
    mark(name: string) { chosen = name; for (const c of cards.values()) c.button.setAttribute('aria-pressed', String(c.name === name)); },
    /** Brings the marked card into sight, without moving the page. */
    reveal() { const c = cards.get(chosen)?.card; if (!c || !box.clientWidth) return; if (box.scrollWidth > box.clientWidth + 1) box.scrollLeft = c.offsetLeft - (box.clientWidth - c.offsetWidth) / 2; },
    /** The pictures no longer show what is there. */
    stale() { for (const c of cards.values()) { c.fresh = false; ask(c); } },
  };
}
