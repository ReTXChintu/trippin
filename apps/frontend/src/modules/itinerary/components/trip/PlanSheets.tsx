import { useEffect } from "react";
import { AddSheet } from "./sheets/AddSheet";
import { AskSheet } from "./sheets/AskSheet";
import { ChangeDaySheet } from "./sheets/ChangeDaySheet";
import { MoreSheet } from "./sheets/MoreSheet";
import { MoveSheet } from "./sheets/MoveSheet";
import { PlaceSheet } from "./sheets/PlaceSheet";
import { SettingsSheet } from "./sheets/SettingsSheet";
import { StopSheet } from "./sheets/StopSheet";
import { SummarySheet } from "./sheets/SummarySheet";
import { SwapSheet } from "./sheets/SwapSheet";
import { TimeSheet } from "./sheets/TimeSheet";
import { usePlan } from "./usePlan";

/** Whatever is open at the side of the page. */
export function PlanSheets() {
  const { sheet, openSheet, find } = usePlan();
  const gone = sheet && "stopId" in sheet && !find(sheet.stopId);
  // Someone else took the stop out while its sheet was open.
  useEffect(() => {
    if (gone) openSheet(null);
  }, [gone, openSheet]);
  if (!sheet || gone) return null;
  switch (sheet.t) {
    case "stop":
      return <StopSheet key={sheet.stopId} stopId={sheet.stopId} />;
    case "swap":
      return <SwapSheet key={sheet.stopId} stopId={sheet.stopId} />;
    case "move":
      return <MoveSheet key={sheet.stopId} stopId={sheet.stopId} />;
    case "time":
      return <TimeSheet key={sheet.stopId} stopId={sheet.stopId} />;
    case "place":
      return <PlaceSheet key={sheet.placeId} placeId={sheet.placeId} />;
    case "about":
      return <PlaceSheet key={sheet.placeId} placeId={sheet.placeId} about day={sheet.day} />;
    case "add":
      return <AddSheet day={sheet.day} slot={sheet.slot} beforeId={sheet.beforeId} afterId={sheet.afterId} />;
    case "change":
      return <ChangeDaySheet day={sheet.day} />;
    case "more":
      return <MoreSheet />;
    case "ask":
      return <AskSheet />;
    case "summary":
      return <SummarySheet />;
    case "settings":
      return <SettingsSheet />;
  }
}
