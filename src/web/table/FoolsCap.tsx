/** Whoever lost the last round wears it. */
export function FoolsCap({ size, label }: { size: number; label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role="img"
      aria-label={label}
      aria-hidden={!label}
    >
      <CapShape />
    </svg>
  );
}

export function CapShape() {
  return (
    <>
      <path
        fill="var(--red)"
        d="M12 18H5c0-3.200.200-5.200-.700-6.200-.700-.800-1.600-.200-2 1.400C.900 7.800 3.500 3.900 7.500 4.200 10 4.400 11.500 6.300 12 9z"
      />
      <path
        fill="var(--sky)"
        d="M12 18h7c0-3.200-.200-5.200.700-6.200.700-.800 1.600-.200 2 1.400C23.100 7.800 20.500 3.900 16.500 4.200 14 4.400 12.500 6.300 12 9z"
      />
      <rect x="4" y="17" width="16" height="3.600" rx="1.800" fill="var(--paper)" />
      <circle cx="2.300" cy="14.800" r="1.900" fill="var(--brass)" />
      <circle cx="21.700" cy="14.800" r="1.900" fill="var(--brass)" />
    </>
  );
}
