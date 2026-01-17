import { internalMutation } from './_generated/server'
import { authService } from './authorization'
import { components, internal } from './_generated/api'

/**
 * Delete all users from main users table
 *
 * NOTE: This only deletes from your app's users table.
 * To fully reset authentication, delete Better Auth component data
 * via the Convex dashboard (betterAuth/user, betterAuth/session tables)
 *
 * Usage: npx convex run scaffold:deleteAllUsers
 */
export const deleteAllUsers = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query('users').collect()

    for (const user of users) {
      await ctx.db.delete(user._id)
    }

    return {
      deletedCount: users.length,
      message: `Deleted ${users.length} app user(s). To fully reset auth, delete Better Auth data via Convex dashboard.`,
    }
  },
})

/**
 * Create a superadmin user with all available scopes.
 *
 * This function:
 * 1. Checks that exactly one user exists (the first user who signed up)
 * 2. Gets all scopes from the authService
 * 3. Creates or updates a "superadmin" role with all scopes
 * 4. Assigns the role directly to that user
 *
 * Usage:
 * 1. Sign up in the app first (this creates your user)
 * 2. Run: npx convex run scaffold:scaffoldSuperadmin
 */
export const scaffoldSuperadmin = internalMutation({
  args: {},
  handler: async (ctx) => {
    // 1. Check if there's exactly one user
    const users = await ctx.db.query('users').collect()
    if (users.length !== 1) {
      throw new Error(`Expected exactly 1 user, found ${users.length}`)
    }
    const user = users[0]

    // 2. Get all registered scopes from authService
    const allScopes = Object.keys(authService.scopes)

    const existingRole = await ctx.runQuery(
      components.tasquencerAuthorization.api.getAuthRoleByName,
      { name: 'superadmin' },
    )

    let roleId: string

    if (existingRole) {
      // Sync scopes if role exists - update to match code-defined scopes
      await ctx.runMutation(
        components.tasquencerAuthorization.api.updateAuthRole,
        { roleId: existingRole._id, scopes: allScopes },
      )
      roleId = existingRole._id
    } else {
      // Create new superadmin role
      roleId = await ctx.runMutation(
        components.tasquencerAuthorization.api.createAuthRole,
        {
          name: 'superadmin',
          description: 'Full access to all system scopes',
          scopes: allScopes,
        },
      )
    }

    // 4. Check if user already has this role assigned
    const existingAssignment = await ctx.runQuery(
      components.tasquencerAuthorization.api.getUserAuthRoleAssignments,
      { userId: user._id },
    )

    const hasSuperadminRole = existingAssignment.some(
      (assignment) => assignment.roleId === roleId,
    )

    if (!hasSuperadminRole) {
      // Assign role directly to user
      await ctx.runMutation(
        components.tasquencerAuthorization.api.assignAuthRoleToUser,
        { userId: user._id, roleId: roleId },
      )
    }

    return {
      userId: user._id,
      roleId,
      scopeCount: allScopes.length,
      scopes: allScopes,
      created: !existingRole,
      synced: !!existingRole,
    }
  },
})

/**
 * Complete setup for first user
 * - Grants superadmin role (all scopes)
 * - Sets up contracts authorization structure
 * - Adds user to contracts admin group
 *
 * Usage:
 * 1. Sign up first
 * 2. Run: npx convex run scaffold:setupFirstUser
 */
export const setupFirstUser = internalMutation({
  args: {},
  handler: async (ctx) => {
    const result: any = {}

    // 1. Run scaffoldSuperadmin
    const superadminResult = await ctx.runMutation(internal.scaffold.scaffoldSuperadmin, {})
    result.superadmin = superadminResult

    // 2. Get the user
    const users = await ctx.db.query('users').collect()
    if (users.length !== 1) {
      throw new Error(`Expected exactly 1 user, found ${users.length}`)
    }
    const user = users[0]

    // 3. Set up contracts authorization (idempotent)
    const contractsAdminGroup = await ctx.runQuery(
      components.tasquencerAuthorization.api.getAuthGroupByName,
      { name: 'contracts_admin_team' },
    )

    if (!contractsAdminGroup) {
      // Need to run the setup first
      throw new Error(
        'Contracts authorization not set up. Run: npx convex run workflows/contracts/authSetup:setupAuthContractsAuthorization',
      )
    }

    // 4. Add user to contracts admin group
    const existingMemberships = await ctx.runQuery(
      components.tasquencerAuthorization.api.getUserAuthGroupMemberships,
      { userId: user._id },
    )

    const alreadyInAdminGroup = existingMemberships.some(
      (m) => m.groupId === contractsAdminGroup._id,
    )

    if (!alreadyInAdminGroup) {
      await ctx.runMutation(
        components.tasquencerAuthorization.api.addUserToAuthGroup,
        {
          userId: user._id,
          groupId: contractsAdminGroup._id,
        },
      )
      result.addedToContractsAdmin = true
    } else {
      result.addedToContractsAdmin = false
      result.alreadyInGroup = true
    }

    return result
  },
})
