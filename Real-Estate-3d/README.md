# Vespera Residences

Interactive 3D coastal luxury residential showcase featuring twin architectural towers, level-by-level floor selection, interactive 3D and top-down floor plates, scaled SVG apartment blueprints, a 360° interior room tour, Day / Sunset / Night lighting, and private viewing booking via SMTP.

## Features

- **Interactive 3D Architectural Site**: Orbit, zoom, and pan around the twin North (24 levels) and South (18 levels) towers set on a landscaped waterfront promenade with an infinity reflection pool and instanced coastal cypress grove.
- **Floor Picker & Lighting Highlights**: Hover directly over any floor on either tower or step through levels in the bottom dock to illuminate the chosen level in warm champagne gold and glide the camera into position.
- **3D & Top-Down Floor View**: Slice open the selected tower level to inspect its 4 residences in 3D cutaway or top-down mode, displaying type, area, bedrooms, bathrooms, balconies, orientation, and availability.
- **Detailed Apartment Floor Plans**: Scaled architectural SVG blueprints with room labels, metric dimensions, furniture footprints, orientation compass, and key residence specifications.
- **360° Room Tour**: Drag-to-look spherical panorama viewer across three spaces (*Living & Kitchen*, *Primary Suite*, and *Private Loggia*) with zoom controls and projected architectural detail pins.
- **Day / Sunset / Night Lighting**: Smoothly interpolates sun angle, horizon fog, sky dome shader, podium uplighting, and interior residential window illumination.
- **Private Viewing Booking (SMTP)**: Validated reservation form backed by `POST /api/contact` using Nodemailer over SMTP (e.g., Gmail App Password) with automatic confirmation emails sent to the visitor.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Three.js (`WebGLRenderer`, `OrbitControls`, `RoomEnvironment`, `InstancedMesh`), Lucide icons
- **Backend**: Node.js + Express (`server.ts`) serving API routes and Vite/static assets on port `3000`
- **Email**: Nodemailer over SMTP (`STARTTLS` / `SMTPS`)

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (copy `.env.example` to `.env` or set them in your hosting environment):
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=your-email@gmail.com
   SMTP_PASS=your-16-char-app-password
   SMTP_FROM_NAME=Vespera Residences
   CONTACT_TO_EMAIL=sales@example.com
   ```
   > **Gmail App Password**: Enable 2-Step Verification on your Google Account, then generate a 16-character App Password under *Security → App passwords* and assign it to `SMTP_PASS`. Never commit `.env` or secrets to version control.

3. Run in development:
   ```bash
   npm run dev
   ```

4. Build and run for production:
   ```bash
   npm run build
   npm start
   ```

## Deployment

- Build the client bundle with `npm run build` (outputs to `dist/`).
- Start the full-stack server with `npm start` (`node server.ts`, listening on `process.env.PORT || 3000`).
- Configure all `SMTP_*` and `CONTACT_TO_EMAIL` environment variables in your cloud platform's secret manager.

## Assets & Attribution

- **3D Architecture, Coastal Site, Water, Foliage & Procedural Stone/Window Textures**: Procedurally generated in-engine via Three.js geometry and HTML5 Canvas/DataTexture pipelines (`src/three/BuildingScene.ts`, `src/three/proceduralTextures.ts`).
- **360° Interior Room Panoramas**: AI-generated architectural panorama renders stored locally in `src/assets/images/` (`pano_living_kitchen_*.jpg`, `pano_primary_suite_*.jpg`, `pano_loggia_terrace_*.jpg`) and seamlessly projected onto an inward-facing Three.js sphere.
- **Typography**: Google Fonts (`Cormorant Garamond`, `Plus Jakarta Sans`, `IBM Plex Mono`).
