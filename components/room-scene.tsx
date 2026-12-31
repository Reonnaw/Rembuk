import type { CSSProperties, ReactNode } from "react";
import { authorName } from "@/components/agent-mark";
import { Figure, SeatedLegs } from "@/components/character";
import { AGENTS } from "@/lib/domain/agents";
import type { Room } from "@/lib/domain/room";
import type { AgentId } from "@/lib/domain/types";

const WOOD = "#8a5a32";
const INK = "#161614";

/** Where the bubble's tail points: across two tables on a phone, and with the easel between them. */
const SEAT: Record<AgentId, { x: string; wide: string; text: string }> = {
  lumi: { x: "11.9%", wide: "9.1%", text: "text-lumi" },
  rana: { x: "38.1%", wide: "29.1%", text: "text-rana" },
  nara: { x: "61.9%", wide: "70.9%", text: "text-nara" },
  kavi: { x: "88.1%", wide: "90.9%", text: "text-kavi" },
};

/** Four seats around one artwork. Speech is repeated as text elsewhere on the page, so this is hidden from screen readers. */
export function RoomScene({
  room,
  artist,
  caption,
  children,
}: {
  room: Room;
  /** Name shown when the artist speaks. */
  artist: string;
  /** A short line under each agent's name. */
  caption: (agent: AgentId) => ReactNode;
  /** The easel. */
  children: ReactNode;
}) {
  return (
    <div aria-hidden className="room px-4 pt-3 sm:px-8 lg:px-[7%]">
      <div className="mx-auto grid max-w-6xl grid-cols-2 lg:grid-cols-[438fr_271fr_438fr]">
        <div className="relative z-10 order-2 col-span-2 flex h-44 items-end pb-4 lg:order-none lg:col-span-3 lg:h-38">
          <Bubble room={room} artist={artist} />
        </div>
        <Table agents={["lumi", "rana"]} room={room} caption={caption}>
          <Brushes />
        </Table>
        <div className="order-1 col-span-2 mx-auto aspect-271/257 w-56 overflow-hidden lg:order-none lg:col-span-1 lg:aspect-auto lg:w-full">
          {children}
        </div>
        <Table agents={["nara", "kavi"]} room={room} caption={caption}>
          <Tea />
        </Table>
      </div>
    </div>
  );
}

function Bubble({ room: { bubble }, artist }: { room: Room; artist: string }) {
  if (!bubble) return null;
  const { author, text } = bubble;
  const seat = author === "artist" || author === "orchestrator" ? null : SEAT[author];
  const name = authorName(author, artist);
  return (
    <div
      key={`${author}${text}`}
      style={(seat ? { "--x": seat.x, "--wide": seat.wide } : {}) as CSSProperties}
      className={`pop relative w-full border-[1.5px] border-ink bg-surface px-4 py-3 text-ink lg:w-[31%] ${
        seat ? "lg:left-[clamp(0%,var(--wide)-16%,69%)]" : "lg:mx-auto lg:w-[40%]"
      }`}
    >
      <p className={`text-sm font-semibold ${seat?.text ?? ""}`}>{name}</p>
      {text === null ? (
        <p className="dots flex h-6 items-center gap-1.5">
          <span />
          <span />
          <span />
        </p>
      ) : (
        <p className={`line-clamp-4 leading-snug ${seat ? "" : "font-medium italic"}`}>{text}</p>
      )}
      {seat && (
        <svg
          viewBox="0 0 22 17"
          className="absolute top-full left-(--x) -mt-[1.5px] w-5.5 -translate-x-1/2 lg:left-[calc((var(--wide)-clamp(0%,var(--wide)-16%,69%))/0.31)]"
        >
          <path d="M1 0 13 15.5 20 0" className="fill-surface stroke-ink" strokeWidth={1.5} />
        </svg>
      )}
    </div>
  );
}

