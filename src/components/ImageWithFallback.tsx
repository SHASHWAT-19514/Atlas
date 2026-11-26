import { useEffect, useState } from 'react';
import { Building2, Compass } from 'lucide-react';
import { ProductCategory } from '../engine/types';

interface ImageWithFallbackProps {
  src?: string;
  alt: string;
  category: ProductCategory;
  className?: string;
}

export function ImageWithFallback({
  src,
  alt,
  category,
  className = '',
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    const Icon = category === 'hotel' ? Building2 : Compass;
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon className="w-6 h-6 text-slate-400 mb-1" strokeWidth={1.5} />
        <span className="text-[11px] font-medium text-slate-500 px-3 text-center line-clamp-1">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
