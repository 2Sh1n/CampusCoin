import mongoose from "mongoose";

const speakerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, required: true }
});

const eventSchema = new mongoose.Schema({
  title: { type: String, required: true },
  date: { type: Date, required: true },
  time: {
    start: { type: String, required: true }, // "10:00 AM"
    end: { type: String, required: true }    // "11:59 AM"
  },
  location: { type: String, required: true },
  category: { type: String, required: true },
  description: { type: String },
  // Reward amount in CampusCoin for attending this event
  reward: { type: Number, default: 0 },

  speakers: [speakerSchema], // multiple speakers
  // Organizer's display name (used in notifications)
  organizedBy: { type: String },
  
  status: { 
    type: String, 
    enum: ["upcoming", "completed", "cancelled"], 
    default: "upcoming" 
  },

createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

registeredStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
claimedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
attendedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
absentStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
qrScannedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
qrIssuedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],

  maxStudents: { type: Number, default: null }, // ...etc // null = unlimited
  minStudents: { type: Number, default: 0 },
  finalized: { type: Boolean, default: false }, // true if rewards have been given/finalized
  finalizedBy: { type: String, default: null }, // admin name who finalized
  rewardedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }] // students who received reward
}, { timestamps: true });

export default mongoose.model("Event", eventSchema);