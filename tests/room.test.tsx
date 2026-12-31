import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Character, type Pose } from "@/components/character";
import { AGENT_IDS } from "@/lib/domain/agents";
import { readRoom } from "@/lib/domain/room";
import type { Author } from "@/lib/domain/types";

const said = (author: Author, body = "Hello.") => ({ author, body });

describe("readRoom", () => {
  it("leaves the chairs empty until the Orchestrator has called someone", () => {
    expect(readRoom([], [])).toEqual({ poses: {}, bubble: null });
  });

  it("shows the first agent at work before anything is said", () => {
    expect(readRoom(["lumi", "rana"], [], "lumi")).toEqual({
      poses: { lumi: "thinking", rana: "listening" },
      bubble: { author: "lumi", text: null },
    });
  });

  it("keeps the last bubble open while the next agent works, and past the Orchestrator", () => {
    const { poses, bubble } = readRoom(["lumi", "rana"], [said("lumi"), said("orchestrator")], "rana");
    expect(poses).toEqual({ lumi: "speaking", rana: "thinking" });
    expect(bubble?.author).toBe("lumi");
  });

  it("shows an agent who answers a colleague as disagreeing", () => {
    const pose = (body: string) => readRoom(["lumi", "rana"], [said("rana", body)]).poses.rana;
    expect(pose("Lumi, I read that differently.")).toBe("disagreeing");
    expect(pose("Rana, speaking for myself.")).toBe("speaking");
  });

  it("sends everyone back to the work after a note from the artist", () => {
    const { poses, bubble } = readRoom(["lumi", "kavi"], [said("lumi"), said("artist", "Not calm.")]);
    expect(poses).toEqual({ lumi: "thinking", kavi: "thinking" });
    expect(bubble).toEqual({ author: "artist", text: "Not calm." });
  });

  it("does not seat an agent who spoke but was not called", () => {
    expect(readRoom(["lumi"], [said("kavi")]).poses).toEqual({ lumi: "listening" });
  });
});

describe("Character", () => {
  const poses: Pose[] = ["standing", "greeting", "listening", "speaking", "thinking", "disagreeing"];

  it.each(AGENT_IDS)("draws %s in every pose without broken coordinates", (agent) => {
    const drawings = poses.map((pose) => renderToStaticMarkup(<Character agent={agent} pose={pose} />));
    expect(new Set(drawings).size).toBe(poses.length);
    for (const drawing of drawings) expect(drawing).not.toMatch(/NaN|undefined/);
  });
});
