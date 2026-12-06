import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";

const errorHandler = (err, req, res, next) => {
  let error = err;

  // Auto-correct AppError instances where arguments were passed as (message, statusCode)
  // instead of (statusCode, message)
  if (
    error &&
    typeof error.statusCode === "string" &&
    error.message &&
    !isNaN(Number(error.message))
  ) {
    const originalMessage = error.statusCode;
    error.statusCode = Number(error.message);
    error.message = originalMessage;
  }

  // Check if error is not an instance of our ApiError class
  if (!(error instanceof ApiError)) {
    // NOTE: parentheses are required here — without them, `||` binds looser
    // than the ternary in an unexpected way and ANY error that already has a
    // truthy statusCode gets silently overwritten to 400. This was a real bug.
    const statusCode =
      error.statusCode || (error instanceof mongoose.Error ? 400 : 500);
    const message = error.message || "Something went wrong";
    error = new ApiError(statusCode, message, error?.errors || [], err.stack);
  }

  // Define safe response payload (never leak stack traces in production)
  const response = {
    statusCode: error.statusCode,
    success: false,
    message: error.message,
    ...(Array.isArray(error.errors) && error.errors.length > 0 ? { errors: error.errors } : {}),
    ...(process.env.NODE_ENV === "development" ? { stack: error.stack } : {}),
  };

  // Send response
  return res.status(error.statusCode).json(response);
};

export { errorHandler };