import { apiJson } from "../api/library";

export const IMAGE_MAX_WIDTH = 1600;
export const IMAGE_JPEG_QUALITY = 0.7;

type UploadTicket = { path: string; signedUrl: string; token: string };

export async function compressForUpload(
  uri: string,
  manipulate: (
    uri: string,
    actions: { resize: { width: number } }[],
    options: { compress: number; format: "jpeg" },
  ) => Promise<{ uri: string }> = defaultManipulate,
): Promise<string> {
  const result = await manipulate(
    uri,
    [{ resize: { width: IMAGE_MAX_WIDTH } }],
    { compress: IMAGE_JPEG_QUALITY, format: "jpeg" },
  );
  return result.uri;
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
