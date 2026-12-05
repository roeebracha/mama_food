import type { Category, Ingredient, Recipe, SourceType } from "@mama/shared";

const sourceLabels: Record<SourceType, string> = {
  handwritten: "כתב יד",
  screenshot: "צילום מסך",
  photo: "צילום",
  manual: "הקלדה",
  link: "קישור",
};

export function sourceLabel(sourceType: SourceType): string {
  return sourceLabels[sourceType];
}

export function categoryNames(recipe: Recipe, categories: readonly Category[]): string[] {
  const byId = new Map(categories.map((category) => [category.id, category.name]));
  return recipe.categoryIds.flatMap((id) => {
    const name = byId.get(id);
    return name ? [name] : [];
  });
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} דק׳`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) {
    return `${hours} שע׳`;
  }
  return `${hours} שע׳ ${rest} דק׳`;
}

function formatQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : String(quantity);
}

export function formatIngredient(ingredient: Ingredient): string {
  const amount = [
    ingredient.quantity === null ? null : formatQuantity(ingredient.quantity),
    ingredient.unit,
  ]
    .filter((part) => part !== null)
    .join(" ");
  const line = amount ? `${amount} ${ingredient.name}` : ingredient.name;
  return ingredient.note ? `${line} · ${ingredient.note}` : line;
}

export function timeSummary(recipe: Recipe): string | null {
  const parts: string[] = [];
  if (recipe.prepTimeMinutes !== null) {
    parts.push(`הכנה ${formatDuration(recipe.prepTimeMinutes)}`);
  }
  if (recipe.cookTimeMinutes !== null) {
    parts.push(`בישול ${formatDuration(recipe.cookTimeMinutes)}`);
  }
  if (recipe.servings !== null) {
    parts.push(`${recipe.servings} מנות`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}
