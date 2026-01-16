import type { DatabaseReader, DatabaseWriter } from '../../../_generated/server'
import type { Doc, Id } from '../../../_generated/dataModel'

/**
 * Insert a new agreement version
 */
export async function insertAgreementVersion(
  db: DatabaseWriter,
  version: Omit<Doc<'agreementVersions'>, '_id' | '_creationTime'>,
): Promise<Id<'agreementVersions'>> {
  return await db.insert('agreementVersions', version)
}

/**
 * Get agreement version by ID
 */
export async function getVersionById(
  db: DatabaseReader,
  versionId: Id<'agreementVersions'>,
): Promise<Doc<'agreementVersions'> | null> {
  return await db.get(versionId)
}

/**
 * Get version by workflow ID (for version sub-workflows)
 */
export async function getVersionByWorkflowId(
  db: DatabaseReader,
  workflowId: Id<'tasquencerWorkflows'>,
): Promise<Doc<'agreementVersions'> | null> {
  return await db
    .query('agreementVersions')
    .withIndex('by_workflow_id', (q) => q.eq('workflowId', workflowId))
    .unique()
}

/**
 * List all versions for an agreement, ordered by version number descending
 */
export async function listVersionsForAgreement(
  db: DatabaseReader,
  agreementId: Id<'agreements'>,
): Promise<Doc<'agreementVersions'>[]> {
  const versions = await db
    .query('agreementVersions')
    .withIndex('by_agreement_id', (q) => q.eq('agreementId', agreementId))
    .collect()

  // Sort by version number descending (newest first)
  return versions.sort((a, b) => b.versionNumber - a.versionNumber)
}

/**
 * Get the latest (highest version number) version for an agreement
 */
export async function getLatestVersionForAgreement(
  db: DatabaseReader,
  agreementId: Id<'agreements'>,
): Promise<Doc<'agreementVersions'> | null> {
  const versions = await listVersionsForAgreement(db, agreementId)
  return versions[0] ?? null
}

/**
 * Update version content
 */
export async function updateVersionContent(
  db: DatabaseWriter,
  versionId: Id<'agreementVersions'>,
  content: string,
): Promise<void> {
  await db.patch(versionId, { content })
}

/**
 * Update version status
 */
export async function updateVersionStatus(
  db: DatabaseWriter,
  versionId: Id<'agreementVersions'>,
  status: Doc<'agreementVersions'>['status'],
): Promise<void> {
  await db.patch(versionId, { status })
}

/**
 * Archive an old version (mark as archived)
 */
export async function archiveVersion(
  db: DatabaseWriter,
  versionId: Id<'agreementVersions'>,
): Promise<void> {
  await db.patch(versionId, { status: 'archived' })
}
