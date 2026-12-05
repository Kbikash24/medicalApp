import { createContext, useContext } from "react";

// Must match CONSENT_VERSION in backend/server.py
export const CONSENT_VERSION = "2026-12";

export const consentKey = (userId: string) =>
  `consent:${userId}:${CONSENT_VERSION}`;

export const ConsentContext = createContext<{ markAccepted: () => void }>({
  markAccepted: () => {},
});

export const useConsent = () => useContext(ConsentContext);
