#!/usr/bin/env node
/**
 * redT Homes — listings generator (zero dependencies, Node's fs/path only)
 *
 * Reads data/listings.json and:
 *   1. Writes one page per listing to /listings/<slug>.html
 *   2. Regenerates the homepage carousel between the
 *      <!-- LISTINGS:START --> / <!-- LISTINGS:END --> markers in index.html
 *
 * Run with: node build-listings.js
 *
 * To add/update a listing: edit data/listings.json, then re-run this script.
 * Each listing needs a hubspotFormId once you have it (see
 * HUBSPOT-MLS-INTEGRATION.md) — leave it "" until then; the generated page
 * will keep the placeholder comment instead of a live embed.
 */

const fs = require("fs");
const path = require("path");
const { addImageDimensions } = require("./image-size");

const ROOT = __dirname;
const SITE_URL = "https://www.redthomes.com";
const HUBSPOT_PORTAL_ID = "43826586";
const PLACEHOLDER_HERO = "";

const DEFAULT_MORTGAGE_RATE = 6.5;
function loadMortgageRate() {
  const p = path.join(ROOT, "data", "mortgage-rate.json");
  if (!fs.existsSync(p)) return DEFAULT_MORTGAGE_RATE;
  try {
    const rate = Number(JSON.parse(fs.readFileSync(p, "utf8")).rate);
    return Number.isFinite(rate) ? rate : DEFAULT_MORTGAGE_RATE;
  } catch {
    return DEFAULT_MORTGAGE_RATE;
  }
}
const MORTGAGE_RATE = loadMortgageRate();

const FOOT_SOCIAL = `<ul class="foot-social">
    <li><a href="https://www.facebook.com/redTDenver" target="_blank" rel="noopener" aria-label="redT Homes on Facebook"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M22 12a10 10 0 1 0-11.5 9.9v-7H7.9V12h2.6V9.8c0-2.6 1.5-4 3.9-4 1.1 0 2.3.2 2.3.2v2.5h-1.3c-1.3 0-1.7.8-1.7 1.6V12h2.9l-.5 2.9h-2.4v7A10 10 0 0 0 22 12z"/></svg></a></li>
    <li><a href="https://www.instagram.com/redthomes/" target="_blank" rel="noopener" aria-label="redT Homes on Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></a></li>
    <li><a href="https://www.linkedin.com/company/redt-homes/" target="_blank" rel="noopener" aria-label="redT Homes on LinkedIn"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 2h-17A1.5 1.5 0 0 0 2 3.5v17A1.5 1.5 0 0 0 3.5 22h17a1.5 1.5 0 0 0 1.5-1.5v-17A1.5 1.5 0 0 0 20.5 2zM8 19H5V9h3zM6.5 7.7A1.7 1.7 0 1 1 6.5 4.3a1.7 1.7 0 0 1 0 3.4zM19 19h-3v-5.3c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V19H9V9h2.9v1.4h0a3.1 3.1 0 0 1 2.8-1.6c3 0 3.5 2 3.5 4.5z"/></svg></a></li>
    <li><a href="https://www.tiktok.com/@redt_homes" target="_blank" rel="noopener" aria-label="redT Homes on TikTok"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 2h-3v13.5a2.5 2.5 0 1 1-2.5-2.5c.2 0 .5 0 .7.1v-3a5.5 5.5 0 1 0 4.8 5.4V8.6a7.3 7.3 0 0 0 4.5 1.5v-3a4.3 4.3 0 0 1-4.5-4.2z"/></svg></a></li>
    <li><a href="https://x.com/redTHomes" target="_blank" rel="noopener" aria-label="redT Homes on X"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7.2 8.3L23 22h-6.6l-5.2-6.8L5.2 22H2l7.7-8.8L1 2h6.8l4.7 6.2L18.9 2zm-1.2 18h1.8L7.4 4H5.5l12.2 16z"/></svg></a></li>
    <li><a href="https://www.youtube.com/@redt_homes" target="_blank" rel="noopener" aria-label="redT Homes on YouTube"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M23 12s0-3.6-.5-5.3c-.3-1-1-1.8-2-2C18.9 4.2 12 4.2 12 4.2s-6.9 0-8.5.5c-1 .3-1.8 1-2 2C1 8.4 1 12 1 12s0 3.6.5 5.3c.3 1 1 1.7 2 2 1.6.5 8.5.5 8.5.5s6.9 0 8.5-.5c1-.3 1.7-1 2-2 .5-1.7.5-5.3.5-5.3zM9.8 15.5V8.5l6.4 3.5-6.4 3.5z"/></svg></a></li>
  </ul>`;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function formatPrice(n) {
  return "$" + Number(n).toLocaleString("en-US");
}

// Optional listing.openHouse = { label, shortLabel, endsAt (ISO with offset) }.
// Skipped at build time once endsAt has passed; on the live site, main.js also
// hides any [data-ends] element after that moment, so the banner disappears on
// time even before the next rebuild. Remove the field from listings.json after.
function activeOpenHouse(listing) {
  const oh = listing.openHouse;
  if (!oh || !oh.endsAt) return null;
  return Date.parse(oh.endsAt) > Date.now() ? oh : null;
}

function locLine(listing) {
  return listing.community ? `${listing.community}, ${listing.city}, CO` : `${listing.city}, CO`;
}

function availabilitySchema(status) {
  if (status === "Pending") return "https://schema.org/LimitedAvailability";
  return status === "Move-in Ready" ? "https://schema.org/InStock" : "https://schema.org/PreOrder";
}

