interface BrandLogoProps {
  size?: 'sm' | 'lg';
}

export function BrandLogo({ size = 'sm' }: BrandLogoProps) {
  const isLarge = size === 'lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 -rotate-3 items-center justify-center bg-[#D4351C] text-white shadow-sm ring-1 ring-[#B82B15]/20 ${
          isLarge ? 'h-11 w-11 rounded-2xl' : 'h-9 w-9 rounded-xl'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={isLarge ? 'h-6 w-6' : 'h-5 w-5'}
          aria-hidden="true"
        >
          <path
            d="M4 8.5A2 2 0 0 1 6 6.5h12a2 2 0 0 1 2 2v1.75a1.75 1.75 0 0 0 0 3.5V15.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.75a1.75 1.75 0 0 0 0-3.5V8.5Z"
            fill="currentColor"
          />
          <path
            d="M9.5 9.25v5.5"
            stroke="#D4351C"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeDasharray="1.5 2.25"
          />
        </svg>
      </span>
      <span
        className={`font-extrabold lowercase tracking-tight text-[#D4351C] ${
          isLarge ? 'text-2xl sm:text-3xl' : 'text-xl'
        }`}
      >
        clockiticketing
      </span>
    </div>
  );
}
