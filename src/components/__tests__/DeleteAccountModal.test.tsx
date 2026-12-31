// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { DeleteAccountModal } from "@/components/DeleteAccountModal";
import { LocaleProvider } from "@/lib/i18n";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function setup(status: number) {
  const fetchMock = vi.fn(async () => new Response("{}", { status }));
  vi.stubGlobal("fetch", fetchMock);
  const onDeleted = vi.fn();
  render(
    <LocaleProvider>
      <DeleteAccountModal open onClose={() => {}} onDeleted={onDeleted} />
    </LocaleProvider>
  );
  const button = screen.getByRole("button", { name: /Delete for good|Eliminar para siempre/ }) as HTMLButtonElement;
  const word = /Type delete/.test(document.body.textContent ?? "") ? "delete" : "eliminar";
  return { fetchMock, onDeleted, button, word };
}

it("asks for the word before deleting, then clears this browser", async () => {
  const { fetchMock, onDeleted, button, word } = setup(200);
  localStorage.setItem("micava.encounters.v1", "[]");
  expect(button.disabled).toBe(true);
  await userEvent.type(screen.getByRole("textbox"), word);
  await userEvent.click(button);
  await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(localStorage.getItem("micava.encounters.v1")).toBeNull();
});

it("says so and keeps everything when it fails", async () => {
  const { onDeleted, button, word } = setup(500);
  localStorage.setItem("micava.encounters.v1", "[]");
  await userEvent.type(screen.getByRole("textbox"), word);
  await userEvent.click(button);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(onDeleted).not.toHaveBeenCalled();
  expect(localStorage.getItem("micava.encounters.v1")).toBe("[]");
});