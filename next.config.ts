import type { NextConfig } from 'next';

/**
 * Kept deliberately small. Hard rule 6 in the project brief: light pages,
 * no heavy client libraries, first load under about 300 KB of JavaScript.
 */
const projectRoot = import.meta.dirname;

/** What the server's face reader loads from disk (src/modules/faces/reader.ts). */
const FACE_READER_FILES = [
  './node_modules/@vladmandic/face-api/model/ssd_mobilenetv1_model*',
  './node_modules/@vladmandic/face-api/model/face_landmark_68_model*',
  './node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm',
  './models/auraface/glintr100.onnx',
  // Only the processor build of the model runner, not its GPU libraries.
  './node_modules/onnxruntime-node/dist/**',
  './node_modules/onnxruntime-node/package.json',
  './node_modules/onnxruntime-node/bin/napi-v*/linux/x64/onnxruntime_binding.node',
  './node_modules/onnxruntime-node/bin/napi-v*/linux/x64/libonnxruntime.so*',
  './node_modules/onnxruntime-common/**',
];

const nextConfig: NextConfig = {
  reactStrictMode: true,

  /**
   * Pages here are built fresh for each visit, so by default the browser
   * keeps none of them. Keeping a page for 30 seconds makes going back, or
   * tapping between Agenda and Home, instant. The pages that change by the
   * minute refresh themselves anyway (AutoRefresh), so nothing goes stale.
   */
  experimental: {
    staleTimes: { dynamic: 30 },
  },
  poweredByHeader: false,

  /**
   * Pin the project root. Without this, Next walks up the folder tree looking
   * for a lock file and can decide the user's home directory is the workspace
   * root, which would drag unrelated files into the build.
   */
  turbopack: { root: projectRoot },
  outputFileTracingRoot: projectRoot,

  /**
   * The event config and the attendee CSV are read from disk at runtime, so
   * they must be copied into a standalone build. src/lib/config.ts explains
   * why the path itself is not statically analysable.
   */
  /**
   * The logos and icons change rarely, so the browser may keep them for a day
   * and refresh them quietly in the background after that.
   */
  /** The secretariat addresses now match the menu names. Old links still work. */
  async redirects() {
    return [
      { source: '/admin/announcements', destination: '/admin/announce', permanent: false },
      { source: '/admin/event', destination: '/admin/event-info', permanent: false },
      { source: '/admin/checklist', destination: '/admin/test-plan', permanent: false },
    ];
  },

  async headers() {
    return [
      {
        // Every page: nobody can frame the portal, the browser keeps to the
        // type it is told, forms only post back here, and only this site may
        // use the camera.
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Only the portal itself may frame a page: the Big screen preview does.
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
          },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
      {
        // Fonts keep their names until the files are replaced by hand, so a year is safe.
        source: '/fonts/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/branding/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
    ];
  },

  outputFileTracingIncludes: {
    '/**': ['./config/**'],
    // Face search reads photos on the server: the model files and the
    // WebAssembly engine are read from disk, so copy them into the build.
    '/api/faces/**': FACE_READER_FILES,
    '/api/photos': FACE_READER_FILES,
    '/admin/**': FACE_READER_FILES,
  },
  // The model runner ships GPU and other-system libraries (over 500 MB); the
  // server needs none of them.
  outputFileTracingExcludes: {
    '/**': [
      './node_modules/onnxruntime-node/bin/napi-v*/darwin/**',
      './node_modules/onnxruntime-node/bin/napi-v*/win32/**',
      './node_modules/onnxruntime-node/bin/napi-v*/linux/arm64/**',
      './node_modules/onnxruntime-node/bin/napi-v*/linux/x64/*cuda*',
      './node_modules/onnxruntime-node/bin/napi-v*/linux/x64/*tensorrt*',
    ],
  },
  // Loaded at run time from node_modules, not bundled: they load their own
  // WebAssembly and model files by path.
  serverExternalPackages: [
    '@tensorflow/tfjs',
    '@tensorflow/tfjs-backend-wasm',
    '@vladmandic/face-api',
    'jpeg-js',
    'onnxruntime-node',
  ],
};

export default nextConfig;
