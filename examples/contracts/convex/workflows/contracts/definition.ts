import { versionManagerFor } from '../../tasquencer'
import { contractAgreementWorkflow } from './workflows/contractAgreement.workflow'

/**
 * Version manager for contract agreement workflow
 * Enables workflow versioning and type-safe API generation
 */
export const contractAgreementVersionManager = versionManagerFor('contractAgreement')
  .registerVersion('v1', contractAgreementWorkflow)
  .build()
