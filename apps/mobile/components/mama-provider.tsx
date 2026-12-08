import { activeScene, type MamaScene, type MamaSceneEntry } from "@/lib/mama-stage";
import { useFocusEffect } from "expo-router";
import { createContext, useCallback, useContext, useId, useMemo, useState, type ReactNode } from "react";

type MamaStageValue = {
  scene: MamaScene;
  tabBarHeight: number;
  register: (id: string, scene: MamaScene) => void;
  unregister: (id: string) => void;
  setTabBarHeight: (height: number) => void;
};

const MamaStageContext = createContext<MamaStageValue | null>(null);

/** Holds what the focused screen wants from Mama, for the one `MamaStage` (ADR-025). */
export function MamaProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<MamaSceneEntry[]>([]);
  const [tabBarHeight, setTabBarHeight] = useState(0);

  const register = useCallback((id: string, scene: MamaScene) => {
    setEntries((previous) => [...previous.filter((entry) => entry.id !== id), { id, scene }]);
  }, []);
  const unregister = useCallback((id: string) => {
    setEntries((previous) => previous.filter((entry) => entry.id !== id));
  }, []);

  const value = useMemo(
    () => ({ scene: activeScene(entries), tabBarHeight, register, unregister, setTabBarHeight }),
    [entries, tabBarHeight, register, unregister],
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
