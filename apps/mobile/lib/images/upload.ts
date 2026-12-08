import { apiJson } from "../api/library";

export const IMAGE_MAX_WIDTH = 1600;
export const IMAGE_JPEG_QUALITY = 0.7;

type UploadTicket = { path: string; signedUrl: string; token: string };

// Quarter turns clockwise, chosen on the preview screen. A photo that reaches
// the model sideways or upside down comes back as an invented recipe.
export type QuarterTurns = 0 | 1 | 2 | 3;

export function nextQuarterTurn(turns: QuarterTurns): QuarterTurns {
  return ((turns + 1) % 4) as QuarterTurns;
}

type ManipulateAction = { rotate: number } | { resize: { width: number } };

type Manipulate = (
  uri: string,
  actions: ManipulateAction[],
  options: { compress: number; format: "jpeg" },
) => Promise<{ uri: string }>;

export async function compressForUpload(
  uri: string,
  options: { quarterTurns?: QuarterTurns; manipulate?: Manipulate } = {},
): Promise<string> {
  const quarterTurns = options.quarterTurns ?? 0;
  const actions: ManipulateAction[] = [
    ...(quarterTurns === 0 ? [] : [{ rotate: quarterTurns * 90 }]),
    { resize: { width: IMAGE_MAX_WIDTH } },
  ];
  const result = await (options.manipulate ?? defaultManipulate)(uri, actions, {
    compress: IMAGE_JPEG_QUALITY,
    format: "jpeg",
  });
  return result.uri;
}

const defaultManipulate: Manipulate = async (uri, actions, options) => {
  const { manipulateAsync, SaveFormat } = await import("expo-image-manipulator");
  return manipulateAsync(uri, actions, { compress: options.compress, format: SaveFormat.JPEG });
};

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
