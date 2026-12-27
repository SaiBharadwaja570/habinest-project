import assert from "node:assert/strict";
import { assistantRequest } from "./src/utils/assistantRequest.js";

const forged = { question: "Show my PGs", role: "owner", owner_listings: [{ name: "Other PG" }] };
assert.deepEqual(assistantRequest(forged, null).owner_listings, []);
assert.equal(assistantRequest(forged, null).role, "guest");
assert.deepEqual(assistantRequest(forged, { type: "user" }).owner_listings, []);
assert.equal(assistantRequest(forged, { type: "user" }).role, "user");
const own = [{ name: "My PG" }];
assert.deepEqual(assistantRequest(forged, { type: "owner" }, own).owner_listings, own);
assert.equal(assistantRequest(forged, { type: "owner" }, own).role, "owner");
