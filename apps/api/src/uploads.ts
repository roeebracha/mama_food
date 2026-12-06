export function ownedUploadPath(userId: string): string {
  return `users/${userId}/${crypto.randomUUID()}.jpg`;
}

export function pathBelongsToUser(userId: string, path: string): boolean {
  if (path.includes("..") || path.includes("\\") || path.startsWith("/")) {
    return false;
  }
  const parts = path.split("/");
  if (parts.length < 3 || parts[0] !== "users" || parts[1] !== userId) {
    return false;
  }
  return parts.slice(2).every((part) => part.length > 0);
}
