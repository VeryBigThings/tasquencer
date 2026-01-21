/**
 * Authentication API
 *
 * Provides queries for getting current user info and scopes.
 * Used by protocol context extraction for trackframe integration.
 */

import { query } from '../../../_generated/server'
import { authComponent } from '../../../auth'
import { components } from '../../../_generated/api'
import { getUserScopes } from '@repo/tasquencer/components/authorization/helpers'

/**
 * Get current user info with scopes
 *
 * Returns user ID and all scopes (permissions) for the current authenticated user.
 * Used by trackframe protocol context extraction.
 *
 * @returns User ID and scopes array
 * @throws Error if user not authenticated
 *
 * @example
 * const userInfo = await getCurrentUserInfo(ctx)
 * // { userId: "abc123", scopes: ["contracts:staff", "contracts:admin:read"] }
 */
export const getCurrentUserInfo = query({
  args: {},
  handler: async (ctx: any) => {
    // Get authenticated user from Better Auth
    const authUser = await authComponent.getAuthUser(ctx)

    if (!authUser || !authUser.userId) {
      throw new Error('User not authenticated')
    }

    // Get user scopes from authorization component
    const scopes = await getUserScopes(
      ctx,
      components.tasquencerAuthorization,
      authUser.userId as string,
    )

    return {
      userId: authUser.userId as string,
      scopes,
    }
  },
})
