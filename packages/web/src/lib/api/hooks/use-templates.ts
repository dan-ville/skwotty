// Backward-compat alias — templates ARE blueprints.
// New code should import useBlueprints directly; this re-export keeps
// existing callers working until they migrate.
export { useBlueprints as useTemplates } from "./use-blueprints"
