import { useState, useEffect } from "react";
import type { Transfer } from "./types";

export function TransferPanel({
  detail: d,
  en,
  label,
  percent,
}: {
  detail: Transfer;
  en: boolean;
  label: string;
  percent: number;
}) {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    setStale(false);
    const timer = setTimeout(() => setStale(true), 5000);
    return () => clearTimeout(timer);
  }, [d]);
  const t = (ru: string, eng: string) => (en ? eng : ru);
  const source =
    d.source === "bundle"
      ? t("Из установщика", "Bundled files")
      : d.source === "disk"
        ? t("На компьютере", "Local files")
        : d.source;
  const n = d.seconds;
  const duration =
    n === null || stale
      ? t("Расчёт времени…", "Estimating…")
      : n === 0
        ? t("Готово", "Done")
        : t("Осталось ≈ ", "Left ≈ ") +
          (n >= 60 ? Math.floor(n / 60) + t(" мин ", " min ") : "") +
          (n % 60) +
          t(" с", " s");
  const mb = Math.max(d.done, d.total) >= 1000000;
  const format = (n: number) =>
    d.unit === "files"
      ? String(n)
      : (n / (mb ? 1000000 : 1000)).toLocaleString(en ? "en-US" : "ru-RU", {
          maximumFractionDigits: 1,
        });
  return (
    <div className="transfer">
      <div>
        <strong>
          {label} {d.total > 0 && <b>{percent}%</b>}
        </strong>
        <span>
          {d.total > 0 && percent === 100 ? t("Готово", "Done") : duration}
        </span>
      </div>
      <progress
        aria-label={label}
        max={100}
        value={d.total > 0 ? percent : undefined}
      />
      <div>
        <span title={source}>{source}</span>
        <span>
          {format(d.done)}
          {d.total > 0 && " / " + format(d.total)}{" "}
          {d.unit === "files"
            ? t("файлов", "files")
            : mb
              ? t("МБ", "MB")
              : t("КБ", "KB")}
        </span>
      </div>
    </div>
  );
}
