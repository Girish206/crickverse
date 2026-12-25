import "./BrandSignature.css";

// The Girish Creations "GC" monogram, as in Pocket's signature and the
// portfolio's public/logo/logo.svg; drawn inline so it takes the
// signature's colour.
const GC_MARK =
  "M37 25A25 25 0 1 0 62 50H50A13 13 0 1 1 37 37ZM82.15 33.93A25 25 0 1 0 82.15 66.07L72.96 58.36A13 13 0 1 1 72.96 41.64Z";

// "DESIGNED & BUILT BY" between two fading hairlines, then the Girish
// Creations monogram (logo only, no name, as in Pocket). Full size on the
// sign-in screen; `small` at the foot of pages and in the phone menu drawer.
export function BrandSignature({ small = false }: { small?: boolean }) {
  return (
    <div className={`brand-signature ${small ? "brand-signature-sm" : "brand-signature-on-dark"}`}>
      <span className="brand-signature-by">Designed &amp; built by</span>
      <svg className="brand-signature-logo" viewBox="10 23 79 54" role="img" aria-label="Girish Creations">
        <title>Girish Creations</title>
        <path fillRule="evenodd" fill="currentColor" d={GC_MARK} />
      </svg>
    </div>
  );
}
