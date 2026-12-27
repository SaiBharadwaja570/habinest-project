// The browser may supply search preferences, but never trusted account context.
export function assistantRequest(body, profile, ownerListings = []) {
  const role = profile?.type === "owner" ? "owner" : profile ? "user" : "guest";
  return { ...body, role, owner_listings: role === "owner" ? ownerListings : [] };
}
