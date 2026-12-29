import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { Certificate } from "@/components/studio/certificate-view";
import { MarketNotes } from "@/components/studio/market-notes";
import { MintForm } from "@/components/studio/mint-drawer";
import { StudioProvider } from "@/components/studio/provider";
import { ReportDocument } from "@/components/studio/report-view";
import { Verification } from "@/components/studio/verification";
import { LIMITATIONS, type LimitationId } from "@/lib/domain/limitations";
import { assembleReport } from "@/lib/domain/report";
import type { Artwork, ArtworkHash, Discussion } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {} }) }));

const base = { user_id: "u", created_at: "2026-01-01T00:00:00.000Z" };
const artwork: Artwork = {
  ...base,
  id: "a1b2c3d4-0000-4000-8000-000000000000",
  title: "Low Tide",
  description: null,
  image_path: "image/a",
  mime_type: "image/png",
  byte_size: 3,
  width: 1600,
  height: 1200,
};
const hash: ArtworkHash = {
  ...base,
  id: "h",
  artwork_id: artwork.id,
  algorithm: "SHA-256",
  hash: "ab".repeat(32),
  server_checked: false,
  network: null,
  tx_ref: null,
  simulated: false,
};

const render = (node: ReactNode) =>
  renderToStaticMarkup(<StudioProvider user={{ id: "u", name: "Ayu" }}>{node}</StudioProvider>);

function expectShown(html: string, ids: LimitationId[]) {
  for (const id of ids) expect(html).toContain(LIMITATIONS[id]);
}

describe("limitations are shown where they apply", () => {
  it("states all of them before sign-up", () => {
    expectShown(render(<Home />), Object.keys(LIMITATIONS) as LimitationId[]);
  });

  it("qualifies critique and market notes in the report", () => {
    const { sections, recommendations } = assembleReport({
      sections: [{ key: "market_insights", body: "Notes." }],
      recommendations: [{ section: "business", agent: "kavi", text: "Wait on the price." }],
    });
    const discussion: Discussion = {
      ...base,
      id: "d",
      artwork_id: artwork.id,
      objective: "market_analysis",
      intention: "i",
      desired_outcome: "o",
      status: "reported",
      agents: ["nara"],
      plan_reason: null,
    };
    const html = render(
      <ReportDocument
        artwork={artwork}
        discussion={discussion}
        reports={[{ ...base, id: "r", discussion_id: "d", version: 1, sections, recommendations }]}
      />,
    );
    expectShown(html, ["critique", "approval", "market"]);
    for (const control of ["Accept", "Edit", "Reject", "Discuss again"]) {
      expect(html).toContain(`>${control}</button>`);
    }
  });

  it("explains what a hash does not prove before and after registering", () => {
    const props = { artwork, approvedDescription: null };
    expectShown(render(<Verification {...props} />), ["hash", "origin"]);
    expectShown(render(<Verification {...props} hash={hash} />), ["hash", "origin", "nft", "royalties"]);
  });

  it("prints the hash limits on the certificate", () => {
    const certificate = {
      ...base,
      id: "c",
      artwork_id: artwork.id,
      hash_id: "h",
      reference: "RMB-00000-00000",
      artwork_title: "Low Tide",
      artist_name: "Ayu",
      wallet_address: null,
    };
    const html = render(<Certificate artwork={artwork} certificate={certificate} hash={hash} />);
    expectShown(html, ["hash", "origin"]);
  });

  it("repeats ownership and royalty limits in the mint form and requires three approvals", () => {
    const html = render(
      <MintForm artwork={artwork} hash={hash} approvedDescription={null} close={() => {}} />,
    );
    expectShown(html, ["nft", "royalties", "origin"]);
    expect(html.match(/type="checkbox"[^>]*required|required[^>]*type="checkbox"/g)).toHaveLength(3);
  });

  it("never lists a hypothesis as retrieved data", () => {
    const html = render(<MarketNotes notes={[{ kind: "hypothesis", text: "Maybe cafes." }]} />);
    const [retrieved, hypotheses] = html.split("Hypotheses, not verified");
    expect(retrieved).toContain("Nothing was retrieved.");
    expect(retrieved).not.toContain("Maybe cafes.");
    expect(hypotheses).toContain("Maybe cafes.");
  });
});
