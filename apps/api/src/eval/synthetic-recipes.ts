export type SyntheticRecipe = {
  fileName: string;
  title: string;
  servingsLabel: string;
  ingredients: { line: string; name: string }[];
  steps: string[];
};

/**
 * Text rendered onto the committed JPEG fixtures. The lines are the card.
 * `name` is what a careful extraction should return, without the amount.
 */
export const SYNTHETIC_RECIPES: readonly SyntheticRecipe[] = [
  {
    fileName: "shakshuka.jpg",
    title: "שקשוקה",
    servingsLabel: "4 מנות",
    ingredients: [
      { line: "4 ביצים", name: "ביצים" },
      { line: "4 עגבניות", name: "עגבניות" },
      { line: "1 פלפל אדום", name: "פלפל אדום" },
      { line: "1 כף שמן זית", name: "שמן זית" },
      { line: "1 כפית מלח", name: "מלח" },
      { line: "1 כפית פפריקה", name: "פפריקה" },
    ],
    steps: [
      "לחתוך את העגבניות ואת הפלפל לקוביות.",
      "לטגן במחבת עם שמן הזית כשתי דקות.",
      "להוסיף מלח ופפריקה ולערבב.",
      "לשבור את הביצים מעל הרוטב ולבשל עד שהחלבון מתייצב.",
    ],
  },
  {
    fileName: "lentil-soup.jpg",
    title: "מרק עדשים",
    servingsLabel: "6 מנות",
    ingredients: [
      { line: "1 כוס עדשים ירוקות", name: "עדשים ירוקות" },
      { line: "1 בצל", name: "בצל" },
      { line: "2 גזר", name: "גזר" },
      { line: "1 ליטר מים", name: "מים" },
      { line: "1 כפית כמון", name: "כמון" },
      { line: "1 כפית מלח", name: "מלח" },
    ],
    steps: [
      "לקצוץ את הבצל ואת הגזר.",
      "לבשל את העדשים במים כחצי שעה.",
      "לתבל בכמון ובמלח ולבחוש.",
    ],
  },
  {
    fileName: "vegetable-salad.jpg",
    title: "סלט ירקות",
    servingsLabel: "4 מנות",
    ingredients: [
      { line: "2 עגבניות", name: "עגבניות" },
      { line: "1 מלפפון", name: "מלפפון" },
      { line: "חצי בצל סגול", name: "בצל סגול" },
      { line: "2 כפות שמן זית", name: "שמן זית" },
      { line: "מיץ מלימון אחד", name: "לימון" },
      { line: "מלח לפי הטעם", name: "מלח" },
    ],
    steps: [
      "לחתוך את הירקות לקוביות.",
      "לערבב עם שמן הזית ועם מיץ הלימון.",
      "לתבל במלח ולהגיש.",
    ],
  },
];

export function expectedFor(recipe: SyntheticRecipe): {
  title: string;
  ingredientNames: string[];
  stepCount: number;
} {
  return {
    title: recipe.title,
    ingredientNames: recipe.ingredients.map((item) => item.name),
    stepCount: recipe.steps.length,
  };
}
