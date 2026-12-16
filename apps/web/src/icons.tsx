/**
 * The logo mark and the header's navigation icons, inlined so they need no asset loading and follow the theme
 * (`currentColor`). The same captain is the favicon (`public/favicon.svg`); the full logo is `public/logo.svg`.
 * All of them are decorative: the link next to each one carries the text.
 */

interface IconProps {
  size?: number;
  className?: string;
}

/** The captain from the logo, on a rounded sea tile. */
export function LogoMark({ size = 32, className }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" fill="#1f93b4" />
      <g transform="translate(32 61) scale(1.12)">
        <circle cx="0" cy="-23" r="15.5" fill="#f9c59b" />
        <path d="M-15.5 -24Q-17 -4 0 -3Q17 -4 15.5 -24Q9 -15 0 -15Q-9 -15 -15.5 -24Z" fill="#fff" />
        <path d="M-7 -14.5Q0 -6 7 -14.5Q0 -12.5 -7 -14.5Z" fill="#8a2a33" stroke="#8a2a33" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M-10 -17Q-5 -13 0 -17Q5 -13 10 -17Q5 -21 0 -18.5Q-5 -21 -10 -17Z" fill="#fff" stroke="#d5dde6" strokeWidth="1" />
        <ellipse cx="0" cy="-21" rx="3.2" ry="2.6" fill="#eb9d7c" />
        <g fill="none" stroke="#1b1b2f" strokeWidth="2.4" strokeLinecap="round">
          <path d="M-9.5 -25q3-4.5 6 0" />
          <path d="M3.5 -25q3-4.5 6 0" />
        </g>
        <g transform="rotate(-8 0 -36)">
          <path d="M-15 -33Q-18 -50 0 -51Q18 -50 15 -33Q0 -38 -15 -33Z" fill="#fff" />
          <path d="M-15 -35Q0 -40 15 -35V-30Q0 -35 -15 -30Z" fill="#16285c" />
          <path d="M-17 -30Q0 -36 17 -30Q18 -26 14 -26Q0 -31 -14 -26Q-18 -26 -17 -30Z" fill="#0d1838" />
          <circle cx="0" cy="-43.5" r="3.6" fill="#ffcf4a" />
        </g>
      </g>
    </svg>
  );
}

function Line({ size = 20, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Surveys: a fleet of two little boats, like the option boats in the logo. */
export function SurveysIcon(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M3 13h10l-2 4H5z" />
      <path d="M8 13V5l-4 5h4" />
      <path d="M14 17h7l-1.5 3h-4z" />
      <path d="M17.5 17v-6l3 3.5h-3" />
      <path d="M2 21q2-1.5 4 0t4 0" />
    </Line>
  );
}

/** Builder: a boat on the slipway with a hammer, for making a new survey. */
export function BuilderIcon(props: IconProps) {
  return (
    <Line {...props}>
      <path d="M2 14h13l-2.5 5H4.5z" />
      <path d="M6 22h6" />
      <path d="M9 19v3" />
      <path d="M14 3l4 4" />
      <path d="M12.5 4.5l3-3 5 5-3 3" />
      <path d="M16 9l-5 5" />
    </Line>
  );
}
