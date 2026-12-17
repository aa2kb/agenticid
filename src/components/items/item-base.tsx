import { createContext, useContext } from "react";

export type ItemBase = "/app" | "/demo" | "/preview/agentframe-app";

/** Which console the screen is in (the signed-in app or the design preview), so an item's link and full page stay in it. */
export const ItemBaseContext = createContext<ItemBase>("/app");
export const useItemBase = (): ItemBase => useContext(ItemBaseContext);