function Table({
  agents,
  room,
  caption,
  children,
}: {
  agents: [AgentId, AgentId];
  room: Room;
  caption: (agent: AgentId) => ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="order-3 lg:order-none">
      <svg viewBox="0 14 438 348.4" className="block w-full">
        {agents.map((agent, index) => {
          const pose = room.poses[agent];
          return (
            <g key={agent} transform={`translate(${104 + index * 230})`}>
              <rect x={-54} y={150} width={108} height={100} rx={6} fill="#cac4b6" />
              <path d="M-56 272H56V284H-56Z" fill="#b9b3a3" />
              <path d="M-46 250-52 358M46 250 52 358" stroke="#cac4b6" strokeWidth={7} strokeLinecap="round" />
              {pose && (
                <g className="rise">
                  <svg x={-93} width={186} height={240} viewBox="-93 0 186 240">
                    <Figure agent={agent} pose={pose} flip={agent === "rana" || agent === "kavi"} />
                  </svg>
                  <SeatedLegs agent={agent} />
                </g>
              )}
            </g>
          );
        })}
        <path d="M24 245 16 362M414 245 422 362" stroke={INK} strokeWidth={7} />
        <path d="M0 232.2H438V245H0Z" fill={INK} />
        {children}
      </svg>
      <div className="grid h-16 grid-cols-2 content-center text-center text-xs leading-snug text-ink sm:text-sm">
        {agents.map((agent) => (
          <p key={agent} className="px-1">
            <span className="block font-semibold">{AGENTS[agent].name}</span>
            {caption(agent)}
          </p>
        ))}
      </div>
    </div>
  );
}

function Brushes() {
  return (
    <>
      <path d="M207 173 212 203M219.6 166 219 203M232 177 226 203" stroke={WOOD} strokeWidth={3.4} />
      <path
        d="M203 160 211 170 206.4 173.4ZM220 150.4 223 166.4H217ZM237 165.4 235 180 230 176.4Z"
        fill="#8e495b"
      />
      <path d="M205.4 202.2H233.4V231.6H205.4Z" fill="#fff" stroke={INK} strokeWidth={1.5} />
    </>
  );
}

function Tea() {
  return (
    <>
      <path d="M205.4 198H232L228.8 231.6H208.8Z" fill="#f7f6f2" />
      <path d="M206.2 206H231.2L228.8 231.6H208.8Z" fill="#b86a2c" />
      <path d="M205.4 198H232L228.8 231.6H208.8Z" fill="none" stroke={INK} strokeWidth={1.5} />
    </>
  );
}

/** Holds artwork of any proportions, drawn in the coordinates given by `width` and `height`. */
export function Easel({
  width,
  height,
  children,
}: {
  width: number;
  height: number;
  children: ReactNode;
}) {
  const scale = Math.min(224 / width, 158 / height);
  const w = width * scale;
  const h = height * scale;
  const top = 253.5 - h;
  return (
    <svg viewBox="-135.5 14 271 348.4" className="block w-full">
      <path d={`M0 ${top - 24}V343`} stroke={WOOD} strokeWidth={6} strokeLinecap="round" />
      <path d="M-51 268-74 360M51 268 74 360" stroke={WOOD} strokeWidth={6} />
      <rect x={-w / 2 - 9} y={top - 9} width={w + 18} height={h + 18} fill="#fff" stroke={INK} strokeWidth={1.7} />
      <svg x={-w / 2} y={top} width={w} height={h} viewBox={`0 0 ${width} ${height}`}>
        {children}
      </svg>
      <path d={`M${-Math.max(w / 2 + 14, 87.5)} 262.6h${Math.max(w + 28, 175)}v7.6h${-Math.max(w + 28, 175)}Z`} fill={WOOD} />
    </svg>
  );
}

/** "Untitled, with sail", the example artwork, in a 148 by 143 frame. */
export function SailPainting() {
  return (
    <>
      <path d="M0 0H148V97H0Z" fill="#ced8d9" />
      <path d="M0 96H148V143H0Z" fill="#adbfc1" />
      <path d="M106.6 84V103H94.6Z" fill="#a73d30" />
      <path d="M91.4 104.6H113.4L109.4 110H95.4Z" fill="#22333d" />
    </>
  );
}
