// Runs the Next CLI from the canonical spelling of the project path.
// Windows: a terminal opened at "d:\..." instead of "D:\..." makes Node load React twice (its module
// cache is keyed by the path as spelled, while Turbopack uses the real one) → every page fails with
// "Invalid hook call". Usage is the same as `next`: node scripts/next.cjs dev|build|start ...
const { realpathSync } = require("fs");

process.chdir(realpathSync.native(process.cwd()));
require(require.resolve("next/dist/bin/next", { paths: [process.cwd()] }));
