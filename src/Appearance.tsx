import React from "react";
import { BannerMedia } from "./BannerMedia";
import {
  Check,
  Upload,
  RotateCcw,
  ImageIcon,
  Palette,
  Monitor,
} from "lucide-react";
import type { Commands, State, Settings } from "./types";

function color(accent: Settings["accent"]) {
  return accent === "green"
    ? "#22c55e"
    : accent === "gold"
      ? "#f59e0b"
      : accent;
}
export function accentVars(accent: Settings["accent"]) {
  const a = color(accent);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  return {
    "--a": a,
    "--ink": r * 0.299 + g * 0.587 + b * 0.114 > 143 ? "#08150d" : "white",
    "--bright": "color-mix(in srgb, " + a + " 67%,white)",
    "--tint": a + "25",
  } as React.CSSProperties;
}
type Props = {
  data: State;
  selected: Settings;
  patch: (s: Partial<Settings>) => void;
  locked: boolean;
  t: (ru: string, en: string) => string;
  save: () => void;
  art: (kind: Commands["art"]) => void;
  openBanner: () => void;
  dirty: boolean;
};
export function Appearance({
  data,
  selected: s,
  patch,
  locked,
  t,
  save,
  art,
  openBanner,
  dirty,
}: Props) {
  const themes = {
    modern: t("Современный", "Modern"),
    xp: "Windows XP",
    vista: "Windows Vista",
    retro: t("Ретро", "Retro"),
    frost: t("Полярная ночь", "Polar night"),
    snow: t("Снежное утро", "Snow morning"),
  };
  const banner = s.banners[s.active];
  const custom = banner === "custom" && !!data.customBanner;
  const src = custom
    ? data.customBanner
    : banner === "portrait"
      ? "./banner-portrait.jpg"
      : "./banner-knight.png";
  return (
    <>
      <div className="row theme-actions">
        <h3>
          <Monitor />
          {t("Стиль лаунчера", "Launcher style")}
        </h3>
        <button
          className="ml-auto"
          disabled={locked}
          onClick={() =>
            patch({
              gradient: false,
              gradientEnd: "#3b82f6",
              gradientAngle: 120,
              font: "auto",
              wallpaper: false,
              theme: "modern",
              accent: "green",
              position: 50,
              shade: 0,
              fit: "cover",
              motion: true,
            })
          }
        >
          <RotateCcw size={16} />
          {t("Сбросить стиль", "Reset style")}
        </button>
        <button className="primary" disabled={!dirty || locked} onClick={save}>
          <Check />
          {t("Сохранить", "Save")}
        </button>
      </div>
      <div className="theme-grid">
        {(Object.keys(themes) as Array<keyof typeof themes>).map((id) => (
          <button
            key={id}
            className="theme-choice"
            aria-pressed={s.theme === id}
            onClick={() => patch({ theme: id })}
          >
            <div className={"sample " + id}>
              <div />
              <span />
              <b />
              <em />
            </div>
            <span>
              {themes[id]}
              {s.theme === id && <Check size={16} />}
            </span>
          </button>
        ))}
      </div>
      <div className="card row palette">
        <Palette size={20} />
        {t("Акцент", "Accent")}
        {(
          ["green", "gold", "#4a9bff", "#b08aff", "#ff7099", "#21d7d2"] as const
        ).map((x) => (
          <button
            key={x}
            title={color(x)}
            style={{ background: color(x) }}
            className="swatch"
            aria-pressed={color(s.accent) === color(x)}
            onClick={() => patch({ accent: x })}
          />
        ))}
        <input
          aria-label={t("Свой цвет", "Custom color")}
          type="color"
          value={color(s.accent)}
          onChange={(e) =>
            patch({ accent: e.target.value as Settings["accent"] })
          }
        />
        <label className="ml-auto row">
          <input
            type="checkbox"
            checked={s.motion}
            onChange={(e) => patch({ motion: e.target.checked })}
          />
          {t("Анимации", "Animations")}
        </label>
      </div>
      <div className="card row blend">
        <label className="row">
          <input
            type="checkbox"
            checked={s.gradient}
            onChange={(e) => patch({ gradient: e.target.checked })}
          />
          {t("Градиент", "Gradient")}
        </label>
        <input
          type="color"
          aria-label={t("Первый цвет", "First color")}
          value={color(s.accent)}
          onChange={(e) =>
            patch({
              gradient: true,
              accent: e.target.value as Settings["accent"],
            })
          }
        />
        <div className="blend-strip" />
        <input
          type="color"
          aria-label={t("Второй цвет", "Second color")}
          value={s.gradientEnd}
          onChange={(e) =>
            patch({ gradient: true, gradientEnd: e.target.value })
          }
        />
        <input
          type="range"
          min={0}
          max={360}
          aria-label={t("Угол", "Angle")}
          value={s.gradientAngle}
          onChange={(e) =>
            patch({ gradient: true, gradientAngle: +e.target.value })
          }
        />
        <span>{s.gradientAngle}°</span>
      </div>
      <div className="row appearance-font">
        <label className="row">
          {t("Шрифт", "Font")}
          <select
            value={s.font}
            onChange={(e) =>
              patch({ font: e.target.value as Settings["font"] })
            }
          >
            <option value="auto">{t("Как в теме", "Theme default")}</option>
            <option value="manrope">Manrope</option>
            <option value="tahoma">Tahoma</option>
            <option value="segoe">Segoe UI</option>
            <option value="consolas">Consolas</option>
            {Object.entries({
              inter: "Inter",
              rubik: "Rubik",
              montserrat: "Montserrat",
              nunito: "Nunito",
              comfortaa: "Comfortaa",
              "jetbrains-mono": "JetBrains Mono",
            }).map(([id, name]) => (
              <option
                key={id}
                value={id}
                style={{ fontFamily: name + " Variable" }}
              >
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="row ml-auto">
          <input
            type="checkbox"
            checked={s.wallpaper}
            onChange={(e) => patch({ wallpaper: e.target.checked })}
          />
          {t("Размытый баннер на фоне", "Blurred banner background")}
        </label>
      </div>
      <section className="card form artwork">
        <div className="row">
          <img
            width={48}
            className="rounded-xl"
            src={data.icon || "./icon.png"}
          />
          <div className="grow">
            <h3>{t("Иконка лаунчера", "Launcher icon")}</h3>
            <small>PNG, JPG, ICO · 16 MB</small>
          </div>
          {data.icon && (
            <button disabled={locked} onClick={() => art("resetIcon")}>
              <RotateCcw size={16} />
              {t("Вернуть", "Reset")}
            </button>
          )}
          <button
            className="secondary"
            disabled={locked}
            onClick={() => art("icon")}
          >
            <Upload />
            {t("Выбрать файл", "Choose file")}
          </button>
        </div>
        <div className="row">
          <h3>
            <ImageIcon />
            {t("Баннер сборки", "Pack banner")}
          </h3>
          <button className="ml-auto" disabled={locked} onClick={openBanner}>
            {t("Галерея", "Gallery")}
          </button>
          <button
            className="secondary"
            disabled={locked}
            onClick={() => art("banner")}
          >
            <Upload />
            {t("Загрузить", "Upload")}
          </button>
        </div>
        <small>
          PNG, JPG · 16 MB &nbsp; / &nbsp; GIF, MP4, WebM · 128 MB ·{" "}
          {t(
            "Первые 10 секунд по кругу, без звука",
            "First 10 seconds on a silent loop",
          )}
        </small>
        <div className="art-controls">
          <div className="art-preview">
            <BannerMedia
              src={src}
              video={custom ? data.animatedBanner : undefined}
              motion={s.motion}
              style={{
                objectFit: custom
                  ? s.fit
                  : banner === "portrait"
                    ? "contain"
                    : "cover",
                objectPosition:
                  custom && s.fit === "cover"
                    ? "center " + s.position + "%"
                    : "right center",
                filter: "brightness(" + (100 - s.shade) + "%)",
              }}
            />
          </div>
          <div>
            {custom && (
              <>
                <select
                  className="w-full"
                  value={s.fit}
                  onChange={(e) =>
                    patch({ fit: e.target.value as Settings["fit"] })
                  }
                >
                  <option value="cover">{t("Заполнить", "Fill")}</option>
                  <option value="contain">
                    {t("Вместить целиком", "Fit")}
                  </option>
                </select>
                {s.fit === "cover" && (
                  <label>
                    {t("По вертикали", "Vertical position")}
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={s.position}
                      onChange={(e) => patch({ position: +e.target.value })}
                    />
                  </label>
                )}
              </>
            )}
            <label>
              {t("Затемнение", "Dimming")} · {s.shade}%
              <input
                type="range"
                min={0}
                max={80}
                value={s.shade}
                onChange={(e) => patch({ shade: +e.target.value })}
              />
            </label>
          </div>
        </div>
        <small>
          {t(
            "Картинки сохраняются сразу. Чтобы применить стиль и параметры, нажмите «Сохранить».",
            "Images save immediately. Click Save to apply the style and controls.",
          )}
        </small>
      </section>
    </>
  );
}
