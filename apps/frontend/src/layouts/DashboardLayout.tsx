import { Outlet, useMatch } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { AskTrippin } from "@/modules/assistant/AskTrippin";

export function DashboardLayout() {
  // A trip's own page has its own: it knows the plan, and where there is room.
  const match = useMatch("/trips/:id");
  const onTrip = Boolean(match && match.params.id !== "new");
  return (
    <AppLayout>
      <Outlet />
      {!onTrip && <AskTrippin />}
    </AppLayout>
  );
}
