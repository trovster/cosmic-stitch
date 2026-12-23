const NS = 'cosmic-stitch:'
const read = (key: string) => { try { return localStorage.getItem(NS + key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(NS + key, value) } catch { /* Storage may be full or switched off. */ } }

/** The furthest you've been, in metres. Anything that isn't a sensible number starts fresh. */
export const readBest = () => { const v = Number(read('best')); return Number.isFinite(v) && v > 0 ? v : 0 }
export const saveBest = (metres: number) => write('best', String(metres))
export const readMuted = () => read('muted') === '1'
export const saveMuted = (muted: boolean) => write('muted', muted ? '1' : '0')
