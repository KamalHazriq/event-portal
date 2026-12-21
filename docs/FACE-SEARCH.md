# Face search on the photo wall (test feature)

People take a selfie and see the wall photos they appear in.

**It is off everywhere unless `ALLOW_FACE_SEARCH=true`.** The live summit portal
does not set it, so nothing changes there.

## How it works

1. **Reading the photos (by itself).** The server reads the faces in each
   photo with the same open-source model, about a second a photo
   (`src/modules/faces/reader.ts`). It starts after a photo goes on the wall,
   and whenever someone opens the photo wall (at most every 5 minutes per
   phone) it reads up to 10 photos not read yet, newest first, so older
   photos catch up too. For each face it keeps 128 numbers in the database
   (`faces.photo.<id>` settings rows, about 1 KB a face); no picture of a
   face is kept. Secretariat → More → Face search shows how many are read
   and can read the rest at once. Reading uses about 300 MB of the server's
   1 GB memory while it runs.
2. **Searching.** Photo wall → "Find photos of me". The person ticks that they
   agree, then takes a selfie (or chooses a photo of themselves). Their phone
   finds the face and makes its 128 numbers; only those numbers are sent.
   The selfie never leaves the phone, and nothing from the search is stored.
3. **Matching.** The portal compares the numbers with every stored face.
   Close (distance up to 0.42) shows under "Photos of you"; a little further
   (up to 0.48) under "Might be you". Faces under 60 pixels wide or found
   with low confidence are skipped when reading, since they matched almost
   anyone. Change `SURE` and `MAYBE` in
   `src/modules/faces/logic.ts` after testing with real people.

The model is the open-source `@vladmandic/face-api` (MIT licence), run on the
server with TensorFlow's WebAssembly engine (`@tensorflow/tfjs-backend-wasm`)
and `jpeg-js`. For the selfie, its files are copied into `public/models/face`
at build time (`npm run face:models`) and served by the portal itself; a phone
downloads about 7 MB the first time.
There is no running cost.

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
