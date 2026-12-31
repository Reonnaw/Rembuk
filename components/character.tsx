import { useId, type CSSProperties } from "react";
import type { RoomPose } from "@/lib/domain/room";
import type { AgentId } from "@/lib/domain/types";

/** "standing" is full length with the tool each agent carries. "greeting" waves. */
export type Pose = RoomPose | "standing" | "greeting";

type Point = readonly [x: number, y: number];
interface Arm {
  elbow: Point;
  cuff: Point;
  hand: Point;
  /** Rotation of an open hand in degrees. A closed hand leaves this out. */
  open?: number;
}
type Arms = readonly [left: Arm, right: Arm];

const INK = "#161614";

// The drawing's own colors. They stay the same in both themes.
const LOOK: Record<
  AgentId,
  { skin: string; top: string; sleeve: string; legs: string; thigh: string; calf: string; shoe: string; tint: string }
> = {
  lumi: { skin: "#dca57c", top: "#37708e", sleeve: "#2f6581", legs: "#22323f", thigh: "#2c3f4e", calf: "#1c2932", shoe: "#efebe0", tint: "#c4d8df" },
  rana: { skin: "#c98a61", top: "#ead3cb", sleeve: "#dbbfb4", legs: "#5a2e3b", thigh: "#6a3a48", calf: "#4c2631", shoe: "#2b181c", tint: "#edd0d4" },
  nara: { skin: "#a6683f", top: "#a67d2d", sleeve: "#8f6a24", legs: "#54463b", thigh: "#655345", calf: "#463930", shoe: "#b5532e", tint: "#ead9ae" },
  kavi: { skin: "#bd825a", top: "#4a614d", sleeve: "#3b5041", legs: "#2c322e", thigh: "#39433b", calf: "#252b27", shoe: "#8a5a32", tint: "#cbd6c6" },
};

const mirror = ([x, y]: Point): Point => [-x, y];
const RESTING: Arm = { elbow: [-52, 198], cuff: [-27, 214], hand: [-16, 222] };

const ARMS: Record<Exclude<Pose, "standing">, Arms> = {
  greeting: [
    { elbow: [-52, 198], cuff: [-37, 223], hand: [-31, 234] },
    { elbow: [62, 180], cuff: [73, 125], hand: [76, 112], open: 14 },
  ],
  listening: [
    RESTING,
    { elbow: mirror(RESTING.elbow), cuff: mirror(RESTING.cuff), hand: mirror(RESTING.hand) },
  ],
  speaking: [RESTING, { elbow: [61, 192], cuff: [72, 157], hand: [76, 146], open: 26 }],
  thinking: [
    { elbow: [-52, 202], cuff: [5, 212], hand: [18, 214] },
    { elbow: [50, 206], cuff: [21, 136], hand: [16, 124] },
  ],
  disagreeing: [
    { elbow: [-52, 200], cuff: [12, 197], hand: [24, 196] },
    { elbow: [52, 200], cuff: [-11, 190], hand: [-24, 188] },
  ],
};

const STANDING: Record<AgentId, Arms> = {
  lumi: [
    { elbow: [-52, 198], cuff: [-42, 235], hand: [-38, 246] },
    { elbow: [58, 192], cuff: [69, 143], hand: [72, 130], open: 0 },
  ],
  rana: [
    { elbow: [-58, 206], cuff: [-28, 217], hand: [-16, 222] },
    { elbow: [66, 196], cuff: [46, 222], hand: [38, 232] },
  ],
  nara: [
    { elbow: [-55, 202], cuff: [-44, 214], hand: [-36, 224] },
    { elbow: [55, 202], cuff: [44, 214], hand: [36, 224] },
  ],
  kavi: [
    { elbow: [-52, 200], cuff: [-44, 248], hand: [-44, 248] },
    { elbow: [60, 194], cuff: [80, 152], hand: [80, 152] },
  ],
};

/** The CSS copy of the path lets browsers that support it glide between poses. */
const limb = (from: Point, to: Point) => {
  const d = `M${from.join(" ")}L${to.join(" ")}`;
  return { d, style: { d: `path("${d}")` } as CSSProperties };
};

const FINGERS: [angle: number, length: number][] = [
  [-77, 16],
  [-32, 19.5],
  [-14, 22],
  [3, 21.7],
  [22, 19],
];

