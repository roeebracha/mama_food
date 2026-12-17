import { describe, expect, it } from "vitest";

import {
  direct,
  finishReaction,
  initialDirectorState,
  REACTION_COOLDOWN_MS,
  REACTION_STATES,
  REACTION_TTL_MS,
  reactionExpired,
  reactionTimeLeft,
  WELCOME_TTL_MS,
  type DirectorState,
} from "./mama-director";
import { mamaPlaysOnce } from "./mama-poses";
import { mamaLook } from "./mama-state-machine";

const opened = (recipeId: string) => ({ type: "recipe.opened", recipeId }) as const;
const saved = (recipeId: string, firstRecipe = false) => ({ type: "recipe.saved", recipeId, firstRecipe }) as const;

describe("recipe.opened", () => {
  it("blows a chef's kiss the first time a recipe opens", () => {
    const state = direct(initialDirectorState, opened("r1"), 1000);
    expect(state.reaction).toMatchObject({ state: "recipe.opened", line: mamaLook("recipe.opened").line, at: 1000 });
  });

  it("reacts once per recipe in a session", () => {
    let state = direct(initialDirectorState, opened("r1"), 0);
    state = finishReaction(state, state.reaction!.id);
    state = direct(state, opened("r1"), REACTION_COOLDOWN_MS * 10);
    expect(state.reaction).toBeNull();
  });

  it("stays quiet during the cooldown, and a recipe opened then stays quiet later", () => {
    let state = direct(initialDirectorState, opened("r1"), 0);
    state = finishReaction(state, state.reaction!.id);
    state = direct(state, opened("r2"), REACTION_COOLDOWN_MS - 1);
    expect(state.reaction).toBeNull();
    // r2 was opened while she cooled down; it still counts as seen, so she will not
    // celebrate it later out of nowhere.
    state = direct(state, opened("r2"), REACTION_COOLDOWN_MS * 3);
    expect(state.reaction).toBeNull();
    state = direct(state, opened("r3"), REACTION_COOLDOWN_MS * 3);
    expect(state.reaction?.state).toBe("recipe.opened");
  });
});

describe("recipe.saved", () => {
  it("gives a thumbs up for a routine save", () => {
    expect(direct(initialDirectorState, saved("r1"), 0).reaction).toMatchObject({ state: "recipe.saved", line: mamaLook("recipe.saved").line });
  });

  it("celebrates the first recipe in the library", () => {
    expect(direct(initialDirectorState, saved("r1", true), 0).reaction).toMatchObject({
      state: "milestone",
      line: mamaLook("milestone").line,
    });
  });

  it("confirms a save even during a cooldown, and the recipe it opens next stays quiet", () => {
    let state = direct(initialDirectorState, opened("r1"), 0);
    state = direct(state, saved("r2"), 10);
    expect(state.reaction?.state).toBe("recipe.saved");
    state = finishReaction(state, state.reaction!.id);
    // Review saves, then opens the saved recipe: no chef's kiss on top of the thumbs.
    state = direct(state, opened("r2"), 20);
    expect(state.reaction).toBeNull();
  });
});

describe("signed.in", () => {
  it("waves hello, even during a cooldown, and leaves the recipes unseen", () => {
    let state = direct(initialDirectorState, opened("r1"), 0);
    state = direct(state, { type: "signed.in" }, 10);
    expect(state.reaction).toMatchObject({ state: "welcome", line: mamaLook("welcome").line, at: 10 });
    expect(state.seenRecipes).toEqual(["r1"]);
  });

  it("starts a cooldown, so a recipe opened right after stays quiet", () => {
    let state = direct(initialDirectorState, { type: "signed.in" }, 0);
    state = finishReaction(state, state.reaction!.id);
    expect(direct(state, opened("r1"), REACTION_COOLDOWN_MS - 1).reaction).toBeNull();
  });
});

describe("signed.in with the cooldown and the TTL", () => {
  it("answers a sign-in inside a cooldown, then holds the next reaction back", () => {
    let state = direct(initialDirectorState, saved("r1"), 0);
    state = direct(state, { type: "signed.in" }, REACTION_COOLDOWN_MS - 1);
    expect(state.reaction?.state).toBe("welcome");
    // The cooldown restarts from the wave.
    state = finishReaction(state, state.reaction!.id);
    expect(direct(state, opened("r2"), REACTION_COOLDOWN_MS - 1 + REACTION_COOLDOWN_MS - 1).reaction).toBeNull();
    expect(direct(state, opened("r2"), REACTION_COOLDOWN_MS - 1 + REACTION_COOLDOWN_MS).reaction?.state).toBe("recipe.opened");
  });

  it("keeps the wave past the 3 second TTL that drops every other reaction", () => {
    const welcome = direct(initialDirectorState, { type: "signed.in" }, 0).reaction!;
    const save = direct(initialDirectorState, saved("r1"), 0).reaction!;
    expect(welcome.ttlMs).toBe(WELCOME_TTL_MS);
    expect(save.ttlMs).toBe(REACTION_TTL_MS);
    // The dock stays hidden for 10 seconds after sign-in: the save is gone, the wave is not.
    expect(reactionExpired(save, 10000)).toBe(true);
    expect(reactionExpired(welcome, 10000)).toBe(false);
    expect(reactionExpired(welcome, WELCOME_TTL_MS)).toBe(false);
    expect(reactionExpired(welcome, WELCOME_TTL_MS + 1)).toBe(true);
  });

  it("counts down what is left of the TTL from when the reaction started", () => {
    const welcome = direct(initialDirectorState, { type: "signed.in" }, 1000).reaction!;
    expect(reactionTimeLeft(welcome, 1000)).toBe(WELCOME_TTL_MS);
    expect(reactionTimeLeft(welcome, 1000 + WELCOME_TTL_MS + 5)).toBe(0);
    const save = direct(initialDirectorState, saved("r1"), 1000).reaction!;
    expect(reactionTimeLeft(save, 2000)).toBe(REACTION_TTL_MS - 1000);
  });
});

describe("reaction states", () => {
  it("maps every reaction state to a pose that plays once and ends at rest", () => {
    for (const state of REACTION_STATES) {
      expect(mamaPlaysOnce(mamaLook(state).pose), state).toBe(true);
    }
  });

  it("only ever starts one of the reaction states", () => {
    const events = [
      opened("r1"),
      saved("r2"),
      saved("r3", true),
      { type: "signed.in" } as const,
    ];
    const started = events.map((event) => direct(initialDirectorState, event, 0).reaction!.state);
    expect(started).toEqual(["recipe.opened", "recipe.saved", "milestone", "welcome"]);
    for (const state of started) {
      expect(REACTION_STATES).toContain(state);
    }
  });
});

describe("finishReaction", () => {
  it("clears only the reaction that finished", () => {
    const state: DirectorState = direct(initialDirectorState, saved("r1"), 0);
    const id = state.reaction!.id;
    expect(finishReaction(state, id + 1)).toBe(state);
    expect(finishReaction(state, id).reaction).toBeNull();
  });
});

describe("reactionExpired", () => {
  it("drops a reaction Mama could not play in time", () => {
    const { reaction } = direct(initialDirectorState, saved("r1"), 1000);
    expect(reactionExpired(reaction!, 1000 + REACTION_TTL_MS)).toBe(false);
    expect(reactionExpired(reaction!, 1001 + REACTION_TTL_MS)).toBe(true);
  });
});
