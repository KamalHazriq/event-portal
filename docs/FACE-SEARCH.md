# Face search on the photo wall (test feature)

People take a selfie and see the wall photos they appear in.

**Secretariat only since 22 Dec** (`src/modules/faces/access.ts`): a device
signed in with the PIN, or a phone whose chosen name is on the secretariat
list. Participants see no button, and the page and its API answer 404.

**It is off unless `ALLOW_FACE_SEARCH=true`.** The live summit portal has it
on since 21 Dec (`apphosting.yaml`).

## How it works

1. **Reading the photos (by itself).** The server finds each face and its
   landmarks with face-api's SSD model, lines the face up (eyes, nose and
   mouth in fixed places, 112 x 112 pixels) and turns it into 512 numbers
   with **AuraFace** (`src/modules/faces/reader.ts`). About half a second a
   photo plus 0.2 s a face. It starts after a photo goes on the wall, and
   whenever the secretariat opens the photo wall (at most every 5 minutes per phone)
   it reads up to 10 photos not read yet, newest first, so older photos
   catch up too. For each face it keeps the numbers in the database
   (`faces.v3.<id>` settings rows, about 4 KB a face); no picture of a face
   is kept. Faces under 60 pixels wide (in the photo shrunk to 1600 pixels)
   or found with low confidence are skipped: they matched almost anyone.
   Secretariat → More → Face search shows how many are read and can read
   the rest at once: `POST /api/faces/read?watch=1` sends a line after each
   photo for its bar, and the page tries again up to 3 times.
2. **Searching.** Photo wall → "Find photos of me". The person ticks that they
   agree, then takes a selfie (or chooses a photo of themselves). The phone
   makes it smaller and sends it; the server reads the face in memory and
   throws the selfie away. Nothing from the search is stored. The answer
   comes in lines, so the page shows a bar: sending, waiting your turn,
   looking for the face, reading it, searching.
   **One reading at a time** (`src/modules/faces/lane.ts`): selfies go ahead
   of wall photos, and past 12 waiting people are asked to try again. This
   keeps the rest of the portal quick.
   **Save all** (`SaveMyPhotos.tsx`) saves the "Photos of you": the share
   sheet on iPhone (up to 30 at once, fetched as soon as the results show; 10
   at once if the phone refuses), downloads on Android, one zip on a laptop.
3. **Matching.** Distance is 1 minus the cosine of the angle between two
   faces. Up to 0.62 shows under "Photos of you"; up to 0.70 under "Might be
   you". On test photos the same person scored 0.42 to 0.64 and strangers
   0.76 or more. Change `SURE` and `MAYBE` in `src/modules/faces/logic.ts`
   after testing with real people.

When the way of reading changes, `FACE_PREFIX` gets a new version and the
old rows (`OLD_FACE_PREFIXES`) are cleared, so every photo is read again by
itself.

### The models

- **AuraFace v1** (`glintr100.onnx`, 261 MB, Apache 2.0 licence, commercial
  use allowed): https://huggingface.co/fal/AuraFace-v1. An ArcFace-style
  ResNet100, far better at telling similar people apart than face-api's own
  recognition model, which it replaced on 22 Dec. Too big for git, so
  `scripts/download-face-model.mjs` downloads it into `models/auraface`
  before each build and checks its SHA-256. If the download fails the build
  still finishes and face search says "not ready". Its makers note that
  accuracy may vary between ethnicities: test with your own people.
  Run with `onnxruntime-node` (MIT).
- **face-api** (`@vladmandic/face-api`, MIT) finds faces and landmarks, run
  with TensorFlow's WebAssembly engine and `jpeg-js`.

Both together use about 900 MB of memory once loaded, so the server has
2 GB (`memoryMiB` in `apphosting.yaml`). That roughly doubles the cost of
the copy kept awake; with face search off, 1024 is enough again.

## Try it on a test copy

Locally, on a sqlite copy (never the live database):

```sh
export DATABASE_URL=file:./e2e.db DATABASE_URL_UNPOOLED=file:./e2e.db DATA_ADAPTER=sqlite \
  PHOTO_STORAGE=database ALLOW_FACE_SEARCH=true ADMIN_PIN=246810
npx prisma db push && npm run db:seed && npm run build && npx next start -p 3200
```

Share some photos with faces, approve them, open the photo wall (which starts
the reading), then search.
The camera only opens on `https://` or `localhost`.

## Before using it with real people

Faces are biometric data, which Malaysia's PDPA (as amended in 2024) treats as
sensitive personal data. Before an event uses it:

- Get TNB Legal and IT to agree.
- Keep it opt-in. The agree box is on the search page; also say so when people
  share photos.
- Do not read faces in photos shared before people were told about it.
- After the event, Secretariat → Face search → "Delete all face data".

To switch it on for a portal, set `ALLOW_FACE_SEARCH` to `"true"` in that
portal's `apphosting.yaml` (or `apphosting.<name>.yaml`) and deploy.
