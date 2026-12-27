import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import User from "../models/user.models.js";

const projectId = process.env.FIREBASE_PROJECT_ID || "habinest-firebase";
const firebase = getApps()[0] || initializeApp({ projectId });

export async function verifyIdentity(req, res, next) {
    const token = req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return res.status(401).json({ message: "Please sign in." });
    try {
        req.identity = await getAuth(firebase).verifyIdToken(token);
    } catch (err) {
        if (["app/network-error", "auth/internal-error"].includes(err.code))
            return res.status(503).json({ message: "Authentication service unavailable." });
        return res.status(401).json({ message: "Please sign in again." });
    }
    if (!req.identity.email)
        return res.status(403).json({ message: "Email is required to continue." });
    next();
}

async function loadProfile(req, res, next) {
    req.user = await User.findOne({ firebaseUid: req.identity.uid }).select("-password -refreshToken");
    if (!req.user) return res.status(409).json({ code: "onboarding", message: "Complete your profile." });
    if (req.user.email !== req.identity.email) {
        try {
            req.user.email = req.identity.email;
            await req.user.save({ validateModifiedOnly: true });
        } catch (err) {
            if (err.code === 11000) return res.status(409).json({ message: "This email belongs to another profile." });
            throw err;
        }
    }
    next();
}

export const verifyJWT = [verifyIdentity, loadProfile];

// Public AI search remains available to guests. A supplied token must be valid.
export function optionalProfile(req, res, next) {
    if (!req.get("Authorization")) return next();
    Promise.resolve(verifyIdentity(req, res, () => {
        Promise.resolve(loadProfile(req, res, next)).catch(next);
    })).catch(next);
}
