import { extendTheme, type StyleFunctionProps, type ThemeConfig } from "@chakra-ui/react";

/**
 * Trippin's Chakra theme. Every colour is one of the look variables in styles/looks.css, so a page
 * is right in all three looks (Pop, Night, Clean) without knowing which one is on. Token names stay
 * short (`bg`, `sf`, `tx`, `ac`…): `ac` is for words, icons and outlines, `fill` for buttons.
 */

// The look decides light or dark, not Chakra: its own mode is only kept in step (LookSync).
const config: ThemeConfig = { initialColorMode: "light", useSystemColorMode: false };

const v = (name: string) => `var(--${name})`;
const mix = (a: string, pct: number, b: string) => `color-mix(in srgb, var(--${a}) ${pct}%, var(--${b}))`;

const TOKENS: Record<string, string> = {
  // surfaces
  canvas: v("soft"),
  bg: v("bg"),
  sf: v("card"),
  sf2: mix("soft", 45, "card"),
  sunk: v("soft"),
  // lines
  ln: v("line"),
  ln2: v("line2"),
  // ink
  tx: v("ink"),
  tx2: v("sub"),
  tx3: v("sub"),
  // words, icons and outlines in the app's own colour
  ac: v("pk"),
  acTx: v("pkt"),
  acSoft: v("soft"),
  acLine: v("line2"),
  // buttons and other filled things
  fill: v("p"),
  onFill: v("pt"),
  tag: v("a"),
  onTag: v("at"),
  hero: v("hero"),
  onHero: v("ht"),
  // evening light
  sun: v("sun"),
  sunInk: v("sunk"),
  sunSoft: v("suns"),
  // good, careful, wrong
  good: v("good"),
  goodSoft: v("goods"),
  warn: v("warn"),
  warnFill: v("warnf"),
  warnSoft: v("warns"),
  crit: v("bad"),
  critFill: v("badf"),
  critSoft: v("bads"),
  scrim: v("scrim"),
  // charts
  c1: v("d1"),
  c2: v("d2"),
  c3: v("d3"),
  c4: v("d4"),
  c5: v("d5"),
  cOther: v("line2"),
  // The other apps' own colours, for their tiles in "Connected apps".
  "app.spendlog": v("app-spendlog"),
  "app.spendlogSoft": v("app-spendlog-soft"),
  "app.inframe": v("app-inframe"),
  "app.inframeSoft": v("app-inframe-soft"),
  "map.land": v("land"),
  "map.water": v("sea"),
  "pin.fg": v("dt"),
};

/** One colour per day; they repeat after 8. Paper is white, so the printed plan uses these as they are. */
export const DAY_COLORS_LIGHT = ["#0B7285", "#C2410C", "#4338CA", "#A21CAF", "#4D7C0F", "#BE123C", "#0369A1", "#92400E"];

/** Chart series order (budget categories etc.), as token names. */
export const CHART_TOKENS = ["c1", "c2", "c3", "c4", "c5", "cOther"] as const;

const semanticColors: Record<string, string> = {
  ...TOKENS,
  // Tone names a few places use for the same thing.
  accent: TOKENS.ac,
  danger: TOKENS.crit,
  success: TOKENS.good,
};
DAY_COLORS_LIGHT.forEach((_, i) => {
  semanticColors[`day.${i + 1}`] = v(`d${i + 1}`);
});
// Chakra's own names, so built-in components pick up the palette too.
Object.assign(semanticColors, {
  "chakra-body-bg": TOKENS.bg,
  "chakra-body-text": TOKENS.tx,
  "chakra-border-color": TOKENS.ln,
  "chakra-subtle-bg": TOKENS.sunk,
  "chakra-subtle-text": TOKENS.tx3,
  "chakra-placeholder-color": TOKENS.tx3,
});

const SANS = "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif";
const MONO = "ui-monospace, 'Cascadia Mono', Consolas, monospace";
const FOCUS_RING = { outline: "3px solid var(--p)", outlineOffset: "2px", boxShadow: "none" };
const BOUNCE = { transform: "scale(.97)" };

