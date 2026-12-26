/** Settings shared by the browser and the server. Error reports leave for another company, so they carry no personal data. */
export const errorTracking = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  // Sentry collects all of these unless told not to.
  dataCollection: {
    userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false,
    databaseQueryData: false, stackFrameVariables: false,
  },
  beforeSend: scrub,
};

/**
 * Removes what must not leave the site. Whoever has a client link can open the quotation, and whoever has an
 * emailed token can use it, so both count as secrets.
 */
export function scrub<T extends object>(event: T): T {
  // Sentry's own notes are not sent, and cannot be turned into text.
  const { sdkProcessingMetadata, ...rest } = event as { sdkProcessingMetadata?: unknown };
  const text = JSON.stringify(rest)
    .replace(/q_[a-z0-9]{12,}/g, "q_[hidden]")
    .replace(/((?:token|payment|reference|next)=)[^&"\\\s]+/g, "$1[hidden]")
    .replace(/(\/invitations\/)[\w-]+/g, "$1[hidden]")
    .replace(/(mongodb(?:\+srv)?:\/\/)[^"\s]+/g, "$1[hidden]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]");
  return { ...JSON.parse(text), sdkProcessingMetadata } as T;
}
