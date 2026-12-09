// Team roles, without server imports so the dashboard pages use the same rules as the API.

/** 'owner' and the original 'admin' role both mean the business's owner */
export function isOwnerRole(role: unknown): boolean {
  return role === "owner" || role === "admin" || role === null || role === undefined;
}
