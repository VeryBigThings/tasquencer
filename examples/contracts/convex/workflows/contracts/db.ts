// Barrel export for all domain functions
// This provides a single import point for all data access

export {
  insertAgreement,
  getAgreementById,
  getAgreementByWorkflowId,
  updateAgreementStatus,
  updateAgreementCurrentVersion,
  listAgreements,
} from './db/agreements'

export {
  insertAgreementVersion,
  getVersionById,
  getVersionByWorkflowId,
  listVersionsForAgreement,
  getLatestVersionForAgreement,
  updateVersionContent,
  updateVersionStatus,
  archiveVersion,
} from './db/agreementVersions'

export {
  insertPolicyRule,
  getPolicyRuleById,
  listActivePolicyRules,
  updatePolicyRule,
  deactivatePolicyRule,
} from './db/policyRules'

export {
  insertExampleAgreement,
  getExampleAgreementById,
  listActiveExampleAgreements,
  updateExampleAgreement,
  deactivateExampleAgreement,
} from './db/exampleAgreements'

export {
  insertReviewProposal,
  getProposalById,
  listProposalsForVersion,
  listProposalsForWorkItem,
  updateProposalStatus,
  bulkUpdateProposalStatuses,
} from './db/reviewProposals'
