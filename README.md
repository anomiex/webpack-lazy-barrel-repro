# Webpack lazy barrel bug

## Description

The "lazy barrels" feature added in 5.112.0 produces different output based on the order in which modules are processed. Depending on the order, the set of exports included in the module differs, which can then lead to `optimization.mangleExports = 'deterministic'` choosing a different size for the exported names.

## Reproduction

In our CI builds, we see the effects of the bug very intermittently. This repo includes a small _ad hoc_ plugin that artificially delays the read of one of the files to reproduce it reliably.

1. Run `npm install`.
2. Run `npm run build`. Save the `dist/main.js` output.
3. Run `npm run build`:delayed. Save the `dist/main.js` output.
4. Compare the output from the two builds.

## Expected behavior

There is no difference in the build output.

## Actual behavior

With 5.113.0, for example, there is the following difference because `optimization.mangleExports` used a size of 1 versus 2.
```diff
@@ -36,7 +36,7 @@
/* unused harmony default export */ var __WEBPACK_DEFAULT_EXPORT__ = ((/* unused pure expression or super */ null && (parse)));

/* harmony export */ __webpack_require__.d(__webpack_exports__, [
-/* harmony export */   "q", 0, /* binding */ parse
+/* harmony export */   "qg", 0, /* binding */ parse
/* harmony export */ ]);


@@ -57,7 +57,7 @@

/* harmony import */ var _pkg_index_js__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(255);

-console.log((0,_pkg_index_js__WEBPACK_IMPORTED_MODULE_0__/* .parse */ .q)());
+console.log((0,_pkg_index_js__WEBPACK_IMPORTED_MODULE_0__/* .parse */ .qg)());


/***/ }
```

## Additional context

Adjusting versions in package.json produces expcted behavior with 5.111.1, and the bug in 5.112.0.

Bisecting further using [GitHub URLs](https://docs.npmjs.com/cli/v12/configuring-npm/package-json#github-urls), it seems the bug first reproduces in [e3b249f5](https://github.com/webpack/webpack/commit/e3b249f512e35d561ad2b095e15836dd40b25cf6) ([#22334](https://github.com/webpack/webpack/pull/22334)). However, due to the bug that's resolving, the reproduction cannot check commits between [55a53f5e](https://github.com/webpack/webpack/commit/55a53f5e4c1742454036837ebd3bb5e924d9ec58) ([#22282](https://github.com/webpack/webpack/pull/22282)) and e3b249f5, so it may have been introduced but masked somewhere in that range.

Changing from `mode: 'production'` to `mode: 'development'` may also be illustrative, as it more directly shows that the difference is the module gaining an extra export:
```diff
@@ -41,6 +41,7 @@
 __webpack_require__.r(__webpack_exports__);
 /* harmony export */ __webpack_require__.d(__webpack_exports__, {
 /* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__),
+/* harmony export */   helper: () => (/* reexport safe */ _helper_js__WEBPACK_IMPORTED_MODULE_0__.helper),
 /* harmony export */   parse: () => (/* binding */ parse)
 /* harmony export */ });
 /* harmony import */ var _helper_js__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! ./helper.js */ "./pkg/helper.js");
```

### AI use

After reaching a roadblock in investigating myself, I used Claude (Opus 5.5) to further the investigation. It produced the reproduction in this repository, which I then reviewed to verify that the reproduction was reasonable and worked, the mechanism it described was plausible, and to write the above bug report. Claude's own explanation is saved as [claude-README.md](./claude-README.md), should you want it.
