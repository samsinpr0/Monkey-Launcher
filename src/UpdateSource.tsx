import React from "react";
import { CloudDownload, RefreshCw } from "lucide-react";
import type { Settings } from "./types";

type Props = {
  launcher?: string;
  value: Settings["updates"];
  onChange: (source: Settings["updates"]) => void;
  save: () => void;
  busy: boolean;
  owner: boolean;
  t: (ru: string, en: string) => string;
};
export function UpdateSource({
  launcher,
  value,
  onChange,
  save,
  busy,
  owner,
  t,
}: Props) {
  const { source } = value;
  const file = launcher ? "launcher-manifest.json" : "modpack-manifest.json";
  const custom = source === "drive" || source === "https";
  const enabled = custom || (source === "default" && owner);
  return (
    <section className="card form source-settings">
      <h3>
        <CloudDownload />
        {launcher
          ? t("Обновления лаунчера", "Launcher updates") + " · v" + launcher
          : t("Обновления Monkey Pack", "Monkey Pack updates")}
      </h3>
      <div className="row">
        <select
          className="grow"
          aria-label={t("Источник обновлений", "Update source")}
          value={source}
          onChange={(e) =>
            onChange({
              ...value,
              source: e.target.value as Settings["updates"]["source"],
            })
          }
        >
          <option value="default">
            {t("Источник владельца", "Owner default")}
          </option>
          <option value="drive">Google Drive</option>
          <option value="https">HTTPS / GitHub</option>
          <option value="off">
            {t("Отключить обновления", "Disable updates")}
          </option>
        </select>
        <button
          className="primary"
          disabled={busy || (custom && !value[source].trim())}
          onClick={save}
        >
          <RefreshCw size={17} />
          {enabled
            ? t("Сохранить и проверить", "Save & check")
            : t("Сохранить", "Save")}
        </button>
      </div>
      {custom ? (
        <>
          <input
            type="text"
            spellCheck={false}
            aria-label={file}
            maxLength={4096}
            value={value[source]}
            onChange={(e) => onChange({ ...value, [source]: e.target.value })}
            placeholder={
              source === "drive"
                ? t(
                    "Ссылка на файл Google Диска или его ID",
                    "Google Drive file URL or ID",
                  )
                : "https://…/" + file
            }
          />
          <small>
            {source === "drive"
              ? t(
                  "Укажите публичный файл " +
                    file +
                    ". Нужен доступ на скачивание без входа. Папка или ZIP не подойдут.",
                  "Use a public " +
                    file +
                    " file downloadable without sign-in. Folders and ZIPs are unsupported.",
                )
              : t(
                  "Прямая ссылка на " + file + ".",
                  "Direct URL to " + file + ".",
                )}{" "}
            {launcher
              ? t(
                  "Установщик должен соответствовать подписанному манифесту издателя.",
                  "The installer must match the signed publisher manifest.",
                )
              : t(
                  "Используйте только доверенный источник — моды запускаются на вашем компьютере.",
                  "Only use trusted sources. Mods run on your computer.",
                )}
          </small>
        </>
      ) : (
        <small>
          {source === "off"
            ? t(
                "Автоматическая проверка отключена.",
                "Automatic checks are disabled.",
              )
            : owner
              ? t(
                  "Адрес задан в конфигурации лаунчера.",
                  "Using the address in the launcher configuration.",
                )
              : t(
                  "Владелец пока не указал адрес. Можно выбрать Google Drive или HTTPS.",
                  "No default address yet. Choose Google Drive or HTTPS.",
                )}
        </small>
      )}
    </section>
  );
}

