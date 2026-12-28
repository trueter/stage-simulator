// The colours of the page and of the Unreal app. Each has one job: on a button, `on` means "on" or "chosen" and nothing else.
// The page has them as variables in page.css, the app in StageStyle.h. look.test.ts compares the three. Plan mode is a white drawing and has its own.
export const LOOK = {
  /** Behind everything, and what holds something, such as a field. */
  ground: '#1a0914', deep: '#0a0307',
  /** Letters, and what explains. */
  ink: '#ffeadb', soft: '#dcae9d',
  /** Edges, and what is off. */
  line: '#5a2a3f',
  /** On or chosen, and the letters on it. */
  on: '#ff8a2b', onInk: '#250c02',
  good: '#7be0a0',
  /** Something waits for a person. */
  wait: '#ffcf5c',
  stop: '#ff7a6b',
  /** For curves and lists, where a colour names what is measured. */
  cold: '#7fd4ff', pink: '#ff5fa2', lamp: '#ffd76a',
} as const
