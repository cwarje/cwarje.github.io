import { forwardRef } from 'react';
import type { LucideProps } from 'lucide-react';

/** Lucide-compatible putter silhouette for Mini Golf cards. */
export const MinigolfIcon = forwardRef<SVGSVGElement, LucideProps>(
  (
    {
      color = 'currentColor',
      size = 24,
      strokeWidth = 2,
      absoluteStrokeWidth,
      className,
      children: _c,
      ...rest
    },
    ref,
  ) => (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={absoluteStrokeWidth ? (Number(strokeWidth) * 24) / Number(size) : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={['lucide', 'lucide-minigolf', className].filter(Boolean).join(' ')}
      aria-hidden="true"
      {...rest}
    >
      <g transform="translate(0, 24) scale(1, -1)">
        <path d="M17.5 20.5 9.75 8" />
        <ellipse cx="6.75" cy="9.35" rx="3.35" ry="2.2" transform="rotate(-52 6.75 9.35)" />
      </g>
    </svg>
  ),
);

MinigolfIcon.displayName = 'MinigolfIcon';