# One source of truth for the pose catalogue (README table, gallery, apps/mobile/lib/mama-poses.ts).
# key, name, plays ('loop' = a state that runs as long as it lasts, 'once' = a moment that ends at rest),
# use (app moment), Hebrew sample line in Mama's voice, poster frame (reduced motion)
POSES = [
    ('idle', 'Idle', 'loop', 'Home, onboarding, any calm screen where Mama keeps you company', 'מה מבשלים היום?', 0),
    ('wave', 'Wave hello', 'once', 'Successful sign-in, welcome back, first launch', 'שלום! איזה כיף שחזרתם', 30),
    ('stir', 'Stir the pot', 'loop', 'Default loading: lists, sync, saving', 'רגע, אני מערבבת…', 0),
    ('read', 'Read the recipe', 'loop', 'AI is extracting a recipe from a photo', 'קוראת את המתכון…', 8),
    ('snap', 'Snap a photo', 'once', 'Camera capture confirmed, photo uploading', 'צילמתי!', 40),
    ('taste', 'Taste', 'loop', 'Last processing step, "almost ready"', 'עוד רגע, טועמת…', 56),
    ('thumbs', 'Thumbs up', 'once', 'Recipe saved, action confirmed', 'נשמר!', 30),
    ('chefs-kiss', "Chef's kiss", 'once', 'Recipe came out perfect, 5-star rating', 'יצא מושלם!', 40),
    ('celebrate', 'Celebrate', 'once', 'Milestones: first recipe, 10th recipe, streaks', 'מזל טוב! המתכון הראשון שלכם', 20),
    ('love', 'Love', 'loop', 'Added to favourites, shared with family', 'נוסף למועדפים', 6),
    ('oops', 'Oops', 'once', 'Generic error, network failure', 'אוי, משהו השתבש. ננסה שוב?', 30),
    ('confused', 'Confused', 'loop', 'Photo unreadable, no recipe found in the image', 'לא הצלחתי לקרוא את התמונה', 30),
    ('search', 'Search', 'loop', 'Searching and filtering recipes', 'מחפשת…', 0),
    ('sleep', 'Doze', 'loop', 'Empty states: no recipes, nothing planned', 'עוד אין פה מתכונים', 0),
    ('point', 'Point', 'loop', 'Coach marks and onboarding tips (points up-right)', 'לחצו כאן כדי להוסיף מתכון', 30),
    ('timer', 'Kitchen timer', 'loop', 'Reminders and cooking timers', 'הגיע הזמן לבדוק את התנור!', 10),
]
