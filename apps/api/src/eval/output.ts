import path from "node:path";

// One file per photo and model, e.g. IMG_5707.openai-gpt-4.1.json.
// Model ids contain "/", which is not allowed in a file name.
export function draftFileName(photo: string, modelId: string): string {
  const model = modelId.replace(/[^A-Za-z0-9.-]+/g, "-");
  return `${path.parse(photo).name}.${model}.json`;
}
