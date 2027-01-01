// Where the lobby computer's keys sit: shared by the game and by tools/pc.mjs, which sculpts and lights the computer.
export const KBP = [0, .512, .338], KBR = .22
export const KEYS = [...'QWERTYUIOP'].map((k, i) => ({ k, u: -.51 + i * .087, v: -.145, w: .078 })).concat([{ k: 'BACK', u: .425, v: -.145, w: .17 }], [...'ASDFGHJKL'].map((k, i) => ({ k, u: -.485 + i * .087, v: -.049, w: .078 })), [{ k: 'ENTER', u: .39, v: -.049, w: .24 }], [...'ZXCVBNM'].map((k, i) => ({ k, u: -.445 + i * .087, v: .049, w: .078 })), [{ k: 'UP', u: .385, v: .049, w: .078 }, { k: 'LEFT', u: .298, v: .145, w: .078 }, { k: 'DOWN', u: .385, v: .145, w: .078 }, { k: 'RIGHT', u: .472, v: .145, w: .078 }])
export const keyKind = k => k.w < .1 ? 0 : k.w < .2 ? 1 : 2
export const fromKB = (u, y, v) => { const c = Math.cos(KBR), s = Math.sin(KBR); return [KBP[0] + u, KBP[1] + y * c - v * s, KBP[2] + y * s + v * c] }
// the glass: how far its surface sits at a point (-1..1 across and up)
export const GLASS = { c: [0, .96], w: 1.0, h: .68, z: (a, b) => -.036 - .015 * a * a - .011 * b * b }
// little printed pieces, as boxes in one 1024 x 1024 picture: x, y, w, h
export const DECAL = { name: [0, 0, 640, 128], plate: [0, 128, 1024, 256], gauge: [0, 384, 256, 256], sheet: [256, 384, 384, 512], rating: [640, 384, 384, 256], tape: [640, 640, 384, 128], knobs: [640, 0, 384, 128], vfo: [640, 768, 384, 128] }
