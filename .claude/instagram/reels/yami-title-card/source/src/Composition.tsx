import {
  AbsoluteFill,
  Composition,
  Easing,
  Interactive,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Inter (OFL 라이선스) 글꼴 파일을 public/fonts 에서 불러옵니다.
const fontFamily = "Inter";
for (const weight of ["500", "800", "900"]) {
  loadFont({
    family: fontFamily,
    url: staticFile(`fonts/inter-latin-${weight}-normal.woff2`),
    weight,
  });
}

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// 한 줄씩 아래에서 올라오며 나타나는 글자
const RiseLine: React.FC<{
  readonly children: React.ReactNode;
  readonly size: number;
  readonly weight: number;
  readonly color: string;
}> = ({ children, size, weight, color }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ overflow: "hidden", paddingBottom: size * 0.08 }}>
      <Interactive.Div
        name="Line"
        style={{
          fontFamily,
          fontSize: size,
          fontWeight: weight,
          lineHeight: 1,
          letterSpacing: "-0.045em",
          color,
          translate: interpolate(frame, [0, 0.6 * fps], ["0px 130%", "0px 0%"], {
            ...clamp,
            easing: ease,
          }),
        }}
      >
        {children}
      </Interactive.Div>
    </div>
  );
};

const Tag: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Interactive.Div
      name="Tag"
      style={{
        fontFamily,
        fontSize: 40,
        fontWeight: 800,
        letterSpacing: "0.02em",
        color: "#0d1322",
        background: "#c6f36b",
        padding: "10px 28px",
        borderRadius: 999,
        alignSelf: "flex-start",
        opacity: interpolate(frame, [0, 0.3 * fps], [0, 1], clamp),
        translate: interpolate(frame, [0, 0.5 * fps], ["0px 30px", "0px 0px"], {
          ...clamp,
          easing: ease,
        }),
      }}
    >
      Pocheon local
    </Interactive.Div>
  );
};

const Bar: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Interactive.Div
      name="Bar"
      style={{
        width: 520,
        height: 16,
        borderRadius: 8,
        background: "#c6f36b",
        transformOrigin: "0% 50%",
        scale: interpolate(frame, [0, 0.5 * fps], ["0 1", "1 1"], {
          ...clamp,
          easing: ease,
        }),
      }}
    />
  );
};

const Sub: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Interactive.Div
      name="Subtitle"
      style={{
        fontFamily,
        fontSize: 52,
        fontWeight: 500,
        letterSpacing: "-0.01em",
        color: "#aab2c4",
        opacity: interpolate(frame, [0, 0.4 * fps], [0, 1], clamp),
        translate: interpolate(frame, [0, 0.5 * fps], ["0px 24px", "0px 0px"], {
          ...clamp,
          easing: ease,
        }),
      }}
    >
      Food · Cafés · Dog-friendly
    </Interactive.Div>
  );
};

export const TitleCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: "#0d1322" }}>
      <AbsoluteFill
        style={{
          justifyContent: "center",
          paddingLeft: 120,
          paddingRight: 120,
          scale: interpolate(frame, [0, durationInFrames], [1, 1.04], clamp),
          transformOrigin: "0% 50%",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 36 }}>
          <div style={{ height: 70, display: "flex" }}>
            <Sequence layout="none" name="Tag">
              <Tag />
            </Sequence>
          </div>
          <div>
            <div style={{ height: 281 }}>
              <Sequence from={0.15 * fps} layout="none" name="YAMI">
                <RiseLine size={260} weight={900} color="#f6f4ee">YAMI</RiseLine>
              </Sequence>
            </div>
            <div style={{ height: 182 }}>
              <Sequence from={0.3 * fps} layout="none" name="WEEKEND">
              <RiseLine size={168} weight={900} color="#c6f36b">WEEKEND</RiseLine>
              </Sequence>
            </div>
          </div>
          <div style={{ height: 16 }}>
            <Sequence from={0.7 * fps} layout="none" name="Bar">
              <Bar />
            </Sequence>
          </div>
          <div style={{ height: 64 }}>
            <Sequence from={0.9 * fps} layout="none" name="Subtitle">
              <Sub />
            </Sequence>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const MyComposition = () => {
  return (
    <Composition
      id="YamiTitle"
      component={TitleCard}
      durationInFrames={90}
      fps={30}
      width={1080}
      height={1920}
    />
  );
};
