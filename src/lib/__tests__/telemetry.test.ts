import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TELEMETRY_EVENTS,
  isTelemetryEvent,
  normalizeTelemetryPath,
  referrerHost,
  sanitizeAttribution,
  sanitizeProps,
  track,
  truncate,
} from "@/lib/telemetry";

describe("event allowlist", () => {
  it("accepts every declared event and nothing else", () => {
    for (const event of TELEMETRY_EVENTS) expect(isTelemetryEvent(event)).toBe(true);
    expect(isTelemetryEvent("drop_table")).toBe(false);
    expect(isTelemetryEvent("")).toBe(false);
    expect(isTelemetryEvent(42)).toBe(false);
    expect(isTelemetryEvent(null)).toBe(false);
  });

  it("has no duplicates", () => {
    expect(new Set(TELEMETRY_EVENTS).size).toBe(TELEMETRY_EVENTS.length);
  });
});

describe("sanitizeProps", () => {
  it("drops keys that could carry personal data", () => {
    const out = sanitizeProps({
      email: "a@b.co",
      userEmail: "a@b.co",
      displayName: "Ana",
      wineId: "w1",
      wine_name: "Malbec",
      accessToken: "t",
      message: "hola",
      userNote: "n",
      cta: "primary",
    });
    expect(out).toEqual({ cta: "primary" });
  });

  it("keeps only primitives and truncates strings to 80 chars", () => {
    const out = sanitizeProps({
      long: "x".repeat(200),
      count: 3,
      ok: false,
      none: null,
      nested: { a: 1 },
      list: [1, 2],
      fn: () => 1,
      inf: Number.POSITIVE_INFINITY,
      nan: Number.NaN,
      undef: undefined,
    });
    expect(out).toEqual({ long: "x".repeat(80), count: 3, ok: false, none: null });
  });

  it("ignores non-object input and caps the number of keys", () => {
    expect(sanitizeProps(null)).toEqual({});
    expect(sanitizeProps("cta")).toEqual({});
    expect(sanitizeProps([1, 2])).toEqual({});
    const many = Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [`k${i}`, i])
    );
    expect(Object.keys(sanitizeProps(many))).toHaveLength(20);
  });
});

describe("attribution helpers", () => {
  it("keeps known UTM keys, ref and referrer only", () => {
    expect(
      sanitizeAttribution({
        utm_source: " whatsapp ",
        utm_campaign: "wine",
        ref: "ana",
        referrer: "l.instagram.com",
        utm_medium: 5,
        other: "x",
      })
    ).toEqual({
      utm_source: "whatsapp",
      utm_campaign: "wine",
      ref: "ana",
      referrer: "l.instagram.com",
    });
    expect(sanitizeAttribution({ other: "x" })).toBeNull();
    expect(sanitizeAttribution("utm")).toBeNull();
  });

  it("masks public cellar handles and strips query strings", () => {
    expect(normalizeTelemetryPath("/u/ricardo")).toBe("/u/:handle");
    expect(normalizeTelemetryPath("/u/ricardo/x?email=a@b.co#h")).toBe("/u/:handle/x");
    expect(normalizeTelemetryPath("/registro?codigo=ABC")).toBe("/registro");
  });

  it("keeps only external referrer hosts", () => {
    expect(referrerHost("https://l.instagram.com/x?u=me", "cavatale.com")).toBe(
      "l.instagram.com"
    );
    expect(referrerHost("https://cavatale.com/cava", "cavatale.com")).toBeNull();
    expect(referrerHost("not a url")).toBeNull();
    expect(referrerHost("")).toBeNull();
  });

  it("truncates", () => {
    expect(truncate("abc", 2)).toBe("ab");
    expect(truncate("abc")).toBe("abc");
  });
});

describe("track", () => {
  const sendBeacon = vi.fn(() => true);

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    sendBeacon.mockClear();
    vi.stubGlobal("window", { location: { pathname: "/", search: "", hostname: "cavatale.com" } });
    vi.stubGlobal("document", { documentElement: { lang: "en" }, referrer: "" });
    vi.stubGlobal("localStorage", new Map() as unknown as Storage);
    vi.stubGlobal("sessionStorage", {
      getItem: () => "{}",
      setItem: () => {},
      removeItem: () => {},
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is a no-op when Do Not Track is on", () => {
    vi.stubGlobal("navigator", { doNotTrack: "1", sendBeacon });
    track("landing_view");
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("is a no-op in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubGlobal("navigator", { doNotTrack: "0", sendBeacon });
    track("landing_view");
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("sends allowlisted events once per second", () => {
    vi.stubGlobal("navigator", { doNotTrack: "0", sendBeacon });
    track("cta_clicked", { cta: "signin", email: "a@b.co" });
    track("cta_clicked", { cta: "signin" });
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0]).toEqual(["/api/events", expect.any(Blob)]);
  });

  it("ignores events outside the allowlist", () => {
    vi.stubGlobal("navigator", { doNotTrack: "0", sendBeacon });
    track("not_an_event" as never);
    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
