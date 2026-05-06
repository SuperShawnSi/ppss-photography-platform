export const ImageProcessingErrors = {
  BROWSER_NOT_SUPPORTED: "浏览器不支持所需功能",
  FILE_TOO_LARGE: "文件大小超过限制",
  INVALID_FILE_TYPE: "不支持的文件类型",
  EXIF_EXTRACTION_FAILED: "EXIF 信息提取失败",
  COMPRESSION_FAILED: "图片压缩失败",
  WATERMARK_FAILED: "水印添加失败",
  UPLOAD_FAILED: "上传失败",
} as const;

export type ImageProcessingError = (typeof ImageProcessingErrors)[keyof typeof ImageProcessingErrors];
