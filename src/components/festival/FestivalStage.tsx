"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { showsOn, type FestivalTheme } from "@/lib/festival-theme";
import { festivalVars } from "./FestivalBanner";
import { FestivalFalling, FestivalGarland, FestivalPattern, FestivalWatermark } from "./FestivalDecor";
import { FestivalPopup } from "./FestivalPopup";
import { useLiveTheme } from "./useLiveTheme";

export interface FestivalStageProps {
  themes: FestivalTheme[];
  builtAt: number;
  /** Ready WhatsApp link per theme id. */
  whatsapp: Record<string, string | null>;
}

const FLAGS = ["festCards", "festText", "festMotion", "festHeadings", "festLine", "festFoot", "festTint", "festButtons"] as const;

/** Everything festive except the banner. Loaded after the page is ready (LazyFestival). */
export function FestivalStage({ themes, builtAt, whatsapp }: FestivalStageProps) {
  const pathname = usePathname();
  const theme = useLiveTheme(themes, builtAt);

  // Cards, headings and colours: switches on <html>, styled in globals.css. Colours and shadows
  // only, so switching them on never moves the page.
  useEffect(() => {
    if (!theme || !showsOn(theme.style.where, pathname, theme.pages)) return;
    const root = document.documentElement;
    const s = theme.style;
    const vars = festivalVars(theme) as Record<string, string>;
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    if (s.cards !== "none") root.dataset.festCards = s.cards;
    if (s.cardText !== "none") root.dataset.festText = s.cardText;
    if (s.cardMotion !== "none") root.dataset.festMotion = s.cardMotion;
    if (s.headings !== "none") root.dataset.festHeadings = s.headings;
    if (s.headerLine) root.dataset.festLine = "true";
    if (s.footerLine) root.dataset.festFoot = "true";
    if (s.pageTint) root.dataset.festTint = "true";
    if (s.buttons) root.dataset.festButtons = "true";
    return () => {
      for (const k of Object.keys(vars)) root.style.removeProperty(k);
      for (const f of FLAGS) delete root.dataset[f];
    };
  }, [theme, pathname]);

  if (!theme) return null;
  const on = (where: FestivalTheme["style"]["where"]) => showsOn(where, pathname, theme.pages);
  const slot = document.getElementById("festival-garland");
  const decor = on(theme.decor.where);
  return (
    <>
      {on(theme.style.where) && <FestivalPattern theme={theme} />}
      {decor && slot && createPortal(<FestivalGarland theme={theme} />, slot)}
      {decor && theme.decor.falling !== "none" && <FestivalFalling key={theme.id} theme={theme} />}
      {theme.watermark.show && on(theme.watermark.where) && <FestivalWatermark theme={theme} />}
      {theme.popup.show && on(theme.popup.where) && <FestivalPopup key={theme.id} theme={theme} whatsappUrl={whatsapp[theme.id] ?? null} />}
    </>
  );
}
