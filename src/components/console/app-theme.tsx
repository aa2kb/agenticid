import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Appearance = "light" | "dark";
/** What the person chose: a fixed appearance, or whatever their device uses. */
export type Preference = Appearance | "system";
export type Density = "default" | "compact";

type Choice = {
  appearance: Appearance;
  preference: Preference;
  density: Density;
  setPreference: (value: Preference) => void;
  setDensity: (value: Density) => void;
};

const Context = createContext<Choice | null>(null);

/** The appearance and density the signed-in app is showing, and the setters. */
export function useAppTheme(): Choice {
  const choice = useContext(Context);
  if (!choice) throw new Error("useAppTheme needs AppTheme around it");
  return choice;
}

function readChoice<T extends string>(key:string, choices: readonly T[], fallback:T):T {
  const valid = (value: string | null): value is T => choices.some(x => x===value);
  const override = new URL(location.href).searchParams.get(key === "agenticid-density" ? "density" : key);
  if(valid(override)) return override;
  try {
    const saved = localStorage.getItem(key);
    if (valid(saved)) return saved;
  } catch { /* Storage is optional. */ }
  return fallback;
}

function remember(key:string, choice:string) {
  try { localStorage.setItem(key, choice); } catch { /* Keep this session's choice. */ }
}

export function AppTheme({children}:{children: ReactNode}) {
  const parent = useContext(Context);
  return parent ? children : <Preferences>{children}</Preferences>;
}

function Preferences({children}:{children: ReactNode}){
  const [preference,changeTheme]=useState<Preference>("system");
  const [density,changeSpacing]=useState<Density>("default");
  const [night,setNight]=useState(true);
  useEffect(()=>{
    const device=window.matchMedia("(prefers-color-scheme: dark)");
    const update=()=>setNight(device.matches);
    changeTheme(readChoice("theme",["system","light","dark"] as const,"system"));
    changeSpacing(readChoice("agenticid-density",["compact","default"] as const,"default"));
    update();
    device.addEventListener("change",update);
    return ()=>device.removeEventListener("change",update);
  },[]);
  const choice = useMemo<Choice>(()=>({
    preference,density,
    appearance:preference==="system"?(night?"dark":"light"):preference,
    setPreference(next){changeTheme(next);remember("theme",next);},
    setDensity(next){changeSpacing(next);remember("agenticid-density",next);}
  }),[night,preference,density]);
  useEffect(()=>{
    const classes=document.documentElement.classList;
    classes.add("theme-agentframe"); classes.toggle("dark",choice.appearance==="dark");
    classes.toggle("density-compact",choice.density==="compact");
    return ()=>{classes.remove("theme-agentframe", "density-compact");classes.add("dark");};
  },[choice]);
  return <Context.Provider value={choice}>
    <style>{"html.density-compact{--spacing:0.22rem}html.density-compact [data-slot=button]{min-block-size:1.5rem;min-inline-size:1.5rem}"}</style>
    {children}
  </Context.Provider>;
}