const primary = {
  bg: "fill",
  color: "onFill",
  _hover: { bg: "color-mix(in srgb, var(--p) 88%, var(--ink))", _disabled: { bg: "sunk" } },
  _active: BOUNCE,
  _disabled: { bg: "sunk", color: "tx3", opacity: 1 },
};
const secondary = {
  bg: "sunk",
  color: "tx",
  _hover: { bg: "color-mix(in srgb, var(--soft) 86%, var(--ink))", _disabled: { bg: "sunk" } },
  _active: BOUNCE,
};
const destructive = {
  bg: "critSoft",
  color: "crit",
  _hover: { bg: "color-mix(in srgb, var(--bads) 86%, var(--bad))" },
  _active: BOUNCE,
};

/** Field look shared by Input / Select / NumberInput / Textarea. The 2px focus edge is an
 * inset ring on top of the 1px border, so icon paddings never shift. */
const fieldLook = {
  bg: "sf",
  color: "tx",
  border: "1px solid",
  borderColor: "ln2",
  borderRadius: "14px",
  _hover: { borderColor: "tx3" },
  _focusVisible: { borderColor: "ac", boxShadow: "inset 0 0 0 1px var(--chakra-colors-ac)" },
  _invalid: { borderColor: "crit", boxShadow: "inset 0 0 0 1px var(--chakra-colors-crit)" },
  _readOnly: { bg: "sf2", color: "tx2" },
  _disabled: { bg: "sf2", color: "tx3", opacity: 1, cursor: "not-allowed" },
  _placeholder: { color: "tx3" },
};
const inputSize = (h: string, fs: string) => {
  const v = { "--input-height": h, "--input-font-size": fs, "--input-padding": "14px", "--input-border-radius": "14px" };
  return { field: v, group: v, addon: v, element: { h, w: h } };
};
const softPair = (scheme: string): [string, string] => {
  switch (scheme) {
    case "brand":
    case "teal":
    case "cyan":
    case "blue":
      return ["acSoft", "ac"];
    case "orange":
    case "yellow":
      return ["warnSoft", "warn"];
    case "red":
      return ["critSoft", "crit"];
    case "green":
      return ["goodSoft", "good"];
    default:
      return ["sunk", "tx2"];
  }
};

