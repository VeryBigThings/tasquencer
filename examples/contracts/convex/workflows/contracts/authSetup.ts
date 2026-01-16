import { internalMutation } from '../../_generated/server'
import { components } from '../../_generated/api'
import { CONTRACTS_GROUPS, CONTRACTS_ROLES } from './authorization'

export { CONTRACTS_GROUPS, CONTRACTS_ROLES }

/**
 * Setup contracts authorization (groups and roles)
 * This should be run once to initialize the authorization structure
 */
export const setupAuthContractsAuthorization = internalMutation({
  handler: async (ctx) => {
    // Create groups
    const allStaffGroupId = await ctx.runMutation(
      components.tasquencerAuthorization.api.createAuthGroup,
      {
        name: CONTRACTS_GROUPS.ALL_STAFF,
        description: 'All Contracts Staff',
      },
    )

    const adminTeamGroupId = await ctx.runMutation(
      components.tasquencerAuthorization.api.createAuthGroup,
      {
        name: CONTRACTS_GROUPS.ADMIN_TEAM,
        description: 'Contracts Admin Team',
      },
    )

    const reviewTeamGroupId = await ctx.runMutation(
      components.tasquencerAuthorization.api.createAuthGroup,
      {
        name: CONTRACTS_GROUPS.REVIEW_TEAM,
        description: 'Contracts Review Team',
      },
    )

    // Create roles with scope bundles
    const adminRoleId = await ctx.runMutation(
      components.tasquencerAuthorization.api.createAuthRole,
      {
        name: CONTRACTS_ROLES.ADMIN,
        description: 'Contracts Administrator',
        scopes: [
          'contracts:staff',
          'contracts:admin:read',
          'contracts:admin:write',
          'contracts:review:read',
          'contracts:review:write',
        ],
      },
    )

    const reviewerRoleId = await ctx.runMutation(
      components.tasquencerAuthorization.api.createAuthRole,
      {
        name: CONTRACTS_ROLES.REVIEWER,
        description: 'Contracts Reviewer',
        scopes: ['contracts:staff', 'contracts:review:read', 'contracts:review:write'],
      },
    )

    const viewerRoleId = await ctx.runMutation(
      components.tasquencerAuthorization.api.createAuthRole,
      {
        name: CONTRACTS_ROLES.VIEWER,
        description: 'Contracts Viewer',
        scopes: ['contracts:staff', 'contracts:review:read'],
      },
    )

    // Assign roles to groups
    await ctx.runMutation(
      components.tasquencerAuthorization.api.assignAuthRoleToGroup,
      {
        groupId: adminTeamGroupId,
        roleId: adminRoleId,
      },
    )

    await ctx.runMutation(
      components.tasquencerAuthorization.api.assignAuthRoleToGroup,
      {
        groupId: reviewTeamGroupId,
        roleId: reviewerRoleId,
      },
    )

    await ctx.runMutation(
      components.tasquencerAuthorization.api.assignAuthRoleToGroup,
      {
        groupId: allStaffGroupId,
        roleId: viewerRoleId,
      },
    )

    return {
      groups: {
        allStaff: allStaffGroupId,
        adminTeam: adminTeamGroupId,
        reviewTeam: reviewTeamGroupId,
      },
      roles: {
        admin: adminRoleId,
        reviewer: reviewerRoleId,
        viewer: viewerRoleId,
      },
    }
  },
})
