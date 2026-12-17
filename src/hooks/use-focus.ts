import { useEffect } from "react";

/** Puts the keyboard on the field with this id once `ready`, selecting what is there so typing replaces it. */
export function useFocus(id: string | null, ready = true): void {
  useEffect(() => {
    if (!id || !ready) return;
    const field = document.getElementById(id) as HTMLInputElement | null;
    field?.focus();
    field?.select?.();
  }, [id, ready]);
}
