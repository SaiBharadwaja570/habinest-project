import User from "../models/user.models.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";

// Get Current User
const getCurrentUser = asyncHandler(async (req, res) => {

    return res
        .status(200)
        .json(new ApiResponse(200, req.user, "User profile fetched"));
});

// Update Account Info
const updateAccountName = asyncHandler(async (req, res) => {
    const { name } = req.body;

    if (!name) {
        throw new ApiError(400, "Please enter a name");
    }

    const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { name },
        { new: true }
    ).select("-password");

    return res
        .status(200)
        .json(new ApiResponse(200, updatedUser, "User name updated"));
});


const updateAccountPhone = asyncHandler(async (req, res) => {
    const {phone} = req.body;

    if (!phone) {
        throw new ApiError(400, "All fields are required");
    }

    const updatedUser = await User.findByIdAndUpdate(
        req.user._id,
        { phone },
        { new: true }
    ).select("-password");

    return res
        .status(200)
        .json(new ApiResponse(200, updatedUser, "User info updated"));
});

export { getCurrentUser, updateAccountPhone, updateAccountName };
