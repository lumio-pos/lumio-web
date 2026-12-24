import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { renderPart } from "../../../testing/render-part.tsx";
import { LoadMore } from "./load-more.tsx";

const idle = {
  hasMore: true,
  isLoading: false,
  hasFailed: false,
  onLoadMore: () => {},
};

test("asks for the next rows, by the keyboard too, and once at a time", async () => {
  const onLoadMore = vi.fn();
  const { user, rerender } = renderPart(
    <LoadMore {...idle} onLoadMore={onLoadMore} />,
  );

  await user.tab();
  await user.keyboard("{Enter}");
  expect(onLoadMore).toHaveBeenCalledOnce();

  rerender(<LoadMore {...idle} isLoading onLoadMore={onLoadMore} />);
  await user.keyboard("{Enter}");

  expect(onLoadMore).toHaveBeenCalledOnce();
  expect(screen.getByRole("button")).toHaveFocus();
});

test("says that the rows did not come and tries again", async () => {
  const onLoadMore = vi.fn();
  const { user, rerender } = renderPart(
    <LoadMore {...idle} hasFailed onLoadMore={onLoadMore} />,
  );

  expect(screen.getByRole("status")).toHaveTextContent("Belum bisa dimuat.");
  const retry = screen.getByRole("button", { name: "Coba lagi" });
  expect(retry).toHaveAccessibleDescription("Belum bisa dimuat.");
  await user.click(retry);
  expect(onLoadMore).toHaveBeenCalledOnce();

  // TanStack Query keeps the error until the next answer.
  rerender(<LoadMore {...idle} hasFailed isLoading onLoadMore={onLoadMore} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("the focus goes to the end of the list when the last rows have come", async () => {
  const { user, rerender } = renderPart(<LoadMore {...idle} />);
  await user.tab();
  await user.keyboard("{Enter}");

  rerender(<LoadMore {...idle} isLoading />);
  rerender(<LoadMore {...idle} hasMore={false} />);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByText("Semua sudah tampil")).toHaveFocus();
});

test("the focus goes there too when the last rows come at once", async () => {
  const { user, rerender } = renderPart(<LoadMore {...idle} />);
  await user.click(screen.getByRole("button"));

  rerender(<LoadMore {...idle} hasMore={false} />);

  expect(screen.getByText("Semua sudah tampil")).toHaveFocus();
});

test("leaves the focus where the person went in the meantime", async () => {
  const page = (props: Partial<typeof idle>) => (
    <>
      <LoadMore {...idle} {...props} />
      <input aria-label="Cari" />
    </>
  );
  const { user, rerender } = renderPart(page({}));
  await user.click(screen.getByRole("button"));
  rerender(page({ isLoading: true }));

  await user.click(screen.getByRole("textbox"));
  rerender(page({ hasMore: false }));

  expect(screen.getByRole("textbox")).toHaveFocus();
});

test("a new filter with a short list does not take the focus", async () => {
  const { user, rerender } = renderPart(<LoadMore {...idle} />);
  await user.click(screen.getByRole("button"));
  // The next rows, at once.
  rerender(<LoadMore {...idle} />);
  await user.click(document.body);

  rerender(<LoadMore {...idle} hasMore={false} />);

  expect(document.body).toHaveFocus();
});

test("nor do the last rows after a click beside the button", async () => {
  const { user, rerender } = renderPart(<LoadMore {...idle} />);
  await user.click(screen.getByRole("button"));
  rerender(<LoadMore {...idle} isLoading />);
  await user.click(document.body);

  rerender(<LoadMore {...idle} hasMore={false} />);

  expect(document.body).toHaveFocus();
});
