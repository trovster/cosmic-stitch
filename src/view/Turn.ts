/** Which way you fly: up on a tall screen, right on a wide one. */
export type Way = 'up' | 'right'
export const wayFor = (width: number, height: number): Way => (height > width ? 'up' : 'right')
/** From the strip to the picture. Up is the same thing as right, turned a quarter to the left. */
export const toScreen = (way: Way, along: number, across: number) => (way === 'up' ? { x: -across, y: along } : { x: along, y: across })
/** And back again, for thumbs and keys. */
export const toStrip = (way: Way, x: number, y: number) => (way === 'up' ? { along: y, across: -x } : { along: x, across: y })
/** How far Thimble, who is built standing up, is turned to the right. */
export const tilt = (way: Way) => (way === 'up' ? 0 : Math.PI / 2)
