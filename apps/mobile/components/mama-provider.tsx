import {
  direct,
  finishReaction,
  initialDirectorState,
  type DirectorState,
  type MamaEvent,
  type MamaReaction,
} from "@/lib/mama-director";
import { activeScene, type MamaScene, type MamaSceneEntry } from "@/lib/mama-stage";
import { useFocusEffect } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from "react";

type MamaStageValue = {
  scene: MamaScene;
  tabBarHeight: number;
  /** The reaction waiting to play in the dock, if any. */
  reaction: MamaReaction | null;
  register: (id: string, scene: MamaScene) => void;
  unregister: (id: string) => void;
  setTabBarHeight: (height: number) => void;
  /** Report something the cook did. The director decides whether Mama reacts. */
  react: (event: MamaEvent) => void;
  finishReaction: (id: number) => void;
};

type DirectorAction = { type: "event"; event: MamaEvent; now: number } | { type: "finish"; id: number };

function reduceDirector(state: DirectorState, action: DirectorAction): DirectorState {
  return action.type === "event" ? direct(state, action.event, action.now) : finishReaction(state, action.id);
}

const MamaStageContext = createContext<MamaStageValue | null>(null);

/** Holds what the focused screen wants from Mama, and how she reacts, for the one `MamaStage` (ADR-025). */
export function MamaProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<MamaSceneEntry[]>([]);
  const [tabBarHeight, setTabBarHeight] = useState(0);
  const [director, dispatch] = useReducer(reduceDirector, initialDirectorState);

  const register = useCallback((id: string, scene: MamaScene) => {
    setEntries((previous) => [...previous.filter((entry) => entry.id !== id), { id, scene }]);
  }, []);
  const unregister = useCallback((id: string) => {
    setEntries((previous) => previous.filter((entry) => entry.id !== id));
  }, []);
  const react = useCallback((event: MamaEvent) => dispatch({ type: "event", event, now: Date.now() }), []);
  const finish = useCallback((id: number) => dispatch({ type: "finish", id }), []);

  const value = useMemo(
    () => ({
      scene: activeScene(entries),
      tabBarHeight,
      reaction: director.reaction,
      register,
      unregister,
      setTabBarHeight,
      react,
      finishReaction: finish,
    }),
    [entries, tabBarHeight, director.reaction, register, unregister, react, finish],
  );
  return <MamaStageContext.Provider value={value}>{children}</MamaStageContext.Provider>;
}

export function useMamaStage(): MamaStageValue {
  const value = useContext(MamaStageContext);
  if (!value) {
    throw new Error("useMamaStage must be used inside MamaProvider");
  }
  return value;
}

/**
 * Declares this screen's scene while it is focused. A screen with a photo or a focused
 * task passes `{ placement: "hidden" }`. A large Mama is a `MamaSlot`, not a scene here.
 * `null` declares nothing.
 */
export function useMamaScene(scene: MamaScene | null) {
  const { register, unregister } = useMamaStage();
  const id = useId();
  // Scenes are small plain objects; the key keeps the effect from re-running on every render.
  const key = scene ? JSON.stringify(scene) : null;

  useFocusEffect(
    useCallback(() => {
      if (key === null) {
        return;
      }
      register(id, JSON.parse(key) as MamaScene);
      return () => unregister(id);
    }, [id, key, register, unregister]),
  );
}

/** Report a product event to Mama from a screen, e.g. `useMamaReact()({ type: "recipe.opened", recipeId })`. */
export function useMamaReact(): (event: MamaEvent) => void {
  return useMamaStage().react;
}
