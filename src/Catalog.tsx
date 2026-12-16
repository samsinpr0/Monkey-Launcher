import { useState, useEffect } from "react";
import {
  Download,
  Search,
  Check,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ExternalLink,
  FolderOpen,
  LoaderCircle,
  Package,
  Sun,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import type { CatalogKind, Commands, Profile, State, Project } from "./types";
type Props = {
  profile: Profile;
  data: State;
  locked: boolean;
  t: (ru: string, en: string) => string;
  run: <A extends "installContent" | "curseSite" | "curseKey" | "add">(
    key: A,
    arg: Commands[A],
  ) => Promise<void>;
  profiles: () => void;
  library: (k: CatalogKind) => void;
};
export function Catalog({
  profile: p,
  data,
  locked,
  t,
  run,
  profiles,
  library,
}: Props) {
  const [kind, setKind] = useState<CatalogKind>("shaderpacks"),
    [provider, source] = useState<"curseforge" | "modrinth">(
      data.curseReady ? "curseforge" : "modrinth",
    );
  const [query, type] = useState(""),
    [page, turn] = useState(0),
    [list, set] = useState<Project[]>([]),
    [error, fail] = useState(""),
    [loading, load] = useState(false),
    [retry, refresh] = useState(0),
    [key, secret] = useState(""),
    [adding, busy] = useState("");
  const shader = kind === "shaderpacks",
    forge = provider === "curseforge",
    web = forge && !data.curseReady;
  const vanilla = !shader && p.loader === "Vanilla";
  const iris = data.mods.some((f) => /^iris[-_].*\.jar$/i.test(f));
  const website = (external: boolean) =>
    run("curseSite", { kind, query, external });
  useEffect(() => {
    let alive = true;
    set([]);
    fail("");
    load(!web && !vanilla);
    if (web || vanilla) return;
    const timer = setTimeout(
      () =>
        window.monkey
          .invoke("searchCatalog", {
            query: query.trim(),
            kind,
            provider,
            page,
            profile: p.id,
          })
          .then((rows) => {
            if (alive) set(rows);
          })
          .catch((e) => {
            if (alive) fail(String(e).replace(/^.*Error: /, ""));
          })
          .finally(() => {
            if (alive) load(false);
          }),
      300,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [page, query, kind, provider, web, retry, p.id, vanilla, data.curseReady]);
  return (
    <div className="catalog">
      <div className="row catalog-head">
        <button onClick={profiles}>
          {p.name} <ChevronDown size={16} />
        </button>
        <small>
          {p.loader} · {p.minecraftVersion}
        </small>
        <button className="secondary ml-auto" onClick={() => library(kind)}>
          <FolderOpen size={16} />
          {t("Установлено", "Installed")} · {data[kind].length}
        </button>
      </div>
      <div className="row catalog-tools">
        <div className="segments">
          {(["shaderpacks", "mods"] as const).map((k) => (
            <button
              key={k}
              aria-pressed={k === kind}
              onClick={() => {
                setKind(k);
                turn(0);
                type("");
              }}
            >
              {k === "mods" ? <Package size={17} /> : <Sun size={17} />}
              {k === "mods" ? t("Моды", "Mods") : t("Шейдеры", "Shaders")}
            </button>
          ))}
        </div>
        <label className="catalog-search">
          <Search size={17} />
          <input
            maxLength={100}
            onKeyDown={(e) => {
              if (e.key === "Enter" && web && !locked && !vanilla)
                website(false);
            }}
            value={query}
            onChange={(e) => {
              type(e.target.value);
              turn(0);
            }}
            placeholder={
              shader
                ? t("Поиск шейдеров", "Search shaders")
                : t("Поиск модов", "Search mods")
            }
          />
        </label>
        <select
          aria-label={t("Источник", "Provider")}
          value={provider}
          onChange={(e) => {
            source(e.target.value as typeof provider);
            turn(0);
          }}
        >
          <option value="curseforge">CurseForge</option>
          <option value="modrinth">Modrinth</option>
        </select>
      </div>
      {forge && (
        <div className="card forge-box">
          <div className="row">
            <strong>CurseForge</strong>
            <button
              className="primary ml-auto"
              disabled={locked || vanilla}
              onClick={() => website(false)}
            >
              {query
                ? t("Найти на сайте", "Search site")
                : t("Открыть каталог", "Browse site")}{" "}
              <ExternalLink size={15} />
            </button>
            <button disabled={locked} onClick={() => website(true)}>
              {t("В браузере", "In browser")}
            </button>
            <button disabled={locked} onClick={() => run("add", kind)}>
              {t("Из файла", "From file")}
            </button>
          </div>
          {web && (
            <small>
              {t(
                "На сайте выберите проект и нажмите Download. Проверьте версию и загрузчик, затем подтвердите установку. Если сайт не открывается, скачайте файл в браузере и нажмите «Из файла».",
                "Select Download on CurseForge, check compatibility and confirm. If the site is unavailable, use your browser and import the file.",
              )}
            </small>
          )}
          {web && !vanilla && (
            <div className="quick-search">
              {(shader
                ? ["Complementary", "BSL Shaders", "Photon", "Solas Shader"]
                : ["Sodium", "Iris", "JourneyMap", "JEI"]
              ).map((name) => (
                <button
                  key={name}
                  disabled={locked}
                  onClick={() => {
                    type(name);
                    run("curseSite", { kind, query: name, external: false });
                  }}
                >
                  <Search size={13} />
                  {name}
                </button>
              ))}
            </div>
          )}
          <details>
            <summary>
              <KeyRound size={14} />
              {t(
                "Поиск в лаунчере · ключ CurseForge API",
                "In-app search · CurseForge API key",
              )}
            </summary>
            <div className="row">
              <input
                type="password"
                autoComplete="off"
                maxLength={512}
                placeholder="CurseForge API key"
                value={key}
                onChange={(e) => secret(e.target.value)}
              />
              <button
                disabled={locked || !key.trim()}
                onClick={() => {
                  run("curseKey", key.trim());
                  secret("");
                }}
              >
                {t("Сохранить", "Save")}
              </button>
              {data.curseReady && (
                <button disabled={locked} onClick={() => run("curseKey", "")}>
                  {t("Удалить", "Remove")}
                </button>
              )}
            </div>
            <small>
              {t(
                "Личный ключ хранится в зашифрованном виде на этом ПК. Modrinth доступен без ключа.",
                "Personal key encrypted on this PC. Modrinth works without a key.",
              )}
            </small>
          </details>
        </div>
      )}
      <div className="row catalog-meta">
        <small>
          {vanilla
            ? t(
                "Для модов выберите профиль с загрузчиком.",
                "Choose a modded profile.",
              )
            : shader
              ? iris
                ? t(
                    "Iris установлен · Выберите шейдер в настройках графики Minecraft.",
                    "Iris installed · Select a shader in Minecraft video settings.",
                  )
                : t(
                    "Для шейдеров нужен Iris или совместимый мод.",
                    "Shaders require Iris or a compatible mod.",
                  )
              : t(
                  "Проверьте зависимости модов. Дополнительные библиотеки устанавливаются отдельно.",
                  "Check mod dependencies. Install required libraries separately.",
                )}
        </small>
        {!forge && (
          <button
            className="ml-auto"
            onClick={() => {
              source("curseforge");
              turn(0);
            }}
          >
            CurseForge <ArrowRight size={14} />
          </button>
        )}
      </div>
      {web && !vanilla && (
        <button
          className="secondary"
          onClick={() => {
            source("modrinth");
            turn(0);
          }}
        >
          {t(
            "Установка в один клик через Modrinth",
            "One-click installs with Modrinth",
          )}{" "}
          <ArrowRight size={15} />
        </button>
      )}
      {loading && (
        <div className="catalog-status">
          <LoaderCircle className="animate-spin" />
          {t("Ищем совместимые проекты…", "Finding compatible projects…")}
        </div>
      )}
      {error && (
        <div className="catalog-status">
          <small>{error}</small>
          <button onClick={() => refresh(retry + 1)}>
            <RefreshCw size={16} />
            {t("Повторить", "Retry")}
          </button>
        </div>
      )}
      {!web && !vanilla && !loading && !error && (
        <>
          {!list.length && (
            <div className="catalog-status">
              {t("Совместимых проектов не найдено", "No matching projects")}
            </div>
          )}
          <div className="project-list">
            {list.map((x) => {
              const installed = data.installed[provider + ":" + x.id];
              const norm = (s: string) =>
                s.toLowerCase().replace(/[^a-z0-9]/g, "");
              const match = data[kind].find((f) =>
                [x.slug, x.title].some(
                  (s) =>
                    norm(s).length >= 3 &&
                    norm(
                      f.split(/[-_ ](?=v?\d|neoforge|fabric|forge|mc\d)/i)[0],
                    ) === norm(s),
                ),
              );
              const have = installed || match;
              return (
                <article key={x.id} className="card project">
                  <div className="project-logo">
                    {shader ? <Sun /> : <Package />}
                    {x.image && (
                      <img
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        src={x.image}
                        onError={(e) =>
                          (e.currentTarget.style.display = "none")
                        }
                      />
                    )}
                  </div>
                  <div className="project-info">
                    <strong title={x.title}>{x.title}</strong>
                    <small>
                      {x.author} ·{" "}
                      {Intl.NumberFormat(data.settings.lang, {
                        notation: "compact",
                        maximumFractionDigits: 1,
                      }).format(x.downloads)}{" "}
                      ↓
                    </small>
                  </div>
                  <p title={x.summary}>{x.summary}</p>
                  <button
                    disabled={locked || !!have}
                    className={have ? "secondary" : "primary"}
                    title={have || x.title}
                    onClick={async () => {
                      busy(x.id);
                      try {
                        await run("installContent", {
                          kind,
                          provider,
                          profile: p.id,
                          id: x.id,
                        });
                      } finally {
                        busy("");
                      }
                    }}
                  >
                    {have ? (
                      <Check size={16} />
                    ) : adding === x.id ? (
                      <LoaderCircle className="animate-spin" size={16} />
                    ) : (
                      <Download size={16} />
                    )}
                    {have
                      ? t("В профиле", "Installed")
                      : adding === x.id
                        ? t("Установка…", "Installing…")
                        : t("Установить", "Install")}
                  </button>
                </article>
              );
            })}
          </div>
          <div className="row justify-center">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              <ArrowLeft size={16} />
            </button>
            {page + 1}
            <button
              disabled={list.length < 12 || page === 99}
              onClick={() => turn(page + 1)}
            >
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