function UpperArm({ agent, side, elbow }: { agent: AgentId; side: -1 | 1; elbow: Point }) {
  const { skin, sleeve } = LOOK[agent];
  const shoulder: Point = [32 * side, 150];
  if (agent !== "kavi") {
    return <path {...limb(shoulder, elbow)} className="limb" stroke={sleeve} strokeWidth={25} />;
  }
  const hem: Point = [
    shoulder[0] + (elbow[0] - shoulder[0]) * 0.48,
    shoulder[1] + (elbow[1] - shoulder[1]) * 0.48,
  ];
  return (
    <>
      <path {...limb(shoulder, elbow)} className="limb" stroke={skin} strokeWidth={20.4} />
      <path {...limb(shoulder, hem)} className="limb" stroke={sleeve} strokeWidth={30} />
    </>
  );
}

function Forearm({ agent, elbow, cuff, hand, open }: Arm & { agent: AgentId }) {
  const { skin, sleeve } = LOOK[agent];
  const bare = agent === "kavi";
  const palm = (
    <g key="hand" className="limb" style={{ transform: `translate(${hand[0]}px, ${hand[1]}px)` }}>
      <g
        className="limb"
        stroke={skin}
        strokeWidth={6}
        style={{ transform: `rotate(${open ?? 0}deg) scale(${open === undefined ? 0 : 1})` }}
      >
        {FINGERS.map(([angle, length]) => (
          <path key={angle} d={`M0 0V${-length}`} transform={`rotate(${angle})`} />
        ))}
      </g>
      <circle r={11.4} fill={skin} />
    </g>
  );
  const arm = (
    <path
      key="arm"
      {...limb(elbow, bare ? hand : cuff)}
      className="limb"
      stroke={bare ? skin : sleeve}
      strokeWidth={bare ? 20.4 : 25}
    />
  );
  // An open hand shows in front of its sleeve, a resting one is tucked into it.
  return open === undefined ? [palm, arm] : [arm, palm];
}

function Mouth({ agent, pose }: { agent: AgentId; pose: Pose }) {
  const line = { stroke: agent === "kavi" ? "#f4d1b5" : INK, strokeWidth: 2.4 };
  if (pose === "speaking") {
    return (
      <g className="talk">
        <ellipse cy={101.8} rx={6.4} ry={5.6} fill="#5b1a24" {...(agent === "kavi" && { ...line, strokeWidth: 1.4 })} />
        <path d="M-4.4 99H4.4V100.4Q0 101.6 -4.4 100.4Z" fill="#fff" />
      </g>
    );
  }
  if (pose === "thinking") return <path d="M-7.2 102.6 7.2 101.6" {...line} />;
  if (pose === "disagreeing") return <path d="M-8 103.8Q1 104.4 8.6 99" {...line} />;
  if (agent === "rana") return <path d="M-7.2 101.2Q1 105.6 8 98.9" {...line} />;
  if (agent === "nara") return <path d="M-7.8 99H7.8Q0 107.6 -7.8 99Z" {...line} fill="#fff" />;
  return <path d="M-8 101Q0 107.6 8 101" {...line} />;
}

function Brows({ agent, pose }: { agent: AgentId; pose: Pose }) {
  if (agent === "lumi") return null;
  const color = { rana: "#381e1d", nara: "#271a12", kavi: "#1b1a18" }[agent];
  const width = agent === "kavi" ? 3.2 : 2.6;
  if (pose === "disagreeing") {
    const up = agent === "kavi" ? -3 : 0;
    return (
      <g stroke={color} strokeWidth={width} transform={`translate(0 ${up})`}>
        <path d="M-19.4 72.4-5.8 74" />
        <path d="M5.8 70.2Q12.5 65 20 69" />
      </g>
    );
  }
  if (agent === "kavi") {
    return <path d="M-19.4 71.2-5.6 70M5.6 70 19.4 71.2" stroke={color} strokeWidth={width} />;
  }
  return (
    <path
      d={
        agent === "rana"
          ? "M-18.4 74.4Q-13 71.2 -6.6 73.2M6.8 71.4Q12.4 67 19 71.2"
          : "M-18.4 75Q-12.6 72 -6.8 75M7 73.2Q12.6 70.2 18.2 74"
      }
      stroke={color}
      strokeWidth={width}
    />
  );
}

function Eyes({ agent }: { agent: AgentId }) {
  const y = agent === "kavi" ? 80 : 84;
  const xs = agent === "lumi" ? [-11, 15] : [-12, 12];
  return (
    <>
      {xs.map((x) => (
        <ellipse key={x} cx={x} cy={y} rx={2.95} ry={3.6} fill={INK} />
      ))}
    </>
  );
}

