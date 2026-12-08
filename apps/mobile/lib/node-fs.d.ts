// Only the token test reads a file (global.css). The app never imports node:fs.
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
}
