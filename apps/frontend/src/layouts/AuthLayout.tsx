import { Outlet } from "react-router-dom";

/** Pages for people who aren’t signed in yet. Each brings its own frame. */
export function AuthLayout() {
  return <Outlet />;
}