function Head({ agent, pose }: { agent: AgentId; pose: Pose }) {
  const { skin } = LOOK[agent];
  const face = (
    <>
      <Brows agent={agent} pose={pose} />
      <Eyes agent={agent} />
      <Mouth agent={agent} pose={pose} />
    </>
  );
  switch (agent) {
    case "lumi":
      return (
        <>
          <path d="M-36.4 70H36.4L39.2 116.6Q28 123 15.6 118.4H-15.6Q-28 123 -39.2 116.6Z" fill="#1d2b36" />
          <path d="M-11 108H11V121H-11Z" fill="#c98f66" />
          <path d="M-15 116H15L18 134.2Q0 142 -18 134.2Z" fill="#2c5b75" />
          <rect x={-30} y={52} width={60} height={64} rx={30} fill={skin} />
          <path d="M-26.4 60 -26.8 101-34 104V60ZM26.4 60 26.8 101 34 104V60Z" fill="#1d2b36" />
          <path d="M-36.4 77C-37 48 -21 32.2 0 32.2S37 48 36.4 77L29.6 66.4Q0 72 -29.6 66.4Z" fill="#1d2b36" />
          <g stroke={INK} strokeWidth={2.5} fill="#f0d6c5">
            <circle cx={-13} cy={84} r={11.4} />
            <circle cx={13} cy={84} r={11.4} />
            <path d="M-2 82.2H2" />
          </g>
          {face}
        </>
      );
    case "rana":
      return (
        <>
          <path
            d="M0 32.2C26 33 38.6 52 38.4 78C37.4 100 42 118 50 136C36 158 18 167.6 0 167.6S-36 158 -50 136C-42 118 -37.4 100 -38.4 78C-38.6 52 -26 33 0 32.2Z"
            fill="#8e495b"
          />
          <path d="M-26 78C-27 60 -16 50 0 50S27 60 26 78Z" fill="#6b3543" />
          <path d="M-25.8 74C-20 63 -10 58 0 58S20 63 25.8 74C27.4 98 16 112 0 116.2C-16 112 -27.4 98 -25.8 74Z" fill={skin} />
          <path d="M-24.8 112Q2 134.6 38 114M-40 134Q-3 156 36 134" stroke="#6b3543" strokeWidth={2.5} />
          <path d="M-18 82Q-13.4 78.6 -8.6 80M8.4 80Q13.6 78.6 18.4 82" stroke={INK} strokeWidth={2} />
          {face}
        </>
      );
    case "nara":
      return (
        <>
          <g fill="#3c2619">
            <circle cx={-17.8} cy={44.8} r={15.8} />
            <circle cx={1} cy={37.2} r={16} />
            <circle cx={19.8} cy={46} r={16} />
            <circle cx={-28} cy={62.4} r={15} />
            <circle cx={29} cy={62.6} r={15} />
            <circle cx={-33.6} cy={78.2} r={9.4} />
            <circle cx={33.4} cy={79} r={9.8} />
          </g>
          <path d="M-11 108H11V124H-11Z" fill="#8b5636" />
          <path d="M-13.2 122.2H13.2L15 124.4Q0 141.8 -15 124.4Z" fill={skin} />
          <circle cx={-30.2} cy={86.2} r={7} fill={skin} />
          <circle cx={30.2} cy={86.2} r={7} fill={skin} />
          <rect x={-30} y={46} width={60} height={70.2} rx={30} fill={skin} />
          <g fill="#3c2619">
            <circle cx={-18} cy={56.6} r={9.6} />
            <circle cx={-3} cy={52} r={11} />
            <circle cx={12.8} cy={54} r={10.6} />
            <circle cx={24} cy={61} r={9.2} />
          </g>
          {face}
          <path d="M27.4 74.6 53.4 57.4" stroke="#d6a53e" strokeWidth={4.6} strokeLinecap="butt" />
          <path d="M53.4 57.4 58.2 54.2" stroke={INK} strokeWidth={3} strokeLinecap="butt" />
        </>
      );
    case "kavi":
      return (
        <>
          <path d="M-11 110H11V126H-11Z" fill="#af714a" />
          <circle cx={-30.2} cy={86.2} r={7} fill={skin} />
          <circle cx={30.2} cy={86.2} r={7} fill={skin} />
          <rect x={-30} y={36} width={60} height={82} rx={30} fill={skin} />
          <path
            d="M-30.8 80C-28 90 -24 94 -17 94.2Q0 89.8 17 94.2C24 94 28 90 30.8 80C32.6 106 19 122.2 0 122.2S-32.6 106 -30.8 80Z"
            fill="#1b1a18"
          />
          <path
            d="M-32 74.2C-36.6 46 -21 31 2 31.2C27 31 38.4 47 32.4 74.2L27.4 60Q6 62.4 -10 50.2Q-17 60 -26 60Z"
            fill="#1b1a18"
          />
          {face}
        </>
      );
  }
}

