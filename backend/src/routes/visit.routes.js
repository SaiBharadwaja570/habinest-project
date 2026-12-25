import { asyncHandler } from "../utils/asyncHandler.js";
import { isOwner } from "../middlewares/owner.middleware.js";
import express from 'express'
import { createVisit, showVisit } from '../controllers/visit.controller.js';
import { verifyJWT } from '../middlewares/auth.middleware.js';
const router = express.Router();

router.post("/book/:id", verifyJWT, asyncHandler(createVisit));

router.get("/show", verifyJWT, isOwner, asyncHandler(showVisit))

export default router

