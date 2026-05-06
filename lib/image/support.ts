export type SupportCheck = {
  supported: boolean;
  reason?: string;
};

export function checkImageProcessingSupport(): SupportCheck {
  if (typeof Worker === "undefined") {
    return {
      supported: false,
      reason: "您的浏览器不支持 Web Worker，请使用现代浏览器（Chrome 69+, Firefox 105+, Safari 16.4+）",
    };
  }

  if (typeof OffscreenCanvas === "undefined") {
    return {
      supported: false,
      reason: "您的浏览器不支持 OffscreenCanvas，请使用现代浏览器（Chrome 69+, Firefox 105+, Safari 16.4+）",
    };
  }

  if (typeof createImageBitmap === "undefined") {
    return {
      supported: false,
      reason: "您的浏览器不支持 createImageBitmap，请使用现代浏览器（Chrome 69+, Firefox 105+, Safari 16.4+）",
    };
  }

  return { supported: true };
}
