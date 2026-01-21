/**
 * Protocol Context Extraction
 *
 * Extracts ProtocolContext from auth token for use with trackframe protocols.
 * Bridges between Convex auth (JWT) and trackframe authorization model.
 */

import type { ProtocolContext } from '@repo/trackframe'
import type { ConvexHttpClient } from 'convex/browser'
import { api } from '../../../_generated/api'

/**
 * Extract protocol context from auth token
 *
 * @param authToken - JWT token from Convex
 * @param convexClient - Authenticated Convex HTTP client
 * @returns ProtocolContext with user ID and scopes
 *
 * @example
 * const context = await extractProtocolContext(token, client)
 * // { user: { id: "user123", roles: ["contracts:staff", "contracts:admin:read"] } }
 */
export async function extractProtocolContext(
  authToken: string,
  convexClient: ConvexHttpClient,
): Promise<ProtocolContext> {
  // Set auth on client
  convexClient.setAuth(authToken)

  // Call getCurrentUserInfo to get user ID and scopes
  const userInfo = await convexClient.query(
    api.workflows.contracts.api.auth.getCurrentUserInfo as any,
  )

  if (!userInfo) {
    throw new Error('User not authenticated')
  }

  // Map scopes to roles for ProtocolContext
  // In trackframe, "roles" are actually scopes/permissions
  return {
    user: {
      id: userInfo.userId,
      roles: userInfo.scopes,
    },
  }
}
