import { randomUUID } from "node:crypto"
import { Readable } from "node:stream"
import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand,
  DeleteObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand,
  ListMultipartUploadsCommand, ListObjectsV2Command, PutObjectCommand, UploadPartCommand,
} from "@aws-sdk/client-s3"

type StoredObject = { bytes: Uint8Array; lastModified: Date }
type Multipart = { key: string; parts: Map<number, Uint8Array>; initiated: Date }

function objectKey(bucket: string | undefined, key: string | undefined): string {
  if (!bucket || !key) throw new Error("Expected fixture bucket and key")
  return `${bucket}/${key}`
}

function bytes(body: unknown): Uint8Array {
  if (!(body instanceof Uint8Array)) throw new Error("Expected fixture bytes")
  return body.slice()
}

function missing(): Error {
  return Object.assign(new Error("No such object"), { $metadata: { httpStatusCode: 404 } })
}

export class MemoryS3 {
  readonly objects = new Map<string, StoredObject>()
  readonly multiparts = new Map<string, Multipart>()
  readonly events: string[] = []
  failBatchDeletion = false
  failObjectDeletion = false
  failMultipartAbort = false

  async send(command: unknown): Promise<unknown> {
    if (command instanceof PutObjectCommand) {
      const key = objectKey(command.input.Bucket, command.input.Key)
      this.objects.set(key, { bytes: bytes(command.input.Body), lastModified: new Date() })
      return {}
    }
    if (command instanceof ListObjectsV2Command) {
      const prefix = `${command.input.Bucket}/${command.input.Prefix ?? ""}`
      return { Contents: [...this.objects].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({
        Key: key.slice(String(command.input.Bucket).length + 1), LastModified: value.lastModified,
      })) }
    }
    if (command instanceof DeleteObjectsCommand) {
      if (this.failBatchDeletion) {
        this.failBatchDeletion = false
        return { Errors: [{ Code: "InternalError", Key: command.input.Delete?.Objects?.[0]?.Key }] }
      }
      for (const object of command.input.Delete?.Objects ?? []) {
        const key = objectKey(command.input.Bucket, object.Key)
        this.events.push(`delete:${key}`)
        this.objects.delete(key)
      }
      return {}
    }
    if (command instanceof DeleteObjectCommand) {
      if (this.failObjectDeletion) { this.failObjectDeletion = false; throw new Error("Object deletion failed") }
      const key = objectKey(command.input.Bucket, command.input.Key)
      this.events.push(`delete:${key}`)
      this.objects.delete(key)
      return {}
    }
    if (command instanceof HeadObjectCommand || command instanceof GetObjectCommand) {
      const key = objectKey(command.input.Bucket, command.input.Key)
      const object = this.objects.get(key)
      if (!object) throw missing()
      return {
        ContentLength: object.bytes.byteLength,
        Body: Object.assign(Readable.from([object.bytes]), { transformToByteArray: async () => object.bytes.slice() }),
      }
    }
    if (command instanceof CreateMultipartUploadCommand) {
      const uploadId = randomUUID()
      this.multiparts.set(uploadId, { key: objectKey(command.input.Bucket, command.input.Key), parts: new Map(), initiated: new Date() })
      return { UploadId: uploadId }
    }
    if (command instanceof UploadPartCommand) {
      const upload = this.multiparts.get(command.input.UploadId ?? "")
      if (!upload) throw missing()
      upload.parts.set(command.input.PartNumber!, bytes(command.input.Body))
      return { ETag: `part-${command.input.PartNumber}` }
    }
    if (command instanceof CompleteMultipartUploadCommand) {
      const upload = this.multiparts.get(command.input.UploadId ?? "")
      if (!upload) throw missing()
      const parts = command.input.MultipartUpload?.Parts ?? []
      const body = Buffer.concat(parts.map((part) => Buffer.from(upload.parts.get(part.PartNumber!)!)))
      this.objects.set(upload.key, { bytes: new Uint8Array(body), lastModified: new Date() })
      this.multiparts.delete(command.input.UploadId!)
      return {}
    }
    if (command instanceof AbortMultipartUploadCommand) {
      if (this.failMultipartAbort) { this.failMultipartAbort = false; throw new Error("Multipart abort failed") }
      if (!this.multiparts.delete(command.input.UploadId ?? "")) throw missing()
      return {}
    }
    if (command instanceof ListMultipartUploadsCommand) {
      const prefix = `${command.input.Bucket}/${command.input.Prefix ?? ""}`
      return { Uploads: [...this.multiparts].filter(([, value]) => value.key.startsWith(prefix)).map(([id, value]) => ({
        UploadId: id, Key: value.key.slice(String(command.input.Bucket).length + 1), Initiated: value.initiated,
      })) }
    }
    throw new Error("Unexpected object store fixture command")
  }
}
