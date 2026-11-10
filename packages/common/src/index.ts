// Hand-written code shared by client and server, browser-safe only: anything
// touching `process` or the filesystem belongs behind `./node`. Validation
// schemas stay server-side, next to the route that uses them; output shapes
// come from structural inference off the AppType chain.
export * from "./crypto";
