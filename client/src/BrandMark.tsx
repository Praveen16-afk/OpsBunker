export function BrandMark({ size = 29 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size + 1}
      viewBox="0 0 32 32"
      fill="currentColor"
      className="text-violet-400"
    >
      <path d="M16 1 31 9 16 17 1 9Z" />
      <path d="m1 16 5-2.7 10 5.4 10-5.4 5 2.7-15 8Z" opacity=".78" />
      <path d="m1 23 5-2.7 10 5.4 10-5.4 5 2.7-15 8Z" opacity=".52" />
    </svg>
  );
}
