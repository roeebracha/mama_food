const CHUNK = 1800;

export function splitSecureValue(value: string, size = CHUNK): string[] {
  if (value.length === 0) {
    return [""];
  }
  const parts: string[] = [];
  for (let index = 0; index < value.length; index += size) {
    parts.push(value.slice(index, index + size));
  }
  return parts;
}

export function joinSecureValue(parts: readonly string[]): string {
  return parts.join("");
}
