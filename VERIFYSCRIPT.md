# VerifyScript checks

```sh
pnpm install --frozen-lockfile
pnpm verify
```

The check verifies 112 functions with VerifyScript 0.0.25 and ends with no diagnostics. Three TypeScript projects extend `verifyscript.tsconfig.json`. Run the whole script to check them all. Bare `vsc` checks only the first group. The checks cover these areas:

- `understand-anything-plugin/packages/core/src`: JSONC line lookup, shell paths, the parsers for Markdown, TOML, SQL, Makefiles, Dockerfiles and environment files, names in the extractors, node IDs, containers, change detection, prompts and search scores.
- `understand-anything-plugin/packages/dashboard/src/utils`: layer statistics, line ranges, aggregation keys and the fallback grid.
- `understand-anything-plugin/src`: the pieces of the prompts, line ranges and arguments.

The file lists in `verify.base.json`, `verify.extra.json` and `verify.loops.json` separate unrelated writes to fields with the same name. Each check assumes that code outside its project respects the declared types. The last group gives the solver 16 million resource units per query for loop invariants.

The contracts state only part of what these functions do. Functions without a contract are not checked.

`node --test verifyscript.test.mjs` checks more functions with generated inputs. Run `pnpm --filter @understand-anything/core build` first, because it uses the built files. Of the 47 checks, 41 test properties on samples. The remaining six reproduce parser failures. Each expects a counterexample, so it will fail if the bug is fixed. These checks do not count as proofs.
