import { describe, expect, it } from "vitest";
import {
  PUBLIC_HANDLE_MAX,
  PUBLIC_HANDLE_MIN,
  buildPublicCellarPath,
  buildPublicCellarUrl,
  isValidPublicHandle,
  normalizePublicHandle,
  publicHandleValidationError,
} from "@/lib/public-handle";

const INVALID_CHARS =
  "Solo letras minúsculas, números, _ o - (sin empezar ni terminar con - o _).";

describe("normalizePublicHandle", () => {
  it("trims, lowercases and strips leading @ signs", () => {
    expect(normalizePublicHandle("  Ricardo ")).toBe("ricardo");
    expect(normalizePublicHandle("@Ana")).toBe("ana");
    expect(normalizePublicHandle("@@ana_m")).toBe("ana_m");
    expect(normalizePublicHandle("ana@x")).toBe("ana@x");
    expect(normalizePublicHandle("")).toBe("");
  });
});

describe("publicHandleValidationError", () => {
  it("accepts valid handles (after normalization)", () => {
    for (const ok of ["ricardo", "abc", "@Ana_M-2", "a1-b2_c3", "x".repeat(PUBLIC_HANDLE_MAX)]) {
      expect(publicHandleValidationError(ok)).toBeNull();
    }
  });

  it("asks for a handle when empty", () => {
    expect(publicHandleValidationError("")).toBe("Elige un handle (ej. ricardo).");
    expect(publicHandleValidationError("  @ ")).toBe("Elige un handle (ej. ricardo).");
  });

  it("enforces the length bounds", () => {
    expect(PUBLIC_HANDLE_MIN).toBe(3);
    expect(PUBLIC_HANDLE_MAX).toBe(24);
    expect(publicHandleValidationError("ab")).toBe("Mínimo 3 caracteres.");
    expect(publicHandleValidationError("@ab")).toBe("Mínimo 3 caracteres.");
    expect(publicHandleValidationError("x".repeat(25))).toBe("Máximo 24 caracteres.");
  });

  it("rejects invalid characters and leading/trailing - or _", () => {
    for (const bad of ["ana maria", "ana.m", "josé", "ana!", "-ana", "ana-", "_ana", "ana_"]) {
      expect(publicHandleValidationError(bad)).toBe(INVALID_CHARS);
    }
  });

  it("agrees with isValidPublicHandle on normalized handles", () => {
    for (const h of ["ricardo", "ab", "x".repeat(25), "ana.m", "-ana", "a_b"]) {
      expect(isValidPublicHandle(h)).toBe(publicHandleValidationError(h) === null);
    }
  });
});

describe("buildPublicCellarPath", () => {
  it("normalizes the handle into /u/<handle>", () => {
    expect(buildPublicCellarPath("ricardo")).toBe("/u/ricardo");
    expect(buildPublicCellarPath(" @Ricardo ")).toBe("/u/ricardo");
  });
});

describe("buildPublicCellarUrl", () => {
  it("defaults to the production origin", () => {
    expect(buildPublicCellarUrl("ricardo")).toBe("https://cavatale.com/u/ricardo");
    expect(buildPublicCellarUrl("ricardo", null)).toBe("https://cavatale.com/u/ricardo");
    expect(buildPublicCellarUrl("ricardo", "")).toBe("https://cavatale.com/u/ricardo");
  });

  it("uses the given origin, without doubling the slash", () => {
    expect(buildPublicCellarUrl("@Ana", "http://localhost:3000")).toBe(
      "http://localhost:3000/u/ana"
    );
    expect(buildPublicCellarUrl("ana", "http://localhost:3000/")).toBe(
      "http://localhost:3000/u/ana"
    );
    expect(buildPublicCellarUrl("ana", "https://preview.cavatale.com//")).toBe(
      "https://preview.cavatale.com/u/ana"
    );
  });
});