const theme = extendTheme({
  config,
  fonts: { heading: "var(--fd)", body: SANS, mono: MONO },
  fontSizes: {
    "2xs": "11px",
    xs: "12px",
    sm: "13px",
    md: "14px",
    lg: "15px",
    xl: "17px",
    "2xl": "19px",
    "3xl": "22px",
    "4xl": "28px",
    "5xl": "34px",
    "6xl": "40px",
    "7xl": "44px",
  },
  lineHeights: {
    micro: "14px",
    caption: "16px",
    bodyS: "18px",
    body: "20px",
    bodyL: "22px",
    section: "24px",
    title: "26px",
    page: "28px",
    d34: "40px",
    d40: "48px",
    d44: "52px",
  },
  letterSpacings: { tight: "-0.02em", snug: "-0.01em", label: "0.02em" },
  radii: { xs: "4px", sm: "9px", md: "13px", lg: "15px", xl: "var(--rad)", "2xl": "20px", "3xl": "28px", full: "9999px" },
  shadows: {
    outline: "0 0 0 3px var(--chakra-colors-ac)",
  },
  semanticTokens: {
    colors: semanticColors,
    shadows: {
      ds1: "var(--lift)",
      ds2: "var(--shade)",
    },
  },
  styles: {
    global: {
      // Root stays 16px so Chakra spacing (rem) matches the design pixel-for-pixel; body text is 14/20.
      html: { bg: "bg" },
      body: {
        bg: "bg",
        color: "tx",
        fontFamily: "body",
        fontSize: "14px",
        lineHeight: "1.45",
        WebkitFontSmoothing: "antialiased",
      },
      "::placeholder": { color: "tx3", opacity: 1 },
      ".num": { fontVariantNumeric: "tabular-nums lining-nums" },
      ".mono": { fontFamily: "mono", fontVariantNumeric: "tabular-nums" },
      "a:focus-visible, [role='tab']:focus-visible, summary:focus-visible": FOCUS_RING,
      "@media (prefers-reduced-motion: reduce)": {
        "*, *::before, *::after": { transitionDuration: "0ms !important", animationDuration: "0ms !important", animationDelay: "0ms !important", scrollBehavior: "auto !important" },
      },
      // The map's own buttons, popups and labels, in the look of the rest. The tiles are tinted to
      // sit in the page: softer by day, dark at night.
      ".leaflet-container": { fontFamily: "body", bg: "map.land", fontSize: "13px" },
      ".leaflet-tile-pane": { filter: "var(--tiles)" },
      ".leaflet-container a": { color: "ac" },
      ".leaflet-bar, .leaflet-touch .leaflet-bar": {
        border: "1px solid",
        borderColor: "ln",
        borderRadius: "15px",
        overflow: "hidden",
        boxShadow: "ds1",
        bgClip: "padding-box",
      },
      ".leaflet-bar a, .leaflet-touch .leaflet-bar a": {
        width: "44px",
        height: "44px",
        lineHeight: "44px",
        bg: "sf",
        color: "tx2",
        fontSize: "20px",
        fontWeight: 400,
        borderBottom: "1px solid",
        borderColor: "ln",
        borderRadius: "0 !important",
        transition: "background .12s, color .12s",
      },
      ".leaflet-bar a:last-child": { borderBottom: "none" },
      ".leaflet-bar a:hover, .leaflet-bar a:focus": { bg: "sf2", color: "tx" },
      ".leaflet-bar a:focus-visible": { outline: "3px solid", outlineColor: "ac", outlineOffset: "-3px" },
      ".leaflet-bar a.leaflet-disabled": { bg: "sf", color: "ln2" },
      ".leaflet-control-attribution, .leaflet-container .leaflet-control-attribution": {
        bg: "sf",
        color: "tx3",
        fontSize: "11px",
        lineHeight: "16px",
        borderRadius: "6px",
        px: "6px",
        mr: "8px",
        mb: "6px",
        opacity: 0.92,
        a: { color: "tx3" },
      },
      ".leaflet-popup-content-wrapper": { bg: "sf", color: "tx", borderRadius: "16px", border: "1px solid", borderColor: "ln", boxShadow: "ds2" },
      ".leaflet-popup-tip": { bg: "sf", boxShadow: "none" },
      ".leaflet-popup-content": { m: "12px 14px", fontSize: "13px", lineHeight: "18px" },
      ".leaflet-container a.leaflet-popup-close-button": { color: "tx3", w: "28px", h: "28px", fontSize: "20px", lineHeight: "28px" },
      ".leaflet-tooltip": {
        bg: "tx",
        color: "bg",
        border: "none",
        borderRadius: "10px",
        boxShadow: "none",
        fontFamily: "body",
        fontSize: "12px",
        lineHeight: "16px",
        fontWeight: 500,
        px: "8px",
        py: "4px",
      },
      ".leaflet-tooltip-top:before": { borderTopColor: "tx" },
      ".leaflet-tooltip-bottom:before": { borderBottomColor: "tx" },
      ".leaflet-tooltip-left:before": { borderLeftColor: "tx" },
      ".leaflet-tooltip-right:before": { borderRightColor: "tx" },
    },
  },
  components: {
    Heading: {
      baseStyle: { fontFamily: "heading", fontWeight: 800, letterSpacing: "-0.01em", color: "tx" },
      sizes: {
        "2xl": { fontSize: "44px", lineHeight: 1.1 },
        xl: { fontSize: "34px", lineHeight: 1.1 },
        lg: { fontSize: "26px", lineHeight: 1.1 },
        md: { fontSize: "20px", lineHeight: 1.15 },
        sm: { fontSize: "17px", lineHeight: 1.2 },
        xs: { fontSize: "15px", lineHeight: 1.2 },
      },
    },
    Text: { baseStyle: { fontSize: "inherit" } },
    Link: { baseStyle: { color: "ac", fontWeight: 700, _hover: { color: "tx", textDecoration: "none" }, _focusVisible: FOCUS_RING } },
    Button: {
      baseStyle: {
        fontWeight: 700,
        borderRadius: "lg",
        fontFamily: "body",
        transitionProperty: "background, color, border-color, filter, transform",
        transitionDuration: "120ms",
        _focusVisible: FOCUS_RING,
        _disabled: { cursor: "not-allowed" },
      },
      // Anything you tap is 44 high or more; `xs` is only for a button inside a row that is.
      sizes: {
        xl: { h: "54px", minW: "54px", fontSize: "15.5px", px: 6, borderRadius: "lg" },
        lg: { h: "48px", minW: "48px", fontSize: "14.5px", px: "18px", borderRadius: "lg" },
        md: { h: "44px", minW: "44px", fontSize: "13.5px", px: "14px", borderRadius: "md" },
        sm: { h: "40px", minW: "40px", fontSize: "13px", px: 3, borderRadius: "md" },
        xs: { h: "34px", minW: "34px", fontSize: "13px", px: 2.5, borderRadius: "11px" },
      },
      variants: {
        primary,
        secondary,
        solid: (p: StyleFunctionProps) => {
          if (p.colorScheme === "gray") return secondary;
          if (p.colorScheme === "red") return { bg: "critFill", color: "#fff", _hover: { filter: "brightness(.94)" }, _active: { filter: "brightness(.88)" } };
          return primary;
        },
        outline: (p: StyleFunctionProps) => ({ ...(p.colorScheme === "red" ? destructive : secondary), border: "none" }),
        ghost: (p: StyleFunctionProps) => ({
          bg: "transparent",
          color: p.colorScheme === "red" ? "crit" : p.colorScheme === "gray" ? "tx2" : "ac",
          _hover: { bg: "sunk" },
          _active: { bg: "sunk" },
        }),
        danger: destructive,
        ai: secondary,
        sunny: { bg: "tag", color: "onTag", _hover: { filter: "brightness(.96)" }, _active: BOUNCE },
        link: { color: "ac", fontWeight: 700, h: "auto", minW: 0, px: 0, _hover: { color: "tx", textDecoration: "none" } },
        unstyled: { _focusVisible: FOCUS_RING },
      },
      defaultProps: { variant: "solid", colorScheme: "brand", size: "md" },
    },
    CloseButton: {
      baseStyle: { color: "tx2", borderRadius: "full", _hover: { bg: "sunk" }, _focusVisible: FOCUS_RING },
    },
    Input: {
      variants: {
        ds: { field: fieldLook, addon: { bg: "sf2", border: "1px solid", borderColor: "ln2", color: "tx2" } },
        outline: { field: fieldLook, addon: { bg: "sf2", border: "1px solid", borderColor: "ln2", color: "tx2" } },
        filled: { field: { ...fieldLook, bg: "sf2" } },
      },
      sizes: { lg: inputSize("52px", "15px"), md: inputSize("48px", "14px"), sm: inputSize("44px", "14px"), xs: inputSize("36px", "13px") },
      defaultProps: { variant: "ds", size: "md" },
    },
    NumberInput: {
      variants: { ds: { field: fieldLook }, outline: { field: fieldLook } },
      sizes: { lg: inputSize("52px", "15px"), md: inputSize("48px", "14px"), sm: inputSize("44px", "14px") },
      defaultProps: { variant: "ds", size: "md" },
    },
    PinInput: {
      variants: { outline: fieldLook },
    },
    Select: {
      baseStyle: { icon: { color: "tx2" } },
      variants: { ds: { field: fieldLook }, outline: { field: fieldLook } },
      sizes: {
        lg: { field: { h: "52px", fontSize: "15px", ps: "14px", borderRadius: "14px" } },
        md: { field: { h: "48px", fontSize: "14px", ps: "14px", borderRadius: "14px" } },
        sm: { field: { h: "44px", fontSize: "14px", ps: "12px", borderRadius: "13px" } },
        xs: { field: { h: "32px", fontSize: "13px", ps: "10px", borderRadius: "md" } },
      },
      defaultProps: { variant: "ds", size: "md" },
    },
    Textarea: {
      variants: { ds: { ...fieldLook, py: "12px", px: "14px" }, outline: { ...fieldLook, py: "12px", px: "14px" } },
      sizes: { md: { fontSize: "14px", lineHeight: "20px" }, lg: { fontSize: "15px", lineHeight: "22px" } },
      defaultProps: { variant: "ds", size: "md" },
    },
    FormLabel: { baseStyle: { fontSize: "13px", lineHeight: "18px", fontWeight: 700, color: "tx", mb: "6px", me: 0 } },
    FormError: { baseStyle: { text: { color: "crit", fontSize: "12px", lineHeight: "16px", mt: "6px" }, icon: { color: "crit" } } },
    Form: { baseStyle: { helperText: { color: "tx3", fontSize: "12px", lineHeight: "16px", mt: "6px" }, requiredIndicator: { color: "crit" } } },
    // Small tags: "Comfortable", "Not booked".
    Badge: {
      baseStyle: {
        h: "24px",
        px: 2,
        borderRadius: "full",
        fontSize: "11.5px",
        fontWeight: 700,
        textTransform: "none",
        display: "inline-flex",
        alignItems: "center",
        gap: 1,
        fontVariantNumeric: "tabular-nums",
      },
      variants: {
        subtle: (p: StyleFunctionProps) => {
          const [bg, color] = softPair(p.colorScheme);
          return { bg, color };
        },
        solid: (p: StyleFunctionProps) => (p.colorScheme === "red" ? { bg: "critFill", color: "#fff" } : { bg: "ac", color: "acTx" }),
        outline: { bg: "transparent", color: "tx2", boxShadow: "inset 0 0 0 1px var(--chakra-colors-ln2)" },
      },
      defaultProps: { variant: "subtle", colorScheme: "gray" },
    },
    Tag: {
      baseStyle: { container: { borderRadius: "full", fontWeight: 500, fontSize: "13px" } },
      sizes: {
        sm: { container: { minH: "24px", px: 2, fontSize: "12px" } },
        md: { container: { minH: "32px", px: 3, fontSize: "13px" } },
        lg: { container: { minH: "36px", px: "14px", fontSize: "13px" } },
      },
      variants: {
        subtle: (p: StyleFunctionProps) => {
          const [bg, color] = softPair(p.colorScheme);
          return { container: { bg, color } };
        },
        outline: { container: { boxShadow: "none", border: "1px solid", borderColor: "ln2", color: "tx", bg: "sf" } },
        solid: { container: { bg: "tx", color: "bg", border: "1px solid", borderColor: "tx" } },
      },
      defaultProps: { variant: "subtle", colorScheme: "gray" },
    },
    Card: {
      baseStyle: { container: { bg: "sf", border: "1px solid", borderColor: "ln", borderRadius: "xl", boxShadow: "none" } },
    },
    Tabs: {
      variants: {
        line: {
          tablist: { bg: "sunk", borderRadius: "lg", p: 1, gap: 1, border: "none", display: "inline-flex", maxW: "full", overflowX: "auto" },
          tab: {
            h: "40px",
            px: 4,
            borderRadius: "11px",
            fontSize: "14px",
            fontWeight: 500,
            color: "tx2",
            border: "none",
            mb: 0,
            whiteSpace: "nowrap",
            _selected: { bg: "sf", color: "tx", fontWeight: 600, boxShadow: "ds1" },
            _focusVisible: FOCUS_RING,
          },
          tabpanel: { px: 0 },
        },
      },
    },
    Modal: {
      baseStyle: {
        overlay: { bg: "scrim" },
        dialog: { bg: "bg", color: "tx", borderRadius: "3xl", boxShadow: "ds2" },
        header: { fontFamily: "heading", fontWeight: 800, letterSpacing: "-0.01em", fontSize: "22px", lineHeight: 1.15, px: 6, pt: 6, pb: 4, pe: 14 },
        body: { px: 6, py: 0, fontSize: "14px" },
        footer: { px: 6, pt: 5, pb: 6, gap: 2 },
        closeButton: { top: 3, insetEnd: 3, w: "44px", h: "44px" },
      },
    },
    Drawer: {
      baseStyle: {
        overlay: { bg: "scrim" },
        dialog: { bg: "bg", color: "tx", boxShadow: "ds2" },
        header: { fontFamily: "heading", fontWeight: 800, letterSpacing: "-0.01em", fontSize: "22px", lineHeight: 1.15 },
        closeButton: { w: "44px", h: "44px" },
      },
    },
    Menu: {
      baseStyle: {
        list: { bg: "sf", border: "1px solid", borderColor: "ln", borderRadius: "18px", boxShadow: "ds2", py: 1.5, minW: "220px" },
        item: { bg: "sf", color: "tx", fontSize: "14px", fontWeight: 500, minH: "44px", px: 4, _hover: { bg: "sunk" }, _focus: { bg: "sunk" } },
        groupTitle: { fontSize: "12px", fontWeight: 600, color: "tx3", mx: 3 },
        divider: { borderColor: "ln", opacity: 1 },
        icon: { color: "tx2" },
      },
    },
    Popover: {
      baseStyle: {
        content: { bg: "sf", border: "1px solid", borderColor: "ln", borderRadius: "lg", boxShadow: "ds2", "--popper-arrow-bg": "var(--chakra-colors-sf)" },
        header: { borderColor: "ln", fontWeight: 600 },
        footer: { borderColor: "ln" },
      },
    },
    Tooltip: {
      baseStyle: { borderRadius: "md", fontSize: "12px", lineHeight: "16px", px: 2.5, py: 1.5, bg: "tx", color: "bg", "--popper-arrow-bg": "var(--chakra-colors-tx)", boxShadow: "none" },
    },
    Alert: {
      baseStyle: { container: { borderRadius: "lg", px: 4, py: 3 }, title: { fontWeight: 600 }, icon: { boxSize: "20px" } },
      variants: {
        subtle: (p: StyleFunctionProps) => {
          const map: Record<string, [string, string, string]> = {
            info: ["acSoft", "tx", "ac"],
            loading: ["acSoft", "tx", "ac"],
            warning: ["warnSoft", "warn", "warn"],
            error: ["critSoft", "crit", "crit"],
            success: ["goodSoft", "good", "good"],
          };
          const [bg, fg, icon] = map[p.status ?? "info"] ?? map.info;
          return { container: { bg, color: fg }, icon: { color: icon }, spinner: { color: icon } };
        },
        // Toasts sit on the ink colour, so their marks use the page's.
        solid: {
          container: { bg: "tx", color: "bg", borderRadius: "16px", boxShadow: "ds2", minH: "52px", alignItems: "center", fontSize: "14px", lineHeight: "20px" },
          title: { fontWeight: 700 },
          description: { color: "bg", opacity: 0.85 },
          icon: { color: "var(--un)" },
          spinner: { color: "var(--un)" },
        },
      },
    },
    Divider: { baseStyle: { borderColor: "ln", opacity: 1 } },
    Checkbox: {
      baseStyle: {
        control: {
          w: "20px",
          h: "20px",
          borderRadius: "6px",
          border: "1.5px solid",
          borderColor: "ln2",
          bg: "sf",
          _checked: { bg: "fill", borderColor: "fill", color: "onFill", _hover: { bg: "fill", borderColor: "fill" } },
          _indeterminate: { bg: "fill", borderColor: "fill", color: "onFill" },
          _focusVisible: { boxShadow: "outline" },
        },
        label: { fontSize: "14px" },
      },
      defaultProps: { colorScheme: "brand" },
    },
    Radio: {
      baseStyle: {
        control: {
          border: "1.5px solid",
          borderColor: "ln2",
          bg: "sf",
          _checked: { bg: "sf", borderColor: "ac", color: "ac", _hover: { bg: "sf", borderColor: "ac" } },
          _focusVisible: { boxShadow: "outline" },
        },
      },
      defaultProps: { colorScheme: "brand" },
    },
    Switch: {
      baseStyle: {
        track: { p: "4px", bg: "ln2", _checked: { bg: "fill" }, _focusVisible: { boxShadow: "outline" } },
        thumb: { bg: "sf" },
      },
      // Track sizes leave out the 4px padding around the thumb.
      sizes: {
        sm: { container: { "--switch-track-width": "28px", "--switch-track-height": "16px" } },
        md: { container: { "--switch-track-width": "44px", "--switch-track-height": "24px" } },
        lg: { container: { "--switch-track-width": "44px", "--switch-track-height": "24px" } },
      },
      defaultProps: { colorScheme: "brand", size: "md" },
    },
    Progress: {
      baseStyle: { track: { bg: "sunk", borderRadius: "full" }, filledTrack: { bg: "fill", borderRadius: "full" } },
    },
    Spinner: { baseStyle: { color: "ac" } },
    Skeleton: {
      baseStyle: {
        borderRadius: "md",
        "--skeleton-start-color": "var(--chakra-colors-sunk)",
        "--skeleton-end-color": "var(--chakra-colors-sf2)",
      },
    },
    Table: {
      baseStyle: {
        th: { fontFamily: "body", textTransform: "none", letterSpacing: 0, fontSize: "12px", fontWeight: 600, color: "tx2" },
        td: { fontVariantNumeric: "tabular-nums" },
      },
      variants: {
        simple: { th: { borderColor: "ln", color: "tx2" }, td: { borderColor: "ln" }, caption: { color: "tx3" } },
      },
    },
    Avatar: {
      baseStyle: { container: { bg: "tx", color: "bg", fontWeight: 600 } },
    },
    Kbd: { baseStyle: { bg: "sunk", borderColor: "ln2", color: "tx2", fontFamily: "mono" } },
    Code: { baseStyle: { fontFamily: "mono", bg: "sunk", color: "tx", borderRadius: "sm", px: 1.5 } },
  },
});

export default theme;