function Torso({ agent, clothId }: { agent: AgentId; clothId: string }) {
  const { top } = LOOK[agent];
  switch (agent) {
    case "lumi":
      return <path d="M-14 125C-35 125 -44.4 134 -44.4 150L-46 256H46L44.4 150C44.4 134 35 125 14 125Z" fill={top} />;
    case "rana":
      return <path d="M-14 125C-35 125 -44.4 134 -44.4 150L-50 308H50L44.4 150C44.4 134 35 125 14 125Z" fill={top} />;
    case "nara":
      return (
        <>
          <path d="M-14 125C-35 125 -44.4 134 -44.4 150L-47 262H47L44.4 150C44.4 134 35 125 14 125Z" fill={top} />
          <path d="M-15 124.4H15L9.2 262H-9.2Z" fill="#f3efe3" />
        </>
      );
    case "kavi":
      return (
        <>
          <pattern id={clothId} width={18} height={18} x={-2} patternUnits="userSpaceOnUse">
            <rect width={18} height={18} fill={top} />
            <g fill="#c9cfb3">
              <ellipse cx={4.5} cy={4.5} rx={4.7} ry={2.3} transform="rotate(45 4.5 4.5)" />
              <ellipse cx={13.5} cy={4.5} rx={4.7} ry={2.3} transform="rotate(-45 13.5 4.5)" />
              <ellipse cx={4.5} cy={13.5} rx={4.7} ry={2.3} transform="rotate(-45 4.5 13.5)" />
              <ellipse cx={13.5} cy={13.5} rx={4.7} ry={2.3} transform="rotate(45 13.5 13.5)" />
            </g>
          </pattern>
          <path
            d="M-14 125.2C-36 125.2 -48 133 -48 148V260H48V148C48 133 36 125.2 14 125.2Z"
            fill={`url(#${clothId})`}
          />
          <path d="M0 147V260" stroke="#334338" strokeWidth={1.9} />
        </>
      );
  }
}

function Legs({ agent }: { agent: AgentId }) {
  const { legs, shoe } = LOOK[agent];
  const outline = agent === "lumi" ? { stroke: INK, strokeWidth: 1.4 } : {};
  if (agent === "rana") {
    return (
      <>
        <path d="M-44 400.5C-44 388 -36 382 -26 382H-4V400.5ZM44 400.5C44 388 36 382 26 382H4V400.5Z" fill={shoe} />
        <path d="M-40 304H40L48 384.6H-48Z" fill={legs} />
      </>
    );
  }
  return (
    <>
      <path d="M-38 250H38L39 381.4H5L0 287.4L-5 381.4H-39Z" fill={legs} />
      <path
        d="M-46 400.5C-46 387 -38 380.6 -28 380.6H-5V400.5ZM46 400.5C46 387 38 380.6 28 380.6H5V400.5Z"
        fill={shoe}
        {...outline}
      />
    </>
  );
}

const SWATCHES = ["#37708e", "#8e495b", "#c99740", "#4a614f", "#f7f6f2"];

