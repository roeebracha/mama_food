export function extractionPrompt(sourceType: string): string {
  return [
    "Extract one recipe from this image.",
    "The image may be a handwritten note, a printed card, a screenshot, or a photo of a page.",
    `The source type is ${sourceType}.`,
    "Keep the original language of the title, ingredient names, notes, and steps. Do not translate. A Hebrew recipe stays in Hebrew, including the spelling on the page.",
    "Return ingredients as a list. Each item has a quantity, a unit, a name, and a note.",
    "Normalize quantities to numbers. חצי is 0.5, רבע is 0.25, שליש is 0.33, and a fraction such as 1/2 is 0.5. Use null when the image has no amount. Qualitative amounts such as קמצוץ or לפי הטעם are quantity null, and those words go in the note.",
    "Normalize units to a singular form when you know it: גרם, קילוגרם, מיליליטר, ליטר, כפית, כף, כוס, יחידה. Map g, gr, and גר' to גרם; ml and מ״ל to מיליליטר; tsp and כפיות to כפית; tbsp and כפות to כף; cup and כוסות to כוס. Use null when there is no unit. A counted food such as 2 ביצים is quantity 2, unit null, and name ביצים.",
    "Steps are ordered cooking actions, one string each, in the order they should be done. Do not merge them into one paragraph and do not invent steps.",
    "Do not invent ingredients that are not visible.",
    "Use null when a number or a note is not in the image.",
  ].join("\n");
}
