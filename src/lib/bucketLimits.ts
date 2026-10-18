/**
 * The storage buckets' hard ceilings, verified against prod (file_size_limit).
 *
 * Storage rejects anything above them, so every path that writes to a bucket
 * checks here BEFORE it reads, classifies or pays for a model call: a file that
 * cannot be saved should cost nothing and be said out loud with the limit.
 */
const MB = 1024 * 1024;

export const BUCKET_MAX_BYTES = {
  'project-files': 10 * MB,
  'property-documents': 25 * MB,
} as const;

export type LimitedBucket = keyof typeof BUCKET_MAX_BYTES;

export function fitsBucket(bucket: LimitedBucket, bytes: number): boolean {
  return bytes <= BUCKET_MAX_BYTES[bucket];
}

/** The ceiling in whole megabytes, for the message that names it. */
export function bucketLimitMb(bucket: LimitedBucket): number {
  return Math.round(BUCKET_MAX_BYTES[bucket] / MB);
}