function listingJsonLd(listing, url, metaDesc) {
  const images = listing.heroImage ? [listing.heroImage, ...(listing.galleryImages || [])] : [];
  const data = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    url,
    name: `${listing.address}, ${listing.city}, CO`,
    description: metaDesc,
    image: images.map((src) => `${SITE_URL}${src}`),
    address: {
      "@type": "PostalAddress",
      streetAddress: listing.address,
      addressLocality: listing.city,
      addressRegion: "CO",
      addressCountry: "US",
    },
    numberOfBedrooms: Number(listing.beds) || undefined,
    numberOfBathroomsTotal: Number(listing.baths) || undefined,
    floorSize: listing.sqft
      ? { "@type": "QuantitativeValue", value: Number(String(listing.sqft).replace(/,/g, "")), unitCode: "FTK" }
      : undefined,
    offers: {
      "@type": "Offer",
      price: listing.price,
      priceCurrency: "USD",
      availability: availabilitySchema(listing.status),
      url,
    },
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Listings", item: `${SITE_URL}/#listings` },
      { "@type": "ListItem", position: 3, name: listing.address, item: url },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>\n<script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>`;
}

function readJSON(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function writeFile(outPath, contents) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  // width/height on every local <img> lets browsers reserve space while images load (no layout shift)
  fs.writeFileSync(outPath, outPath.endsWith(".html") ? addImageDimensions(contents, ROOT) : contents);
}

function descriptionHtml(listing) {
  const escaped = escapeHtml(listing.description);
  if (listing.matrixUrl && escaped.includes("Supplements")) {
    return escaped.replace("Supplements", `<a href="${escapeHtml(listing.matrixUrl)}" target="_blank" rel="noopener">Supplements</a>`);
  }
  return escaped;
}

function aboutLabel(propertyType) {
  if (propertyType === "Townhome") return "Townhome";
  if (propertyType === "Land") return "Property";
  return "Home";
}

function specsBlock(listing) {
  const specs = [
    [listing.beds, "Bedrooms"],
    [listing.baths, "Bathrooms"],
    [listing.sqft, "Sq Ft"],
    [listing.garages, "Garage"],
    [listing.yearBuilt, "Year Built"],
  ].filter(([value]) => value);
  if (!specs.length) return "";
  const items = specs.map(([value, label]) => `        <div><div class="spec-num">${escapeHtml(value)}</div><div class="spec-label">${label}</div></div>`).join("\n");
  return `      <div class="property-specs">\n${items}\n      </div>`;
}

function mortgageWidget(listing) {
  return `      <div class="mortgage-calc" data-price="${listing.price}">
        <h3 class="form-heading">Estimate Your Payment</h3>
        <div class="form-row">
          <label for="mc-down-${listing.slug}">Down Payment</label>
          <div class="mortgage-input-group">
            <input type="number" id="mc-down-${listing.slug}" class="mc-down" value="20" min="0" max="100" step="1"><span>%</span>
          </div>
        </div>
        <div class="form-row">
          <label for="mc-rate-${listing.slug}">Interest Rate</label>
          <div class="mortgage-input-group">
            <input type="number" id="mc-rate-${listing.slug}" class="mc-rate" value="${MORTGAGE_RATE}" min="0" max="20" step="0.125"><span>%</span>
          </div>
        </div>
        <div class="form-row">
          <label for="mc-term-${listing.slug}">Loan Term</label>
          <select id="mc-term-${listing.slug}" class="mc-term">
            <option value="30">30 years</option>
            <option value="15">15 years</option>
          </select>
        </div>
        <div class="mortgage-result">
          <div class="mortgage-result-label">Estimated Monthly Payment</div>
          <div class="mortgage-result-value mc-output">&mdash;</div>
          <p class="mortgage-result-sub">Principal &amp; interest only &mdash; excludes taxes, insurance, HOA dues, and PMI. This is an estimate for planning purposes, not a loan offer or rate quote.</p>
        </div>
      </div>`;
}

// ---------------------------------------------------------------------------
// Homepage carousel card
// ---------------------------------------------------------------------------

function carouselCard(listing) {
  const price = formatPrice(listing.price);
  const loc = locLine(listing);
  const oh = activeOpenHouse(listing);
  const ohTag = oh ? `<span class="listing-openhouse" data-ends="${escapeHtml(oh.endsAt)}">${escapeHtml(oh.shortLabel || oh.label)}</span>` : "";
  return `    <a class="listing-card" href="/listings/${listing.slug}" data-price="${listing.price}" data-beds="${Number(listing.beds) || 0}" data-status="${escapeHtml(listing.status)}" data-community="${escapeHtml(listing.community || "")}">
      <div class="listing-photo">${listing.heroImage ? `<img src="${listing.heroImage}" alt="${escapeHtml(listing.address)}" width="640" height="420" loading="lazy" decoding="async">` : ""}<span class="listing-tag">${escapeHtml(listing.status)}</span>${ohTag}</div>
      <div class="listing-body">
        <div class="price">${price}</div>
        <div class="loc">${escapeHtml(loc)}</div>
        <div class="listing-meta">${listing.beds || listing.baths || listing.sqft
          ? `<span>${escapeHtml(listing.beds)} bd</span><span>${escapeHtml(listing.baths)} ba</span><span>${escapeHtml(listing.sqft)} sqft</span>`
          : `<span>${escapeHtml(listing.propertyType === "Land" ? "Development site" : listing.propertyType || "")}</span>`}</div>
      </div>
    </a>`;
}

const STATUS_ORDER = { "Move-in Ready": 0, "Under Construction": 1, "Pending": 2 };

function sortForDisplay(listings) {
  return [...listings].sort((a, b) => {
    const statusDiff = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99);
    if (statusDiff !== 0) return statusDiff;
    return a.price - b.price;
  });
}

// Homepage: one horizontal carousel row per status, in this order. Any status
// not listed here gets its own row at the end so nothing silently disappears.
const HOMEPAGE_ROWS = [
  { status: "Move-in Ready", title: "Move-in ready" },
  { status: "Under Construction", title: "Under construction" },
  { status: "Land", title: "Land &amp; development sites" },
];

// Pending listings don't get their own row: they sit at the end of the row
// they belong to. Land -> Land; built before this year -> Move-in Ready;
// otherwise Under Construction. Set "homepageRow" on a listing to override.
function rowStatus(listing) {
  if (listing.status !== "Pending") return listing.status;
  if (listing.homepageRow) return listing.homepageRow;
  if (listing.propertyType === "Land") return "Land";
  const built = Number(listing.yearBuilt);
  return built && built < new Date().getFullYear() ? "Move-in Ready" : "Under Construction";
}

function statusRows(listings) {
  const known = HOMEPAGE_ROWS.map((r) => r.status);
  const extra = [...new Set(listings.map(rowStatus))].filter((s) => !known.includes(s));
  const pendingLast = (a, b) => (a.status === "Pending") - (b.status === "Pending") || a.price - b.price;
  return [...HOMEPAGE_ROWS, ...extra.map((s) => ({ status: s, title: escapeHtml(s) }))]
    .map((r) => ({ ...r, items: listings.filter((l) => rowStatus(l) === r.status).sort(pendingLast) }))
    .filter((r) => r.items.length);
}

const ARROW_PREV = `<svg viewBox="0 0 24 24" fill="none"><path d="M15 5L8 12L15 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ARROW_NEXT = `<svg viewBox="0 0 24 24" fill="none"><path d="M9 5L16 12L9 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function listingRow(row) {
  const label = row.title.replace(/&amp;/g, "and");
  return `    <div class="listing-row reveal" data-carousel-group data-row-status="${escapeHtml(row.status)}">
      <div class="listing-row-head">
        <h3>${row.title} <span class="listing-row-count">${row.items.length}</span></h3>
        <div class="carousel-nav">
          <button type="button" class="carousel-btn" data-carousel-prev aria-label="Previous ${escapeHtml(label.toLowerCase())} listings">${ARROW_PREV}</button>
          <button type="button" class="carousel-btn" data-carousel-next aria-label="Next ${escapeHtml(label.toLowerCase())} listings">${ARROW_NEXT}</button>
        </div>
      </div>
      <div class="listings-track" data-carousel-track>
${row.items.map(carouselCard).map((c) => c.replace(/^/gm, "  ")).join("\n")}
      </div>
    </div>`;
}

function updateHomepageCarousel(listings) {
  const indexPath = path.join(ROOT, "index.html");
  let html = fs.readFileSync(indexPath, "utf8");
  const rows = statusRows(listings).map(listingRow).join("\n");
  const block = `<!-- LISTINGS:START (auto-generated by build-listings.js from data/listings.json — do not hand-edit) -->\n${rows}\n    <!-- LISTINGS:END -->`;
  const re = /<!-- LISTINGS:START[\s\S]*?<!-- LISTINGS:END -->/;
  if (!re.test(html)) {
    throw new Error("Could not find LISTINGS:START / LISTINGS:END markers in index.html");
  }
  html = html.replace(re, block);

  const communities = [...new Set(listings.map((l) => l.community).filter(Boolean))].sort();
  const options = communities.map((c) => `      <option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("\n");
  const communityBlock = `<!-- LISTINGS-COMMUNITIES:START (auto-generated by build-listings.js — do not hand-edit) -->\n${options}\n      <!-- LISTINGS-COMMUNITIES:END -->`;
  const communityRe = /<!-- LISTINGS-COMMUNITIES:START[\s\S]*?<!-- LISTINGS-COMMUNITIES:END -->/;
  if (!communityRe.test(html)) {
    throw new Error("Could not find LISTINGS-COMMUNITIES:START / END markers in index.html");
  }
  html = html.replace(communityRe, communityBlock);

  fs.writeFileSync(indexPath, addImageDimensions(html, ROOT));
}

// ---------------------------------------------------------------------------
// Individual listing page
// ---------------------------------------------------------------------------

// Link to the /alerts/ sign-up (HubSpot "Home Alerts" form) under each inquiry form.
// Skipped for Pending homes; ?home= tells /alerts/ which listing they came from.
function alertBlock(listing) {
  if (listing.status === "Pending") return "";
  return `      <a class="property-alert" href="/alerts/?home=${encodeURIComponent(listing.slug)}">
        <strong>Get price-drop alerts</strong>
        <span>Not ready to tour? We'll email you if this home's price changes or a new one like it lists.</span>
      </a>`;
}

function hubspotFormBlock(listing) {
  const price = formatPrice(listing.price);
  const loc = locLine(listing);
  const url = `${SITE_URL}/listings/${listing.slug}`;

  if (listing.hubspotFormId && /^https?:\/\//i.test(listing.hubspotFormId)) {
    return `      <h3 class="form-heading">Get In Touch</h3>
      <a class="btn btn-dark" style="width: 100%; justify-content: center;" href="${escapeHtml(listing.hubspotFormId)}" target="_blank" rel="noopener">Inquire About This Property</a>
      <!-- This listing's spreadsheet "HubSpot Form ID" is a hosted-form share link, not a
           form UUID, so it can't be embedded via hbspt.forms.create(). Linking out to it
           instead. Swap in a real form UUID here once one exists. -->`;
  }

  if (listing.hubspotFormId) {
    return `      <h3 class="form-heading">Get In Touch</h3>
      <div class="hubspot-form">
      <div id="hubspotForm-${listing.slug}"></div>
      </div>
      <script src="https://js.hsforms.net/forms/embed/v2.js"></script>
      <script>
        hbspt.forms.create({
          portalId: "${HUBSPOT_PORTAL_ID}",
          formId: "${listing.hubspotFormId}",
          target: "#hubspotForm-${listing.slug}",
          onFormReady: function ($form) {
            var formEl = ($form && $form.get) ? $form.get(0) : ($form && $form[0]) || $form;
            function setHiddenValue(name, value) {
              var el = formEl.querySelector('input[name="' + name + '"]');
              if (el) el.value = value;
            }
            setHiddenValue("listing_id", "${listing.slug}");
            setHiddenValue("listing_mls_id", "${listing.mlsId}");
            setHiddenValue("listing_address", "${listing.address}, ${loc}");
            setHiddenValue("listing_price", "${price}");
            setHiddenValue("listing_status", "${listing.status}");
            setHiddenValue("listing_url", "${url}");
          }
        });
      </script>
      <!-- See HUBSPOT-MLS-INTEGRATION.md for the one-time hidden-field setup this depends on. -->`;
  }

  return `      <h3 class="form-heading">Get In Touch</h3>
      <form onsubmit="return false;">
        <div class="form-row">
          <label for="name">Name</label>
          <input type="text" id="name" name="name" required>
        </div>
        <div class="form-row">
          <label for="email">Email</label>
          <input type="email" id="email" name="email" required>
        </div>
        <div class="form-row">
          <label for="phone">Phone</label>
          <input type="tel" id="phone" name="phone">
        </div>
        <div class="form-row">
          <label for="message">Message</label>
          <textarea id="message" name="message" placeholder="Tell us what you're looking for..."></textarea>
        </div>

        <!--
          HUBSPOT FORM PLACEHOLDER — still need this property's HubSpot form
          UUID. Once data/listings.json has it, re-run build-listings.js and
          this page will switch to the live embed automatically.
        -->
        <input type="hidden" name="listing_id" value="${listing.slug}">
        <input type="hidden" name="listing_mls_id" value="${escapeHtml(listing.mlsId)}">
        <input type="hidden" name="listing_address" value="${escapeHtml(listing.address)}, ${escapeHtml(loc)}">
        <input type="hidden" name="listing_price" value="${price}">
        <input type="hidden" name="listing_status" value="${escapeHtml(listing.status)}">
        <input type="hidden" name="listing_url" value="${url}">

        <button type="submit" class="btn btn-dark" style="width: 100%; justify-content: center;">Get In Touch</button>
      </form>`;
}

function listingPage(listing, listings) {
  const price = formatPrice(listing.price);
  const loc = locLine(listing);
  const url = `${SITE_URL}/listings/${listing.slug}`;
  // Two listings can share an address (e.g. the lot and the home being built on it), so name the type to keep titles unique
  const sharesAddress = listings.filter((l) => l.address === listing.address && l.city === listing.city).length > 1;
  const title = sharesAddress
    ? `${listing.address}, ${listing.city} – ${listing.propertyType} | redT Homes`
    : `${listing.address}, ${listing.city} | redT Homes`;
  const bedsBath = listing.beds && listing.baths ? `${listing.beds} bed, ${listing.baths} bath ` : "";
  const statusWord = listing.status.toLowerCase();
  const typeWord = listing.propertyType.toLowerCase();
  // A home listed as Land (lot sold with plans, e.g. 3801 S Logan) reads "planned single family home"
  const statusType = statusWord === typeWord ? typeWord : statusWord === "land" ? `planned ${typeWord}` : `${statusWord} ${typeWord}`;
  // Search results cut descriptions past ~155 characters; drop the brand from the call to action when it's long
  const fullDesc = `${bedsBath}${statusType} at ${listing.address}, ${loc}. ${price}. Schedule a tour with redT Homes.`;
  const metaDesc = fullDesc.length > 155 ? fullDesc.replace(/ with redT Homes\.$/, ".") : fullDesc;
  const allPhotos = listing.heroImage ? [listing.heroImage, ...(listing.galleryImages || [])] : [];
  const gallery = allPhotos.length
    ? `<div class="gallery-main"><img id="gallery-main-${listing.slug}" src="${allPhotos[0]}" alt="${escapeHtml(listing.address)}"></div>
      <div class="gallery-thumbs-wrap" data-carousel-group>
        <button type="button" class="carousel-btn" data-carousel-prev aria-label="Previous photo">
          <svg viewBox="0 0 24 24" fill="none"><path d="M15 5L8 12L15 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <div class="gallery-thumbs" data-carousel-track>
          ${allPhotos
            .map(
              (src, i) =>
                `<button type="button" class="gallery-thumb${i === 0 ? " active" : ""}" data-gallery-target="gallery-main-${listing.slug}" data-src="${src}"><img src="${src}" alt="${escapeHtml(listing.address)}" loading="lazy"></button>`
            )
            .join("\n          ")}
        </div>
        <button type="button" class="carousel-btn" data-carousel-next aria-label="Next photo">
          <svg viewBox="0 0 24 24" fill="none"><path d="M9 5L16 12L9 19" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>`
    : `<div class="gallery-main"></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-RC3LB22WHK"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag("js", new Date());

  gtag("config", "G-RC3LB22WHK");
</script>
<!-- Start of HubSpot Embed Code -->
<script type="text/javascript" id="hs-script-loader" async defer src="//js.hs-scripts.com/43826586.js"></script>
<!-- End of HubSpot Embed Code -->
<title>${escapeHtml(title)}</title>
<link rel="icon" type="image/png" href="/assets/brand/redt-logo-icon.png">
<meta name="description" content="${escapeHtml(metaDesc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="redT Homes">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(metaDesc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${listing.heroImage ? SITE_URL + listing.heroImage : SITE_URL + "/assets/images/hero-st-paul.jpg"}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(metaDesc)}">
<meta name="twitter:image" content="${listing.heroImage ? SITE_URL + listing.heroImage : SITE_URL + "/assets/images/hero-st-paul.jpg"}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/styles.css">
<noscript><style>.reveal { opacity: 1 !important; transform: none !important; }</style></noscript>
${listingJsonLd(listing, url, metaDesc)}
</head>
<body>

<nav class="nav" id="nav">
  <a href="/" class="nav-logo" aria-label="redT Homes">
    <img src="/assets/brand/redt-logo-white.png" alt="redT Homes" class="logo-light">
    <img src="/assets/brand/redt-logo-black.png" alt="redT Homes" class="logo-dark">
  </a>
  <ul class="nav-segments">
    <li><a href="/#listings">Homebuyers</a></li>
    <li><a href="/developers/">Developers</a></li>
  </ul>
  <div class="nav-right">
    <ul class="nav-secondary">
      <li><a href="/blog/">Blog</a></li>
      <li><a href="/about/">About</a></li>
      <li><a href="/team/">Our Team</a></li>
      <li><a href="/for-rent/">For Rent</a></li>
      <li><a href="/#testimonials">Testimonials</a></li>
      <li><a href="/#contact">Contact</a></li>
    </ul>
    <a href="#tour" class="btn btn-primary" style="padding: 12px 22px;">Get In Touch</a>
    <button class="nav-toggle" id="nav-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu">
      <svg width="20" height="14" viewBox="0 0 20 14" fill="none"><path d="M0 1H20" stroke="currentColor" stroke-width="2"/><path d="M0 7H20" stroke="currentColor" stroke-width="2"/><path d="M0 13H20" stroke="currentColor" stroke-width="2"/></svg>
    </button>
  </div>
</nav>

<div class="mobile-menu" id="mobile-menu">
  <ul>
    <li><a href="/#listings">Homebuyers</a></li>
    <li><a href="/developers/">Developers</a></li>
  </ul>
  <ul class="mobile-secondary">
    <li><a href="/blog/">Blog</a></li>
    <li><a href="/about/">About</a></li>
    <li><a href="/team/">Our Team</a></li>
    <li><a href="/for-rent/">For Rent</a></li>
    <li><a href="/#testimonials">Testimonials</a></li>
    <li><a href="/#contact">Contact</a></li>
  </ul>
</div>

<header class="page-header"${listing.heroImage ? ` style="background-image: linear-gradient(180deg, rgba(10,10,10,.55) 0%, rgba(10,10,10,.72) 100%), url('${listing.heroImage}'); background-size: cover; background-position: center;"` : ""}>
  <div class="breadcrumbs"><a href="/">Home</a> / <a href="/#listings">Listings</a> / ${escapeHtml(listing.address)}</div>
  <p class="eyebrow">${escapeHtml(listing.status)}</p>
  <h1>${escapeHtml(listing.address)}</h1>
  <p class="loc">${escapeHtml(loc)}</p>${activeOpenHouse(listing) ? `
  <a class="openhouse-banner" href="#tour" data-ends="${escapeHtml(listing.openHouse.endsAt)}"><strong>${escapeHtml(listing.openHouse.label)}</strong><span>Stop by, no appointment needed</span></a>` : ""}
</header>

<section class="section">
  <div class="property-grid">
    <div>
      <div class="property-gallery">
        ${gallery}
      </div>

${specsBlock(listing)}

      <div class="property-body">
        <h2 style="font-size: 24px; margin-bottom: 16px;">About This ${aboutLabel(listing.propertyType)}</h2>
        <p>${descriptionHtml(listing)}</p>
        <p style="font-size: 13px; color: var(--grey);">MLS ID: ${escapeHtml(listing.mlsId)} &middot; ${escapeHtml(listing.propertyType)}</p>${isDenverTownhome(listing) ? `
        <p style="font-size: 15px;">Comparing homes? See all <a href="/townhomes/" ${LINK}>modern townhomes for sale in Denver</a> from redT, with prices and move-in timing.</p>` : ""}
      </div>

${mortgageWidget(listing)}
    </div>

    <aside class="property-sidebar" id="tour">
      <div class="price">${price}</div>
      <div class="loc">${escapeHtml(loc)}</div>

${hubspotFormBlock(listing)}
${alertBlock(listing)}
    </aside>
  </div>
</section>

<footer>
  <div class="foot-logo"><img src="/assets/brand/redt-logo-black.png" alt="redT Homes"></div>
  ${FOOT_SOCIAL}
  <ul class="foot-links">
    <li>&copy; 2026 redT Homes</li>
    <li><a href="tel:+13039974001">(303) 997-4001</a></li>
    <li><a href="https://www.google.com/maps/search/?api=1&query=6000+E+Evans+Ave+Building+1+Suite+110+Denver+CO+80222" target="_blank" rel="noopener">6000 E Evans Ave, Building 1, Suite 110, Denver, CO 80222</a></li>
    <li><a href="/about/">About</a></li>
    <li><a href="/privacy/">Privacy</a></li>
    <li><a href="/careers/">Careers</a></li>
    <li><a href="/#contact">Contact</a></li>
  </ul>
</footer>

<script src="/assets/js/main.js"></script>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Landing pages (/new-homes-denver/, /townhomes/, /paired-homes/)
// Built from the same listing data, so they stay current on every rebuild.
// ---------------------------------------------------------------------------

const DENVER_METRO = new Set(["Denver", "Englewood", "Lakewood", "Arvada", "Aurora", "Littleton", "Wheat Ridge", "Edgewater", "Glendale", "Westminster", "Centennial"]);

function priceRange(items) {
  const prices = items.map((l) => l.price).filter(Boolean);
  if (!prices.length) return "";
  const lo = Math.min(...prices), hi = Math.max(...prices);
  return lo === hi ? formatPrice(lo) : `${formatPrice(lo)} to ${formatPrice(hi)}`;
}

function communityList(items) {
  const names = [...new Set(items.map((l) => l.community).filter(Boolean))];
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const LINK = 'style="color: var(--black); border-bottom: 1px solid var(--hairline);"';

// Denver townhome communities → neighborhood. Used by the /townhomes/ intro and
// the "New townhomes in Denver" section; only communities with listings show.
const TOWNHOME_HOODS = {
  "Thirty Eight West": { hood: "Berkeley", near: "a few blocks from Tennyson Street" },
  "44th Avenue Townhomes": { hood: "Sunnyside", near: "" },
  "Lafayette Townhomes": { hood: "City Park West", near: "near Cheesman Park" },
  "Sherman Townhomes": { hood: "Rosedale", near: "near Platt Park" },
};

// True for listings that appear on /townhomes/ (same rule as that collection).
function isDenverTownhome(l) {
  const c = COLLECTIONS.find((x) => x.slug === "townhomes");
  return c.match(l) && DENVER_METRO.has(l.city);
}

// Heading and summary above the /townhomes/ cards: count, price range, and a
// priced link to each home by move-in timing. Pending homes are counted apart.
function townhomesForSaleSummary(items) {
  const sorted = sortForDisplay(items);
  const ready = sorted.filter((l) => l.status === "Move-in Ready");
  const building = sorted.filter((l) => l.status === "Under Construction");
  const pending = sorted.filter((l) => l.status === "Pending");
  const active = [...ready, ...building];
  if (!active.length) return "";
  const lead = `redT has ${active.length} new ${active.length === 1 ? "townhome" : "townhomes"} for sale in Denver right now, ${active.length === 1 ? "priced at" : "from"} ${escapeHtml(priceRange(active))}${pending.length ? `, plus ${pending.length} under contract` : ""}.`;
  const row = (label, homes) => homes.length
    ? `\n    <p style="margin-top: 16px;"><strong style="color: var(--black);">${label}:</strong> ${homes.map((l) => `<a href="/listings/${l.slug}" ${LINK}>${escapeHtml(l.address.replace("Unit# ", "Unit "))}</a> (${l.beds ? `${l.beds} bed, ` : ""}${escapeHtml(formatPrice(l.price))})`).join("; ")}.</p>`
    : "";
  return `<div class="reveal" style="max-width: 820px; margin-bottom: 40px; font-size: 16.5px; line-height: 1.8; color: var(--grey);">
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px; color: var(--black);">Townhomes for sale in Denver</h2>
    <p>${lead}</p>${row("Move-in ready", ready)}${row("Under construction", building)}
  </div>`;
}

// Per-home highlights for the /paired-homes/ summary, from the listing
// descriptions. A home without a note still shows, with its specs only.
const PAIRED_NOTES = {
  "5542-clay-court-denver": "An end home with windows on three sides and a main-floor office with a door.",
  "5560-clay-court-denver": "A bedroom and bath on the main level, plus a loft upstairs.",
};
const BIRCH_LEAF = "Birch Leaf Duplexes";
const notPending = (items) => items.filter((l) => l.status !== "Pending");
const allBirchLeaf = (items) => items.length > 0 && items.every((l) => l.community === BIRCH_LEAF);

// Heading and summary above the /paired-homes/ cards. The Birch Leaf wording
// only shows while it's true of every home for sale.
function pairedHomesForSaleSummary(items) {
  const active = sortForDisplay(notPending(items));
  const n = active.length;
  if (!n) return "";
  const pending = items.length - n;
  const prices = [...new Set(active.map((l) => l.price).filter(Boolean))].sort((a, b) => a - b);
  const priceText = !prices.length ? ""
    : prices.length === 1 ? `, ${n === 1 ? "priced at" : "at"} ${formatPrice(prices[0])}`
    : n === 2 ? `, at ${formatPrice(prices[0])} and ${formatPrice(prices[1])}`
    : `, from ${priceRange(active)}`;
  let text = `redT has ${n} new paired ${n === 1 ? "home" : "homes"} for sale in Denver right now${priceText}${pending ? `, plus ${pending} under contract` : ""}.`;
  if (allBirchLeaf(active)) {
    const one = n === 1;
    const who = one ? "It" : n === 2 ? "Both" : "All";
    text += ` ${who} ${one ? "is" : "are"} at ${BIRCH_LEAF}, a five-home collection near Regis University, close to shopping, dining, parks, and I-70 and I-76.`;
    if (active.every((l) => l.status === "Move-in Ready" && String(l.yearBuilt) === "2026" && String(l.garages) === "2")) {
      text += ` ${who} ${one ? "was" : "were"} built in 2026, ${one ? "is" : "are"} move-in ready, and ${one ? "has" : "have"} a two-car attached garage and no HOA.`;
    }
  }
  const rows = active.map((l) => {
    const specs = [l.beds && `${l.beds} bedrooms`, l.baths && `${l.baths} baths`, l.sqft && `${l.sqft} sq ft`, l.price && formatPrice(l.price)].filter(Boolean).join(", ");
    return `\n    <p style="margin-top: 16px;"><strong><a href="/listings/${l.slug}" ${LINK}>${escapeHtml(l.address)}</a>:</strong> ${escapeHtml(specs)}.${PAIRED_NOTES[l.slug] ? ` ${escapeHtml(PAIRED_NOTES[l.slug])}` : ""}</p>`;
  }).join("");
  return `<div class="reveal" style="max-width: 820px; margin-bottom: 40px; font-size: 16.5px; line-height: 1.8; color: var(--grey);">
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px; color: var(--black);">Paired homes for sale in Denver</h2>
    <p>${escapeHtml(text)}</p>${rows}
  </div>`;
}

// FAQs about the paired homes for sale now. Each one is left out when the
// current listings no longer support its answer.
function pairedHomesListingFaqs(items) {
  const active = notPending(items);
  const n = active.length;
  const out = [];
  if (n && active.every((l) => l.status === "Move-in Ready" && String(l.yearBuilt) === "2026")) {
    out.push(["Are redT's paired homes new construction?", `Yes. ${n === 1 ? "The home for sale now was" : `${n === 2 ? "Both" : "All"} homes for sale now were`} built in 2026 and ${n === 1 ? "is" : "are"} move-in ready.`]);
  }
  const has = (slug) => active.some((l) => l.slug === slug);
  if (has("5560-clay-court-denver")) {
    out.push(["Is there a paired home with a bedroom on the main floor?", `Yes. <a href="/listings/5560-clay-court-denver" ${LINK}>5560 Clay Court</a> has a bedroom and a bath on the main level.${has("5542-clay-court-denver") ? ` <a href="/listings/5542-clay-court-denver" ${LINK}>5542 Clay Court</a> has a main-floor office and a powder bath, with all three bedrooms upstairs.` : ""}`]);
  }
  if (allBirchLeaf(active)) {
    if (active.every((l) => String(l.garages) === "2")) {
      out.push(["Do the homes have a garage?", `Yes. ${n === 1 ? "The home for sale now has" : `${n === 2 ? "Both" : "All"} homes have`} a two-car attached garage.`]);
    }
    out.push(["Do redT's paired homes have an HOA?", "There's no HOA at Birch Leaf Duplexes. A party wall agreement covers pond and snow removal, and it should run roughly $100 to $150 a month. Ask us for the current amount and a copy of the agreement before you buy."]);
  }
  return out;
}

// One row per Denver community with new townhomes listed: neighborhood, how many
// homes, price range and move-in timing (from listing status, no invented dates).
function newTownhomesSection(items) {
  const byCommunity = new Map();
  for (const l of sortForDisplay(items)) {
    if (!TOWNHOME_HOODS[l.community]) continue;
    if (!byCommunity.has(l.community)) byCommunity.set(l.community, []);
    byCommunity.get(l.community).push(l);
  }
  if (!byCommunity.size) return "";
  const timing = (homes) => {
    const ready = homes.filter((l) => l.status === "Move-in Ready").length;
    const building = homes.filter((l) => l.status === "Under Construction").length;
    if (ready && building) return `${ready} move-in ready now, ${building} under construction`;
    if (ready) return ready === 1 ? "Move-in ready now" : "All move-in ready now";
    if (building) return "Under construction now; ask us for the expected move-in date";
    return "";
  };
  const rows = [...byCommunity].map(([name, homes]) => {
    const h = TOWNHOME_HOODS[name];
    const count = `${homes.length} new ${homes.length === 1 ? "townhome" : "townhomes"}`;
    const beds = [...new Set(homes.map((l) => Number(l.beds)).filter(Boolean))].sort((a, b) => a - b);
    const bedText = beds.length ? `, ${beds.length > 1 ? `${beds[0]} to ${beds[beds.length - 1]}` : beds[0]} bedrooms` : "";
    return `      <div class="service-item"><h3>${escapeHtml(name)} &middot; ${escapeHtml(h.hood)}</h3><p>${count}${bedText}, ${escapeHtml(priceRange(homes))}${h.near ? `, ${escapeHtml(h.near)}` : ""}. ${escapeHtml(timing(homes))}. <a href="/listings/${homes[0].slug}" ${LINK}>See ${homes.length === 1 ? "the home" : "the homes"}</a>.</p></div>`;
  }).join("\n");
  return `<section class="section" style="padding-top: 0;">
  <div class="reveal" style="max-width: 820px;">
    <p class="eyebrow">New Construction</p>
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px;">New townhomes in Denver</h2>
    <p style="font-size: 16.5px; line-height: 1.8; color: var(--grey); margin-bottom: 40px;">Every redT townhome is brand new, designed and built by our own team on infill lots in established Denver neighborhoods. Here's where our new townhomes are right now and when you could move in.</p>
    <div class="service-list">
${rows}
    </div>
  </div>
</section>`;
}

// Neighborhood wording for /new-homes-denver/. Townhome communities reuse
// TOWNHOME_HOODS; these are the communities that aren't townhomes.
const OTHER_HOODS = {
  "Birch Leaf Duplexes": { hood: "Northwest Denver", near: "near Regis University" },
  "Mississippi": { hood: "Southeast Denver", near: "minutes from Cherry Creek" },
  "Observatory Park": { hood: "Observatory Park", near: "" },
};
const homeHood = (name) => TOWNHOME_HOODS[name] || OTHER_HOODS[name];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Heading and summary above the /new-homes-denver/ cards: count, price range
// and move-in timing, from listing data.
function newHomesSummary(items) {
  const active = notPending(items);
  if (!active.length) return "";
  const ready = active.filter((l) => l.status === "Move-in Ready").length;
  const building = active.filter((l) => l.status === "Under Construction").length;
  const pending = items.length - active.length;
  const timing = [ready && `${ready} move-in ready`, building && `${building} under construction`].filter(Boolean).join(" and ");
  return `<div class="reveal" style="max-width: 820px; margin-bottom: 40px; font-size: 16.5px; line-height: 1.8; color: var(--grey);">
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px; color: var(--black);">New construction homes for sale in Denver</h2>
    <p>redT has ${plural(active.length, "new home", "new homes")} for sale in Denver right now, ${active.length === 1 ? "priced at" : "from"} ${escapeHtml(priceRange(active))}${timing ? `: ${timing}` : ""}${pending ? `, plus ${pending} under contract` : ""}.</p>
    <p style="margin-top: 16px;">Know what you want? Go straight to <a href="/townhomes/" ${LINK}>townhomes for sale in Denver</a> or <a href="/paired-homes/" ${LINK}>paired homes (duplexes)</a>.</p>
  </div>`;
}

// One row per Denver community on /new-homes-denver/, lowest price first.
function newHomesByNeighborhood(items) {
  const groups = new Map();
  for (const l of notPending(sortForDisplay(items))) {
    if (!homeHood(l.community)) continue;
    if (!groups.has(l.community)) groups.set(l.community, []);
    groups.get(l.community).push(l);
  }
  if (!groups.size) return "";
  const low = (homes) => Math.min(...homes.map((l) => l.price));
  const rows = [...groups].sort((a, b) => low(a[1]) - low(b[1])).map(([name, homes]) => {
    const h = homeHood(name);
    const beds = [...new Set(homes.map((l) => Number(l.beds)).filter(Boolean))].sort((a, b) => a - b);
    const bedText = beds.length ? `, ${beds.length > 1 ? `${beds[0]} to ${beds[beds.length - 1]}` : beds[0]} bedrooms` : "";
    const statuses = [...new Set(homes.map((l) => l.status))].map((s) => escapeHtml(s.toLowerCase())).join(" and ");
    const links = homes.map((l) => `<a href="/listings/${l.slug}" ${LINK}>${escapeHtml(l.address.replace("Unit# ", "Unit "))}</a> (${escapeHtml(formatPrice(l.price))})`).join("; ");
    const heading = name === h.hood ? h.hood : `${h.hood} &middot; ${escapeHtml(name)}`;
    return `      <div class="service-item"><h3>${heading}</h3><p>${plural(homes.length, "new home", "new homes")}${bedText}, ${statuses}${h.near ? `, ${h.near}` : ""}: ${links}.</p></div>`;
  }).join("\n");
  return `<section class="section" style="padding-top: 0;">
  <div class="reveal" style="max-width: 820px;">
    <p class="eyebrow">By Neighborhood</p>
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px;">Where to find new homes in Denver</h2>
    <p style="font-size: 16.5px; line-height: 1.8; color: var(--grey); margin-bottom: 40px;">Much of the Denver area's new construction is in large communities at the edge of the metro. redT builds infill homes inside the city, on lots in neighborhoods that are already established. Here's where our new homes are right now.</p>
    <div class="service-list">
${rows}
    </div>
  </div>
</section>`;
}

const COLLECTIONS = [
  {
    slug: "new-homes-denver",
    // Finished or under-construction homes inside Denver (no land or lots).
    match: (l) => l.city === "Denver" && Number(l.beds) > 0 && l.status !== "Land",
    title: "New Homes in Denver | New Construction Homes for Sale | redT Homes",
    eyebrow: "New Homes",
    h1: "New homes in Denver.",
    heroImage: "/assets/images/5542-clay-court-denver-hero.jpg",
    metaDesc: (items) => {
      const active = notPending(items);
      const prices = active.map((l) => l.price).filter(Boolean);
      return prices.length > 1
        ? `${active.length} new construction homes for sale in Denver from ${formatPrice(Math.min(...prices))}: townhomes, paired homes and single-family homes by local builder redT Homes.`
        : "New construction homes for sale in Denver: townhomes, paired homes and single-family homes by local builder redT Homes.";
    },
    summary: newHomesSummary,
    section: newHomesByNeighborhood,
    intro: () => `<p>Looking for a new home in Denver itself, not an hour outside it? redT Homes is a <a href="/about/" ${LINK}>local Denver home builder</a>. We design and build new construction townhomes, paired homes (duplexes) and single-family homes in established city neighborhoods. Every redT home for sale in Denver is on this page, with current pricing, photos and a monthly payment estimate on each listing.</p>`,
    why: {
      heading: "Why buy a new construction home in Denver",
      items: [
        ["A new start on the big systems", "Roof, furnace, water heater, wiring and plumbing are all new, so your first years are about living in the home, not catching up on repairs."],
        ["A city location", "Infill homes put you near the parks, restaurants and transit that are already there, instead of waiting for a new community to fill in."],
        ["Layouts for how people live now", "Open main levels, natural light, and outdoor space like rooftop decks, balconies or a yard where the site allows."],
        ["One local team", `redT handles land, design, construction and sales in-house, so the people who built the home can answer your questions about it. Here's <a href="/blog/local-vs-national-home-builders-denver" ${LINK}>how local and national builders compare</a>.`],
      ],
    },
    faq: (all) => {
      const items = notPending(all);
      const ready = items.filter((l) => l.status === "Move-in Ready");
      const building = items.filter((l) => l.status === "Under Construction");
      const under = items.filter((l) => l.price && l.price < 700000);
      const guide = `<a href="/blog/new-construction-homes-denver-under-700k" ${LINK}>new construction homes in Denver under $700K</a>`;
      const hoods = [...new Set(items.map((l) => homeHood(l.community)).filter(Boolean).map((h) => h.hood.replace(/^(North|South)(\w+) Denver$/, (m) => m.charAt(0).toLowerCase() + m.slice(1))))];
      const hoodText = hoods.length > 1 ? `${hoods.slice(0, -1).join(", ")} and ${hoods[hoods.length - 1]}` : hoods[0];
      return [
        ["How much does a new construction home cost in Denver?", items.length
          ? `redT's new homes for sale in Denver right now range from ${priceRange(items)}. Size, location and finishes make the difference, and townhomes are usually the lowest-priced way in. Each listing has current pricing and a payment estimate.`
          : "Pricing depends on size, location and finishes. Contact redT for current and upcoming homes."],
        ["Are there new homes in Denver under $700,000?", under.length
          ? `Yes. ${under.length} of redT's new homes for sale in Denver ${under.length === 1 ? "is" : "are"} under $700,000, from ${priceRange(under)}. See our guide to ${guide}.`
          : `redT doesn't have a new home under $700,000 listed in Denver right now. See our guide to ${guide}, or ask us about upcoming homes.`],
        ["Where are new homes being built in Denver?", hoodText
          ? `redT's current new homes are in ${hoodText}. Inside the city, most new construction is infill: new homes on individual lots in established neighborhoods. Larger new-home communities are mostly toward the edges of the metro.`
          : "Inside the city, most new construction is infill: new homes on individual lots in established neighborhoods. Larger new-home communities are mostly toward the edges of the metro."],
        ["Are any new homes in Denver move-in ready?", ready.length
          ? `Yes. ${ready.length} of redT's Denver homes ${ready.length === 1 ? "is" : "are"} move-in ready now${building.length ? `, and ${building.length} more ${building.length === 1 ? "is" : "are"} under construction` : ""}. You can tour a finished home before you make an offer.`
          : "redT's Denver homes for sale right now are still under construction. Ask us for the expected move-in date on any home."],
        ["Is it better to buy new construction or a resale home in Denver?", `New construction gives you new systems, current layouts and less early upkeep. A resale home may offer a larger lot or older character. Our guide to <a href="/blog/should-you-buy-new-construction-or-a-resale-pros-cons-for-denver-buyers" ${LINK}>new construction or resale</a> walks through the pros and cons.`],
        ["Do I need my own agent to buy a new construction home?", "You aren't required to have one, but you're welcome to bring one. If you do, tell the builder's sales team on your first visit, and ask how agent compensation is handled before you sign anything."],
        ["Should I get an inspection on a new home?", `Yes, it's a good idea. An independent inspection before closing gives you a list of items for the builder to address. See our <a href="/blog/questions-to-ask-a-denver-townhome-builder" ${LINK}>11 questions to ask a builder before you buy</a>.`],
      ];
    },
  },
  {
    slug: "townhomes",
    match: (l) => l.propertyType === "Townhome" || /townhome/i.test(l.community || ""),
    title: "Modern Townhomes for Sale in Denver | New Construction | redT Homes",
    eyebrow: "Townhomes",
    h1: "Modern townhomes for sale in Denver.",
    heroImage: "/assets/images/2140-s-sherman-street-denver-hero.jpg",
    metaDesc: (items) => items.length > 1
      ? `${items.length} new, modern townhomes for sale in Denver, ${priceRange(items)}. Move-in ready and pre-construction homes by redT, each with photos and a payment estimate.`
      : `New, modern townhomes for sale in Denver from redT Homes${items.length ? `, ${priceRange(items)}` : ""}. Move-in ready and pre-construction homes in established neighborhoods.`,
    modern: {
      eyebrow: "Modern Design",
      heading: "Modern townhomes, designed and built in Denver",
      body: `redT's modern townhomes are designed for the way people live in the city now: open main levels, big windows and natural light, clean, simple finishes, and outdoor space like rooftop decks and balconies where the site allows. Because we're a <a href="/about/" ${LINK}>Denver home builder</a> that handles land, design, construction and sales in-house, the same team that designs each home builds it and walks you through it.`,
    },
    intro: (items) => {
      // Community → neighborhood, so the copy only names places with homes listed right now.
      const hoods = Object.fromEntries(Object.entries(TOWNHOME_HOODS).map(([c, h]) => [c, `${c} in ${h.hood}${h.near ? `, ${h.near}` : ""}`]));
      const found = [...new Set(items.map((l) => l.community).filter((c) => hoods[c]))].map((c) => hoods[c]);
      const list = found.length > 1 ? `${found.slice(0, -1).join("; ")}; and ${found[found.length - 1]}` : found[0];
      return `<p>redT Homes designs and builds new townhomes in established Denver neighborhoods, for homebuyers looking for a thoughtfully built place to call home. These are the redT townhomes for sale in Denver right now, from move-in ready homes to ones still under construction.</p>`
        + (list ? `<p style="margin-top: 16px;">Current communities include ${list}. Every listing has photos, home details and a monthly payment estimate, and our team can set up a tour of any home.</p>` : "");
    },
    why: {
      heading: "Why a new redT townhome",
      items: [
        ["In the neighborhoods people want", "Our townhomes are built on infill lots in established Denver neighborhoods, close to parks, restaurants, transit and downtown."],
        ["Modern, livable layouts", "Open main levels, natural light, and outdoor space like rooftop decks and balconies where the site allows."],
        ["Less to maintain", "A new townhome means current building systems, new finishes, and less exterior to care for than a detached house."],
        ["Built by a team with a LEED record", `The same team designs, builds and sells every home, with standards shaped by years of LEED-certified building. <a href="/about/" ${LINK}>More about redT</a>.`],
      ],
    },
    faq: (items) => [
      ["How much do new townhomes cost in Denver?", items.length
        ? `redT's townhomes for sale right now range from ${priceRange(items)}, depending on size, location and finishes. Each listing has current pricing and a payment estimate.`
        : "Pricing depends on size, location and finishes. Contact redT for current and upcoming townhomes."],
      ["Are redT townhomes new construction?", "Yes. Every redT townhome is new construction, available move-in ready or as a pre-construction opportunity while it's being built."],
      ["Where are redT's townhomes?", items.length && communityList(items)
        ? `Current redT townhomes are in ${communityList(items)}, in established Denver neighborhoods.`
        : "redT builds townhomes in established Denver neighborhoods."],
      ["Are there townhomes for sale under $700K in Denver?", (() => {
        const under = items.filter((l) => l.price && l.price < 700000 && l.status !== "Pending");
        return under.length
          ? `Yes. ${under.length} of redT's Denver townhomes for sale right now ${under.length === 1 ? "is" : "are"} under $700,000, from ${priceRange(under)}. For more options, see our guide to <a href="/blog/new-construction-homes-denver-under-700k" ${LINK}>new construction homes in Denver under $700K</a>.`
          : `redT doesn't have a townhome under $700,000 listed right now. See our guide to <a href="/blog/new-construction-homes-denver-under-700k" ${LINK}>new construction homes in Denver under $700K</a>, or ask us about upcoming homes.`;
      })()],
      ["What makes a redT townhome modern?", "Open main levels, big windows and natural light, clean, simple finishes, current building systems, and outdoor space like rooftop decks and balconies where the site allows. Each home is designed by the same team that builds it."],
      ["Can I buy a new townhome in Denver before it's finished?", (() => {
        const building = items.filter((l) => l.status === "Under Construction").length;
        return building
          ? `Yes. ${building} of redT's townhomes ${building === 1 ? "is" : "are"} under construction right now and can be bought before ${building === 1 ? "it's" : "they're"} finished. Ask us for the expected move-in date on any home.`
          : "Yes. When a redT townhome is under construction, you can buy it before it's finished. Ask us about upcoming homes and expected move-in dates.";
      })()],
      ["Do townhomes have an HOA?", "Many townhome communities do, and what the HOA covers varies from building to building. Ask for the monthly dues, the budget and a list of what's covered before you buy, and we're happy to walk you through it for any redT home."],
      ["What should I ask a builder before buying a townhome?", `We put together a list: <a href="/blog/questions-to-ask-a-denver-townhome-builder" ${LINK}>11 questions to ask a Denver townhome builder before you buy</a>.`],
    ],
  },
  {
    slug: "paired-homes",
    match: (l) => /duplex|paired/i.test(l.community || "") || /duplex|paired/i.test(l.propertyType || ""),
    title: "Paired Homes for Sale in Denver | Duplexes | redT Homes",
    eyebrow: "Paired Homes",
    h1: "Paired homes for sale in Denver.",
    heroImage: "/assets/images/5516-clay-court-denver-hero.jpg",
    metaDesc: (items) => `New paired homes (duplexes) for sale in Denver from redT Homes${items.length ? `, ${priceRange(items)}` : ""}. The feel of a single-family home with one shared wall.`,
    intro: (items) => `<p>A paired home, often called a duplex, is two homes that share a single wall. You get the feel of a single-family home, with your own front door and your own space, often at a lower price than a detached house. redT Homes builds new paired homes in Denver; here's what's available now.</p>`,
    why: {
      heading: "Why buyers choose a paired home",
      items: [
        ["Single-family feel", "Your own entrance and your own space, with just one shared wall and one neighbor on that side."],
        ["A more attainable price", "Sharing a wall lets you get a newer, larger home in an established neighborhood for less than a comparable detached house."],
        ["Less to maintain", "New construction means current systems and finishes, and a paired home has less exterior to care for than a detached home."],
        ["Built by a team with a LEED record", `The same team designs, builds and sells every home, with standards shaped by years of LEED-certified building. <a href="/about/" ${LINK}>More about redT</a>.`],
      ],
    },
    faq: (items) => [
      ["What is a paired home?", "A paired home is two homes built side by side that share one common wall. It's often called a duplex. Each home has its own entrance and living space."],
      ["What's the difference between a paired home and a townhome?", `A townhome is usually one of several homes in a row, with neighbors on one or both sides. A paired home shares just one wall with one neighbor. <a href="/townhomes/" ${LINK}>See redT townhomes</a>.`],
      ["How much do paired homes cost in Denver?", items.length
        ? (() => {
          const sizes = items.map((l) => Number(String(l.sqft || "").replace(/,/g, ""))).filter(Boolean);
          const lo = Math.min(...sizes), hi = Math.max(...sizes);
          const sizeText = !sizes.length ? "" : `, for ${lo === hi ? lo.toLocaleString("en-US") : `${lo.toLocaleString("en-US")} to ${hi.toLocaleString("en-US")}`} square feet`;
          const range = priceRange(items);
          return `redT's paired homes for sale right now ${range.includes(" to ") ? "range from" : "are priced at"} ${range}${sizeText}. Each listing has current pricing and a payment estimate.`;
        })()
        : "Pricing depends on size, location and finishes. Contact redT for current and upcoming paired homes."],
      ["Where are redT's paired homes?", allBirchLeaf(items)
        ? "Current redT paired homes are at Birch Leaf Duplexes on Clay Court in Denver, near Regis University, with easy access to I-70 and I-76."
        : items.length && communityList(items)
        ? `Current redT paired homes are in ${communityList(items)} in Denver.`
        : "redT builds paired homes in established Denver neighborhoods."],
      ...pairedHomesListingFaqs(items),
      ["What is a party wall agreement?", "It's a written agreement between owners who share a wall. It usually spells out who maintains and pays for the shared parts of the property. Terms vary, so read the agreement for any home you're considering."],
      ["What should I ask a builder before buying?", `Start with our list: <a href="/blog/questions-to-ask-a-denver-townhome-builder" ${LINK}>11 questions to ask a Denver builder before you buy</a>. Most apply to paired homes too.`],
    ],
  },
];

function collectionPage(c, items) {
  const url = `${SITE_URL}/${c.slug}/`;
  const title = c.title;
  const metaDesc = c.metaDesc(items);
  const faq = c.faq(items);
  const strip = (s) => s.replace(/<[^>]+>/g, "");
  const grid = items.length
    ? `<div class="collection-grid">\n${sortForDisplay(items).map(carouselCard).join("\n")}\n  </div>`
    : `<p style="font-size: 15.5px; color: var(--grey);">There are no ${escapeHtml(c.eyebrow.toLowerCase())} for sale right now. <a href="/#listings" ${LINK}>See all available homes</a> or <a href="/#contact" ${LINK}>ask about upcoming ones</a>.</p>`;
  const summary = items.length
    ? `${items.length} ${items.length === 1 ? "home" : "homes"} available${priceRange(items) ? ` &middot; ${escapeHtml(priceRange(items))}` : ""}`
    : "";

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: strip(c.h1).replace(/\.$/, ""),
      description: metaDesc,
      url,
      isPartOf: { "@type": "WebSite", name: "redT Homes", url: `${SITE_URL}/` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: items.length,
        itemListElement: sortForDisplay(items).map((l, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/listings/${l.slug}`, name: `${l.address}, ${l.city}` })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: c.eyebrow, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: strip(a) } })),
    },
  ].map((d) => `<script type="application/ld+json">${JSON.stringify(d)}</script>`).join("\n");

  const ogImage = SITE_URL + c.heroImage;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-RC3LB22WHK"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag("js", new Date());

  gtag("config", "G-RC3LB22WHK");
</script>
<!-- Start of HubSpot Embed Code -->
<script type="text/javascript" id="hs-script-loader" async defer src="//js.hs-scripts.com/43826586.js"></script>
<!-- End of HubSpot Embed Code -->
<title>${escapeHtml(title)}</title>
<link rel="icon" type="image/png" href="/assets/brand/redt-logo-icon.png">
<meta name="description" content="${escapeHtml(metaDesc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="redT Homes">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(metaDesc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(metaDesc)}">
<meta name="twitter:image" content="${ogImage}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/styles.css">
<noscript><style>.reveal { opacity: 1 !important; transform: none !important; }</style></noscript>
${jsonLd}
</head>
<body>

<nav class="nav" id="nav">
  <a href="/" class="nav-logo" aria-label="redT Homes">
    <img src="/assets/brand/redt-logo-white.png" alt="redT Homes" class="logo-light">
    <img src="/assets/brand/redt-logo-black.png" alt="redT Homes" class="logo-dark">
  </a>
  <ul class="nav-segments">
    <li><a href="/#listings">Homebuyers</a></li>
    <li><a href="/developers/">Developers</a></li>
  </ul>
  <div class="nav-right">
    <ul class="nav-secondary">
      <li><a href="/blog/">Blog</a></li>
      <li><a href="/about/">About</a></li>
      <li><a href="/team/">Our Team</a></li>
      <li><a href="/for-rent/">For Rent</a></li>
      <li><a href="/#testimonials">Testimonials</a></li>
      <li><a href="/#contact">Contact</a></li>
    </ul>
    <a href="/#contact" class="btn btn-primary" style="padding: 12px 22px;">Get In Touch</a>
    <button class="nav-toggle" id="nav-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu">
      <svg width="20" height="14" viewBox="0 0 20 14" fill="none"><path d="M0 1H20" stroke="currentColor" stroke-width="2"/><path d="M0 7H20" stroke="currentColor" stroke-width="2"/><path d="M0 13H20" stroke="currentColor" stroke-width="2"/></svg>
    </button>
  </div>
</nav>

<div class="mobile-menu" id="mobile-menu">
  <ul>
    <li><a href="/#listings">Homebuyers</a></li>
    <li><a href="/developers/">Developers</a></li>
  </ul>
  <ul class="mobile-secondary">
    <li><a href="/blog/">Blog</a></li>
    <li><a href="/about/">About</a></li>
    <li><a href="/team/">Our Team</a></li>
    <li><a href="/for-rent/">For Rent</a></li>
    <li><a href="/#testimonials">Testimonials</a></li>
    <li><a href="/#contact">Contact</a></li>
  </ul>
</div>

<header class="page-header" style="background-image: linear-gradient(180deg, rgba(10,10,10,.55) 0%, rgba(10,10,10,.72) 100%), url('${c.heroImage}'); background-size: cover; background-position: center;">
  <div class="breadcrumbs"><a href="/">Home</a> / ${escapeHtml(c.eyebrow)}</div>
  <p class="eyebrow">${escapeHtml(c.eyebrow)}</p>
  <h1>${escapeHtml(c.h1)}</h1>
</header>

<section class="section">
  <div class="reveal" style="max-width: 720px; margin-bottom: 48px; font-size: 16.5px; line-height: 1.8; color: var(--grey);">
    ${c.intro(items)}
  </div>
  ${(c.summary && c.summary(items)) || (c.slug === "townhomes" && townhomesForSaleSummary(items)) || (c.slug === "paired-homes" && pairedHomesForSaleSummary(items)) || (summary ? `<p class="eyebrow" style="margin-bottom: 24px;">${summary}</p>` : "")}
  ${grid}
</section>${c.section ? `\n\n${c.section(items)}` : ""}${c.slug === "townhomes" ? `\n\n${newTownhomesSection(items)}` : ""}${c.modern ? `

<section class="section" style="padding-top: 0;">
  <div class="reveal" style="max-width: 820px;">
    <p class="eyebrow">${escapeHtml(c.modern.eyebrow)}</p>
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px;">${escapeHtml(c.modern.heading)}</h2>
    <p style="font-size: 16.5px; line-height: 1.8; color: var(--grey);">${c.modern.body}</p>
  </div>
</section>` : ""}

<section class="section" style="padding-top: 0;">
  <div class="reveal" style="max-width: 820px;">
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 40px;">${escapeHtml(c.why.heading)}</h2>
    <div class="service-list">
${c.why.items.map(([h, p]) => `      <div class="service-item"><h3>${escapeHtml(h)}</h3><p>${p}</p></div>`).join("\n")}
    </div>
  </div>
</section>

<section class="section" style="padding-top: 0;">
  <div class="reveal" style="max-width: 820px;">
    <p class="eyebrow">Questions Buyers Ask</p>
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 40px;">Frequently asked questions</h2>
    <div class="service-list">
${faq.map(([q, a]) => `      <div class="service-item"><h3>${escapeHtml(q)}</h3><p>${a}</p></div>`).join("\n")}
    </div>
  </div>
</section>

<section class="section" style="padding-top: 0;">
  <div class="reveal" style="max-width: 720px;">
    <p class="eyebrow">Come See for Yourself</p>
    <h2 style="font-size: clamp(26px, 2.8vw, 36px); margin-bottom: 20px;">The best way to judge a home is to walk through one.</h2>
    <p style="font-size: 15.5px; color: var(--grey); margin-bottom: 24px;">Schedule a tour of any home above, or browse everything redT has available.</p>
    <a href="/#contact" class="btn btn-dark" style="margin: 0 12px 12px 0;">Schedule a Tour</a>
    <a href="/#listings" class="btn btn-outline" style="margin: 0 0 12px 0; color: var(--black); border-color: var(--black);">See All Homes</a>
    <div class="developer-contact">
      <div class="item"><span class="label">Phone</span><a href="tel:+13039974001">303-997-4001</a></div>
      <div class="item"><span class="label">Address</span><span>6000 E Evans Ave, Building 1, Suite 110, Denver, CO 80222</span></div>
    </div>
  </div>
</section>

<footer>
  <div class="foot-logo"><img src="/assets/brand/redt-logo-black.png" alt="redT Homes"></div>
  ${FOOT_SOCIAL}
  <ul class="foot-links">
    <li>&copy; 2026 redT Homes</li>
    <li><a href="tel:+13039974001">(303) 997-4001</a></li>
    <li><a href="https://www.google.com/maps/search/?api=1&query=6000+E+Evans+Ave+Building+1+Suite+110+Denver+CO+80222" target="_blank" rel="noopener">6000 E Evans Ave, Building 1, Suite 110, Denver, CO 80222</a></li>
    <li><a href="/about/">About</a></li>
    <li><a href="/privacy/">Privacy</a></li>
    <li><a href="/careers/">Careers</a></li>
    <li><a href="/#contact">Contact</a></li>
  </ul>
</footer>

<script src="/assets/js/main.js"></script>
</body>
</html>
`;
}

function main() {
  const listings = readJSON(path.join(ROOT, "data", "listings.json"));
  const missingForms = [];

  for (const listing of listings) {
    writeFile(path.join(ROOT, "listings", `${listing.slug}.html`), listingPage(listing, listings));
    if (!listing.hubspotFormId) missingForms.push(listing.slug);
  }

  updateHomepageCarousel(listings);

  for (const c of COLLECTIONS) {
    const items = listings.filter((l) => c.match(l) && DENVER_METRO.has(l.city));
    writeFile(path.join(ROOT, c.slug, "index.html"), collectionPage(c, items));
    console.log(`Built /${c.slug}/ with ${items.length} home(s).`);
  }

  console.log(`Built ${listings.length} listing page(s).`);
  console.log("Updated homepage carousel in index.html.");
  if (missingForms.length) {
    console.log(`\n${missingForms.length} listing(s) still need a HubSpot Form ID (placeholder left in place):`);
    missingForms.forEach((slug) => console.log("  - " + slug));
  }
}

main();
