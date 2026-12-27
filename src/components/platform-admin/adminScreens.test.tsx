import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChargingSwitch } from "./ChargingSwitch";
import { ConfirmDialog } from "./OpsDialog";
import { OpsSearch, pageHits } from "./OpsSearch";

const api = vi.hoisted(() => ({ charging: vi.fn(), setCharging: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/platformApi", () => ({ platformApi: { charging: api.charging, setCharging: api.setCharging }, platformFetch: api.fetch }));

const off = { on: false, changed_at: null, changed_by: "", businesses: 8, trial_days: 14, first_invoice_on: "2027-01-10", provider: "Bank transfer" };
const show = (node: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={["/admin/revenue"]}>{node}</MemoryRouter></QueryClientProvider>,
);
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("the charging switch", () => {
  it("is off, says nobody is billed, and changes nothing until confirmed", async () => {
    api.charging.mockResolvedValue(off);
    api.setCharging.mockResolvedValue({ ...off, on: true });
    show(<ChargingSwitch />);
    const button = await screen.findByRole("switch", { name: "Charging" });
    expect(button.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("Charging is off. Nobody is billed.")).toBeTruthy();
    fireEvent.click(button);
    expect(screen.getByRole("dialog").textContent).toMatch(/8 businesses will start a free trial of 14 days today.*10 January 2027/);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.setCharging).not.toHaveBeenCalled();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: "Turn charging on" }));
    await waitFor(() => expect(api.setCharging).toHaveBeenCalledWith(true));
    expect(await screen.findByText("Charging is on")).toBeTruthy();
  });
  it("shows why it could not change, and stays where it was", async () => {
    api.charging.mockResolvedValue({ ...off, on: true });
    api.setCharging.mockRejectedValue(new Error("Not allowed"));
    show(<ChargingSwitch />);
    fireEvent.click(await screen.findByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: "Turn charging off" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Not allowed");
    expect(screen.getByText("Charging is on")).toBeTruthy();
  });
});

describe("deleting for good", () => {
  it("needs the exact name", () => {
    const go = vi.fn();
    show(<ConfirmDialog title="Delete?" action="Delete everything" danger typeToConfirm="Zaza" onConfirm={go} onClose={() => {}}>x</ConfirmDialog>);
    const button = screen.getByRole("button", { name: "Delete everything" }) as HTMLButtonElement;
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Zaz" } });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Zaza " } });
    fireEvent.click(button);
    expect(go).toHaveBeenCalledWith("Zaza");
  });
});

describe("the search box", () => {
  it("finds businesses, people and pages, without contact details, by keyboard", async () => {
    api.fetch.mockResolvedValue({ businesses: [{ id: "z", name: "Zaza" }], people: [{ id: "p", name: "salma@x.ma", is_active: true, business: "Zaza" }] });
    show(<OpsSearch />);
    const box = screen.getByRole("combobox");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "zaz" } });
    expect(await screen.findByText("Person without a name")).toBeTruthy();
    expect(screen.queryByText(/salma@x/)).toBeNull();
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box, { key: "Enter" });
    expect((box as HTMLInputElement).value).toBe("");
  });
  it("finds a page by what it is for", () => {
    expect(pageHits("prices")[0].to).toBe("/admin/billing");
    expect(pageHits("password")[0].to).toBe("/admin/users");
    expect(pageHits("zzz")).toEqual([]);
  });
});
