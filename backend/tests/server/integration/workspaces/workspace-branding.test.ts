import "./setup";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { displaySchema } from "@/server/workspace/api/branding-schemas";
import { invitationHtml } from "@/server/workspace/invitation";

import { request } from "../../../support/app";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { textAt } from "../../../support/text-at";

const BRANDING = "/v1/workspace/branding";

/** An SVG file as the logo field takes it. */
function svg(markup: string): string {
  return `data:image/svg+xml;base64,${btoa(markup)}`;
}

/** Nothing is set at first, and unreadable colours and unsafe or broken images are refused. */
async function checkRefusedBranding({ ann, boss }: World): Promise<void> {
  expect((await cli(ann, "workspace", "branding")).data).toMatchObject({
    customColors: false,
    logoUrl: null,
  });
  for (const patch of [
    { accent: "red" },
    { headerText: "#181818" },
    { logo: svg('<svg onload="x()"/>') },
    { logo: svg("<svg><script/></svg>") },
    { logo: svg("a".repeat(524_288)) },
    { logo: "data:image/png;base64,YQ==" },
  ]) {
    expect((await api(boss, "PATCH", BRANDING, patch)).status).toBe(400);
  }
}

describe("Workspace controls", () => {
  it("applies partial updates, contrast checks, image validation and logo revocation", async () => {
    const world = await seedWorld();
    await checkRefusedBranding(world);
    const data = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
    const saved = await api(world.boss, "PATCH", BRANDING, { logo: svg(data), accent: "#DDEEFF" });
    expect(saved.data).toMatchObject({ accent: "#ddeeff", customColors: true });
    const url = new URL(textAt(saved.data, "logoUrl"));
    const image = await request(url.pathname);
    expect(image.headers.get("content-security-policy")).toContain("sandbox");
    expect(await image.text()).toBe(data);
    const file = z.string().parse(url.pathname.split("/").pop());
    expect((await cli(world.ann, "workspace", "logo", file, "--out", "logo.svg")).ok).toBe(true);
    const colors = ["--background", "#000000", "--text", "#ffffff"];
    const changed = await cli(world.boss, "workspace", "brand", "--header", "off", ...colors);
    expect(changed.data).toMatchObject({
      publicHeader: false,
      headerBackground: "#000000",
      accent: "#ddeeff",
      logoUrl: url.href,
    });
    expect(
      invitationHtml(displaySchema.parse(saved.data), "<b>Guest</b>", "https://example.test"),
    ).toContain("&lt;b&gt;Guest");
    expect(
      invitationHtml(displaySchema.parse(changed.data), "Canceled", "https://example.test"),
    ).not.toContain("<img");
    expect((await cli(world.boss, "workspace", "brand", "--reset-logo")).data).toMatchObject({
      logoUrl: null,
    });
    expect((await request(url.pathname)).status).toBe(404);
  });
});
