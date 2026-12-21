# Face search on the photo wall (test feature)

People take a selfie and see the wall photos they appear in.

**It is off everywhere unless `ALLOW_FACE_SEARCH=true`.** The live summit portal
does not set it, so nothing changes there.

## How it works

1. **Reading the photos.** In the Secretariat, More → Face search → "Read faces
   in new photos". The face model runs in that browser (a laptop is quickest:
   about 5 seconds a photo). For each photo it finds every face and keeps 128
   numbers per face in the database (`faces.photo.<id>` settings rows, about
   1 KB a face). No picture of a face is kept. Press it again after new
   photos are shared; it only reads the new ones.
2. **Searching.** Photo wall → "Find photos of me". The person ticks that they
   agree, then takes a selfie (or chooses a photo of themselves). Their phone
   finds the face and makes its 128 numbers; only those numbers are sent.
   The selfie never leaves the phone, and nothing from the search is stored.
3. **Matching.** The portal compares the numbers with every stored face.
   Close (distance up to 0.45) shows under "Photos of you"; a little further
   (up to 0.55) under "Might be you". Change `SURE` and `MAYBE` in
   `src/modules/faces/logic.ts` after testing with real people.

The model is the open-source `@vladmandic/face-api` (MIT licence). Its files
are copied into `public/models/face` at build time (`npm run face:models`) and
served by the portal itself. A phone downloads about 7 MB the first time.
There is no running cost.

## Try it on a test copy

Locally, on a sqlite copy (never the live database):

```sh
export DATABASE_URL=file:./e2e.db DATABASE_URL_UNPOOLED=file:./e2e.db DATA_ADAPTER=sqlite \
  PHOTO_STORAGE=database ALLOW_FACE_SEARCH=true ADMIN_PIN=246810
npx prisma db push && npm run db:seed && npm run build && npx next start -p 3200
```

Share some photos with faces, approve them, read the faces in, then search.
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
