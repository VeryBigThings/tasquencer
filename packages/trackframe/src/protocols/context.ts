/**
 * Protocol Context
 *
 * Shared context type used across all protocols for authorization.
 */

/**
 * Protocol context for authorization
 */
export interface ProtocolContext {
  user: {
    /** User ID */
    id: string;

    /** User roles for authorization */
    roles: string[];

    // Can extend with: permissions, groups, scopes, etc.
  };
}
