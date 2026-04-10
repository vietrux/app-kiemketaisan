import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

const endpoint = process.env.MINIO_ENDPOINT || "http://localhost:9000"
const publicEndpoint = process.env.MINIO_PUBLIC_ENDPOINT || endpoint
const region = process.env.MINIO_REGION || "us-east-1"
const accessKeyId = process.env.MINIO_ROOT_USER || "minioadmin"
const secretAccessKey = process.env.MINIO_ROOT_PASSWORD || "minioadmin123"
export const BUCKET = process.env.MINIO_BUCKET || "inventory-images"

// Server-side client (used for ops + presigning PUT for browser)
export const s3 = new S3Client({
  endpoint,
  region,
  credentials: { accessKeyId, secretAccessKey },
  forcePathStyle: true,
})

// Separate client whose endpoint matches what the browser can reach
// (for presigned PUT URLs returned to the client)
export const s3Public = new S3Client({
  endpoint: publicEndpoint,
  region,
  credentials: { accessKeyId, secretAccessKey },
  forcePathStyle: true,
})

export async function presignPut(key: string, contentType: string, expiresInSec = 600) {
  const cmd = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
  })
  return getSignedUrl(s3Public, cmd, { expiresIn: expiresInSec })
}

export async function getObjectStream(key: string) {
  const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: key })
  const res = await s3.send(cmd)
  return res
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
