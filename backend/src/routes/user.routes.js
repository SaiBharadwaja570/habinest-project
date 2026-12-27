import { Router } from "express";
import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import User from "../models/user.models.js";
import { verifyIdentity, verifyJWT } from "../middlewares/auth.middleware.js";
import { getCurrentUser, updateAccountName, updateAccountPhone } from "../controllers/user.controller.js";

const router = Router();
router.get("/", verifyJWT, getCurrentUser);
router.patch("/updateAccountName", verifyJWT, updateAccountName);
router.patch("/updateAccountPhone", verifyJWT, updateAccountPhone);

router.post("/profile", verifyIdentity, async (req, res) => {
    const { uid, email } = req.identity;
    const { name, phone, type, previousPassword } = req.body;
    // The connected launcher disables Mongoose autoIndex. Enforce one profile per UID.
    await User.collection.createIndex({ firebaseUid: 1 }, { unique: true, sparse: true });
    try {
        let profile = await User.findOne({ firebaseUid: uid });
        if (!profile) {
            const existing = await User.findOne({ email }).select("+password");
            if (existing) {
                if (existing.firebaseUid || typeof previousPassword !== "string" ||
                    !await bcrypt.compare(previousPassword, existing.password))
                    return res.status(409).json({ code: "link", message: "Enter your previous Habinest password to link your existing profile." });
                profile = await User.findOneAndUpdate(
                    { _id: existing._id, firebaseUid: { $exists: false } },
                    { $set: { firebaseUid: uid }, $unset: { refreshToken: 1 } }, { new: true });
                if (!profile) return res.status(409).json({ message: "Account already linked. Sign in again." });
            } else {
                if (typeof name !== "string" || !name.trim() || !/^\d{10,15}$/.test(phone) || !["owner","user"].includes(type))
                    return res.status(400).json({ message: "Enter a name, a valid phone number, and a profile type." });
                // Existing clusters have a unique password index. Reserve an unusable unique value.
                profile = await User.create({ firebaseUid: uid, email, name: name.trim(), phone, type, password: randomUUID() });
            }
        }
        return res.json({ data: { _id: profile._id, type: profile.type } });
    } catch (err) {
        if (err.code === 11000) return res.status(409).json({ message: "Profile details already in use. Check your name and phone." });
        throw err;
    }
});
export default router;
