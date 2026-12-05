import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      unique: true,
    },
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmployerProfile",
      required: true,
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkerProfile",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: String,
    requiredSkills: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Skill",
      },
    ],
    workType: String,
    numberOfWorkers: {
      type: Number,
      default: 1,
    },
    workDate: Date,
    startTime: String,
    duration: String,
    budget: Number,
    negotiatedPrice: Number,
    specialInstructions: String,
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0],
      },
      address: String,
    },
    status: {
      type: String,
      enum: [
        "pending",
        "negotiating",
        "accepted",
        "rejected",
        "started",
        "completed",
        "cancelled",
      ],
      default: "pending",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "refunded"],
      default: "pending",
    },
    checkInTime: Date,
    checkOutTime: Date,
    checkInPhoto: String,
    checkOutPhoto: String,
    beforePhoto: String,
    afterPhoto: String,
    digitalAgreementUrl: String,
    workTicketPdf: String,
    invoiceUrl: String,
    isEmergency: {
      type: Boolean,
      default: false,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    cancellationReason: String,
    // Negotiation fields
    negotiationNote: String,
    lastNegotiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
  }
);

jobSchema.index({ location: "2dsphere" });
jobSchema.index({ employerId: 1, status: 1 });
jobSchema.index({ workerId: 1, status: 1 });

export const Job = mongoose.model("Job", jobSchema);
