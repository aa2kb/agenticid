import { fireEvent, render, screen, within } from "@testing-library/react";
import { SharedContext } from "@void/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sitePath } from "@/lib/site-path";
import { articles } from "@/lib/articles";
import AboutPage from "../../pages/about";
import NotesPage from "../../pages/notes/index";
import LandingPage from "../../pages/index";

function renderPage(user: { id: string } | null = null) {
  return render(
    <SharedContext.Provider value={{ user }}>
      <LandingPage />
    </SharedContext.Provider>,
  );
}

const links = (name: string | RegExp) => screen.getAllByRole("link", { name }).map((link) => link.getAttribute("href"));

describe("Public landing page", () => {
  it("links the About access sentence to the request form (#257)", () => {
    render(<SharedContext.Provider value={{ user: null }}><AboutPage /></SharedContext.Provider>);
    const link = within(screen.getByRole("main")).getByRole("link", { name: "by request" });
    expect(link).toHaveAttribute("href", "/request-access");
    expect(link.closest("p")).toHaveTextContent("Access to AgenticID is by request, and pricing is not published yet.");
  });

  it("leads with the identity promise and offers the waiting list", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(new Set(links(/request access/i))).toContain("/request-access");
  });

  it("places the three CLI steps between the email checklist and workspaces (#252)", () => {
    renderPage();
    const section = screen.getByRole("region", { name: "Sign in to the CLI as your AI agent" });
    expect(section.previousElementSibling?.id).toBe("agent-email-checklist");
    expect(section.nextElementSibling?.querySelector("#workspaces-heading")).toBeTruthy();
    expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Create a key for the agent", "Check who is signed in", "Check the job's access",
    ]);
    expect(section).toHaveTextContent("AGENTICID_API_KEY");
    expect(section).toHaveTextContent("agenticid whoami");
    expect(within(section).getByRole("link", { name: "Read the CLI sign-in guide" })).toHaveAttribute("href", "/docs/setup/authentication");
  });

  it("offers Log in to visitors and Open app to signed-in users", () => {
    const visitor = renderPage();
    expect(new Set(links("Log in"))).toEqual(new Set(["/sign-in"]));
    visitor.unmount();
    renderPage({ id: "us_1" });
    expect(screen.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
    expect(new Set(links("Open app"))).toEqual(new Set(["/app"]));
  });

  it("links the public documentation and the field notes from the navigation", () => {
    renderPage();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Docs" })).toHaveAttribute("href", "/docs");
    expect(within(nav).getByRole("link", { name: "Field notes" })).toHaveAttribute("href", "/notes");
  });

  it.each([["/", LandingPage], ["/notes", NotesPage]] as const)("names each full guide link by its title on %s (#245)", (_, Page) => {
    render(<SharedContext.Provider value={{ user: null }}><Page /></SharedContext.Provider>);
    const cards = within(document.getElementById("field-notes")!).getAllByRole("link");
    expect(cards).toHaveLength(articles.length);
    for (const [index, article] of articles.entries()) {
      const card = cards[index]!;
      expect(card).toHaveAttribute("href", `/notes/${article.slug}`);
      expect(card).toHaveAccessibleName(article.title);
      expect(within(card).getByRole("heading", { name: article.title })).toBeVisible();
      expect(card.querySelector("img")).toHaveAttribute("alt", "");
      card.focus();
      expect(card).toHaveFocus();
    }
  });

  it("shows Webhooks without a link until there is documentation for it (#236)", () => {
    renderPage();
    const integrations = screen.getByRole("region", { name: /works with the agents/i });
    expect(within(integrations).getByText("WEBHOOKS")).toBeInTheDocument();
    expect(within(integrations).queryByRole("link", { name: "WEBHOOKS" })).not.toBeInTheDocument();
    expect(within(integrations).getByRole("link", { name: "MCP" })).toHaveAttribute("href", "#quickstart");
  });

  it("sends no link to /pricing: there is no pricing page until its content is approved", () => {
    renderPage();
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => href.startsWith("/pricing"))).toEqual([]);
  });
});

describe("sitePath", () => {
  it("keeps the template's pages at the site root and the rest of the site where it is", () => {
    expect(sitePath("/")).toBe("/");
    expect(sitePath("/notes/a-note")).toBe("/notes/a-note");
    expect(sitePath("/about")).toBe("/about");
    expect(sitePath("/docs")).toBe("/docs");
    expect(sitePath("/pricing#faq")).toBe("/request-access");
  });
});

describe("Quickstart example tabs", () => {
  afterEach(() => vi.unstubAllGlobals());
  const narrow = (matches: boolean) =>
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("561") && matches, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }));
  const examples = () => screen.getByRole("tablist", { name: "Example language" });

  it("announces the CLI and HTTP tabs as stacked on a wide screen and moves with Up and Down", () => {
    narrow(false);
    renderPage();
    expect(examples()).toHaveAttribute("aria-orientation", "vertical");
    expect(screen.getByRole("tablist", { name: "Ways to connect" })).toHaveAttribute("aria-orientation", "vertical");
    const cli = within(examples()).getByRole("tab", { name: /CLI/ });
    fireEvent.keyDown(cli, { key: "ArrowRight" });
    expect(cli).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(cli, { key: "ArrowDown" });
    expect(within(examples()).getByRole("tab", { name: /HTTP/ })).toHaveAttribute("aria-selected", "true");
  });

  it("announces them as side by side on a narrow screen and moves with Left and Right, not Down", () => {
    narrow(true);
    renderPage();
    expect(examples()).toHaveAttribute("aria-orientation", "horizontal");
    expect(screen.getByRole("tablist", { name: "Ways to connect" })).toHaveAttribute("aria-orientation", "vertical");
    const cli = within(examples()).getByRole("tab", { name: /CLI/ });
    fireEvent.keyDown(cli, { key: "ArrowDown" });
    expect(cli).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(cli, { key: "ArrowRight" });
    expect(within(examples()).getByRole("tab", { name: /HTTP/ })).toHaveAttribute("aria-selected", "true");
  });

  it("calls the MCP JSON a client config and says where it goes, and keeps HTTP for the mail requests", () => {
    narrow(false);
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: /Send an email/i }));
    expect(within(examples()).getByRole("tab", { name: /HTTP/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Connect over MCP/i }));
    expect(within(examples()).queryByRole("tab", { name: /HTTP/ })).not.toBeInTheDocument();
    fireEvent.click(within(examples()).getByRole("tab", { name: /Client config/ }));
    expect(screen.getByLabelText("Client config example")).toHaveTextContent("mcpServers");
    expect(within(screen.getByRole("tabpanel", { name: /Connect over MCP/i })).getByRole("status")).toHaveTextContent("Paste into your MCP client's server settings");
  });
});
