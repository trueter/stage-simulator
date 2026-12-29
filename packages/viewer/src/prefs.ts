// What someone chose on this page, kept in their browser: the last camera and program they picked, the theme, their favourites, and the parts of the stage they have hidden. A demo never writes here.
type Store = Pick<Storage, 'getItem' | 'setItem'>
export type Shelf = 'views' | 'programs'

/** The browser's storage, or nothing where it is switched off. */
export function browserStorage(): Store | undefined { try { return globalThis.localStorage ?? undefined } catch { return undefined } }
export function read<T extends object>(store: Store | undefined, key: string): Partial<T> { try { const o = JSON.parse(store?.getItem(key) ?? '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} } }
export function write(store: Store | undefined, key: string, value: object) { try { store?.setItem(key, JSON.stringify(value)) } catch { /* full or switched off: it lasts until the page is closed */ } }

/** known: the names there are now. A name that has gone since is left out. */
export function createPrefs(store: Store | undefined, key: string, known: Record<Shelf, string[]>) {
  const saved = read<{ last: Partial<Record<Shelf, string>>; stars: Partial<Record<Shelf, string[]>>; hidden: string[]; theme: string }>(store, key), shelves = ['views', 'programs'] as const
  const last: Partial<Record<Shelf, string>> = {}, stars = { views: new Set<string>(), programs: new Set<string>() }
  for (const s of shelves) { const name = saved.last?.[s], list = saved.stars?.[s]; if (typeof name === 'string' && known[s].includes(name)) last[s] = name; if (Array.isArray(list)) for (const n of list) if (known[s].includes(n)) stars[s].add(n) }
  const hidden = new Set<string>(Array.isArray(saved.hidden) ? saved.hidden.filter(n => typeof n === 'string') : []) // which parts there are depends on the sizes, so a name that is not there now stays
  let theme = typeof saved.theme === 'string' ? saved.theme : undefined
  const keep = () => write(store, key, { last, theme, stars: { views: [...stars.views], programs: [...stars.programs] }, hidden: [...hidden] })
  return {
    last: (s: Shelf): string | undefined => last[s],
    picked(s: Shelf, name: string) { last[s] = name; keep() },
    starred: (s: Shelf, name: string) => stars[s].has(name),
    /** Adds a favourite or takes it away. Returns whether it is one now. */
    star(s: Shelf, name: string) { const on = !stars[s].delete(name); if (on) stars[s].add(name); keep(); return on },
    /** What the stage wears. It may be a name that has gone since. */
    theme: (): string | undefined => theme,
    wear(name: string) { theme = name; keep() },
    hidden: (): string[] => [...hidden],
    hides: (part: string) => hidden.has(part),
    /** Keeps whether a part of the stage is hidden. */
    hide(part: string, on: boolean) { if (on) hidden.add(part); else hidden.delete(part); keep() },
    /** All names, favourites first, otherwise in the stage's own order. */
    order: (s: Shelf) => [...known[s].filter(n => stars[s].has(n)), ...known[s].filter(n => !stars[s].has(n))],
  }
}
export type Prefs = ReturnType<typeof createPrefs>
