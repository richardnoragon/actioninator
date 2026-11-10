import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Search } from "./Search";
import { searchService } from "../../services/searchService";
jest.mock("../../services/searchService");
describe("Search debounce regression", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());
  test("only sends the final query after the debounce interval", async () => {
    const search = jest.spyOn(searchService, "searchAll").mockResolvedValue([]);
    await act(async () => {
      render(<Search />);
    });
    const input = screen.getByPlaceholderText(
      /search events, tasks, and notes/i,
    );
    for (const value of ["t", "te", "tes", "test"]) {
      fireEvent.change(input, { target: { value } });
      await act(async () => {
        jest.advanceTimersByTime(50);
      });
    }
    expect(search).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith("test");
  });
});
