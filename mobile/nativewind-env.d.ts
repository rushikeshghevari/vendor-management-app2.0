/// <reference types="nativewind/types" />

// NativeWind's global CSS entry point (imported once in App.tsx for its
// side effect of registering Tailwind styles) has no JS/TS module of its
// own — this ambient declaration is what TypeScript needs to accept
// `import './global.css'` as a valid side-effect import.
declare module '*.css';
