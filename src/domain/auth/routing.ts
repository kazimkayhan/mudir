const PUBLIC_PATHS = new Set([
  "/welcome",
  "/login",
  "/reset-password",
  "/setup",
]);

interface AuthRouteInput {
  authed: boolean;
  hasUsers: boolean;
  onboardingCompleted: boolean;
  pathname: string;
  welcomeDone: boolean;
}

export function resolveAuthRedirect(input: AuthRouteInput): string | null {
  const { authed, hasUsers, onboardingCompleted, pathname, welcomeDone } =
    input;

  if (!welcomeDone && pathname !== "/welcome") {
    return "/welcome";
  }

  if (welcomeDone && !hasUsers && pathname !== "/setup") {
    return "/setup";
  }

  if (!(authed || PUBLIC_PATHS.has(pathname))) {
    return "/login";
  }

  if (authed && !onboardingCompleted && pathname !== "/setup") {
    return "/setup";
  }

  if (
    authed &&
    onboardingCompleted &&
    (pathname === "/login" ||
      pathname === "/reset-password" ||
      pathname === "/setup" ||
      pathname === "/welcome")
  ) {
    return "/dashboard";
  }

  return null;
}
