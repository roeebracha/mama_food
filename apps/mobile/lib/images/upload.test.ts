import { describe, expect, it, vi } from "vitest";

import { compressForUpload, IMAGE_JPEG_QUALITY, IMAGE_MAX_WIDTH, uploadJpeg } from "./upload";

describe("image upload", () => {
  it("asks the manipulator to shrink the photo to a jpeg", async () => {
    const manipulate = vi.fn(async (uri: string) => ({ uri: `${uri}-small` }));
    const readBytes = vi.fn(async () => new Uint8Array([1, 2, 3]).buffer);
    const uri = await compressForUpload("file://note.jpg", manipulate, readBytes);
    expect(uri).toBe("file://note.jpg-small");
    expect(manipulate).toHaveBeenCalledTimes(1);
    expect(manipulate).toHaveBeenCalledWith(
      "file://note.jpg",
      [{ resize: { width: IMAGE_MAX_WIDTH } }],
      { compress: IMAGE_JPEG_QUALITY, format: "jpeg" },
    );
  });

  it("retries a smaller jpeg when the first file is over 5 MiB", async () => {
    let n = 0;
    const manipulate = vi.fn(async () => ({ uri: `file://pass-${n++}.jpg` }));
    const readBytes = vi.fn(async (uri: string) =>
      uri.endsWith("pass-0.jpg") ? new ArrayBuffer(5 * 1024 * 1024 + 1) : new ArrayBuffer(100),
    );
    const uri = await compressForUpload("file://note.jpg", manipulate, readBytes);
    expect(uri).toBe("file://pass-1.jpg");
    expect(manipulate).toHaveBeenLastCalledWith(
      "file://note.jpg",
      [{ resize: { width: 1280 } }],
      { compress: 0.6, format: "jpeg" },
    );
  });

  it("refuses a photo that stays over 5 MiB", async () => {
    const manipulate = vi.fn(async (uri: string) => ({ uri }));
    const readBytes = async () => new ArrayBuffer(5 * 1024 * 1024 + 1);
    await expect(compressForUpload("file://big.jpg", manipulate, readBytes)).rejects.toThrow(
      "image-too-large",
    );
    expect(manipulate).toHaveBeenCalledTimes(4);
  });

  it("puts the compressed bytes on the signed url and keeps the storage path", async () => {
    const put = vi.fn(async () => new Response(null, { status: 200 }));
    const request = vi.fn(async () => ({
      path: "users/user-a/note.jpg",
      signedUrl: "https://upload.example.test/note",
      token: "t",
    }));
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const path = await uploadJpeg({ token: "token-a", bytes, request, put: put as typeof fetch });
    expect(path).toBe("users/user-a/note.jpg");
    expect(put).toHaveBeenCalledWith(
      "https://upload.example.test/note",
      expect.objectContaining({ method: "PUT" }),
    );
  });
});
