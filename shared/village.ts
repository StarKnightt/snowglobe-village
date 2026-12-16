// Rules shared by the Convex backend and the browser, so both agree on the grid and the pieces.

export const GRID_RADIUS = 9; // cells from the centre; the town is a disc of about 250 cells
export const CELL = 1; // world units per cell

export type PieceKind =
  | 'cottage'
  | 'pine'
  | 'lamp'
  | 'snowman'
  | 'bakery'
  | 'fence'
  | 'chapel'
  | 'clocktower';

export interface PieceDef {
  kind: PieceKind;
  label: string;
  /** Pieces placed in the whole village before this one unlocks for everyone. */
  unlockAt: number;
}

export const PIECES: PieceDef[] = [
  { kind: 'cottage', label: 'Cottage', unlockAt: 0 },
  { kind: 'pine', label: 'Pine', unlockAt: 0 },
  { kind: 'lamp', label: 'Lamp', unlockAt: 0 },
  { kind: 'snowman', label: 'Snowman', unlockAt: 0 },
  { kind: 'fence', label: 'Fence', unlockAt: 10 },
  { kind: 'bakery', label: 'Bakery', unlockAt: 25 },
  { kind: 'chapel', label: 'Chapel', unlockAt: 60 },
  { kind: 'clocktower', label: 'Clock tower', unlockAt: 120 },
];

export const PIECE_KINDS = PIECES.map((p) => p.kind);

export function isInTown(x: number, z: number): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(z)) return false;
  return x * x + z * z <= GRID_RADIUS * GRID_RADIUS;
}

export function isUnlocked(kind: PieceKind, totalPlaced: number): boolean {
  const def = PIECES.find((p) => p.kind === kind);
  return !!def && totalPlaced >= def.unlockAt;
}

/** The square in the middle stays open: the village tree stands there. */
export function isReserved(x: number, z: number): boolean {
  return Math.abs(x) <= 1 && Math.abs(z) <= 1;
}
