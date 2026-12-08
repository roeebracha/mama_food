import { describe, expect, it, vi } from "vitest";

import {
  compressForUpload,
  IMAGE_JPEG_QUALITY,
  IMAGE_MAX_WIDTH,
  nextQuarterTurn,
  uploadJpeg,
} from "./upload";

describe("image upload", () => {
  it("asks the manipulator to shrink the photo to a jpeg", async () => {
    const manipulate = vi.fn(async (uri: string) => ({ uri: `${uri}-small` }));
    const uri = await compressForUpload("file://note.jpg", { manipulate });
    expect(uri).toBe("file://note.jpg-small");
    expect(manipulate).toHaveBeenCalledWith(
      "file://note.jpg",
      [{ resize: { width: IMAGE_MAX_WIDTH } }],
      { compress: IMAGE_JPEG_QUALITY, format: "jpeg" },
    );
  });

  it("rotates clockwise before it shrinks when the cook turned the photo", async () => {
    const manipulate = vi.fn(async (uri: string) => ({ uri: `${uri}-turned` }));
    await compressForUpload("file://note.jpg", { quarterTurns: 3, manipulate });
    expect(manipulate).toHaveBeenCalledWith(
      "file://note.jpg",
      [{ rotate: 270 }, { resize: { width: IMAGE_MAX_WIDTH } }],
      { compress: IMAGE_JPEG_QUALITY, format: "jpeg" },
    );
  });

  it("cycles through four quarter turns and back to upright", () => {
    expect(nextQuarterTurn(0)).toBe(1);
    expect(nextQuarterTurn(1)).toBe(2);
    expect(nextQuarterTurn(2)).toBe(3);
    expect(nextQuarterTurn(3)).toBe(0);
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
