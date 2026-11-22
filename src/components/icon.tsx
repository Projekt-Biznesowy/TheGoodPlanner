import type { ReactElement } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Icon set from Figma "Elementy UI · Ikony" (24 px grid, 1.9 stroke). */
export type IconName =
  | 'cal'
  | 'logo'
  | 'users'
  | 'search'
  | 'bell'
  | 'user'
  | 'pencil'
  | 'inbox'
  | 'plus'
  | 'left'
  | 'right'
  | 'down'
  | 'download'
  | 'upload'
  | 'wifioff'
  | 'alert'
  | 'info'
  | 'eyeoff'
  | 'x'
  | 'check'
  | 'building'
  | 'cap'
  | 'monitor'
  | 'send'
  | 'video'
  | 'calPlus'
  | 'file';

const GLYPHS: Record<IconName, ReactElement[]> = {
  cal: [
    <Rect key="r" x={3} y={4.5} width={18} height={16} rx={3} />,
    <Path key="p" d="M3 9.5h18M8 2.5v4M16 2.5v4" />,
  ],
  logo: [
    <Rect key="r" x={3} y={4.5} width={18} height={16} rx={3} />,
    <Path key="p1" d="M3 9.5h18M8 2.5v4M16 2.5v4" />,
    <Path key="p2" d="m8.5 14.5 2.5 2.5 4.5-4.5" />,
  ],
  users: [
    <Circle key="c" cx={9} cy={8} r={3.5} />,
    <Path
      key="p"
      d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2"
    />,
  ],
  search: [<Circle key="c" cx={11} cy={11} r={7} />, <Path key="p" d="m20.5 20.5-4.5-4.5" />],
  bell: [<Path key="p1" d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z" />, <Path key="p2" d="M10 21h4" />],
  user: [
    <Circle key="c1" cx={12} cy={12} r={9} />,
    <Circle key="c2" cx={12} cy={10} r={3} />,
    <Path key="p" d="M6.5 18.5c1.3-2.2 3.2-3.3 5.5-3.3s4.2 1.1 5.5 3.3" />,
  ],
  pencil: [<Path key="p1" d="M4 20h4L19 9l-4-4L4 16z" />, <Path key="p2" d="m13.5 6.5 4 4" />],
  inbox: [
    <Path key="p1" d="M3 13.5 5.5 5h13l2.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19z" />,
    <Path key="p2" d="M3 13.5h5l1.5 2.5h5l1.5-2.5h5" />,
  ],
  plus: [<Path key="p" d="M12 5v14M5 12h14" />],
  left: [<Path key="p" d="m15 6-6 6 6 6" />],
  right: [<Path key="p" d="m9 6 6 6-6 6" />],
  down: [<Path key="p" d="m6 9 6 6 6-6" />],
  download: [
    <Path key="p1" d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />,
    <Path key="p2" d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />,
  ],
  upload: [
    <Path key="p1" d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />,
    <Path key="p2" d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />,
  ],
  wifioff: [
    <Path key="p1" d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0" />,
    <Path key="p2" d="M3 3l18 18" />,
  ],
  alert: [<Circle key="c" cx={12} cy={12} r={9} />, <Path key="p" d="M12 7.5v5.5M12 16.5h.01" />],
  info: [<Circle key="c" cx={12} cy={12} r={9} />, <Path key="p" d="M12 11v5M12 8h.01" />],
  eyeoff: [
    <Path
      key="p1"
      d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.5 9.5 6-.4.7-1.3 1.9-2.5 3M6.4 7.4C4.6 8.6 3.2 10.3 2.5 12c1 1.5 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1"
    />,
    <Path key="p2" d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />,
  ],
  x: [<Path key="p" d="M6 6l12 12M18 6 6 18" />],
  check: [<Circle key="c" cx={12} cy={12} r={9} />, <Path key="p" d="m8 12.5 2.8 2.8L16 10" />],
  building: [
    <Path key="p1" d="M3 9.5 12 4l9 5.5" />,
    <Path key="p2" d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18" />,
  ],
  cap: [
    <Path key="p1" d="M2.5 9 12 4.5 21.5 9 12 13.5z" />,
    <Path key="p2" d="M6.5 11v4.5c1.5 1.6 3.4 2.4 5.5 2.4s4-.8 5.5-2.4V11M21.5 9v5" />,
  ],
  monitor: [
    <Rect key="r" x={3} y={4} width={18} height={12} rx={2} />,
    <Path key="p" d="M8 20h8M12 16v4M7 9h6M7 12h4" />,
  ],
  send: [<Path key="p" d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5-7.5-4z" />],
  calPlus: [
    <Rect key="r" x={3} y={4.5} width={18} height={16} rx={3} />,
    <Path key="p" d="M3 9.5h18M8 2.5v4M16 2.5v4M12 13v4M10 15h4" />,
  ],
  file: [
    <Path key="p1" d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />,
    <Path key="p2" d="M14 3v5h5M9 14h6M9 17h4" />,
  ],
  video: [
    <Rect key="r" x={3} y={6} width={13} height={12} rx={2.5} />,
    <Path key="p" d="m16 10.5 5-3v9l-5-3z" />,
  ],
};

interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 24, color, strokeWidth = 1.9 }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round">
      {GLYPHS[name]}
    </Svg>
  );
}
