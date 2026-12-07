import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Globe2,
  Instagram,
  MapPin,
  MessageCircle,
} from "lucide-react";

type Social = {
  id: string;
  label: string;
  href: string;
  subtitle?: string;
  icon: ReactNode;
};

function PinterestIcon() {
  return (
    <svg className="link-pinterest-icon" viewBox="0 0 24 26" aria-hidden="true">
      <path d="M12.04 0C5.425 0 2.018 4.758 2.018 8.65c0 2.382.9 4.5 2.833 5.29.317.13.601.004.693-.345.064-.242.215-.853.282-1.107.092-.348.056-.47-.2-.775-.56-.662-.92-1.52-.92-2.735 0-3.526 2.638-6.684 6.868-6.684 3.747 0 5.806 2.29 5.806 5.348 0 4.023-1.78 7.417-4.424 7.417-1.46 0-2.552-1.207-2.203-2.688.42-1.77 1.234-3.68 1.234-4.956 0-1.14-.612-2.09-1.88-2.09-1.49 0-2.69 1.54-2.69 3.602 0 1.314.444 2.204.444 2.204L6.08 20.39c-.525 2.212-.079 4.923-.041 5.2.022.163.233.202.34.08.14-.184 1.946-2.414 2.56-4.562.174-.609.996-3.88.996-3.88.492.938 1.93 1.763 3.46 1.763 4.553 0 7.644-4.15 7.644-9.71C21.04 4.07 17.45 0 12.04 0z" />
    </svg>
  );
}

const website = "https://crysmona.com/";
const links: Social[] = [
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/thecrysmona/",
    subtitle: "@thecrysmona · Instagram profile",
    icon: <Instagram />,
  },
  {
    id: "pinterest",
    label: "Pinterest",
    href: "https://www.pinterest.com/thecrysmona/",
    subtitle: "thecrysmona · Pinterest profile",
    icon: <PinterestIcon />,
  },
  {
    id: "whatsapp-jaipur",
    label: "WhatsApp",
    href: "https://wa.me/919799035102",
    subtitle: "+91 97990 35102 · Chat with us",
    icon: <MessageCircle />,
  },
  {
    id: "whatsapp-orders",
    label: "WhatsApp",
    href: "https://wa.me/917733925438",
    subtitle: "+91 77339 25438 · Chat with us",
    icon: <MessageCircle />,
  },
];

export default function LinkPage() {
  const [mapHref, setMapHref] = useState(
    "https://www.google.com/maps/search/?api=1&query=Crysmona%2C%20Jaipur",
  );
  const [locationLabel, setLocationLabel] = useState("Find us in Jaipur");

  useEffect(() => {
    document.title = "Crysmona | Explore & Connect";
    fetch("/api/storefront")
      .then((response) => (response.ok ? response.json() : null))
      .then((store) => {
        const addressHtml = store?.content?.find(
          (item: { block_key?: string; body?: string; active?: boolean }) =>
            item.block_key === "contact-company-address" && item.active !== false,
        )?.body;
        if (!addressHtml) return;
        const address = new DOMParser()
          .parseFromString(addressHtml, "text/html")
          .body.textContent?.replace(/\s+/g, " ")
          .trim();
        if (!address) return;
        setLocationLabel(address);
        setMapHref(
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
        );
      })
      .catch(() => {});
  }, []);

  return (
    <main className="link-page">
      <div className="link-page__glow" aria-hidden="true" />
      <div className="link-page__wrap">
        <header className="link-profile">
          <a className="link-profile__logo" href={website} aria-label="Crysmona website" target="_blank" rel="noreferrer">
            <img src="/assets/crysmona-logo-cropped.png" alt="Crysmona Gems & Jewellery" />
          </a>
          <span className="link-profile__eyebrow">GEMSTONES · FINE JEWELLERY</span>
          <p>Gemstones and jewellery, chosen to become part of your story.</p>

          <nav className="link-socials" aria-label="Crysmona social profiles">
            <a href={website} aria-label="Crysmona website" target="_blank" rel="noreferrer"><Globe2 /></a>
            <a href={links[0].href} aria-label="Crysmona on Instagram" target="_blank" rel="noreferrer"><Instagram /></a>
            <a href={links[1].href} aria-label="Crysmona on Pinterest" target="_blank" rel="noreferrer"><PinterestIcon /></a>
            <a href="https://wa.me/919799035102" aria-label="Crysmona on WhatsApp" target="_blank" rel="noreferrer"><MessageCircle /></a>
            <a href={mapHref} aria-label="Crysmona location on Google Maps" target="_blank" rel="noreferrer"><MapPin /></a>
          </nav>
        </header>

        <section className="link-cards" aria-label="Explore Crysmona">
          <a className="link-card link-card--featured" href={website} target="_blank" rel="noreferrer">
            <span className="link-card__mark"><img src="/assets/crysmona-logo.svg" alt="" /></span>
            <span className="link-card__copy"><strong>Crysmona Website</strong><small>crysmona.com</small></span>
            <ArrowUpRight className="link-card__arrow" />
          </a>
          <a className="link-card" href={mapHref} target="_blank" rel="noreferrer">
            <span className="link-card__mark link-card__mark--social"><MapPin /></span>
            <span className="link-card__copy"><strong>Crysmona Location</strong><small>{locationLabel} · Open in Google Maps</small></span>
            <ArrowUpRight className="link-card__arrow" />
          </a>
          {links.map((link) => (
            <a className="link-card" href={link.href} key={link.id} target="_blank" rel="noreferrer">
              <span className="link-card__mark link-card__mark--social">{link.icon}</span>
              <span className="link-card__copy"><strong>Crysmona {link.label}</strong><small>{link.subtitle}</small></span>
              <ArrowUpRight className="link-card__arrow" />
            </a>
          ))}
        </section>

        <footer className="link-footer"><span>CRAFTED WITH CARE</span><i /> <span>CRYSMONA</span></footer>
      </div>
    </main>
  );
}
