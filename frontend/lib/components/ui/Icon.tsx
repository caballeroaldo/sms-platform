import type { SVGProps } from 'react';

const paths = {
  shield: ['M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6Z', 'm8 12 3 3 5-5'],
  dashboard: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M3 14h7v7H3z', 'M14 14h7v7h-7z'],
  clients: ['M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', 'M3 21v-2a6 6 0 0 1 12 0v2', 'M16 4a3 3 0 0 1 0 6', 'M21 21v-2a6 6 0 0 0-4-5.65'],
  campaigns: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
  templates: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z', 'M14 2v6h6', 'M8 13h8', 'M8 17h6'],
  messages: ['M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8Z'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10 21h4'],
  smartphone: ['M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z', 'M10 5h4', 'M11 19h2'],
  compose: ['M12 20H4V4h8', 'm16 3 5 5-9 9H7v-5Z', 'm14 5 5 5'],
  calendar: ['M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'M16 2v4', 'M8 2v4', 'M3 10h18'],
  repeat: ['m17 2 4 4-4 4', 'M3 11V9a3 3 0 0 1 3-3h15', 'm7 22-4-4 4-4', 'M21 13v2a3 3 0 0 1-3 3H3'],
  check: ['m5 12 4 4L19 6'],
  'check-check': ['m18 6-7 7-3-3', 'm22 10-7 7-3-3', 'm2 12 4 4 2-2'],
  clock: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M12 6v6l4 2'],
  'alert-circle': ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M12 8v4', 'M12 16h.01'],
  'alert-triangle': ['M10.3 3.5 1.8 18.3a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.5a2 2 0 0 0-3.4 0Z', 'M12 9v4', 'M12 17h.01'],
  info: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z', 'M12 11v6', 'M12 7h.01'],
  x: ['M18 6 6 18', 'm6 6 12 12'],
  plus: ['M12 5v14', 'M5 12h14'],
  upload: ['M12 16V3', 'm7 8 5-5 5 5', 'M3 16v4a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-4'],
  edit: ['m16 3 5 5-12 12-6 1 1-6Z', 'm14 5 5 5'],
  trash: ['M3 6h18', 'M5 6l1 15h12l1-15', 'M9 6V3h6v3', 'M10 10v7', 'M14 10v7'],
  'arrow-right': ['M5 12h14', 'm12 5 7 7-7 7'],
  'arrow-left': ['M19 12H5', 'm12 19-7-7 7-7'],
  'arrow-up': ['M12 19V5', 'm5 12 7-7 7 7'],
  'arrow-down': ['M12 5v14', 'm5 12 7 7 7-7'],
  'arrow-down-left': ['M17 7 7 17', 'M7 7v10h10'],
  'arrow-up-right': ['M7 17 17 7', 'M7 7h10v10'],
  eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z', 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z'],
  'eye-off': ['M3 3l18 18', 'M10.6 5.1A10 10 0 0 1 12 5c7 0 10 7 10 7a16 16 0 0 1-3 4', 'M6 6a16 16 0 0 0-4 6s3 7 10 7a12 12 0 0 0 5-1', 'M10 10a3 3 0 0 0 4 4'],
  loader: ['M12 2a10 10 0 1 1-10 10'],
  sun: ['M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', 'M12 2v2', 'M12 20v2', 'M2 12h2', 'M20 12h2', 'm4.9 4.9 1.4 1.4', 'm17.7 17.7 1.4 1.4', 'm4.9 19.1 1.4-1.4', 'm17.7 6.3 1.4-1.4'],
  moon: ['M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z'],
} as const;

export type IconName = keyof typeof paths;
type IconProps = Omit<SVGProps<SVGSVGElement>, 'name' | 'children'> & {
  name: IconName;
  size?: number;
  label?: string;
};

export function Icon({ name, size = 20, label, className = '', ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}
      className={`inline-block shrink-0 align-middle ${className}`} {...props}>
      {paths[name].map(path => <path key={path} d={path} />)}
    </svg>
  );
}
