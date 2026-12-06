import { apiJson } from "../api/library";

export const IMAGE_MAX_WIDTH = 1600;
export const IMAGE_JPEG_QUALITY = 0.7;
/** Matches the recipe-images bucket cap in ADR-019. */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const COMPRESS_PASSES: { width: number; quality: number }[] = [
  { width: IMAGE_MAX_WIDTH, quality: IMAGE_JPEG_QUALITY },
  { width: 1280, quality: 0.6 },
  { width: 1024, quality: 0.5 },
  { width: 800, quality: 0.4 },
];

type UploadTicket = { path: string; signedUrl: string; token: string };

async function defaultReadBytes(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error("image-unreadable");
  }
  return response.arrayBuffer();
}

export async function compressForUpload(
  uri: string,
  manipulate: (
    uri: string,
    actions: { resize: { width: number } }[],
    options: { compress: number; format: "jpeg" },
  ) => Promise<{ uri: string }> = defaultManipulate,
  readBytes: (uri: string) => Promise<ArrayBuffer> = defaultReadBytes,
): Promise<string> {
  for (const pass of COMPRESS_PASSES) {
    const result = await manipulate(
      uri,
      [{ resize: { width: pass.width } }],
      { compress: pass.quality, format: "jpeg" },
    );
    const bytes = await readBytes(result.uri);
    if (bytes.byteLength > 0 && bytes.byteLength <= IMAGE_MAX_BYTES) {
      return result.uri;
    }
  }
  throw new Error("image-too-large");
}

async function defaultManipulate(
  uri: string,
  actions: { resize: { width: number } }[],
  options: { compress: number; format: "jpeg" },
): Promise<{ uri: string }> {
  const { manipulateAsync, SaveFormat } = await import("expo-image-manipulator");
  return manipulateAsync(uri, actions, { compress: options.compress, format: SaveFormat.JPEG });
}

export async function requestUpload(token: string): Promise<UploadTicket> {
  return apiJson<UploadTicket>("/v1/uploads", token, { method: "POST" });
}

export async function putJpeg(
  signedUrl: string,
  bytes: ArrayBuffer,
  put: typeof fetch = fetch,
): Promise<void> {
  const response = await put(signedUrl, {
    method: "PUT",
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "max-age=3600",
    },
    body: bytes,
  });
  if (!response.ok) {
    throw new Error("upload-failed");
  }
}

export async function uploadJpeg(options: {
  token: string;
  bytes: ArrayBuffer;
  request?: (token: string) => Promise<UploadTicket>;
  put?: typeof fetch;
}): Promise<string> {
  const ticket = await (options.request ?? requestUpload)(options.token);
  await putJpeg(ticket.signedUrl, options.bytes, options.put);
  return ticket.path;
}
