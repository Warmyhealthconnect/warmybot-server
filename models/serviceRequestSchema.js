const mongoose = require("mongoose");

const serviceRequestSchema = new mongoose.Schema({
  phone: { type: String, required: true }, // WhatsApp number
  serviceType: {
    type: String,
    enum: ["CARE_DOCTOR", "CARE_NURSING", "CARE_PHYSIO"],
    required: true
  },


  // Common fields across services
  patientName: { type: String },
  patientAge: { type: Number },
  concern:{type: String},
  location: {
    latitude: { type: String },
    longitude: { type: String },
    address: { type: String },
    pincode: { type: String },
  },

  // CARE_HOME specific
  careService: { type: String }, // e.g., Nurse Visit, Elderly Care

  // LAB_TEST specific
  labTests: [{ type: String }],  // multiple tests
  slot: { type: String },        // time slot chosen
  prescription: { type: String }, // media ID for prescription

  // MED_DELIVERY specific
  medicineName: { type: String },
  riderAssigned: { type: String },

  // Status & tracking
  status: {
    type: String,
    enum: ["PENDING", "CONFIRMED", "CANCELLED"],
    default: "PENDING"
  },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("ServiceRequest", serviceRequestSchema);
