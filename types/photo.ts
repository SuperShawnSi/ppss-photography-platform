export interface PhotoUploadInput {
  title: string;
  categoryId: string;
  location?: string;
  description?: string;
  isPublished: boolean;
  width: number;
  height: number;
  aspectRatio: number;
  blurDataURL: string;
  make?: string;
  model?: string;
  lens?: string;
  focalLength?: string;
  aperture?: string;
  shutterSpeed?: string;
  iso?: number;
  takenAt?: string;
}

export interface ExtractedExif {
  make?: string;
  model?: string;
  lens?: string;
  focalLength?: string;
  aperture?: string;
  shutterSpeed?: string;
  iso?: number;
  takenAt?: string;
}

export interface ProcessedImageResult {
  displayImage: Blob;
  thumbnailImage: Blob;
  blurDataURL: string;
  exif: ExtractedExif;
  width: number;
  height: number;
  aspectRatio: number;
}
