# VerifyScript checks

```sh
pnpm install --frozen-lockfile
pnpm verify
```

The check verifies 109 functions with VerifyScript 0.0.24 and ends with no diagnostics. It covers the files that `verifyscript.tsconfig.json` lists:

- `understand-anything-plugin/packages/core/src`: the parsers for Markdown, TOML, SQL, Makefiles, Dockerfiles and environment files, names in the extractors, node IDs, containers, change detection, prompts and search scores.
- `understand-anything-plugin/packages/dashboard/src/utils`: layer statistics, line ranges, aggregation keys and the fallback grid.
- `understand-anything-plugin/src`: the pieces of the prompts, line ranges and arguments.

The contracts state only part of what these functions do. Functions without a contract are not checked.

`node --test verifyscript.test.mjs` checks more functions with generated inputs. Run `pnpm --filter @understand-anything/core build` first, because it uses the built files. These inputs are samples and not a proof.
