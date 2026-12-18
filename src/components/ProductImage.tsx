"use client";

import { useState } from "react";
import { CupSoda } from "lucide-react";

interface ProductImageProps {
  src: string;
  alt: string;
  label: string;
  className?: string;
}

export function ProductImage({
  src,
  alt,
  label,
  className = "h-16 w-16",
}: ProductImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`${className} flex shrink-0 flex-col items-center justify-center rounded-xl border border-[#ff7a00]/30 bg-gradient-to-br from-amber-50 to-orange-50 text-[#ff7a00]`}
      >
        <CupSoda className="h-6 w-6" />
        <span className="mt-0.5 text-[10px] font-bold">{label}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setHasError(true)}
      className={`${className} shrink-0 rounded-xl border border-stone-200 object-cover`}
    />
  );
}
