import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Uploads for Resources > Production live in a private S3 bucket. Nothing in
// it is public: the site hands out links that expire.
export function s3Configured() {
  return Boolean(
    process.env.S3_BUCKET && process.env.S3_REGION && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY,
  );
}

let client: S3Client | null = null;
function s3() {
  client ??= new S3Client({
    region: process.env.S3_REGION,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    },
  });
  return client;
}
const bucket = () => process.env.S3_BUCKET ?? "";

// "videos/<uuid>/<name>" or "documents/<uuid>/<name>": the shape of every key
// the site makes, so anything else is refused.
export const isS3Key = (key: string) => /^(videos|documents)\/[0-9a-f-]{36}\/[^/]+$/i.test(key);

// A link the browser can PUT the file to, good for 15 minutes.
export function uploadUrl(key: string, contentType: string) {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }), {
    expiresIn: 15 * 60,
  });
}

// A link to watch or open a file, good for an hour (by default).
export function viewUrl(key: string, seconds = 60 * 60) {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: "inline" }),
    { expiresIn: seconds },
  );
}

export async function deleteFile(key: string) {
  if (!isS3Key(key)) return;
  try {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
  } catch (err) {
    console.error(`Couldn't delete ${key} from S3:`, err);
  }
}

// A link that saves the file (for the post kit) instead of playing it.
export function downloadUrl(key: string, fileName: string, seconds = 60 * 60) {
  const safe = fileName.replace(/["\\\r\n]/g, "");
  return getSignedUrl(
    s3(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: `attachment; filename="${safe}"`,
    }),
    { expiresIn: seconds },
  );
}
