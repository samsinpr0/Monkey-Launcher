import React, { useEffect, useRef } from "react";
type Props = {
  src?: string;
  video?: string;
  motion: boolean;
  className?: string;
  style?: React.CSSProperties;
};
export function BannerMedia({ src, video, motion, className, style }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let visible = true;
    const sync = () => {
      if (document.hidden || !visible) el.pause();
      else void el.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      el.pause();
    };
  }, [video, motion]);
  if (!video || !motion)
    return <img className={className} style={style} alt="" src={src} />;
  return (
    <video
      ref={ref}
      className={className}
      style={style}
      poster={src}
      src={video}
      loop
      muted
      playsInline
      disablePictureInPicture
      aria-hidden="true"
    />
  );
}
