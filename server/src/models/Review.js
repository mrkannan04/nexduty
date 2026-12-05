import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      unique: true, // Only one review per job
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WorkerProfile",
      required: true,
      index: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    tags: [
      {
        type: String,
        enum: ["Punctual", "Professional", "Skilled", "Polite", "Hardworking", "Messy", "Late"],
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Calculate average rating after a review is saved
reviewSchema.statics.calcAverageRatings = async function (workerId) {
  const stats = await this.aggregate([
    {
      $match: { workerId },
    },
    {
      $group: {
        _id: "$workerId",
        nRating: { $sum: 1 },
        avgRating: { $avg: "$rating" },
      },
    },
  ]);

  if (stats.length > 0) {
    await mongoose.model("WorkerProfile").findByIdAndUpdate(workerId, {
      totalReviews: stats[0].nRating,
      avgRating: Math.round(stats[0].avgRating * 10) / 10,
    });
  } else {
    await mongoose.model("WorkerProfile").findByIdAndUpdate(workerId, {
      totalReviews: 0,
      avgRating: 0,
    });
  }
};

reviewSchema.post("save", function () {
  this.constructor.calcAverageRatings(this.workerId);
});

// For update/delete hooks (not heavily used yet but good practice)
reviewSchema.pre(/^findOneAnd/, async function (next) {
  this.r = await this.clone().findOne();
  next();
});
reviewSchema.post(/^findOneAnd/, async function () {
  if (this.r) {
    await this.r.constructor.calcAverageRatings(this.r.workerId);
  }
});

export const Review = mongoose.model("Review", reviewSchema);
