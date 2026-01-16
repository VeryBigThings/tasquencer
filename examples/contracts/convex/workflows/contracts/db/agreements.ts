import type { DatabaseReader, DatabaseWriter } from '../../../_generated/server'
import type { Doc, Id } from '../../../_generated/dataModel'
import { helpers } from '../../../tasquencer'

/**
 * Insert a new agreement record
 */
export async function insertAgreement(
  db: DatabaseWriter,
  agreement: Omit<Doc<'agreements'>, '_id' | '_creationTime'>,
): Promise<Id<'agreements'>> {
  return await db.insert('agreements', agreement)
}

/**
 * Get agreement by ID
 */
export async function getAgreementById(
  db: DatabaseReader,
  agreementId: Id<'agreements'>,
): Promise<Doc<'agreements'> | null> {
  return await db.get(agreementId)
}

/**
 * Get agreement by workflow ID (handles nested workflows)
 */
export async function getAgreementByWorkflowId(
  db: DatabaseReader,
  workflowId: Id<'tasquencerWorkflows'>,
): Promise<Doc<'agreements'> | null> {
  // Use root workflow helper to handle nested workflows
  const rootWorkflowId = await helpers.getRootWorkflowId(db, workflowId)

  return await db
    .query('agreements')
    .withIndex('by_workflow_id', (q) => q.eq('workflowId', rootWorkflowId))
    .unique()
}

/**
 * Update agreement status
 */
export async function updateAgreementStatus(
  db: DatabaseWriter,
  agreementId: Id<'agreements'>,
  status: Doc<'agreements'>['status'],
): Promise<void> {
  await db.patch(agreementId, { status, updatedAt: Date.now() })
}

/**
 * Update agreement's current version reference
 */
export async function updateAgreementCurrentVersion(
  db: DatabaseWriter,
  agreementId: Id<'agreements'>,
  versionId: Id<'agreementVersions'>,
): Promise<void> {
  await db.patch(agreementId, { currentVersionId: versionId, updatedAt: Date.now() })
}

/**
 * List all agreements with optional filters
 */
export async function listAgreements(
  db: DatabaseReader,
  filters?: {
    status?: Doc<'agreements'>['status']
    clientName?: string
  },
): Promise<Doc<'agreements'>[]> {
  // Use index if status filter provided, otherwise scan all
  let agreements: Doc<'agreements'>[]

  if (filters?.status) {
    agreements = await db
      .query('agreements')
      .withIndex('by_status', (q) => q.eq('status', filters.status!))
      .collect()
  } else {
    agreements = await db.query('agreements').collect()
  }

  // Apply client name filter in memory if specified
  if (filters?.clientName) {
    return agreements.filter((a) =>
      a.clientName.toLowerCase().includes(filters.clientName!.toLowerCase()),
    )
  }

  return agreements
}
