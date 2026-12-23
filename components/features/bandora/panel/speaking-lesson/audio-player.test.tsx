/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { I18nProvider } from "@/src/i18n";
import { LessonAudio } from "./audio-player";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("marks the current playback position without rounding past the end", () => {
  const select = vi.fn();
  const { container } = render(
    <I18nProvider locale="en">
      <LessonAudio src="/test/second.wav" label="Second recording" mark={{ label: "Mark this moment", select }} />
    </I18nProvider>,
  );
  const mark = screen.getByRole("button", { name: "Mark this moment" });
  expect(mark).toBeDisabled();
  const media = container.querySelector("audio")!;
  const pause = vi.spyOn(media, "pause").mockImplementation(() => {});
  Object.defineProperty(media, "duration", { value: 4.98 });
  fireEvent.loadedMetadata(media);
  media.currentTime = 4.98;
  fireEvent.click(mark);
  expect(pause).toHaveBeenCalledOnce();
  expect(select).toHaveBeenCalledWith(4.9);
});

function player() {
  const { container } = render(
    <I18nProvider locale="en"><LessonAudio src="/test/sample.wav" label="Audio example 1" /></I18nProvider>,
  );
  return container.querySelector("audio")!;
}

it("shows loading, then real duration and keyboard-adjustable seek", () => {
  const media = player();
  const slider = screen.getByRole("slider", { name: "Playback position" });
  expect(screen.getByRole("status")).toHaveTextContent("Preparing audio");
  expect(screen.queryByText("0:00 / 0:00")).not.toBeInTheDocument();
  expect(slider).toBeDisabled();
  Object.defineProperty(media, "duration", { value: 9.5 });
  fireEvent.loadedMetadata(media);
  expect(screen.getByText("0:00 / 0:09")).toBeInTheDocument();
  expect(slider).toBeEnabled();
  fireEvent.change(slider, { target: { value: "5" } });
  expect(media.currentTime).toBe(5);
  expect(slider).toHaveAttribute("aria-valuetext", "0:05");
  vi.spyOn(media, "pause").mockImplementation(() => {});
  fireEvent.click(screen.getByRole("button", { name: "Stop and return to start" }));
  expect(media.currentTime).toBe(0);
});

it("distinguishes load failure from loading and can reload the same resource", () => {
  const media = player();
  const load = vi.spyOn(media, "load").mockImplementation(() => {});
  fireEvent.error(media);
  expect(screen.getByRole("alert")).toHaveTextContent("Audio couldn’t play");
  fireEvent.click(screen.getByRole("button", { name: "Reload audio" }));
  expect(load).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent("Preparing audio");
});
