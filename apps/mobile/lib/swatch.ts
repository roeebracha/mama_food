const swatches = ["#C4654A", "#8A9A5B", "#C4A574", "#6E4B3A", "#D08C60", "#A34B4B"];

export function swatchFor(id: string): string {
  const total = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return swatches[total % swatches.length] ?? "#C4654A";
}
