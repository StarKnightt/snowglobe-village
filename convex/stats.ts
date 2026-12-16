import { TableAggregate } from '@convex-dev/aggregate';
import { components } from './_generated/api';
import type { DataModel } from './_generated/dataModel';
import { query, type QueryCtx } from './_generated/server';
import { PIECE_KINDS, type PieceKind } from '../shared/village';

// Counts pieces per kind without scanning the table: namespace = kind, key = time placed.
export const piecesByKind = new TableAggregate<{
  Namespace: PieceKind;
  Key: number;
  DataModel: DataModel;
  TableName: 'pieces';
}>(components.aggregate, {
  namespace: (doc) => doc.kind,
  sortKey: (doc) => doc._creationTime,
});

export async function countsByKind(ctx: QueryCtx) {
  const counts = {} as Record<PieceKind, number>;
  let total = 0;
  for (const kind of PIECE_KINDS) {
    const n = await piecesByKind.count(ctx, { namespace: kind });
    counts[kind] = n;
    total += n;
  }
  return { counts, total };
}

export const village = query({
  args: {},
  handler: async (ctx) => countsByKind(ctx),
});
