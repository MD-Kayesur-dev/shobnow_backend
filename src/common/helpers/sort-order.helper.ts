import { AlreadyExistsException } from '../exceptions/business.exception';

type ResolveSortOrderParams = {
  /** Explicit value from payload; omit/undefined => auto next serial */
  provided?: number;
  /** Highest existing sortOrder in the relevant scope */
  getMax: () => Promise<number | null>;
  /** Whether the candidate sortOrder is already used (exclude current row on update) */
  isTaken: (sortOrder: number) => Promise<boolean>;
  /** Human-readable resource label for conflict errors */
  resourceLabel: string;
};

/**
 * Resolves a unique sortOrder.
 * - If payload omits it: returns max(existing) + 1 (starts at 1)
 * - If payload provides it: rejects duplicates
 */
export async function resolveUniqueSortOrder({
  provided,
  getMax,
  isTaken,
  resourceLabel,
}: ResolveSortOrderParams): Promise<number> {
  if (provided === undefined || provided === null) {
    const max = await getMax();
    return (max ?? 0) + 1;
  }

  if (await isTaken(provided)) {
    throw new AlreadyExistsException(
      `${resourceLabel} with sortOrder '${provided}'`,
    );
  }

  return provided;
}
