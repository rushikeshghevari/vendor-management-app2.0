import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { colors } from '@theme/index';

/** Hand-placed, sparse node scatter (SVG viewBox units) — an abstract nod to procurement/business-network connections, not a literal illustration. */
const NODES: { cx: number; cy: number; r: number }[] = [
  { cx: 40, cy: 70, r: 3 },
  { cx: 130, cy: 40, r: 2.5 },
  { cx: 210, cy: 95, r: 2 },
  { cx: 30, cy: 170, r: 2 },
  { cx: 355, cy: 75, r: 3 },
  { cx: 375, cy: 190, r: 2.5 },
  { cx: 270, cy: 35, r: 2 },
  { cx: 60, cy: 610, r: 2.5 },
  { cx: 150, cy: 660, r: 2 },
  { cx: 320, cy: 630, r: 3 },
  { cx: 385, cy: 700, r: 2 },
  { cx: 20, cy: 700, r: 2.5 },
];

const EDGES: { x1: number; y1: number; x2: number; y2: number }[] = [
  { x1: 40, y1: 70, x2: 130, y2: 40 },
  { x1: 130, y1: 40, x2: 210, y2: 95 },
  { x1: 40, y1: 70, x2: 30, y2: 170 },
  { x1: 210, y1: 95, x2: 355, y2: 75 },
  { x1: 355, y1: 75, x2: 375, y2: 190 },
  { x1: 210, y1: 95, x2: 270, y2: 35 },
  { x1: 60, y1: 610, x2: 150, y2: 660 },
  { x1: 150, y1: 660, x2: 320, y2: 630 },
  { x1: 320, y1: 630, x2: 385, y2: 700 },
  { x1: 60, y1: 610, x2: 20, y2: 700 },
];

/**
 * Very low-opacity network-node pattern filling whatever bounded,
 * `position: relative` parent it's placed in (see `LoginScreen`'s hero
 * section). Deliberately near-invisible — the point is texture, not a
 * visible illustration.
 */
export function AuthBackground() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 720" preserveAspectRatio="xMidYMid slice">
        {EDGES.map((edge) => (
          <Line
            key={`${edge.x1}-${edge.y1}-${edge.x2}-${edge.y2}`}
            x1={edge.x1}
            y1={edge.y1}
            x2={edge.x2}
            y2={edge.y2}
            stroke={colors.primary[300]}
            strokeWidth={1}
            opacity={0.1}
          />
        ))}
        {NODES.map((node) => (
          <Circle
            key={`${node.cx}-${node.cy}`}
            cx={node.cx}
            cy={node.cy}
            r={node.r}
            fill={colors.primary[300]}
            opacity={0.18}
          />
        ))}
      </Svg>
    </View>
  );
}
