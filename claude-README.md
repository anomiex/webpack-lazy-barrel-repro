# Lazy barrel: provided exports and mangled names depend on module build timing

Since webpack 5.112.0, the exports webpack considers provided by a module in a
`sideEffects: false` package can depend on the order in which modules finish
building. This changes mangled export names, so the output is not deterministic:
the same source can produce different bundles from run to run, for example on CI
machines with different I/O timing.

We hit this with `date-fns` v4: `parse` is mangled as either `q` or `qg`.
`date-fns/parse.js` re-exports `longFormatters` and `parsers` with
`export { longFormatters, parsers }`, and whether those re-exports become
provided exports depends on timing.

## Reproduction

```sh
npm install
npm run build          # normal build
npm run build:delayed  # same build, but reading src/b.js takes 200ms longer
```

`build:delayed` adds a small plugin (see `webpack.config.cjs`) that only slows
down reading `src/b.js`. Nothing about the source code or configuration changes.

The setup:

- `pkg/` is a `sideEffects: false` package. `pkg/index.js` does
  `export * from "./format.js"` and `export * from "./parse.js"`.
- `pkg/parse.js` imports `helper` from `./helper.js`, re-exports it with
  `export { helper }`, and exports `parse` and `default` itself.
- `src/a.js` imports `{ format }` from the package and `src/b.js` imports
  `{ parse }`.

## Expected

Both builds produce identical output.

## Actual

The provided exports of `pkg/parse.js` differ (from the stats output):

```
npm run build:          ./pkg/parse.js ... [exports: default, parse]
npm run build:delayed:  ./pkg/parse.js ... [exports: default, helper, parse]
```

This changes how many exports can be mangled, which changes the mangled name
of `parse`:

```diff
-/* harmony export */   "q", 0, /* binding */ parse
+/* harmony export */   "qg", 0, /* binding */ parse
...
-console.log((0,_pkg_index_js__WEBPACK_IMPORTED_MODULE_0__/* .parse */ .q)());
+console.log((0,_pkg_index_js__WEBPACK_IMPORTED_MODULE_0__/* .parse */ .qg)());
```

| webpack | `build`                       | `build:delayed`                |
| ------- | ----------------------------- | ------------------------------ |
| 5.111.1 | `qg` (default, helper, parse) | `qg` (default, helper, parse)  |
| 5.112.0 | `q` (default, parse)          | `qg` (default, helper, parse)  |
| 5.113.0 | `q` (default, parse)          | `qg` (default, helper, parse)  |

Bisecting between v5.111.1 and v5.112.0 points to e3b249f51
("fix: preserve lazy barrel forwarding state", #22334).

## Analysis

`pkg/parse.js` is a lazy barrel. When it is classified, `export { helper }` is
always deferred, while its import declarations are deferred only if none of the
names requested so far is one of its local exports (`canLazyImports`). Deferred
dependencies are grouped by request, so the `helper` import and the
`export { helper }` re-export land in the same `./helper.js` group.

- **`build`:** by the time `parse.js` is classified, `pkg/index.js` has
  forwarded `["format", "parse"]`. The imports are processed straight away. The
  re-export stays alone in its deferred group, nothing ever requests `helper`,
  and so `helper` is never provided.
- **`build:delayed`:** `src/b.js` is read late, so `parse.js` is classified
  with only `["format"]` forwarded. The imports are deferred together with the
  re-export. When `parse` is requested later, the local export activates the
  whole `./helper.js` group, including the re-export, and `helper` becomes
  provided.

With `optimization.mangleExports: "deterministic"`, the size of the name range
depends on the number of mangleable exports: 2 (`default`, `parse`) gives
one-character names, 3 gives two-character names. That is why `parse` flips
between `q` and `qg`. Other features that depend on provided exports are
presumably affected in the same way.

The config disables `minimize` for readable output and `concatenateModules` so
that the mangled export names appear in the output. The provided-exports
difference shows up in the stats output either way.
