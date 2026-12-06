import { createReadStream } from 'node:fs';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { sourceObjectMetadata } from './storage-object-metadata.mjs';
import { sha256File, verifyRemoteManifestObjects } from './storage-transfer-runtime.mjs';

function isPreconditionFailure(error) {
  return error?.$metadata?.httpStatusCode === 412 || error?.name === 'PreconditionFailed'
    || error?.name === 'ConditionalRequestConflict';
}

export async function putStorageObjectIfAbsent(client, object, path) {
  const local = await sha256File(path);
  if (local.size !== object.sourceSize || local.sha256 !== object.sha256) throw new Error('Local object differs from its protected manifest');
  const metadata = sourceObjectMetadata(object);
  try {
    await client.send(new PutObjectCommand({
      Bucket: object.targetBucket,
      Key: object.targetPath,
      Body: createReadStream(path),
      ContentLength: local.size,
      ContentType: object.sourceContentType,
      Metadata: metadata,
      IfNoneMatch: '*',
    }));
  } catch (error) {
    if (!isPreconditionFailure(error)) throw error;
    try {
      await verifyRemoteManifestObjects(client, { objects: [object] });
    } catch {
      throw new Error('Existing private object differs; refusing to overwrite');
    }
    return;
  }
  await verifyRemoteManifestObjects(client, { objects: [object] });
}

// Supabase REST creates without replacing existing objects. Its documented S3
// PutObject compatibility does not guarantee an If-None-Match write.
export async function putSupabaseStorageObjectIfAbsent(client, ref, key, object, path, fetcher = fetch) {
  if (!/^[a-z]{20}$/.test(ref) || ref === 'jypshhgfuvwmtbbcxmhs') throw new Error('Unsafe Supabase upload target');
  if (!key?.startsWith('sb_secret_')) throw new Error('Target Supabase secret key is not configured');
  const local = await sha256File(path);
  if (local.size !== object.sourceSize || local.sha256 !== object.sha256) throw new Error('Local object differs from its protected manifest');
  const segments = [object.targetBucket, ...object.targetPath.split('/')];
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) throw new Error('Invalid target object path');
  const fullPath = segments.map(encodeURIComponent).join('/');
  const url = new URL(`/storage/v1/object/${fullPath}`, `https://${ref}.supabase.co`);
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      apikey: key,
      'x-upsert': 'false',
      'x-metadata': Buffer.from(JSON.stringify(sourceObjectMetadata(object))).toString('base64'),
      'content-type': object.sourceContentType,
      'content-length': String(local.size),
    },
    duplex: 'half',
    body: createReadStream(path),
    redirect: 'error',
  });
  if (!response.ok && response.status !== 409 && response.status !== 400) {
    throw new Error(`Supabase Storage create failed (HTTP ${response.status})`);
  }
  try {
    await verifyRemoteManifestObjects(client, { objects: [object] });
  } catch {
    throw new Error(response.ok ? 'Uploaded Supabase object failed byte/metadata verification' : 'Supabase create failed or the existing object differs; refusing to overwrite');
  }
}
