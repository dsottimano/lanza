const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/** Is this a version number we are willing to write into a package.json? */
export function isVersion(v) {
  return typeof v === "string" && SEMVER_RE.test(v);
}

// Prerelease identifiers, compared per semver §11: dot-separated, numeric ones
// numerically, numeric sorts below alphanumeric, and a shorter set sorts below a
// longer one with the same prefix. String comparison alone got `rc.10` below
// `rc.9` — the same lexical trap the 0.1.10 tests below already pin for the
// numeric segments.
function comparePrerelease(a, b) {
  const as = a.split(".");
  const bs = b.split(".");
  for (let i = 0; i < Math.max(as.length, bs.length); i++) {
    const x = as[i];
    const y = bs[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d < 0 ? -1 : 1;
    } else if (xNum !== yNum) {
      return xNum ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** Compare two dotted numeric versions. -1 / 0 / 1, like a sort comparator. */
export function compareVersions(a, b) {
  // Prerelease suffixes (1.2.3-beta.1) sort BEFORE their release, per semver.
  // split(/-(.*)/) keeps the WHOLE suffix; split("-", 2) dropped everything past
  // the first hyphen, so 1.0.0-beta-1 and 1.0.0-beta-2 compared EQUAL.
  const [aMain, aPre = ""] = a.split(/-(.*)/);
  const [bMain, bPre = ""] = b.split(/-(.*)/);
  const an = aMain.split(".").map((n) => parseInt(n, 10) || 0);
  const bn = bMain.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(an.length, bn.length); i++) {
    const d = (an[i] ?? 0) - (bn[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  if (aPre && !bPre) return -1;
  if (!aPre && bPre) return 1;
  if (aPre && bPre) return comparePrerelease(aPre, bPre);
  return 0;
}
