import React, { useState } from 'react';

export const PatoghLogo: React.FC<{
  size?: number;
  compact?: boolean;
  showBeta?: boolean;
}> = ({ size = 34, compact = false, showBeta = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span className="inline-flex items-center shrink-0">
      {!imgFailed ? (
        <img
          src="/img/logo.png"
          alt="PatoghBot"
          width={compact ? 56 : 64}
          height={size}
          onError={() => setImgFailed(true)}
          className="object-contain w-auto shrink-0"
          style={{ height: size }}
        />
      ) : (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M6 8C6 5.79086 7.79086 4 10 4H26C28.2091 4 30 5.79086 30 8V22C30 24.2091 28.2091 26 26 26H15L9 31.5V26H10C7.79086 26 6 24.2091 6 22V8Z"
            fill="#12161C"
            stroke="#B5F23D"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12 11.5L18.5 15L12 18.5V11.5Z" fill="#B5F23D" />
          <path
            d="M20.5 17.5C20.5 19.2 21.8 20.5 23.5 20.5C25.2 20.5 26.2 19.3 26.2 17.7V13.5"
            stroke="#B5F23D"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      )}
      {showBeta && (
        <span className="beta-pill" aria-label="نسخه بتا">
          BETA
        </span>
      )}
    </span>
  );
};
