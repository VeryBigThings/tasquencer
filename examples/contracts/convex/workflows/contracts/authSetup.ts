import { internalMutation } from '../../_generated/server'
import { components } from '../../_generated/api'

// Auth Group Names
export const CONTRACTS_GROUPS = {
  ALL_STAFF: 'contracts_all_staff',
  ADMIN_TEAM: 'contracts_admin_team',
  REVIEW_TEAM: 'contracts_review_team',
} as const

// Auth Role Names
export const CONTRACTS_ROLES = {
  ADMIN: 'contracts_admin',
  REVIEWER: 'contracts_reviewer',
  VIEWER: 'contracts_viewer',
} as const

/**
 * Auth Groups Configuration
 */
const authGroups = [
  {
    name: CONTRACTS_GROUPS.ALL_STAFF,
    description: 'All Contracts Staff - Basic viewer access',
  },
  {
    name: CONTRACTS_GROUPS.ADMIN_TEAM,
    description: 'Contracts Admin Team - Full administrative access',
  },
  {
    name: CONTRACTS_GROUPS.REVIEW_TEAM,
    description: 'Contracts Review Team - Review and approval permissions',
  },
]

/**
 * Auth Roles Configuration with Scope Bundles
 */
const authRoles = [
  {
    name: CONTRACTS_ROLES.ADMIN,
    description: 'Contracts Administrator - Full access',
    scopes: [
      'contracts:staff',
      'contracts:admin:read',
      'contracts:admin:write',
      'contracts:review:read',
      'contracts:review:write',
    ],
  },
  {
    name: CONTRACTS_ROLES.REVIEWER,
    description: 'Contracts Reviewer - Review and approve agreements',
    scopes: ['contracts:staff', 'contracts:review:read', 'contracts:review:write'],
  },
  {
    name: CONTRACTS_ROLES.VIEWER,
    description: 'Contracts Viewer - Read-only access',
    scopes: ['contracts:staff', 'contracts:review:read'],
  },
]

/**
 * Role-to-Group Assignments
 */
const roleGroupAssignments = [
  { role: CONTRACTS_ROLES.ADMIN, group: CONTRACTS_GROUPS.ADMIN_TEAM },
  { role: CONTRACTS_ROLES.REVIEWER, group: CONTRACTS_GROUPS.REVIEW_TEAM },
  { role: CONTRACTS_ROLES.VIEWER, group: CONTRACTS_GROUPS.ALL_STAFF },
]

/**
 * Setup Auth Contracts Workflow Authorization
 * Creates groups, roles, and assigns roles to groups
 *
 * Usage: npx convex run workflows/contracts/authSetup:setupAuthContractsAuthorization
 */
export const setupAuthContractsAuthorization = internalMutation({
  handler: async (ctx) => {
    const groupMap: Record<string, string> = {}
    const roleMap: Record<string, string> = {}

    // Create groups
    for (const groupDef of authGroups) {
      try {
        // Check if group already exists
        const existing = await ctx.runQuery(
          components.tasquencerAuthorization.api.getAuthGroupByName,
          { name: groupDef.name },
        )

        if (existing) {
          groupMap[groupDef.name] = existing._id
        } else {
          const groupId = await ctx.runMutation(
            components.tasquencerAuthorization.api.createAuthGroup,
            {
              name: groupDef.name,
              description: groupDef.description,
            },
          )
          groupMap[groupDef.name] = groupId
        }
      } catch (error: any) {
        console.error(`Error creating group ${groupDef.name}:`, error)
      }
    }

    // Create roles
    for (const roleDef of authRoles) {
      try {
        // Check if role already exists
        const existing = await ctx.runQuery(
          components.tasquencerAuthorization.api.getAuthRoleByName,
          { name: roleDef.name },
        )

        if (existing) {
          roleMap[roleDef.name] = existing._id
          // Update scopes if they've changed
          await ctx.runMutation(
            components.tasquencerAuthorization.api.updateAuthRole,
            {
              roleId: existing._id,
              scopes: roleDef.scopes,
            },
          )
        } else {
          const roleId = await ctx.runMutation(
            components.tasquencerAuthorization.api.createAuthRole,
            {
              name: roleDef.name,
              description: roleDef.description,
              scopes: roleDef.scopes,
            },
          )
          roleMap[roleDef.name] = roleId
        }
      } catch (error: any) {
        console.error(`Error creating role ${roleDef.name}:`, error)
      }
    }

    // Assign roles to groups
    let assignmentCount = 0
    for (const assignment of roleGroupAssignments) {
      const groupId = groupMap[assignment.group]
      const roleId = roleMap[assignment.role]

      if (!groupId || !roleId) continue

      try {
        await ctx.runMutation(
          components.tasquencerAuthorization.api.assignAuthRoleToGroup,
          {
            groupId,
            roleId,
          },
        )
        assignmentCount++
      } catch (error: any) {
        // Skip if already assigned
        if (!error.message.includes('already assigned')) {
          console.error(
            `Error assigning role ${assignment.role} to group ${assignment.group}:`,
            error,
          )
        }
      }
    }

    return {
      groups: Object.keys(groupMap).length,
      roles: Object.keys(roleMap).length,
      assignments: assignmentCount,
      groupMap,
      roleMap,
    }
  },
})
