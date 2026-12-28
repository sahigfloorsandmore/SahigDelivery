# Sahig Delivery, Moving and Garbage Disposal

The website for Sahig Delivery, Moving and Garbage Disposal Service. It is separate from the Sahig Design and Construction site.

It is a plain website with no build step: upload the files as they are to any web host.

| File | What it is |
| --- | --- |
| `index.html` | All the words on the page |
| `style.css` | Colours, type and layout |
| `app.js` | Scrolling, the "Load the truck" planner, the garage slider and the form |
| `scene.js` | The 3D truck |
| `load.js` | Works out how things fit in the truck |
| `img/`, `logo/` | Photos and logos |
| `vendor/` | [Three.js](https://threejs.org), MIT licence |

To see it on your computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

## Before it goes live

- The price form does not send yet. It needs a form service or a mail script on the host.
- Hours, web address and postal code are still to be confirmed.
- The photos are computer-made illustrations and are labelled that way. Replace them with real truck and crew photos.
