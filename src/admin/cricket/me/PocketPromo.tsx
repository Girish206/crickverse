import "./pocketPromo.css";

// A card at the top of Home for RunMitra's sister app, Pocket, drawn like
// RunMitra's "Almost there" badge cards but in Pocket's own amber and
// graphite: slowly turning light rays, the logo in a medal ring. Tapping it
// opens Pocket on the Play Store. (Pocket shows RunMitra the same way.)

const STORE_URL = "https://play.google.com/store/apps/details?id=in.pocket.app";

export function PocketPromo() {
  return (
    <section className="ppm" aria-label="Pocket">
      {/* Not this app's address, so in the Android app it opens the Play Store. */}
      <a href={STORE_URL} target="_blank" rel="noopener noreferrer" className="ppm-card">
        <span className="ppm-medal" aria-hidden="true">
          <span className="ppm-medal-face">
            <img src="/assets/promo/pocket-logo.svg" alt="" draggable={false} />
          </span>
          <span className="ppm-medal-ribbon">Pocket</span>
        </span>
        <span className="ppm-text">
          <span className="ppm-tag">
            <i className="fa-solid fa-wallet" aria-hidden="true"></i>
            By the makers of RunMitra
          </span>
          <strong className="ppm-name">Pocket</strong>
          <span className="ppm-line">Track spending, split bills and save towards goals.</span>
          <span className="ppm-cta">
            <i className="fa-brands fa-google-play" aria-hidden="true"></i> Get it on Google Play
          </span>
        </span>
      </a>
    </section>
  );
}
