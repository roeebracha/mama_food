import path from "node:path";

export function mediaTypeForPhoto(filePath: string): "image/jpeg" | "image/png" | "image/webp" {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") {
    return "image/png";
  }
  if (ext === ".webp") {
    return "image/webp";
  }
  return "image/jpeg";
}

export function photoPathFromArgv(argv: readonly string[]): string | null {
  const args = argv.slice(2).filter((arg) => arg !== "--");
  return args.find((arg) => !arg.startsWith("-")) ?? null;
}

export function redactSecrets(message: string, secret: string | undefined): string {
  const key = secret?.trim() ?? "";
  if (!key) {
    return message;
  }
  return message.replaceAll(key, "[redacted]");
}
