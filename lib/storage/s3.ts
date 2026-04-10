import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3"

const endpoint = process.env.MINIO_ENDPOINT || "http://localhost:9000"
const region = process.env.MINIO_REGION || "us-east-1"
const accessKeyId = process.env.MINIO_ROOT_USER || "minioadmin"
const secretAccessKey = process.env.MINIO_ROOT_PASSWORD || "minioadmin123"
export const BUCKET = process.env.MINIO_BUCKET || "inventory-images"

// Single server-side S3 client. MinIO is NEVER exposed to the browser:
// uploads are proxied through /api/upload/* and downloads through /api/img/*.
export const s3 = new S3Client({
  endpoint,
  region,
  credentials: { accessKeyId, secretAccessKey },
  forcePathStyle: true,
})

export async function getObjectStream(key: string) {
  const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: key })
  return s3.send(cmd)
}

export async function putBuffer(key: string, body: Buffer, contentType: string) {
  const cmd = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: contentType,
  })
  return s3.send(cmd)
}

export async function deleteObject(key: string) {
  const cmd = new DeleteObjectCommand({ Bucket: BUCKET, Key: key })
  return s3.send(cmd)
}

export async function objectExists(key: string) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }))
    return true
  } catch {
    return false
  }
}
