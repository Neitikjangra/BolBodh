import { useState } from 'react';

const LOGO_SRC = '/assets/aistudio/BolBodh_Spoken_b149222f.png';

interface BrandLogoProps {
  variant?: 'sidebar' | 'emblem' | 'mobile' | 'crest';
  className?: string;
}

/**
 * Renders the supplied BolBodh logo with mathematically calibrated framing.
 * The source PNG is 1440×1440 with the artwork centered inside a 529×527 box
 * (31.6% uniform outer margin). Scaling by ~2.45–2.6 inside an overflow-hidden
 * square container crops the dead padding cleanly while staying razor-sharp,
 * and `mix-blend-mode: multiply` melts the white backdrop into ivory surfaces.
 */
export function BrandLogo({ variant = 'sidebar', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`bb-logo-fallback bb-logo-fallback--${variant} ${className}`}
        aria-label="BolBodh"
      >
        <span>ब</span>
        {variant !== 'crest' && <strong>BolBodh</strong>}
      </div>
    );
  }

  return (
    <div
      className={`bb-logo bb-logo--${variant} ${className}`}
      aria-label="BolBodh — Samjho apni bhasha mein."
    >
      <img
        src={LOGO_SRC}
        alt="BolBodh — Samjho apni bhasha mein."
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
