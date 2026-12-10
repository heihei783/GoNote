import type { WeatherKind } from '../../lib/weather';

interface WeatherIconProps {
  kind: WeatherKind;
  size?: number;
  className?: string;
}

export const WeatherIcon = ({ kind, size = 20, className = '' }: WeatherIconProps) => {
  switch (kind) {
    case 'sunny':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="7" fill="#FBBF24" stroke="#F59E0B" strokeWidth="1.5" />
          <g stroke="#F59E0B" strokeWidth="2" strokeLinecap="round">
            <line x1="16" y1="3" x2="16" y2="6" />
            <line x1="16" y1="26" x2="16" y2="29" />
            <line x1="3" y1="16" x2="6" y2="16" />
            <line x1="26" y1="16" x2="29" y2="16" />
            <line x1="6.8" y1="6.8" x2="9" y2="9" />
            <line x1="23" y1="23" x2="25.2" y2="25.2" />
            <line x1="25.2" y1="6.8" x2="23" y2="9" />
            <line x1="9" y1="23" x2="6.8" y2="25.2" />
          </g>
        </svg>
      );
    case 'moon':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M21.5 20.5A8.5 8.5 0 0 1 11.5 7a8.5 8.5 0 1 0 10 13.5Z"
            fill="#FDE68A"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="23" cy="9" r="1.5" fill="#FDE68A" />
          <circle cx="26" cy="13" r="1" fill="#FDE68A" />
        </svg>
      );
    case 'partly-cloudy':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="5.5" fill="#FBBF24" />
          <path
            d="M11 24h12.5a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 12.4 13.8 4.8 4.8 0 0 0 11 24Z"
            fill="#E0F2FE"
            stroke="#93C5FD"
            strokeWidth="1.4"
          />
        </svg>
      );
    case 'rain':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M8.5 20h14a4.5 4.5 0 0 0 .6-8.96A6.2 6.2 0 0 0 11 9.8 5 5 0 0 0 8.5 20Z"
            fill="#CBD5E1"
            stroke="#94A3B8"
            strokeWidth="1.4"
          />
          <g stroke="#38BDF8" strokeWidth="2" strokeLinecap="round">
            <line x1="11" y1="23" x2="9.5" y2="27" />
            <line x1="16" y1="23" x2="14.5" y2="27" />
            <line x1="21" y1="23" x2="19.5" y2="27" />
          </g>
        </svg>
      );
    case 'snow':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M8.5 19h14a4.5 4.5 0 0 0 .6-8.96A6.2 6.2 0 0 0 11 8.8 5 5 0 0 0 8.5 19Z"
            fill="#E2E8F0"
            stroke="#94A3B8"
            strokeWidth="1.4"
          />
          <circle cx="11" cy="24" r="1.6" fill="#7DD3FC" />
          <circle cx="16" cy="25.5" r="1.6" fill="#7DD3FC" />
          <circle cx="21" cy="24" r="1.6" fill="#7DD3FC" />
        </svg>
      );
    case 'thunder':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M8.5 19h14a4.5 4.5 0 0 0 .6-8.96A6.2 6.2 0 0 0 11 8.8 5 5 0 0 0 8.5 19Z"
            fill="#94A3B8"
            stroke="#64748B"
            strokeWidth="1.4"
          />
          <polygon points="16,19 13,24 16,24 14.5,29 20,22.5 17,22.5" fill="#FBBF24" />
        </svg>
      );
    case 'fog':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M9 17h14a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 12.5 8 4.5 4.5 0 0 0 9 17Z"
            fill="#CBD5E1"
          />
          <g stroke="#94A3B8" strokeWidth="2" strokeLinecap="round">
            <line x1="7" y1="21" x2="25" y2="21" />
            <line x1="9" y1="25" x2="23" y2="25" />
          </g>
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
          <path
            d="M8.5 22h14a4.5 4.5 0 0 0 .6-8.96A6.2 6.2 0 0 0 11 11.8 5 5 0 0 0 8.5 22Z"
            fill="#E2E8F0"
            stroke="#94A3B8"
            strokeWidth="1.4"
          />
        </svg>
      );
  }
};
