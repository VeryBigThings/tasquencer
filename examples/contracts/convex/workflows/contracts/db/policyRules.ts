import type { DatabaseReader, DatabaseWriter } from '../../../_generated/server'
import type { Doc, Id } from '../../../_generated/dataModel'

/**
 * Insert a new policy rule
 */
export async function insertPolicyRule(
  db: DatabaseWriter,
  rule: Omit<Doc<'policyRules'>, '_id' | '_creationTime'>,
): Promise<Id<'policyRules'>> {
  return await db.insert('policyRules', rule)
}

/**
 * Get policy rule by ID
 */
export async function getPolicyRuleById(
  db: DatabaseReader,
  ruleId: Id<'policyRules'>,
): Promise<Doc<'policyRules'> | null> {
  return await db.get(ruleId)
}

/**
 * List active policy rules, optionally filtered by category
 */
export async function listActivePolicyRules(
  db: DatabaseReader,
  category?: string,
): Promise<Doc<'policyRules'>[]> {
  const rules = await db
    .query('policyRules')
    .withIndex('by_is_active', (q) => q.eq('isActive', true))
    .collect()

  // Filter by category if specified
  if (category) {
    return rules.filter((r) => r.category === category)
  }

  return rules
}

/**
 * Update policy rule
 */
export async function updatePolicyRule(
  db: DatabaseWriter,
  ruleId: Id<'policyRules'>,
  updates: Partial<Omit<Doc<'policyRules'>, '_id' | '_creationTime'>>,
): Promise<void> {
  await db.patch(ruleId, updates)
}

/**
 * Deactivate policy rule (soft delete)
 */
export async function deactivatePolicyRule(
  db: DatabaseWriter,
  ruleId: Id<'policyRules'>,
): Promise<void> {
  await db.patch(ruleId, { isActive: false })
}
