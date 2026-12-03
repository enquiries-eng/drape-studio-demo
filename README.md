# Drape Studio

A working garment-visualisation prototype, shared as a browser demo with an Android application project using the same interface.

## Try the browser demo

[Open Drape Studio](https://enquiries-eng.github.io/drape-studio-demo/)

No account is needed. Photograph a flat sketch or choose a silhouette, photograph your own fabric, adjust the body and garment proportions, rotate the model, and save designs to a lookbook. Select two saved designs to compare them. The interface adapts to phones and tablets.

## Included

- **Start from a sketch:** photograph or upload a flat drawing (front view, closed outline on plain paper). The app traces the outline, picks the closest template and fits length and flare, shows the traced area for checking, and keeps the sketch beside the model and in the lookbook.
- **Your fabric photos:** take or choose a photo of a fabric, enter how wide the photographed area is, and the print repeats on the garment at that real-world size. Fine-tune size and angle, soften repeat seams, and keep up to 16 fabrics on the device.
- Five supported templates: an A-line bandeau dress, a column bandeau dress, a waist-supported skirt, a crew-neck T-shirt and straight trousers.
- A real-time 3D mannequin and experimental gravity/stretch/bend cloth simulation.
- A CPU-rendered compatibility view when WebGL 2 is unavailable; it uses the same simulated geometry with simpler lighting.
- Four illustrative fabric presets, adjustable length, flare and ease, plus independent body measurements.
- Women’s model: bust, waist, hips and height. Men’s model: chest, waist and inside-leg length. Extra controls cover shoulders and other proportions.
- Anatomical male and female meshes, skin shading and a body-only view. The female bust control projects forward without widening the ribcage or moving the back; underbust adjusts the frame separately. Body changes retain the template cut; a separate refit action updates its reference proportions.
- Colours, stripe/check patterns, front/side/back views, zoom, mesh view, pause and breeze.
- Local lookbook with notes, shortlist/revise/pass decisions, comparison, JSON import/export and image export.
- Design links that share settings without exposing saved notes or the lookbook.
- A progressively installable browser app, local assets and an offline cache after a successful visit.
- A Capacitor Android project, native sharing/export integration and an automated debug APK build.

## Accuracy and limitations

This is a concept-development demo, not production CAD or a validated textile model. Cloth uses a compact position-based solver with approximate body collisions. Fabric parameters are uncalibrated. Garments are supported preview templates, including experimental T-shirt sleeves and trouser legs; they are not assembled from sewing patterns. Sketch tracing reads only the outer outline of a flat drawing and maps it to the nearest supported template; it does not read seams, darts, collars or pockets, interpret garments drawn on a figure, or produce sewing patterns. Garment length follows the drawing's proportions, so drawings that are not to scale need the length slider. Fabric photos change appearance only; drape behaviour still comes from the preset and sliders. Photos are centre-cropped to a square and are not corrected for perspective or uneven light. There is no cloth self-collision, pressure measurement, verified size grading or walking model. Fabric weight is nominal and behaviour controls are relative, not lab measurements. Body circumferences use a smooth torso surface with localized front bust projection; these are configurable reference bodies, not scans or validated anthropometric models. Inside-leg means inseam. Entering measurements does not establish fit accuracy.

Use the demo to explore and shortlist ideas. Confirm actual fit, construction and drape with measured materials and physical samples. A production solver and calibration/validation programme remain later work.

## Privacy and storage

No account, analytics, upload server or external image-generation service is used. Sketches and fabric photos are processed on the device. Designs and screenshots remain in this browser's local storage; fabric photos and the current sketch are kept in its IndexedDB storage. A share link does not include fabric photos, so the recipient sees plain colour. A lookbook export includes the fabric photos its designs use. Other testers cannot see them. Clearing storage or changing browsers/devices can erase or separate the collection; export a JSON backup first. Imports are validated. Up to 24 designs can be stored. A share link includes current garment settings and body measurements; whoever has the link can read those settings.

## Build and test

Use Node.js 22 or later.

```sh
npm ci
npm test
npm run build
```

The build emits `dist/` for Android/local serving and an identical `docs/` for GitHub Pages. All deployed assets are relative and bundled locally. No API keys are required. Configure GitHub Pages to publish `main` → `/docs`.

## Android

The `android/` directory is a real Capacitor project with application ID `com.enquiries.drapestudio`. It packages this web UI in Android's WebView, uses native sharing for exported images and collections, and opens the camera or gallery for sketch and fabric photos. It is not a separate native Kotlin renderer.

```sh
npm run android:sync
npm run android:open
```

Use Android Studio, JDK 21, Android SDK 36 and an up-to-date Android System WebView with WebGL 2 support. The generated platform minimum is Android 7/API 24, but rendering compatibility still depends on the device's WebView and GPU. Real-device testing is required.

GitHub Actions builds a **debug APK** on pushes to `main`. A successful run contains the `drape-studio-android-demo` artifact, available to signed-in repository visitors. Debug builds are for evaluation, not Play Store release. The build does not create a production signing key or publish to Google Play.

## Structure

- `src/design.js`: bounded design data, import validation and shared links.
- `src/body.js`: shared body profiles for mannequin geometry and cloth collisions.
- `src/cloth.js`: isolated experimental cloth solver.
- `src/sketch.js`: sketch outline tracing, garment classification and silhouette fitting.
- `src/media.js`: on-device photo storage and image helpers.
- `src/viewer.js`: Three.js rendering, mannequin, camera interaction and real-scale fabric mapping.
- `src/canvas-renderer.js`: Canvas-based compatibility rendering for restricted browsers.
- `src/app.js`: controls, lookbook and native/web export behaviour.
- `public/`: interface, styles, icons and progressive web app assets.
- `tests/`: solver stability, fixed supports, independent body dimensions, fixed garment cuts, extreme inputs and import/link handling.
- `android/`: native wrapper and platform configuration.

## Next production milestones

1. Test the current demo on representative Android devices and gather designer feedback.
2. Replace template-only construction with real pattern pieces, seams and a suitable licensed or open-source garment solver.
3. Measure and calibrate textile properties; validate against reference garments on matching bodies.
4. Add robust self-collision, size/fit tooling and controlled movement only after static validation.
5. Complete accessibility/performance testing, release signing, data/privacy declarations and Play Store preparation.

Third-party dependencies keep their respective licences. Three.js is MIT licensed; Capacitor is MIT licensed. This repository does not grant an additional licence to the original application code.

## Human model assets

The male and female anatomical meshes are derived from MakeHuman hm08 core data and adult morph targets, shared under CC0. The application uses the graphical assets, not MakeHuman program code. The preparation script selects body faces, removes helpers, blends adult shapes and relaxes the fitting pose. Runtime deformation maps the torso to the shared measurement surface and preserves head and hand detail. These are configurable reference people, not scans or validated representations of an individual.

- Source: https://github.com/makehumancommunity/makehuman
- Asset license: https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md
- Included license: `public/licenses/MakeHuman-CC0.txt`
- Rebuild asset data: `python3 scripts/prepare-human.py /path/to/makehuman` (requires NumPy). Generated data is committed; normal web/Android builds do not need Python or MakeHuman.

Selecting the men’s model chooses a crew-neck T-shirt and offers straight trousers. Selecting the women’s model restores dress and skirt templates. Saved designs retain their model and garment selections.
