import { makeGetWorkflowStructureQuery } from '@repo/tasquencer'

import { contractAgreementVersionManager } from './contracts/definition'

export const { getWorkflowStructure, genericGetWorkflowStructure } =
  makeGetWorkflowStructureQuery([contractAgreementVersionManager])
