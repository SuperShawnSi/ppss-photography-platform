import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export type R2StorageConfig = {
  bucket: string;
  publicDomain: string;
};

export function buildPhotoObjectKey(id: string) {
  return `photos/${id}.webp`;
}

export function buildThumbnailObjectKey(id: string) {
  return `thumbnails/${id}_thumb.webp`;
}

export function createR2Storage(client: Pick<S3Client, "send">, config: R2StorageConfig) {
  return {
    async uploadBuffer(input: { key: string; body: Buffer; contentType: string }) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: input.key,
          Body: input.body,
          ContentType: input.contentType,
        }),
      );

      return {
        key: input.key,
        url: `https://${config.publicDomain}/${input.key}`,
      };
    },

    async deleteObject(key: string) {
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: key,
        }),
      );
    },
  };
}
