// A model containing the required schema for the user 

import mongoose, { Schema } from "mongoose";
import userDB from "../db/userDB.js";
import './listings.models.js';

const userSchema = new mongoose.Schema({
    firebaseUid: { type: String, unique: true, sparse: true },
    name: {
        type: String,
        required: true,
        unique: true
    },
    phone: {
        type: Number,
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        select: false,
        type: String,
        required: true,
        unique: true
    },
    type: {
        type: String,
        enum: ['user', 'admin', 'owner'],
        default: 'user',
        required: true
    },
    refreshToken: { type: [String], select: false },
    bookmarks: [{ 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Listings'
    }],
    myPg: [{ 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Listings' 
    }]
}, { 
    timestamps: true 
})


const db = await userDB();
const User = db.model('User', userSchema);

export default User;
