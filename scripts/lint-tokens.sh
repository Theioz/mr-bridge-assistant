#!/usr/bin/env bash
# lint-tokens.sh — CI guard to prevent tokenization + inline-hover regressions.
# Closes #254. Run from repo root: bash scripts/lint-tokens.sh
# Scope decision (#357): kept as a separate bash script — ESLint cannot natively
# scan .css files (Guards 2–3: color-mix() and color:"white"), so folding into
# ESLint would require a second tool anyway with no coverage gain.

set -euo pipefail

WEB_SRC="web/src"
FAIL=0

# ── 1. No inline onMouseOver/onMouseOut hover handlers ──────────────────
HOVER_HITS=$(grep -rn 'onMouseOver\|onMouseOut' "$WEB_SRC" \
  --include='*.tsx' --include='*.ts' \
  || true)

if [[ -n "$HOVER_HITS" ]]; then
  echo "❌ Guard 1 FAILED: onMouseOver/onMouseOut found outside allowlist"
  echo "$HOVER_HITS"
  FAIL=1
else
  echo "✅ Guard 1 passed: no inline hover handlers"
fi

# ── 2. No hardcoded color: "white" ──────────────────────────────────────
WHITE_HITS=$(grep -rn 'color:.*["'"'"']white["'"'"']' "$WEB_SRC" \
  --include='*.tsx' --include='*.ts' \
  || true)

if [[ -n "$WHITE_HITS" ]]; then
  echo "❌ Guard 2 FAILED: hardcoded color: \"white\" found"
  echo "$WHITE_HITS"
  FAIL=1
else
  echo "✅ Guard 2 passed: no hardcoded white"
fi

# ── 3. No color-mix() outside globals.css ────────────────────────────────
COLORMIX_HITS=$(grep -rn 'color-mix(' "$WEB_SRC" \
  --include='*.tsx' --include='*.ts' --include='*.css' \
  | grep -v 'globals\.css' \
  || true)

if [[ -n "$COLORMIX_HITS" ]]; then
  echo "❌ Guard 3 FAILED: color-mix() used outside globals.css"
  echo "$COLORMIX_HITS"
  FAIL=1
else
  echo "✅ Guard 3 passed: no color-mix() outside globals.css"
fi

# ── 4. No raw hex colors outside token definitions ───────────────────────
# food-art.tsx is allowlisted for a reason that will not go away: it draws FOOD, and food
# colour is not a theme concern. A chicken breast that flips to a dark-mode token is not a
# chicken breast. Only the plate BEHIND each icon is themed, and that correctly uses
# var(--rule-soft) / var(--color-text-faint). The literals are a fixed illustration palette.
# Allowlist: globals.css (token defs),
# icon.svg (SVG markup),
# logo.tsx (SVG markup — static fill can't reference CSS vars),
# MealsClient.tsx (CSS var fallbacks — var(--token, #hex)),
# layout.tsx (viewport.themeColor must be a static hex — can't reference CSS vars),
# library/components/CoverGrid.tsx (cover-card title overlay: white over arbitrary artwork, not a
#   theme concern — status colours moved onto tokens in #761, and LibraryDetailClient.tsx left the
#   list then; the overlay moved here out of LibraryClient.tsx in #777),
# share/backlog/[token]/page.tsx + share/library/[token]/page.tsx (standalone public pages — no app shell, CSS vars unavailable).
# Only scans .tsx/.css to avoid false positives from issue numbers in .ts.
#
# Comment lines are skipped: an issue reference like #609 IS a valid 3-digit hex, so any
# comment citing one failed this guard. That is what the .ts exclusion above was working
# around; it does not help once the comment is in a .tsx. Skipping comments fixes the
# actual defect — a colour in a comment styles nothing.
#
# The optional leading `{` covers JSX comments — `{/* see #468 */}` is the common form inside
# a component's markup, and without it the skip above only caught plain // and /* lines, so a
# JSX comment citing an issue still failed (hit by #468).
HEX_HITS=$(grep -rn '#[0-9a-fA-F]\{3,8\}\b' "$WEB_SRC" \
  --include='*.tsx' --include='*.css' \
  | grep -v 'globals\.css' \
  | grep -v 'icon\.svg' \
  | grep -v 'logo\.tsx' \
  | grep -v 'food-art\.tsx' \
  | grep -v 'MealsClient' \
  | grep -v 'layout\.tsx' \
  | grep -v 'library/components/CoverGrid\.tsx' \
  | grep -v 'share/backlog' \
  | grep -v 'share/library' \
  | awk '{ body = $0; sub(/^[^:]+:[0-9]+:/, "", body); if (body !~ /^[[:space:]]*(\{[[:space:]]*)?(\/\/|\/\*|\*)/) print }' \
  || true)

if [[ -n "$HEX_HITS" ]]; then
  echo "❌ Guard 4 FAILED: raw hex colors found outside allowlist"
  echo "$HEX_HITS"
  FAIL=1
else
  echo "✅ Guard 4 passed: no raw hex colors outside allowlist"
fi

# ── 5. Every var(--x) is defined somewhere ───────────────────────────────
if TOKEN_HITS=$(python3 scripts/check-css-tokens.py); then
  echo "✅ Guard 5 passed: every CSS variable used is defined"
else
  echo "❌ Guard 5 FAILED: undefined CSS variables (or the check itself failed)"
  echo "$TOKEN_HITS"
  FAIL=1
fi

# ── 6. No rgb()/hsl() colours outside globals.css ────────────────────────
FUNC_HITS=$(grep -rnE '\b(rgb|hsl)a?\(' "$WEB_SRC" \
  --include='*.tsx' --include='*.ts' --include='*.css' \
  | grep -v 'globals\.css' \
  || true)

if [[ -n "$FUNC_HITS" ]]; then
  echo "❌ Guard 6 FAILED: rgb()/hsl() colours used outside globals.css"
  echo "$FUNC_HITS"
  FAIL=1
else
  echo "✅ Guard 6 passed: no rgb()/hsl() colours outside globals.css"
fi

# ── 7. Font sizes come from the --t-* scale ──────────────────────────────
# `em` is allowed: a unit sized relative to the number beside it.
SIZE_HITS=$(grep -rnE "fontSize(:|=)[[:space:]]*[{\"'\`]*[0-9.]" "$WEB_SRC" \
  --include='*.tsx' --include='*.ts' \
  | grep -vE '[0-9]em"' \
  || true)

if [[ -n "$SIZE_HITS" ]]; then
  echo "❌ Guard 7 FAILED: numeric fontSize (use var(--t-tiny) … var(--t-display))"
  echo "$SIZE_HITS"
  FAIL=1
else
  echo "✅ Guard 7 passed: every fontSize comes from the scale"
fi

# ── 8. Server actions live in lib/<area>/actions.ts ──────────────────────
ACTION_HITS=$(grep -rnE "^[[:space:]]*[\"']use server[\"']" "$WEB_SRC" --include='*.tsx' || true)

if [[ -n "$ACTION_HITS" ]]; then
  echo "❌ Guard 8 FAILED: server action defined in a component or page"
  echo "$ACTION_HITS"
  FAIL=1
else
  echo "✅ Guard 8 passed: no server action in a component or page"
fi

if [[ "$FAIL" -ne 0 ]]; then
  echo ""
  echo "Token lint failed. Fix the violations above or update the allowlist in scripts/lint-tokens.sh."
  exit 1
fi

echo ""
echo "All token guards passed."
