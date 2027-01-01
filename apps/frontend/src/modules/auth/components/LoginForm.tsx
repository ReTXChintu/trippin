import { Flex, Grid } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Front } from "@/components/layout/Front";
import { useApkInfo } from "@/components/layout/useApkInfo";
import { Btn, Note, Sub, Title } from "@/components/ui/kit";
import { signInUrl } from "@/modules/auth/api/auth.api";
import { isInviteCallback, useCallbackUrl } from "./auth-callback";

/** Why the sign-in round trip came back without a session (`?error=` from the backend). */
const SIGN_IN_ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  expired: "The sign-in took too long. Please try again.",
  state: "That sign-in couldn’t be verified. Please try again.",
  nonce: "That sign-in couldn’t be verified. Please try again.",
  email_unverified: "A Trippin account already uses this email. Verify your email address in your account, then sign in again.",
  account_conflict: "This email belongs to a Trippin account that’s linked to a different sign-in.",
  missing_email: "Your account has no email address, and Trippin needs one.",
  unavailable: "The sign-in service can’t be reached right now. Try again in a moment.",
  not_configured: "Sign-in isn’t set up on this server yet.",
};

/** Signing in happens on the shared account's own page; this one only sends you there. */
export function LoginForm() {
  const [searchParams] = useSearchParams();
  const callback = useCallbackUrl();
  const invited = isInviteCallback(callback);
  const apk = useApkInfo();
  const [leaving, setLeaving] = useState(false);
  const errorCode = searchParams.get("error");
  const error = errorCode ? (SIGN_IN_ERRORS[errorCode] ?? "Sign-in failed. Please try again.") : null;

  // Coming back with the browser's Back button restores this page as it was, spinner and all.
  useEffect(() => {
    const reset = () => setLeaving(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <Front
      seed="front door"
      title="Plan the trip, not the group chat."
      sub="Places, stays and days on one map, the same for everyone who’s coming."
      action={
        apk && (
          <Btn as="a" href={apk.url} download="trippin.apk" variant="secondary" icon="phone" title={`Trippin for Android, version ${apk.version}`}>
            Get the app
          </Btn>
        )
      }
    >
      <Grid gap="16px" w="full" templateColumns="minmax(0, 1fr)">
        {invited && (
          <Note tone="sun" icon="crew">
            You’ve been invited to a trip. Sign in and you’ll come straight back to it.
          </Note>
        )}
        {error && (
          <Note tone="bad" icon="warn" role="alert">
            {error}
          </Note>
        )}
        <Title as="h2" size={28}>
          {invited ? "Sign in to join" : "Good to see you"}
        </Title>
        <Sub fontSize="15px">One account for Trippin, SpendLog and InFrame.</Sub>
        <Btn as="a" href={signInUrl(callback)} size="xl" w="full" isLoading={leaving} loadingText="One moment" onClick={() => setLeaving(true)}>
          {invited ? "Sign in and join the trip" : "Sign in"}
        </Btn>
        <Flex justify="center">
          <Sub textAlign="center">New here? The same button makes your account and brings you back.</Sub>
        </Flex>
      </Grid>
    </Front>
  );
}
