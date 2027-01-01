# Sahig Delivery, Moving and Garbage Disposal

The website for Sahig Delivery, Moving and Garbage Disposal Service. It is separate from the Sahig Design and Construction site.

It is a plain website with no build step: upload the files as they are to any web host.

| File | What it is |
| --- | --- |
| `index.html` | All the words on the homepage |
| `delivery/`, `moving/`, `garbage-disposal/` | One page for each service. The top menu and footer are repeated in each, so change them in all five pages |
| `sitemap.xml`, `robots.txt` | The list of pages for Google and Bing. Add a new page here too |
| `style.css` | Colours, type and layout |
| `app.js` | Scrolling, the "Load the truck" planner and the garage slider |
| `quote.js` | The price form, shared by the homepage and the booking page |
| `book/` | The booking page, https://delivery.sahig.ca/book. Its form is a copy of the one in `index.html`: change both together |
| `scene.js` | The 3D truck |
| `load.js` | Works out how things fit in the truck |
| `img/`, `logo/` | Photos and logos |
| `vendor/` | [Three.js](https://threejs.org), MIT licence |

To see it on your computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

## Before it goes live

- The price form sends to the lead center on sahig.ca, where each lead is marked as Delivery. It works only after this site's web address is set there: in Hostinger, open the sahig.ca app, add the environment variable `DELIVERY_SITE_URL` with the value `https://delivery.sahig.ca`, and redeploy. Until then the form asks people to call.
- The web address is https://delivery.sahig.ca, hosted as a static website (no build command). Hours are still to be confirmed.
- The photos are computer-made illustrations and are labelled that way. Replace them with real truck and crew photos.

## After changing style.css, app.js or quote.js

Browsers keep these files for a week. Change the number after `?v=` in all five pages (`index.html`, `delivery/`, `moving/`, `garbage-disposal/`, `book/`), and for `quote.js` also at the top of `app.js`, so visitors get the new version straight away.
