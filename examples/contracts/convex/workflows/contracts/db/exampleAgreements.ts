import type { DatabaseReader, DatabaseWriter } from '../../../_generated/server'
import type { Doc, Id } from '../../../_generated/dataModel'

/**
 * Insert a new example agreement
 */
export async function insertExampleAgreement(
  db: DatabaseWriter,
  example: Omit<Doc<'exampleAgreements'>, '_id' | '_creationTime'>,
): Promise<Id<'exampleAgreements'>> {
  return await db.insert('exampleAgreements', example)
}

/**
 * Get example agreement by ID
 */
export async function getExampleAgreementById(
  db: DatabaseReader,
  exampleId: Id<'exampleAgreements'>,
): Promise<Doc<'exampleAgreements'> | null> {
  return await db.get(exampleId)
}

/**
 * List active example agreements, optionally filtered by category
 */
export async function listActiveExampleAgreements(
  db: DatabaseReader,
  category?: string,
): Promise<Doc<'exampleAgreements'>[]> {
  const examples = await db
    .query('exampleAgreements')
    .withIndex('by_is_active', (q) => q.eq('isActive', true))
    .collect()

  // Filter by category if specified
  if (category) {
    return examples.filter((e) => e.category === category)
  }

  return examples
}

/**
 * Update example agreement
 */
export async function updateExampleAgreement(
  db: DatabaseWriter,
  exampleId: Id<'exampleAgreements'>,
  updates: Partial<Omit<Doc<'exampleAgreements'>, '_id' | '_creationTime'>>,
): Promise<void> {
  await db.patch(exampleId, updates)
}

/**
 * Deactivate example agreement (soft delete)
 */
export async function deactivateExampleAgreement(
  db: DatabaseWriter,
  exampleId: Id<'exampleAgreements'>,
): Promise<void> {
  await db.patch(exampleId, { isActive: false })
}
