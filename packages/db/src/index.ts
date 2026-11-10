export { closePool, smartClient, upgrade } from "./client.js";
export * from "./tables.js";

// Re-exported so consumers needn't depend on @piqued/client.
export { Delete, Insert, Op, Select, Update } from "@piqued/client";
