// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api.js";
import type { PostingFlags } from "../../lib/posting.js";
import { usePostingConfirm } from "./posting-confirm.js";

afterEach(cleanup);

const need = (needs: string[], openingDate?: string) =>
  new ApiError(400, "Confirm", "CONFIRMATION_REQUIRED", openingDate ? { needs, openingDate } : { needs });

let result: Promise<unknown>;
function Harness({ send }: { send: (f: PostingFlags) => Promise<string> }) {
  const { run, dialog } = usePostingConfirm();
  return (
    <>
      <button onClick={() => { result = run(send); result.catch(() => {}); }}>Post</button>
      {dialog}
    </>
  );
}

describe("usePostingConfirm", () => {
  it("posts straight through when nothing needs confirming", async () => {
    const send = vi.fn().mockResolvedValue("ok");
    render(<Harness send={send} />);
    await userEvent.click(screen.getByText("Post"));
    await expect(result).resolves.toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({});
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("one need -> one box; Post anyway waits for the tick, then retries with that flag", async () => {
    const send = vi.fn().mockRejectedValueOnce(need(["BACKDATED_MONTH"])).mockResolvedValue("done");
    render(<Harness send={send} />);
    await userEvent.click(screen.getByText("Post"));
    expect(await screen.findAllByRole("checkbox")).toHaveLength(1);
    const post = screen.getByRole("button", { name: "Post anyway" }) as HTMLButtonElement;
    expect(post.disabled).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "This is dated in an earlier month than today." }));
    expect(post.disabled).toBe(false);
    await userEvent.click(post);
    await expect(result).resolves.toBe("done");
    expect(send).toHaveBeenLastCalledWith({ confirmBackdatedMonth: true });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("both needs -> ONE dialog, two boxes, button enabled only when both ticked, both flags sent", async () => {
    const send = vi.fn().mockRejectedValueOnce(need(["BACKDATED_MONTH", "BEFORE_OPENING"], "2025-04-01")).mockResolvedValue("done");
    render(<Harness send={send} />);
    await userEvent.click(screen.getByText("Post"));
    const boxes = await screen.findAllByRole("checkbox");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(boxes).toHaveLength(2);
    expect(screen.getByText("This is dated on or before your opening date (01/04/25).")).toBeTruthy();
    const post = screen.getByRole("button", { name: "Post anyway" }) as HTMLButtonElement;
    await userEvent.click(boxes[0]!);
    expect(post.disabled).toBe(true);
    await userEvent.click(boxes[1]!);
    expect(post.disabled).toBe(false);
    await userEvent.click(post);
    await expect(result).resolves.toBe("done");
    expect(send).toHaveBeenLastCalledWith({ confirmBackdatedMonth: true, confirmBeforeOpening: true });
  });

  it("Go back posts nothing and resolves undefined", async () => {
    const send = vi.fn().mockRejectedValue(need(["BEFORE_OPENING"]));
    render(<Harness send={send} />);
    await userEvent.click(screen.getByText("Post"));
    await userEvent.click(await screen.findByRole("button", { name: "Go back" }));
    await expect(result).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("re-throws any other error", async () => {
    const send = vi.fn().mockRejectedValue(new ApiError(500, "Boom"));
    render(<Harness send={send} />);
    await userEvent.click(screen.getByText("Post"));
    await expect(result).rejects.toThrow("Boom");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a double click on Post anyway retries once", async () => {
    const send = vi.fn().mockRejectedValueOnce(need(["BACKDATED_MONTH"])).mockResolvedValue("done");
    render(<Harness send={send} />);
    await userEvent.click(screen.getByText("Post"));
    await userEvent.click(await screen.findByRole("checkbox"));
    await userEvent.dblClick(screen.getByRole("button", { name: "Post anyway" }));
    await expect(result).resolves.toBe("done");
    expect(send).toHaveBeenCalledTimes(2);
  });
});
