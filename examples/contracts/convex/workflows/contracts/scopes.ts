import { createScopeModule } from '@repo/tasquencer'

// Admin scope module - managing policies and examples
const adminScopeModule = createScopeModule('admin')
  .withScope('read', {
    description: 'View policy rules and example agreements',
    tags: ['admin', 'read'],
  })
  .withScope('write', {
    description: 'Manage policy rules and example agreements',
    tags: ['admin', 'write'],
  })

// Review scope module - reviewing and approving agreements
const reviewScopeModule = createScopeModule('review')
  .withScope('read', {
    description: 'View agreements and review proposals',
    tags: ['review', 'read'],
  })
  .withScope('write', {
    description: 'Review drafts, apply proposals, and approve agreements',
    tags: ['review', 'write'],
  })

// Main contracts scope module
export const contractsScopeModule = createScopeModule('contracts')
  .withScope('staff', {
    description: 'Base scope for contracts staff',
    tags: ['contracts', 'staff'],
  })
  .withScope('internal', {
    description: 'Internal system operations',
    tags: ['contracts', 'internal'],
  })
  .withNestedModule(adminScopeModule) // contracts:admin:read, contracts:admin:write
  .withNestedModule(reviewScopeModule) // contracts:review:read, contracts:review:write
