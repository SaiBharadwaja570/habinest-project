import { Router } from "express";
import { optionalProfile } from "../middlewares/auth.middleware.js";
import { Listings } from "../models/listings.models.js";
import { assistantRequest } from "../utils/assistantRequest.js";

const router = Router();
let requests = 0;
setInterval(() => { requests = 0; }, 60_000).unref();

router.post(["/ask", "/search"], optionalProfile, async (req, res) => {
  if (++requests > 30) return res.status(429).json({ detail: "Please retry in a minute." });

  try {
    const ownerListings = req.user?.type === "owner"
      ? await Listings.find({ _id: { $in: req.user.myPg } })
          .select("_id name address priceRange sharingType gender").lean()
      : [];
    // Overwrite client-supplied role and records with verified server data.
    const body = assistantRequest(req.body, req.user, ownerListings);
    const aiUrl = process.env.AI_BACKEND_URL || "http://127.0.0.1:8132";
    const response = await fetch(aiUrl + "/v1" + req.path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(45_000),
    });
    res.status(response.status).json(await response.json());
  } catch {
    res.status(503).json({ detail: "Assistant unavailable." });
  }
});

export default router;
