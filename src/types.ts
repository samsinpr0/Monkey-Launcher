export type Game = {
  minecraftVersion: string;
  loader: "Fabric" | "Vanilla" | "Forge" | "NeoForge";
  loaderVersion: string;
};
export type Profile = Game & { id: string; name: string };
export type Pack = Game & { packVersion: string; changelog: string | string[] };
export type Manifest = Pack & {
  files: { path: string; url: string; sha256: string; size: number }[];
};
export type Banner = "portrait" | "knight" | "custom";
export type ContentKind = "mods" | "resourcepacks" | "shaderpacks";
export type CatalogKind = "mods" | "shaderpacks";
export type Project = {
  id: string;
  title: string;
  author: string;
  summary: string;
  downloads: number;
  image: string;
  slug: string;
};
export type CatalogRequest = {
  kind: CatalogKind;
  provider: "modrinth" | "curseforge";
  profile: string;
};
export type Theme = "snow" | "frost" | "modern" | "xp" | "vista" | "retro";
export type LauncherRelease = {
  appId: string;
  platform: string;
  version: string;
  url: string;
  size: number;
  sha256: string;
  changelog: string;
};
export type Settings = {
  launcherUpdates: Settings["updates"];
  updates: {
    source: "default" | "drive" | "https" | "off";
    drive: string;
    https: string;
  };
  gradient: boolean;
  gradientEnd: string;
  gradientAngle: number;
  font:
    | "inter"
    | "rubik"
    | "nunito"
    | "montserrat"
    | "comfortaa"
    | "jetbrains-mono"
    | "auto"
    | "manrope"
    | "tahoma"
    | "consolas"
    | "segoe";
  wallpaper: boolean;
  theme: Theme;
  fit: "cover" | "contain";
  position: number;
  shade: number;
  motion: boolean;
  banners: Record<string, Banner>;
  active: string;
  nick: string;
  accounts: string[];
  min: number;
  max: number;
  java: string;
  width: number;
  height: number;
  args: string;
  accent: "green" | "gold" | `#${string}`;
  lang: "ru" | "en";
};
export type State = {
  settings: Settings;
  profiles: Profile[];
  pack: Pack;
  ram: number;
  free: number;
  shaderpacks: string[];
  curseReady: boolean;
  installed: Record<string, string>;
  mods: string[];
  resourcepacks: string[];
  runtime: string;
  runtimeVersion: number;
  manualVersion: number;
  managedJava: boolean;
  hasJava21: boolean;
  configured: boolean;
  ownerConfigured: boolean;
  launcherConfigured: boolean;
  launcherOwner: boolean;
  launcherVersion: string;
  icon?: string;
  customBanner?: string;
  animatedBanner?: string;
};
export type Transfer = {
  source: string;
  done: number;
  total: number;
  seconds: number | null;
  unit: "bytes" | "files";
};
export type EventData = {
  transfer?: Transfer;
  log?: string;
  progress?: number;
  stage?: string;
  running?: boolean;
};
export type Commands = {
  art: "banner" | "icon" | "resetIcon";
  state: void;
  save: Settings;
  create: Omit<Profile, "id">;
  check: void;
  checkLauncher: void;
  installLauncher: "download" | "local";
  cancelLauncher: void;
  reset: void;
  play: boolean;
  installJava: void;
  java: void;
  folder: void;
  add: ContentKind;
  searchCatalog: CatalogRequest & { query: string; page: number };
  installContent: CatalogRequest & { id: string };
  curseSite: { kind: CatalogKind; query: string; external: boolean };
  curseKey: string;
  toggle: { kind: ContentKind; file: string };
  window: "min" | "max" | "close";
};
export type API = {
  invoke: <K extends keyof Commands>(
    key: K,
    arg: Commands[K],
  ) => Promise<
    K extends "searchCatalog"
      ? Project[]
      : K extends "checkLauncher"
        ? LauncherRelease | null
        : K extends "check"
          ? Pack | null
          : K extends "java"
            ? string
            : State
  >;
  listen: (callback: (event: EventData) => void) => () => void;
};
declare global {
  interface Window {
    monkey: API;
  }
}
