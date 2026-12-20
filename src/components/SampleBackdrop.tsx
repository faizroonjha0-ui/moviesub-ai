import { useState } from "react";
import { Film } from "lucide-react";

interface SampleBackdropProps {
  theme: "turkish-harbor" | "spanish-courtyard" | "english-studio";
  imageUrl: string | null;
  title: string;
  playing?: boolean;
  className?: string;
}

export function SampleBackdrop({
  theme,
  imageUrl,
  title,
  playing = false,
  className = "",
}: SampleBackdropProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#0F131A] ${className}`}>
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover animate-cinema-drift ${
            playing ? "" : "cinema-drift-paused"
          }`}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/25" />
      </div>
    );
  }

  if (theme === "turkish-harbor") {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-b from-[#0C192C] via-[#17283E] to-[#0A111A] ${className}`}
      >
        {/* Subtle blue-hour Istanbul horizon silhouette */}
        <svg
          viewBox="0 0 1280 720"
          preserveAspectRatio="xMidYMid slice"
          className={`h-full w-full animate-cinema-drift ${
            playing ? "" : "cinema-drift-paused"
          }`}
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="bosphorusGlow" cx="62%" cy="46%" r="55%">
              <stop offset="0%" stopColor="#E5A93C" stopOpacity="0.28" />
              <stop offset="45%" stopColor="#3B5B85" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#091322" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#162942" />
              <stop offset="100%" stopColor="#070C14" />
            </linearGradient>
          </defs>
          <rect width="1280" height="720" fill="url(#bosphorusGlow)" />
          {/* Soft moonlight & distant sky haze */}
          <circle cx="960" cy="180" r="210" fill="#E5A93C" opacity="0.06" />
          {/* Distant hills & dome silhouette */}
          <path
            d="M0 430 L120 405 L210 412 L265 390 L280 390 L284 345 L290 345 L294 390 L330 392 C355 360 395 360 420 392 L456 392 L460 348 L466 348 L470 392 L580 410 L760 402 L860 385 C895 340 945 340 980 385 L1000 385 L1005 322 L1012 322 L1017 385 L1120 402 L1280 390 L1280 460 L0 460 Z"
            fill="#0D1827"
            opacity="0.92"
          />
          {/* Water plane */}
          <rect x="0" y="452" width="1280" height="268" fill="url(#waterGrad)" />
          {/* Warm waterfront light reflections */}
          <g fill="#E5A93C">
            <rect x="240" y="446" width="8" height="3" rx="1.5" opacity="0.7" />
            <rect x="360" y="444" width="10" height="3" rx="1.5" opacity="0.65" />
            <rect x="410" y="446" width="7" height="3" rx="1.5" opacity="0.55" />
            <rect x="612" y="445" width="9" height="3" rx="1.5" opacity="0.6" />
            <rect x="896" y="444" width="12" height="3" rx="1.5" opacity="0.75" />
            <rect x="945" y="445" width="9" height="3" rx="1.5" opacity="0.65" />
            <rect x="1062" y="446" width="8" height="3" rx="1.5" opacity="0.55" />
            <rect x="234" y="472" width="22" height="2" rx="1" opacity="0.28" />
            <rect x="352" y="478" width="32" height="2" rx="1" opacity="0.25" />
            <rect x="600" y="486" width="28" height="2" rx="1" opacity="0.2" />
            <rect x="880" y="474" width="44" height="2.5" rx="1" opacity="0.32" />
            <rect x="938" y="492" width="34" height="2" rx="1" opacity="0.22" />
            <rect x="870" y="514" width="56" height="2" rx="1" opacity="0.16" />
            <rect x="344" y="508" width="42" height="2" rx="1" opacity="0.14" />
          </g>
          {/* Distant ferry silhouette */}
          <path
            d="M520 468 L615 468 L608 480 L515 480 Z"
            fill="#0A121C"
            opacity="0.9"
          />
          <rect x="530" y="460" width="68" height="8" rx="2" fill="#101B29" />
          <g fill="#FDE68A" opacity="0.85">
            <rect x="536" y="462" width="7" height="3" rx="0.5" />
            <rect x="548" y="462" width="7" height="3" rx="0.5" />
            <rect x="560" y="462" width="7" height="3" rx="0.5" />
            <rect x="572" y="462" width="7" height="3" rx="0.5" />
            <rect x="584" y="462" width="7" height="3" rx="0.5" />
          </g>
          {/* Stone balustrade foreground hint */}
          <rect x="0" y="560" width="1280" height="160" fill="#070B11" opacity="0.52" />
          <line x1="0" y1="560" x2="1280" y2="560" stroke="#2B3D56" strokeOpacity="0.35" strokeWidth="2" />
        </svg>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center bg-gradient-to-br from-[#161B22] via-[#10141A] to-[#0B0D10] ${className}`}
    >
      <Film className="h-10 w-10 text-[#3F4857]" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
    </div>
  );
}