function Tool({ agent }: { agent: AgentId }) {
  switch (agent) {
    case "lumi":
      return <path d="M44.2 74.2H100.2V120.2H44.2Z" fill="#fff" stroke={INK} strokeWidth={7} strokeLinejoin="miter" />;
    case "rana":
      return (
        <g transform="translate(-16 213.6)" fill="none" stroke={INK} strokeWidth={1.2}>
          {SWATCHES.map((color, index) => (
            <rect key={color} x={-7} y={-57.6} width={14} height={57} fill={color} transform={`rotate(${-62 + index * 26})`} />
          ))}
        </g>
      );
    case "nara":
      return (
        <>
          <rect x={-36} y={176} width={72} height={62.4} fill="#fff" stroke={INK} strokeWidth={1.9} />
          <rect x={-12} y={170.2} width={24} height={10} fill={INK} />
          <path d="M-21 210.2H-11V228H-21ZM-5 200.2H5V228H-5Z" fill="#a67d2d" />
          <rect x={11} y={192.2} width={10} height={36} stroke="#a67d2d" strokeWidth={1.6} strokeDasharray="3 2" strokeLinecap="butt" />
          <path d="M-24 228.2H24" stroke={INK} strokeWidth={1.4} strokeLinecap="butt" />
        </>
      );
    case "kavi":
      return (
        <g stroke={INK} strokeWidth={1.7}>
          <path d="M87 158Q89.6 166 84 178" />
          <path d="M83.8 172.4 96.4 184.4V218.2H70V184.4Z" fill="#fff" strokeLinejoin="miter" />
          <circle cx={83.2} cy={184.2} r={1.8} fill={INK} />
          <path d="M76.2 198.2H90.2M76.2 206.4H86.2" stroke="#4a614f" strokeWidth={2.6} strokeLinecap="butt" />
        </g>
      );
  }
}

function Collar() {
  return (
    <path
      d="M-16 122.2-24 129.2-8 152.2-.2 146.4ZM16 122.2 24 129.2 8 152.2 .2 146.4Z"
      fill="#33443a"
    />
  );
}

/** Draws one agent around x = 0, with the ground at y = 400. For use inside an svg. */
export function Figure({ agent, pose, flip }: { agent: AgentId; pose: Pose; flip?: boolean }) {
  const clothId = useId();
  const arms = pose === "standing" ? STANDING[agent] : ARMS[pose];
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" transform={flip ? "scale(-1 1)" : undefined}>
      {pose === "standing" && <Legs agent={agent} />}
      <Torso agent={agent} clothId={clothId} />
      <UpperArm agent={agent} side={-1} elbow={arms[0].elbow} />
      <UpperArm agent={agent} side={1} elbow={arms[1].elbow} />
      <g className="lift" data-lifted={pose === "speaking" || undefined}>
        <Head agent={agent} pose={pose} />
      </g>
      {agent === "kavi" && <Collar />}
      {pose === "standing" && <Tool agent={agent} />}
      <Forearm agent={agent} {...arms[0]} />
      <g
        className={pose === "greeting" ? "wave" : undefined}
        style={{ transformOrigin: `${arms[1].elbow[0]}px ${arms[1].elbow[1]}px` }}
      >
        <Forearm agent={agent} {...arms[1]} />
      </g>
    </g>
  );
}

/** The part of a seated agent that shows under the table. */
export function SeatedLegs({ agent }: { agent: AgentId }) {
  const { thigh, calf, shoe } = LOOK[agent];
  return (
    <>
      {agent === "rana" ? (
        <>
          <path d="M-32 300H32L36 348H-36Z" fill={calf} />
          <path d="M-44 268C-44 256 -38 252.4 -28 252.4H28C38 252.4 44 256 44 268L40 304Q0 314 -40 304Z" fill={thigh} />
        </>
      ) : (
        <>
          <path d="M-30 290H-9V346H-28.4ZM30 290H9V346H28.4Z" fill={calf} />
          <rect x={-40} y={252.4} width={37} height={48} rx={13} fill={thigh} />
          <rect x={3} y={252.4} width={37} height={48} rx={13} fill={thigh} />
        </>
      )}
      <path
        d="M-44 362.4C-44 351 -36 345.4 -28 345.4H-7V362.4ZM44 362.4C44 351 36 345.4 28 345.4H7V362.4Z"
        fill={agent === "lumi" ? "#fff" : shoe}
      />
    </>
  );
}

/** One agent on their own: full length when standing, otherwise from the waist up. */
export function Character({
  agent,
  pose,
  flip,
  className = "",
}: {
  agent: AgentId;
  pose: Pose;
  flip?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox={pose === "standing" ? "-105 14 210 387" : "-93 14 186 218"}
      // Cut at the waist only, so a waving hand may cross into the next column.
      className={`block overflow-visible [clip-path:inset(-10%_-30%_0)] ${className}`}
    >
      <Figure agent={agent} pose={pose} flip={flip} />
    </svg>
  );
}

/** Head and shoulders on the agent's tint. */
export function Portrait({ agent, className }: { agent: AgentId; className?: string }) {
  return (
    <svg aria-hidden viewBox="-51 19.4 102 102" className={className} style={{ background: LOOK[agent].tint }}>
      <Figure agent={agent} pose="listening" />
    </svg>
  );
}
