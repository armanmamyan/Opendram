/** Display a tight crop of the supplied wordmark without modifying its pixels. */
export function BrandLogo({ className = "w-36" }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Open Dram"
      className={`relative inline-block shrink-0 overflow-hidden align-middle ${className}`}
      style={{ aspectRatio: "1056 / 243" }}
    >
      <img
        src="./brand/opendram.png"
        alt=""
        aria-hidden
        draggable={false}
        className="pointer-events-none absolute max-w-none contrast-125 mix-blend-multiply invert dark:mix-blend-screen dark:invert-0"
        style={{
          width: "145.454545%",
          height: "auto",
          left: "-22.443182%",
          top: "-158.436214%",
        }}
      />
    </span>
  );
}
