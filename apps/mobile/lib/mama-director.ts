import { mamaLook, type MamaState } from "./mama-state-machine";

/**
 * How Mama reacts to what the cook does (ADR-025). Screens report product events; this
 * decides whether Mama reacts and to which state; how that state looks (pose and line) is
 * the table in lib/mama-state-machine.ts. It is pure: the provider passes the clock in, and
 * the stage plays the reaction in the dock.
 */

export type MamaEvent =
  /** A saved recipe was opened. */
  | { type: "recipe.opened"; recipeId: string }
  /** A recipe was saved. `firstRecipe` is true when the library was empty before. */
  | { type: "recipe.saved"; recipeId: string; firstRecipe: boolean }
  /** The cook signed in from the sign-in screen (not a session restored at launch). */
  | { type: "signed.in" };

export type MamaReaction = {
  id: number;
  /** How she looks is the state table's (lib/mama-state-machine.ts); the stage picks no pose. */
  state: MamaState;
  /** What Mama says, in the voice of design/README.md: first person, feminine. */
  line: string;
  at: number;
};

export type DirectorState = {
  /** Recipes Mama already reacted to (opened or saved) in this session. */
  seenRecipes: readonly string[];
  /** When the last reaction started. */
  lastReactionAt: number | null;
  reaction: MamaReaction | null;
  nextId: number;
};

export const initialDirectorState: DirectorState = {
  seenRecipes: [],
  lastReactionAt: null,
  reaction: null,
  nextId: 1,
};

/** Never two reactions in a row (design/README.md, Which pose when). */
export const REACTION_COOLDOWN_MS = 6000;
/** A reaction that could not play in time (Mama was off screen) is dropped, not saved for later. */
export const REACTION_TTL_MS = 3000;

export function direct(state: DirectorState, event: MamaEvent, now: number): DirectorState {
  if (event.type === "signed.in") {
    // The cook's own action, and the first thing she sees: always answered.
    return start(state, "welcome", now);
  }

  const seen = state.seenRecipes.includes(event.recipeId);
  const seenRecipes = seen ? state.seenRecipes : [...state.seenRecipes, event.recipeId];

  switch (event.type) {
    case "recipe.opened": {
      // Once per recipe per session, and not straight after another reaction.
      if (seen || coolingDown(state, now)) {
        return { ...state, seenRecipes };
      }
      return start({ ...state, seenRecipes }, "recipe.opened", now);
    }
    case "recipe.saved":
      // A save is the cook's own action: it is always confirmed, even during a cooldown.
      return start({ ...state, seenRecipes }, event.firstRecipe ? "milestone" : "recipe.saved", now);
  }
}

/** The stage calls this when a reaction has played, or could not. */
export function finishReaction(state: DirectorState, id: number): DirectorState {
  return state.reaction?.id === id ? { ...state, reaction: null } : state;
}

export function reactionExpired(reaction: MamaReaction, now: number): boolean {
  return now - reaction.at > REACTION_TTL_MS;
}

function coolingDown(state: DirectorState, now: number): boolean {
  return state.lastReactionAt !== null && now - state.lastReactionAt < REACTION_COOLDOWN_MS;
}

function start(state: DirectorState, reaction: MamaState, now: number): DirectorState {
  const { line } = mamaLook(reaction);
  return {
    ...state,
    lastReactionAt: now,
    reaction: { id: state.nextId, state: reaction, line, at: now },
    nextId: state.nextId + 1,
  };
}
