import { v2 as cloudinary } from "cloudinary";
import { ApiError } from "@/lib/api-response";

const DEFAULT_REPORTS_FOLDER = "shuvoclinic/reports";

function getCloudinaryCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError(
      "INTERNAL_SERVER_ERROR",
      "Cloudinary environment variables are not configured.",
      500,
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return { cloudName, apiKey, apiSecret };
}

// Eagerly configure when env vars are present; lazy validation runs inside helpers.
if (
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface GenerateUploadSignatureOptions {
  folder?: string;
  patientId?: string;
  publicId?: string;
  tags?: string[];
  resourceType?: "auto" | "image" | "raw";
}

export interface SignedCloudinaryUpload {
  signature: string;
  timestamp: number;
  cloudName: string;
  apiKey: string;
  folder: string;
  uploadUrl: string;
  publicId?: string;
  tags?: string;
}

/**
 * Generates short-lived signed upload parameters for direct browser uploads
 * to Cloudinary (PDFs and diagnostic report images).
 */
export function generateUploadSignature(
  options: GenerateUploadSignatureOptions = {},
): SignedCloudinaryUpload {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();

  const timestamp = Math.round(Date.now() / 1000);
  const folder =
    options.folder ??
    (options.patientId
      ? `${DEFAULT_REPORTS_FOLDER}/${options.patientId}`
      : DEFAULT_REPORTS_FOLDER);
  const resourceType = options.resourceType ?? "auto";

  const paramsToSign: Record<string, string | number> = {
    folder,
    timestamp,
  };

  if (options.publicId) {
    paramsToSign.public_id = options.publicId;
  }

  const tagsValue =
    options.tags && options.tags.length > 0 ? options.tags.join(",") : undefined;
  if (tagsValue) {
    paramsToSign.tags = tagsValue;
  }

  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    signature,
    timestamp,
    cloudName,
    apiKey,
    folder,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    ...(options.publicId ? { publicId: options.publicId } : {}),
    ...(tagsValue ? { tags: tagsValue } : {}),
  };
}

export async function deleteCloudinaryAsset(
  publicId: string,
  resourceType: "image" | "raw" | "video" = "image",
): Promise<void> {
  getCloudinaryCredentials();
  await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
}

export { cloudinary };
