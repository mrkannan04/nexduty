import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import crypto from "crypto";
import { uploadToCloudinary } from "./cloudinary.js";

const hasAwsConfig = Boolean(
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY &&
  process.env.AWS_REGION &&
  process.env.AWS_BUCKET_NAME
);

let s3Client = null;

if (hasAwsConfig) {
  s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });
}

/**
 * Uploads a file buffer to AWS S3
 * @param {Buffer} fileBuffer - The file buffer to upload
 * @param {String} folder - Folder name in S3 bucket
 * @param {String} mimetype - File mime type
 * @returns {Promise<Object>} Object containing secure_url and public_id
 */
export const uploadToS3 = async (fileBuffer, folder = "general", mimetype = "image/jpeg") => {
  try {
    if (!s3Client) {
      console.warn("AWS S3 not configured; falling back to Cloudinary for upload.");
      const result = await uploadToCloudinary(fileBuffer, folder);
      return {
        secure_url: result.secure_url,
        public_id: result.public_id,
      };
    }

    const randomName = crypto.randomBytes(16).toString("hex");
    const key = `${folder}/${Date.now()}-${randomName}`;

    const command = new PutObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: key,
      Body: fileBuffer,
      ContentType: mimetype,
    });

    await s3Client.send(command);

    const secure_url = `https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;

    return {
      secure_url,
      public_id: key,
    };
  } catch (error) {
    const isCredentialIssue =
      error?.name === "CredentialsProviderError" ||
      error?.name === "InvalidAccessKeyId" ||
      error?.message?.toLowerCase().includes("credential") ||
      error?.message?.toLowerCase().includes("access key");

    if (isCredentialIssue) {
      console.warn("AWS S3 credentials invalid; falling back to Cloudinary.");
      const result = await uploadToCloudinary(fileBuffer, folder);
      return {
        secure_url: result.secure_url,
        public_id: result.public_id,
      };
    }

    console.error("S3 Upload Error:", error);
    throw new Error("Failed to upload image to AWS S3");
  }
};

/**
 * Deletes a file from AWS S3
 * @param {String} publicId - The key/publicId of the file to delete
 */
export const deleteFromS3 = async (publicId) => {
  try {
    if (!publicId) return;

    const command = new DeleteObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: publicId,
    });

    await s3Client.send(command);
  } catch (error) {
    console.error("S3 Delete Error:", error);
    throw new Error("Failed to delete image from AWS S3");
  }
};
