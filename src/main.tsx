import { TransferPanel } from "./TransferPanel";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Trash2,
  House,
  Boxes,
  Puzzle,
  Settings2,
  Terminal,
  Play,
  RefreshCw,
  FolderOpen,
  ChevronDown,
  ChevronUp,
  Check,
  Plus,
  Minus,
  Square,
  X,
  Box,
  Layers,
  Download,
  Search,
  Copy,
  RotateCcw,
  ArrowRight,
  Package,
  Globe,
  SlidersHorizontal,
  TriangleAlert,
  LoaderCircle,
  UserRound,
  HardDrive,
  CheckCircle2,
  ImageIcon,
  Palette,
  Upload,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/comfortaa";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/rubik";
import "@fontsource-variable/inter";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/nunito";
import "./style.css";
import "./themes.css";
import "./festive.css";
import { Catalog } from "./Catalog";
import { Store } from "lucide-react";
import { Winter } from "./Winter";
import { UpdateSource } from "./UpdateSource";
import { BannerMedia } from "./BannerMedia";
import { Appearance, accentVars } from "./Appearance";
import type {
  LauncherRelease,
  State,
  Pack,
  Settings,
  Profile,
  Commands,
} from "./types";
const api = window.monkey;
const icons = [House, Boxes, Puzzle, Settings2, Palette, Store];
const versions: Record<string, string[]> = {
  "1.21.1": ["", "0.20.1", "52.0.28", "21.1.267"],
  "1.20.1": ["", "0.20.1", "47.3.0", ""],
};
const loaders = ["Vanilla", "Fabric", "Forge", "NeoForge"] as const;
function Head({ name }: { name: string }) {
  const hue = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 360;
  return (
    <svg
      viewBox="0 0 8 8"
      width="38"
      style={{ borderRadius: 8, imageRendering: "pixelated" }}
    >
      <path fill="#d99466" d="M0 0h8v8H0z" />
      <path fill="#452b22" d="M0 0h8v4H7V3H6V2H2v1H1v1H0zM2 6h1v1h2V6h1v2H2z" />
      <path fill="#fff" d="M1 4h2v1H1zm4 0h2v1H5z" />
      <path fill={"hsl(" + hue + " 56% 38%)"} d="M2 4h1v1H2zm3 0h1v1H5z" />
      <path fill="#9c5138" d="M3 5h2v1H3z" />
    </svg>
  );
}
function App() {
  const [removing, remove] = useState("");
  const latest = useRef(0);
  const appSeq = useRef(0);
  const [release, setRelease] = useState<LauncherRelease | null>(null),
    [checkingApp, setCheckingApp] = useState(false),
    [installing, setInstalling] = useState(false);

  const [data, set] = useState<State>(),
    [page, go] = useState(0),
    [modal, open] = useState(""),
    [nick, N] = useState(""),
    [draft, D] = useState<Settings>(),
    [newP, P] = useState<Omit<Profile, "id">>({
      name: "",
      minecraftVersion: "1.21.1",
      loader: "NeoForge",
      loaderVersion: "21.1.267",
    });
  const [kind, K] = useState<"mods" | "resourcepacks" | "shaderpacks">("mods"),
    [query, Q] = useState(""),
    [toast, T] = useState(""),
    [update, U] = useState<Pack | null>(null),
    [checking, C] = useState(false),
    [offline, O] = useState(false),
    [importing, setImporting] = useState(false),
    [busy, B] = useState(false),
    [running, R] = useState(false),
    [stage, S] = useState(""),
    [detail, setDetail] = useState<import("./types").Transfer>(),
    [progress, G] = useState(0);
  const [logs, L] = useState<string[]>([]),
    [panel, H] = useState(false),
    [errors, E] = useState(false),
    consoleRef = useRef<HTMLPreElement>(null);
  const s = data?.settings,
    en = (draft || s)?.lang === "en",
    t = (ru: string, eng: string) => (en ? eng : ru);
  const notify = (msg: unknown) =>
    T(
      String(msg)
        .replace(/^.*Error: /, "")
        .slice(0, 300),
    );
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => T(""), 5000);
      return () => clearTimeout(id);
    }
  }, [toast]);
  async function checkApp(silent = false) {
    const seq = ++appSeq.current;
    setRelease(null);
    setCheckingApp(true);
    try {
      const result = await api.invoke("checkLauncher", undefined);
      if (seq !== appSeq.current) return;
      setRelease(result);
      if (!silent) {
        if (result) open("launcher");
        else
          T(
            t(
              "Установлена последняя версия лаунчера",
              "Launcher is up to date",
            ),
          );
      }
    } catch (e) {
      if (seq === appSeq.current) {
        if (!silent) notify(e);
        L((old) => [...old, "ERROR Monkey Launcher " + String(e)]);
      }
    } finally {
      if (seq === appSeq.current) setCheckingApp(false);
    }
  }
  async function check(silent = false, current = data) {
    const seq = ++latest.current;
    U(null);
    C(true);
    try {
      const m = await api.invoke("check", undefined);
      if (seq !== latest.current) return;
      U(m);
      if (m && !silent)
        T(t("Доступно обновление", "Available update") + " · " + m.packVersion);
      O(false);
      if (!silent && !m)
        T(
          !current?.configured
            ? t("Адрес обновлений не задан", "Update URL is not configured")
            : t("Установлена последняя версия", "Up to date"),
        );
    } catch (e) {
      if (seq !== latest.current) return;
      O(true);
      U(null);
      if (!silent) notify(e);
      L((prev) => [...prev, "ERROR " + String(e)]);
    } finally {
      if (seq === latest.current) C(false);
    }
  }
  useEffect(() => {
    api
      .invoke("state", undefined)
      .then((x) => {
        set(x);
        if (x.configured) check(true, x);
        if (x.launcherConfigured) checkApp(true);
      })
      .catch(notify);
    return api.listen((e) => {
      if (e.log) {
        L((prev) => [...prev, ...e.log!.trimEnd().split(/\r?\n/)].slice(-1500));
        if (e.log.startsWith("ERROR Minecraft"))
          T(
            t(
              "Игра завершилась с ошибкой. Откройте консоль.",
              "Game exited with an error. See console.",
            ),
          );
      }
      if (e.stage) {
        S(e.stage);
        setDetail(e.transfer);
      }
      if (e.progress !== undefined) G(e.progress);
      if (e.running !== undefined) R(e.running);
    });
  }, []);
  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs, panel]);
  useEffect(() => {
    remove("");
    N("");
  }, [modal]);
  async function run<
    A extends Exclude<
      keyof Commands,
      | "searchCatalog"
      | "java"
      | "check"
      | "window"
      | "checkLauncher"
      | "cancelLauncher"
    >,
  >(key: A, arg: Commands[A], verify: boolean | "launcher" = false) {
    if (busy) return;
    if (key === "play" && !s?.nick) {
      open("account");
      return;
    }
    B(true);
    setInstalling(key === "installLauncher");
    setImporting(key === "art" && arg === "banner");
    setDetail(undefined);
    if (key === "reset") open("");
    G(0);
    S(
      key === "installLauncher" ? "installer" : key === "art" ? "art" : "check",
    );
    try {
      const result = (await api.invoke(key, arg)) as State;
      set(result);
      if (
        key === "save" &&
        modal === "account" &&
        removing &&
        result.settings.accounts.length < (s?.accounts.length ?? 0)
      ) {
        remove("");
        N("");
        T(t("Ник удалён", "Nickname removed"));
      } else open("");
      if (
        key === "save" &&
        (verify === true ||
          JSON.stringify(result.settings.updates) !==
            JSON.stringify(s?.updates))
      ) {
        latest.current++;
        C(false);
        U(null);
        O(false);
        if (result.configured) void check(false, result);
      }
      if (
        key === "save" &&
        (verify === "launcher" ||
          JSON.stringify(result.settings.launcherUpdates) !==
            JSON.stringify(s?.launcherUpdates))
      ) {
        appSeq.current++;
        setRelease(null);
        setCheckingApp(false);
        if (result.launcherConfigured) void checkApp(verify !== "launcher");
      }
      if (key === "installJava") {
        if (draft) D(draft);
        T(t("Java 21 готова к запуску", "Java 21 is ready"));
      } else if (key === "art" && draft)
        D({ ...draft, banners: result.settings.banners });
      else D(undefined);
      if (key === "reset" || (key === "play" && arg)) U(null);
      if (
        key === "save" &&
        draft &&
        (!verify ||
          (verify === "launcher"
            ? !result.launcherConfigured
            : !result.configured))
      )
        T(t("Настройки сохранены", "Settings saved"));
      if (
        key === "art" &&
        arg === "banner" &&
        result.animatedBanner &&
        !result.settings.motion
      )
        T(
          t(
            "Для воспроизведения включите «Анимации» в разделе «Оформление».",
            "Enable animations in Appearance to play this banner.",
          ),
        );
      if (
        key === "installContent" ||
        (key === "curseSite" &&
          data &&
          (result.mods.length > data.mods.length ||
            result.shaderpacks.length > data.shaderpacks.length))
      )
        T(t("Установлено в профиль", "Installed in profile"));
      if (key === "curseKey")
        T(t("Настройки CurseForge сохранены", "CurseForge settings saved"));
      if (key === "reset") T(t("Сборка восстановлена", "Pack restored"));
    } catch (e) {
      notify(e);
      L((old) => [...old, "ERROR " + e]);
      set(await api.invoke("state", undefined));
      if (key === "play") check(true);
    } finally {
      B(false);
      setImporting(false);
      setInstalling(false);
    }
  }
  const toastNode = toast && (
    <button className="toast" onClick={() => T("")}>
      {toast}
      <X size={16} />
    </button>
  );
  const stages: Record<string, string> = {
    minecraft: "Minecraft",
    NeoForge: "NeoForge",
    Forge: "Forge",
    Fabric: "Fabric",
    libs: t("Библиотеки", "Libraries"),
    assets: t("Ресурсы игры", "Game assets"),
    processing: t("Установка загрузчика", "Installing loader"),
    copy: t("Копирование сборки", "Copying pack"),
    commit: t("Установка сборки", "Installing pack"),
    javaCheck: t("Проверка Java", "Checking Java"),
    javaInstall: t("Установка Java 21", "Installing Java 21"),
    javaVerify: t("Проверка Java 21", "Verifying Java 21"),
    javaReady: t("Java 21 готова", "Java 21 ready"),
    installer: t("Обновление лаунчера", "Launcher update"),
    art: t("Импорт изображения", "Importing artwork"),
    check: t("Проверка обновлений", "Checking updates"),
    hash: t("Проверка хешей", "Checking hashes"),
    download: t("Скачивание файлов", "Downloading files"),
    launch: t("Запуск", "Launching"),
  };
  const transfer = detail && (
    <TransferPanel
      label={stages[stage] || stage}
      detail={detail}
      percent={progress}
      en={en}
    />
  );
  if (!data || !s)
    return (
      <>
        <div className="h-screen flex flex-col gap-4 justify-center items-center">
          <img className="w-24 rounded-3xl animate-pulse" src="./icon.png" />
          <h2>Monkey Launcher</h2>
          {transfer || <small>Подготовка сборки…</small>}
        </div>
        {toastNode}
      </>
    );
  const active = data.profiles.find((x) => x.id === s.active)!,
    main = s.active === "monkey-pack",
    available = main && update,
    locked = busy || running;
  const labels = [
    t("Главная", "Home"),
    t("Профили", "Profiles"),
    t("Моды и ресурсы", "Mods & packs"),
    t("Настройки", "Settings"),
    t("Оформление", "Appearance"),
    t("Каталог", "Discover"),
  ];
  const status = checking
    ? t("Проверка обновлений", "Checking updates")
    : offline
      ? t("Сервер недоступен", "Server unavailable")
      : available
        ? t("Есть обновление", "Update available")
        : !main || !data.configured
          ? t("Установлена локально", "Installed locally")
          : t("Актуальная версия", "Up to date");
  const choice = s.banners[s.active] ?? "knight";
  const banner = choice === "custom" && !data.customBanner ? "knight" : choice;
  const selected = draft || s,
    patch = (x: Partial<Settings>) => D({ ...selected, ...x });
  const switchTo = (active: string) => run("save", { ...s, active });
  const account = (name: string) =>
    run("save", {
      ...s,
      nick: name,
      accounts: Array.from(new Set([...s.accounts, name])),
    });
  const filtered = logs
    .filter((x) => !errors || /error|exception|fatal|failed|ошиб/i.test(x))
    .join("\n");

  const version = (
    <>
      {active.minecraftVersion} · {active.loader} {active.loaderVersion}
    </>
  );
  const logo = (
    <img className="rounded-xl" width={42} src={data.icon || "./icon.png"} />
  );
  const playButton = (
    <button
      className="primary play"
      disabled={locked}
      onClick={() => run("play", !!available)}
    >
      {locked ? (
        <LoaderCircle className="animate-spin" />
      ) : available ? (
        <Download />
      ) : (
        <Play fill="currentColor" size={21} />
      )}
      {running
        ? t("Игра запущена", "Game running")
        : busy
          ? stages[stage]
          : !s.nick
            ? t("Добавить ник", "Add nickname")
            : available
              ? t("Обновить и играть", "Update & play")
              : t("Играть", "Play")}
    </button>
  );
  const folderButton = (
    <button
      className="square"
      title={t("Папка профиля", "Open folder")}
      onClick={() => run("folder", undefined)}
    >
      <FolderOpen />
    </button>
  );
  return (
    <div
      id="shell"
      data-theme={selected.theme}
      data-font={selected.font}
      data-motion={selected.motion}
      data-gradient={selected.gradient}
      style={
        {
          ...accentVars(selected.accent),
          "--end": selected.gradientEnd,
          "--angle": selected.gradientAngle + "deg",
        } as React.CSSProperties
      }
    >
      {selected.wallpaper && (
        <img
          className="wallpaper"
          alt=""
          src={
            banner === "custom"
              ? data.customBanner
              : banner === "portrait"
                ? "./banner-portrait.jpg"
                : "./banner-knight.png"
          }
        />
      )}
      {(selected.theme === "frost" || selected.theme === "snow") && <Winter />}
      <aside>
        <div className="brand">
          {logo}
          <div>
            Monkey<small>LAUNCHER</small>
          </div>
        </div>
        <nav>
          {[0, 1, 5, 2, 3, 4].map((i) => {
            const l = labels[i];
            const Icon = icons[i];
            return (
              <button
                key={i}
                className={page === i ? "active" : ""}
                onClick={() => {
                  go(i);
                  D(undefined);
                }}
              >
                <Icon />
                {l}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto">
          <button className="profile w-full" onClick={() => open("account")}>
            <Head name={s.nick} />
            <div className="flex-1 text-left truncate">
              {s.nick || t("Добавить ник", "Add nickname")}
              <small className="flex items-center gap-2">
                <i />
                Offline
              </small>
            </div>
            <ChevronDown size={16} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <h2>{labels[page]}</h2>
          <div className="flex ml-auto">
            {(["min", "max", "close"] as const).map((a, i) => {
              const I = [Minus, Square, X][i];
              return (
                <button key={a} onClick={() => api.invoke("window", a)}>
                  <I size={i === 1 ? 14 : 18} />
                </button>
              );
            })}
          </div>
        </header>
        <main key={page}>
          {page === 0 && (
            <>
              <section
                className="hero"
                data-banner={banner}
                style={{ "--shade": s.shade / 100 } as React.CSSProperties}
              >
                {banner === "custom" && (
                  <BannerMedia
                    className="custom-art"
                    src={data.customBanner}
                    video={data.animatedBanner}
                    motion={s.motion && !modal}
                    style={{
                      objectFit: s.fit,
                      objectPosition:
                        s.fit === "contain"
                          ? "right center"
                          : "center " + s.position + "%",
                    }}
                  />
                )}
                <button
                  className="banner-picker"
                  disabled={locked}
                  onClick={() => open("banner")}
                >
                  <ImageIcon size={16} />
                  {t("Сменить баннер", "Change banner")}
                </button>
                <div className="flex gap-2 items-center mb-3 over">
                  <span className="line" />
                  {t("Активная сборка", "Active pack")}
                </div>
                <h1>{active.name}</h1>
                <div className="tags">
                  {main && (
                    <span className="goldtag">v{data.pack.packVersion}</span>
                  )}
                  <span>
                    <Box size={16} />
                    Minecraft {active.minecraftVersion}
                  </span>
                  <span>
                    <Layers size={16} />
                    {active.loader}
                  </span>
                </div>
                <div className="flex items-center gap-3 mt-auto">
                  {playButton}
                  {folderButton}
                </div>
                {busy && !detail && (
                  <progress value={progress || undefined} max={100} />
                )}
              </section>
              {available && (
                <section className="card row banner">
                  <Download />
                  <div className="flex-1">
                    <strong>
                      {t("Доступно обновление сборки", "Pack update available")}{" "}
                      · {available.packVersion}
                    </strong>
                    <small>{[available.changelog].flat().join(" • ")}</small>
                  </div>
                  <button onClick={() => run("play", false)} disabled={locked}>
                    {t("Играть без обновления", "Play current")}
                  </button>
                </section>
              )}
              <div className="grid grid-cols-2 gap-4">
                <button className="card row" onClick={() => open("profiles")}>
                  <b className="tile">
                    <Boxes />
                  </b>
                  <div className="grow text-left truncate">
                    <small>{t("Профиль", "Profile")}</small>
                    <strong>{active.name}</strong>
                  </div>
                  <ChevronDown />
                </button>
                <button className="card row" onClick={() => open("account")}>
                  <Head name={s.nick} />
                  <div className="grow text-left truncate">
                    <small>{t("Аккаунт", "Account")}</small>
                    <strong>
                      {s.nick || t("Добавить ник", "Add nickname")}
                    </strong>
                  </div>
                  <ChevronDown />
                </button>
              </div>
              <div className="row updates">
                <CheckCircle2 size={17} />
                {status}
                <button
                  className="ml-auto"
                  disabled={checking || busy}
                  onClick={() => (data.configured ? check() : go(3))}
                >
                  <RefreshCw
                    size={16}
                    className={checking ? "animate-spin" : ""}
                  />
                  {data.configured
                    ? t("Проверить обновления", "Check for updates")
                    : t("Настроить обновления", "Set up updates")}
                </button>
              </div>
            </>
          )}
          {page === 1 && (
            <>
              <div className="row">
                <h3>
                  {t("Мои сборки", "My packs")} · {data.profiles.length}
                </h3>
                <button
                  className="primary ml-auto"
                  disabled={locked}
                  onClick={() => open("create")}
                >
                  <Plus />
                  {t("Создать профиль", "Create profile")}
                </button>
              </div>
              {data.profiles.map((x, i) => (
                <div className="card row" key={x.id}>
                  {i ? (
                    <b className="tile">
                      <Package />
                    </b>
                  ) : (
                    logo
                  )}
                  <div className="grow truncate">
                    <strong>{x.name}</strong>
                    <small>
                      Minecraft {x.minecraftVersion} · {x.loader}{" "}
                      {x.loaderVersion}
                    </small>
                  </div>
                  {x.id === s.active ? (
                    <>
                      <Check className="accent" />
                      {folderButton}
                    </>
                  ) : (
                    <button
                      className="secondary"
                      disabled={locked}
                      onClick={() => switchTo(x.id)}
                    >
                      {t("Выбрать", "Select")}
                    </button>
                  )}
                </div>
              ))}
              {main && (
                <button
                  className="secondary self-start"
                  disabled={locked}
                  onClick={() => open("reset")}
                >
                  <RotateCcw />
                  {t(
                    "Сбросить сборку к актуальной версии",
                    "Reset to latest pack",
                  )}
                </button>
              )}
            </>
          )}
          {page === 5 && (
            <Catalog
              key={active.id}
              profile={active}
              data={data}
              locked={locked}
              t={t}
              run={run}
              profiles={() => open("profiles")}
              library={(k) => {
                K(k);
                Q("");
                go(2);
              }}
            />
          )}
          {page === 2 && (
            <>
              <div className="row">
                <button onClick={() => open("profiles")}>
                  {active.name}
                  <ChevronDown />
                </button>
                <button
                  className="primary ml-auto"
                  disabled={locked}
                  onClick={() => run("add", kind)}
                >
                  <Plus />
                  {t("Добавить файлы", "Add files")}
                </button>
                {folderButton}
              </div>
              <div className="row library-tabs">
                {(["mods", "shaderpacks", "resourcepacks"] as const).map(
                  (k, i) => (
                    <button
                      key={k}
                      className={kind === k ? "accent" : ""}
                      onClick={() => {
                        K(k);
                        Q("");
                      }}
                    >
                      {i === 1
                        ? t("Шейдеры", "Shaders")
                        : i
                          ? t("Ресурс-паки", "Resource packs")
                          : t("Моды", "Mods")}{" "}
                      · {data[k].length}
                    </button>
                  ),
                )}
                <label className="row ml-auto">
                  <Search size={17} />
                  <input
                    value={query}
                    onChange={(e) => Q(e.target.value)}
                    placeholder={t("Поиск", "Search")}
                  />
                </label>
              </div>
              {kind === "shaderpacks" && (
                <small>
                  {t(
                    "Выберите шейдер в игре → Настройки графики → Наборы шейдеров (Iris).",
                    "Select a shader in Video Settings → Shader Packs (Iris).",
                  )}
                </small>
              )}
              <section className="card list">
                {!data[kind].length && (
                  <small>{t("Файлы пока не добавлены", "No files yet")}</small>
                )}
                {data[kind]
                  .filter((x) => x.toLowerCase().includes(query.toLowerCase()))
                  .map((file) => (
                    <div className="row" key={file}>
                      <Puzzle size={17} />
                      <div className="truncate grow" title={file}>
                        {file.replace(/\.disabled$/, "")}
                      </div>
                      <button
                        disabled={locked}
                        className={
                          "toggle " + (!file.endsWith(".disabled") ? "on" : "")
                        }
                        onClick={() => run("toggle", { kind, file })}
                        aria-label={file}
                      />
                    </div>
                  ))}
              </section>
            </>
          )}
          {page === 3 && (
            <>
              <UpdateSource
                launcher={data.launcherVersion}
                value={selected.launcherUpdates}
                onChange={(launcherUpdates) => patch({ launcherUpdates })}
                save={() => run("save", selected, "launcher")}
                busy={locked || checkingApp}
                t={t}
                owner={data.launcherOwner}
              />
              <UpdateSource
                value={selected.updates}
                onChange={(updates) => patch({ updates })}
                save={() => run("save", selected, true)}
                busy={locked || checking}
                t={t}
                owner={data.ownerConfigured}
              />
              <section className="card form">
                <h3>
                  <HardDrive />
                  {t("Оперативная память", "Memory")}
                </h3>
                <small>
                  {t("Доступно", "Available")} {(data.free / 1024).toFixed(1)} /{" "}
                  {(data.ram / 1024).toFixed(1)} GB
                </small>
                {(["min", "max"] as const).map((k) => (
                  <label className="row" key={k}>
                    {k === "min" ? "-Xms" : "-Xmx"}
                    <input
                      className="grow"
                      type="range"
                      min={512}
                      max={Math.floor(data.ram / 512) * 512}
                      step={512}
                      value={selected[k]}
                      onChange={(e) => patch({ [k]: +e.target.value })}
                    />
                    {selected[k]} MB
                  </label>
                ))}
                <h3>
                  <SlidersHorizontal />
                  Java · {version}
                </h3>
                <div className="row">
                  <input
                    className="grow"
                    readOnly
                    value={selected.java}
                    placeholder={
                      data.runtime ||
                      t(
                        "Java 21 установится при запуске",
                        "Java 21 will be installed at launch",
                      )
                    }
                  />
                  <button
                    className="secondary"
                    onClick={() => patch({ java: "" })}
                  >
                    {t("Авто", "Auto")}
                  </button>
                  <button
                    className="secondary"
                    onClick={async () => {
                      const java = await api.invoke("java", undefined);
                      if (java) patch({ java });
                    }}
                  >
                    <FolderOpen />
                  </button>
                </div>
                <div className="row java-status">
                  <div className="grow">
                    <small>
                      {data.runtimeVersion
                        ? t("Автовыбор", "Automatic") +
                          " · Java " +
                          data.runtimeVersion +
                          " x64" +
                          (data.managedJava ? " · Monkey Launcher" : "")
                        : t(
                            "Java 21 установится автоматически из файлов лаунчера при запуске игры.",
                            "Java 21 will be installed from the launcher when you start the game.",
                          )}
                    </small>
                    {selected.java &&
                      selected.java === s.java &&
                      data.manualVersion <
                        (active.minecraftVersion === "1.20.1" ? 17 : 21) && (
                        <small>
                          {t(
                            "Выбранная Java не подходит. Лаунчер подберёт совместимую версию.",
                            "Selected Java is unavailable or incompatible. Auto selection will be used.",
                          )}
                        </small>
                      )}
                    {busy && stage.startsWith("java") && (
                      <>
                        <small>{stages[stage]}</small>
                        <progress
                          className="!static"
                          value={progress}
                          max={100}
                        />
                      </>
                    )}
                  </div>
                  {!data.hasJava21 && (
                    <button
                      className="secondary shrink-0"
                      disabled={locked}
                      onClick={() => run("installJava", undefined)}
                    >
                      <Download size={16} />
                      {t("Установить Java 21", "Install Java 21")}
                    </button>
                  )}
                </div>
                <div className="row">
                  {t("Разрешение", "Resolution")}
                  {(["width", "height"] as const).map((k) => (
                    <input
                      type="number"
                      className="w-28"
                      key={k}
                      value={selected[k]}
                      onChange={(e) => patch({ [k]: +e.target.value })}
                    />
                  ))}
                  <input
                    className="grow"
                    placeholder={t("Аргументы JVM", "JVM arguments")}
                    value={selected.args}
                    onChange={(e) => patch({ args: e.target.value })}
                  />
                </div>
                <h3>
                  <Globe />
                  {t("Интерфейс", "Interface")}
                </h3>
                <div className="row">
                  <select
                    value={selected.lang}
                    onChange={(e) =>
                      patch({ lang: e.target.value as Settings["lang"] })
                    }
                  >
                    <option value="ru">Русский</option>
                    <option value="en">English</option>
                  </select>
                  {(["green", "gold"] as const).map((a, i) => (
                    <button
                      key={a}
                      onClick={() => patch({ accent: a })}
                      className="secondary"
                    >
                      <i style={{ background: i ? "#f59e0b" : "#22c55e" }} />
                      {i ? t("Янтарный", "Amber") : t("Изумрудный", "Emerald")}
                      {selected.accent === a && <Check size={15} />}
                    </button>
                  ))}
                </div>
              </section>
              <button
                className="primary self-end"
                disabled={locked}
                onClick={() => run("save", selected)}
              >
                {t("Сохранить", "Save")}
              </button>
            </>
          )}
          {page === 4 && (
            <Appearance
              data={data}
              selected={selected}
              patch={patch}
              locked={locked}
              t={t}
              save={() => run("save", selected)}
              art={(kind) => run("art", kind)}
              openBanner={() => open("banner")}
              dirty={!!draft}
            />
          )}
        </main>
        {busy && transfer}
        <footer>
          <button className="grow" onClick={() => H(!panel)}>
            <Terminal size={18} />
            {t("Консоль", "Console")}
            {panel ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </button>
          {release && (
            <button
              className="launcher-badge"
              disabled={locked}
              onClick={() => open("launcher")}
            >
              <Download size={16} />
              {t("Обновить лаунчер", "Update launcher")} · {release.version}
            </button>
          )}
          {panel ? (
            <>
              <button
                className={errors ? "accent" : ""}
                onClick={() => E(!errors)}
              >
                <TriangleAlert size={15} />
                {t("Ошибки", "Errors")}
              </button>
              <button onClick={() => navigator.clipboard.writeText(filtered)}>
                <Copy size={16} />
              </button>
            </>
          ) : (
            <button
              className="version-button"
              disabled={locked || checkingApp}
              title={t(
                "Проверить обновления лаунчера",
                "Check launcher updates",
              )}
              onClick={() => (data.launcherConfigured ? checkApp() : go(3))}
            >
              {checkingApp ? (
                <LoaderCircle className="animate-spin" size={15} />
              ) : (
                <RefreshCw size={14} />
              )}
              Monkey Launcher · v{data.launcherVersion}
            </button>
          )}
        </footer>
        {panel && (
          <pre ref={consoleRef}>
            {filtered || t("Ожидание запуска…", "Waiting for launch…")}
          </pre>
        )}
      </div>
      {importing && (
        <div className="toast" role="status">
          <LoaderCircle className="animate-spin" size={17} />
          {t("Подготовка баннера…", "Preparing banner…")}
        </div>
      )}{" "}
      {modal && (
        <div className="overlay" onClick={() => !installing && open("")}>
          <section
            className="card form modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h3>
                {
                  {
                    launcher: t("Обновление лаунчера", "Launcher update"),
                    banner: t("Баннер сборки", "Pack banner"),
                    profiles: labels[1],
                    account: t("Аккаунты", "Accounts"),
                    create: t("Новый профиль", "New profile"),
                    reset: t("Сброс сборки", "Reset pack"),
                  }[modal]
                }
              </h3>
              <button
                className="ml-auto"
                disabled={installing}
                onClick={() => open("")}
              >
                <X />
              </button>
            </div>
            {modal === "launcher" && release && (
              <>
                <div className="row">
                  <strong>
                    v{data.launcherVersion} → v{release.version}
                  </strong>
                  <small className="ml-auto">
                    {(release.size / 1048576).toFixed(1)} MB
                  </small>
                </div>
                <p className="release-notes">{release.changelog}</p>
                {installing ? (
                  <>
                    <progress max={100} value={progress} />
                    <div className="row">
                      {t("Подготовка установщика", "Preparing installer")} ·{" "}
                      {progress}%
                      <button
                        className="secondary ml-auto"
                        onClick={() => api.invoke("cancelLauncher", undefined)}
                      >
                        {t("Отмена", "Cancel")}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button
                      className="primary"
                      disabled={locked}
                      onClick={() => run("installLauncher", "download")}
                    >
                      <Download />
                      {t("Скачать и установить", "Download and install")}
                    </button>
                    <button
                      className="secondary"
                      disabled={locked}
                      onClick={() => run("installLauncher", "local")}
                    >
                      <FolderOpen />
                      {t("Выбрать скачанный EXE", "Choose downloaded EXE")}
                    </button>
                    <button
                      className="self-center"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(release.url);
                          T(t("Ссылка скопирована", "Link copied"));
                        } catch (e) {
                          notify(e);
                        }
                      }}
                    >
                      <Copy size={16} />
                      {t("Скопировать ссылку на EXE", "Copy installer URL")}
                    </button>
                    <small>
                      {t(
                        "После проверки файла потребуется подтверждение. Игровые профили сохранятся.",
                        "Confirm after verification. Your game profiles will be kept.",
                      )}
                    </small>
                  </>
                )}
              </>
            )}
            {modal === "banner" && (
              <>
                {" "}
                <div className="banner-grid">
                  {(["portrait", "knight", "custom"] as const)
                    .filter((id) => id !== "custom" || data.customBanner)
                    .map((id, i) => (
                      <button
                        key={id}
                        className="banner-option"
                        disabled={locked}
                        aria-pressed={id === banner}
                        onClick={() =>
                          id === banner
                            ? open("")
                            : run("save", {
                                ...selected,
                                banners: { ...s.banners, [s.active]: id },
                              })
                        }
                      >
                        <img
                          src={
                            id === "custom"
                              ? data.customBanner
                              : i
                                ? "./banner-knight.png"
                                : "./banner-portrait.jpg"
                          }
                          alt=""
                        />
                        <span>
                          {id === "custom"
                            ? data.animatedBanner
                              ? t("Анимация", "Animated")
                              : t("Свой", "Custom")
                            : i
                              ? t("Рыцарь", "Knight")
                              : t("Портрет", "Portrait")}
                          {id === banner && <Check size={17} />}
                        </span>
                      </button>
                    ))}
                </div>
                <button
                  className="primary"
                  disabled={locked}
                  onClick={() => run("art", "banner")}
                >
                  <Upload />
                  {t("Загрузить свой баннер", "Upload banner")}
                </button>
                <small>
                  PNG, JPG · 16 MB
                  <br />
                  GIF, MP4, WebM · 128 MB ·{" "}
                  {t(
                    "Первые 10 секунд по кругу, без звука",
                    "First 10 seconds on a silent loop",
                  )}
                </small>
              </>
            )}
            {modal === "profiles" &&
              data.profiles.map((x) => (
                <button
                  key={x.id}
                  disabled={locked}
                  className="secondary"
                  onClick={() => switchTo(x.id)}
                >
                  <Box />
                  {x.name}
                  {s.active === x.id && <Check className="ml-auto accent" />}
                </button>
              ))}
            {modal === "account" && (
              <>
                {s.accounts.map((a) => (
                  <div className="row account-item" key={a}>
                    {removing === a ? (
                      <>
                        <div className="grow truncate">
                          {t("Удалить", "Remove")} <strong>{a}</strong>?
                        </div>
                        <button
                          className="secondary"
                          disabled={locked}
                          onClick={() => remove("")}
                        >
                          {t("Нет", "No")}
                        </button>
                        <button
                          className="remove-confirm"
                          disabled={locked}
                          onClick={() => {
                            const accounts = s.accounts.filter((x) => x !== a);
                            run("save", {
                              ...s,
                              accounts,
                              nick: s.nick === a ? (accounts[0] ?? "") : s.nick,
                            });
                          }}
                        >
                          {t("Удалить", "Remove")}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="secondary grow"
                          disabled={locked}
                          onClick={() => {
                            remove("");
                            account(a);
                          }}
                        >
                          <Head name={a} />
                          {a}
                          {s.nick === a && <Check className="ml-auto accent" />}
                        </button>
                        <button
                          className="remove-nick"
                          title={t("Удалить ник ", "Remove nickname ") + a}
                          disabled={locked}
                          onClick={() => remove(a)}
                        >
                          <Trash2 size={18} />
                        </button>
                      </>
                    )}
                  </div>
                ))}
                {!s.accounts.length && (
                  <small>
                    {t(
                      "Добавьте ник для запуска Minecraft.",
                      "Add a nickname to launch Minecraft.",
                    )}
                  </small>
                )}
                <small>Offline · A–Z, a–z, 0–9, _ (3–16)</small>
                <div className="row">
                  <Head name={nick} />
                  <input
                    className="grow"
                    placeholder={t("Никнейм", "Nickname")}
                    value={nick}
                    onChange={(e) => N(e.target.value)}
                  />
                  <button
                    className="primary"
                    disabled={locked || !/^\w{3,16}$/.test(nick)}
                    onClick={() => account(nick)}
                  >
                    <ArrowRight />
                  </button>
                </div>
                <button disabled className="secondary">
                  <UserRound />
                  Microsoft OAuth · {t("Скоро", "Coming soon")}
                </button>
              </>
            )}
            {modal === "reset" && (
              <>
                <p>
                  {t(
                    "Моды и конфигурация будут заменены, включая ваши дополнения. Миры, скриншоты и серверы сохранятся.",
                    "Mods and configuration including custom additions will be replaced. Worlds, screenshots and servers will be kept.",
                  )}
                </p>
                <button
                  disabled={locked}
                  className="primary"
                  onClick={() => run("reset", undefined)}
                >
                  {t("Сбросить", "Reset")}
                </button>
              </>
            )}
            {modal === "create" && (
              <>
                <input
                  placeholder={t("Название", "Name")}
                  value={newP.name}
                  onChange={(e) => P({ ...newP, name: e.target.value })}
                />
                <select
                  value={newP.minecraftVersion}
                  onChange={(e) =>
                    P({
                      ...newP,
                      minecraftVersion: e.target.value,
                      loader: "Vanilla",
                      loaderVersion: "",
                    })
                  }
                >
                  {Object.keys(versions).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <select
                  value={newP.loader}
                  onChange={(e) =>
                    P({
                      ...newP,
                      loader: e.target.value as Profile["loader"],
                      loaderVersion:
                        versions[newP.minecraftVersion][e.target.selectedIndex],
                    })
                  }
                >
                  {loaders.map((l, i) => (
                    <option
                      key={l}
                      disabled={i > 0 && !versions[newP.minecraftVersion][i]}
                    >
                      {l}
                    </option>
                  ))}
                </select>
                {newP.loader !== "Vanilla" && (
                  <input
                    value={newP.loaderVersion}
                    onChange={(e) =>
                      P({ ...newP, loaderVersion: e.target.value })
                    }
                  />
                )}
                <button
                  className="primary"
                  disabled={locked || !newP.name.trim()}
                  onClick={() => run("create", newP)}
                >
                  {t("Создать", "Create")}
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {toastNode}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
