/**
 * Avalonia UI extractor.
 *
 * Walks every .axaml view in g-helper-linux/src/UI/ and produces a structured
 * JSON manifest of every named control: buttons, sliders, checkboxes,
 * combo boxes, numeric up-downs, text boxes, toggles. Each entry captures:
 *
 *   - controlType: "Button" | "Slider" | "CheckBox" | ...
 *   - name:        x:Name attribute (canonical id)
 *   - label:       visible text (Content, label inside StackPanel TextBlock, Header)
 *   - tooltip:     ToolTip.Tip if present
 *   - clickHandler / valueChanged / checkedHandler
 *   - panel:       parent panel/section title (best-effort from Border > Grid > TextBlock)
 *   - cls:         space separated Classes attribute
 *   - file:        source file path (relative to repo root)
 *   - line:        line number in source
 *
 * Output: apps/docs/src/data/ui-elements.json
 *
 * The manifest is later consumed by per-window MDX pages, which import it
 * and render tables grouped by panel. This way the docs never drift from
 * the source axaml: every UI rename is reflected on next build.
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, relative, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { globSync } from "glob";
import { XMLParser } from "fast-xml-parser";

// -----------------------------------------------------------------------------
// Paths
// -----------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// scripts/ -> site/ -> apps/ -> monorepo root
const SITE_ROOT = resolve(__dirname, "..");
const REPO_ROOT = resolve(SITE_ROOT, "..", "..");
// Sibling checkout of the C# Avalonia project. Override with G_HELPER_ROOT
// env var if you keep it somewhere else.
const G_HELPER_ROOT = process.env.G_HELPER_ROOT
  ? resolve(process.env.G_HELPER_ROOT)
  : resolve(REPO_ROOT, "..", "g-helper-linux");
const UI_ROOTS = [
  resolve(G_HELPER_ROOT, "src/UI/Views"),
  resolve(G_HELPER_ROOT, "src/UI/Dialogs"),
];
const OUTPUT = resolve(SITE_ROOT, "src/data/ui-elements.json");

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type ControlKind =
  | "Button"
  | "ToggleButton"
  | "CheckBox"
  | "RadioButton"
  | "Slider"
  | "ComboBox"
  | "NumericUpDown"
  | "TextBox"
  | "ToggleSwitch";

interface UiElement {
  controlType: ControlKind;
  name: string;
  label: string | null;
  tooltip: string | null;
  clickHandler: string | null;
  valueChangedHandler: string | null;
  checkedHandler: string | null;
  textChangedHandler: string | null;
  selectionChangedHandler: string | null;
  panel: string | null;
  cls: string | null;
  file: string;
  line: number;
}

interface WindowManifest {
  /** Window file basename without extension, e.g. "MainWindow". */
  id: string;
  /** Pretty title like "Main Window". */
  title: string;
  /** Source file path relative to g-helper-linux repo. */
  source: string;
  /** Total line count of the axaml. */
  lineCount: number;
  /** Extracted UI elements in document order. */
  elements: UiElement[];
  /** Buckets of elements grouped by panel/section heading. */
  panels: { name: string; elements: UiElement[] }[];
}

interface FullManifest {
  generatedAt: string;
  ghelperRoot: string;
  windows: WindowManifest[];
  /** Counts for the index summary. */
  totals: Record<ControlKind | "all", number>;
}

// -----------------------------------------------------------------------------
// Heuristics
// -----------------------------------------------------------------------------

const NAMED_CONTROL_KINDS: ControlKind[] = [
  "Button",
  "ToggleButton",
  "CheckBox",
  "RadioButton",
  "Slider",
  "ComboBox",
  "NumericUpDown",
  "TextBox",
  "ToggleSwitch",
];

const CONTROL_REGEX = new RegExp(
  // Match opening tag of any named control. Avalonia allows attributes to span
  // multiple lines, so we match across newlines using [\s\S].
  String.raw`<(${NAMED_CONTROL_KINDS.join("|")})\b([\s\S]*?)(/?)>`,
  "g"
);

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x2014;/g, " ")
    .replace(/&#x2013;/g, " ")
    .replace(/&mdash;/g, " ")
    .replace(/&ndash;/g, " ");
}

function attr(blob: string, name: string): string | null {
  const re = new RegExp(`${name}\\s*=\\s*"([^"]*)"`);
  const m = blob.match(re);
  if (!m || m[1] == null) return null;
  return decodeEntities(m[1]);
}

/** Pretty-print a window file id. "MainWindow" -> "Main Window". */
function prettyTitle(id: string): string {
  return id
    .replace(/Window$/, " Window")
    .replace(/Dialog$/, " Dialog")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}

/**
 * Try to extract the visible label of a control. Avalonia exposes label
 * text in a few different shapes:
 *
 *   1. Content="Foo"           -> direct attribute
 *   2. <Button>Foo</Button>    -> inner text
 *   3. <Button>...
 *        <TextBlock Text="Foo" />
 *      </Button>               -> nested TextBlock with Text attribute
 *
 * We try them in order and return the first hit.
 */
function extractLabel(controlBlock: string, fullSource: string, openIdx: number): string | null {
  // 1. Content attribute on the opening tag
  const contentAttr = attr(controlBlock, "Content");
  if (contentAttr) return contentAttr.trim();

  // 2. Header attribute (used by Expander, GroupBox, TabItem)
  const headerAttr = attr(controlBlock, "Header");
  if (headerAttr) return headerAttr.trim();

  // 3. Find the matching close tag, then look inside for either inner text
  //    or a TextBlock Text="..." attribute.
  const tagName = controlBlock.match(/^<(\w+)/)?.[1];
  if (!tagName) return null;

  const after = fullSource.slice(openIdx + controlBlock.length);
  const closeIdx = after.indexOf(`</${tagName}>`);
  if (closeIdx < 0) return null;

  const inner = after.slice(0, closeIdx);

  // 3a. nested <TextBlock Text="..."/>
  const tbMatch = inner.match(/<TextBlock\b[^>]*\bText\s*=\s*"([^"]+)"/);
  if (tbMatch) return tbMatch[1]?.trim() ?? null;

  // 3b. plain inner text (strip any tags, collapse whitespace)
  const plain = inner
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain && plain.length < 80) return plain;

  return null;
}

/**
 * Walk back through the source to find the nearest containing panel header.
 * Convention in this codebase: each section starts with
 *
 *   <Border Classes="panel">
 *     <StackPanel>
 *       <Grid ...>
 *         <TextBlock Classes="header" Text="Mode: Balanced" />
 *
 * We look for the nearest preceding `Classes="header"` TextBlock and lift
 * its Text attribute. If we don't find one, we look for an XML comment
 * acting as a section divider (e.g. `<!-- PERFORMANCE SECTION -->`).
 */
function findPanel(fullSource: string, beforeIdx: number): string | null {
  const before = fullSource.slice(0, beforeIdx);

  // 1. nearest <TextBlock Classes="header" Text="..."/>
  const headerRe = /<TextBlock\b[^>]*\bClasses\s*=\s*"header"[^>]*\bText\s*=\s*"([^"]+)"/g;
  let lastHeader: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = headerRe.exec(before)) !== null) {
    lastHeader = m[1] ?? null;
  }
  if (lastHeader) {
    // Header text often includes dynamic state, e.g. "Mode: Balanced" or
    // "Battery Charge Limit 100%". Strip the trailing dynamic chunk so we
    // get a stable, panel-shaped label.
    return lastHeader
      .replace(/:\s*.+$/, "")
      .replace(/\s+\d+%?$/, "")
      .replace(/\s+\d+Hz$/i, "")
      .trim();
  }

  // 2. nearest XML comment used as a section divider
  const commentRe = /<!--\s*([A-Z][A-Z0-9 ,/+\-]+?)\s*-->/g;
  let lastComment: string | null = null;
  while ((m = commentRe.exec(before)) !== null) {
    lastComment = m[1] ?? null;
  }
  if (lastComment) return prettyTitle(lastComment.toLowerCase());

  return null;
}

function lineNumberOf(source: string, idx: number): number {
  let line = 1;
  for (let i = 0; i < idx && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

function processWindow(file: string): WindowManifest {
  const text = readFileSync(file, "utf8");
  const id = basename(file, ".axaml");
  const title = prettyTitle(id);
  const source = relative(REPO_ROOT, file);

  const elements: UiElement[] = [];

  CONTROL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = CONTROL_REGEX.exec(text)) !== null) {
    const blob = match[0] ?? "";
    const controlType = match[1] as ControlKind;
    const name = attr(blob, "x:Name");
    if (!name) continue;

    const label = extractLabel(blob, text, match.index);
    const tooltip = attr(blob, "ToolTip.Tip") ?? attr(blob, "ToolTip");
    const cls = attr(blob, "Classes");
    const clickHandler = attr(blob, "Click");
    const valueChangedHandler = attr(blob, "ValueChanged");
    const checkedHandler = attr(blob, "IsCheckedChanged") ?? attr(blob, "Checked");
    const textChangedHandler = attr(blob, "TextChanged");
    const selectionChangedHandler = attr(blob, "SelectionChanged");
    const panel = findPanel(text, match.index);
    const line = lineNumberOf(text, match.index);

    elements.push({
      controlType,
      name,
      label,
      tooltip,
      clickHandler,
      valueChangedHandler,
      checkedHandler,
      textChangedHandler,
      selectionChangedHandler,
      panel,
      cls,
      file: source,
      line,
    });
  }

  // Bucket by panel
  const buckets = new Map<string, UiElement[]>();
  for (const el of elements) {
    const key = el.panel ?? "General";
    const arr = buckets.get(key) ?? [];
    arr.push(el);
    buckets.set(key, arr);
  }

  return {
    id,
    title,
    source,
    lineCount: text.split("\n").length,
    elements,
    panels: [...buckets.entries()].map(([name, els]) => ({ name, elements: els })),
  };
}

function main(): void {
  const files = UI_ROOTS.flatMap((root) =>
    globSync("*.axaml", { cwd: root, absolute: true }).sort()
  );

  if (files.length === 0) {
    console.error("No axaml files found at", UI_ROOTS);
    process.exit(1);
  }

  const windows = files.map(processWindow);

  // Validate the parser by also doing a sanity pass through fast-xml-parser.
  // We don't use its output (Avalonia namespaces and our nested-text label
  // logic are easier with regex), but a parse failure flags malformed XAML.
  const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    allowBooleanAttributes: true,
  });
  for (const f of files) {
    try {
      xmlParser.parse(readFileSync(f, "utf8"));
    } catch (err) {
      console.warn(`fast-xml-parser warning for ${relative(REPO_ROOT, f)}:`, (err as Error).message);
    }
  }

  // Compute totals
  const totals: Record<string, number> = { all: 0 };
  for (const w of windows) {
    for (const el of w.elements) {
      totals[el.controlType] = (totals[el.controlType] ?? 0) + 1;
      totals.all = (totals.all ?? 0) + 1;
    }
  }

  const manifest: FullManifest = {
    generatedAt: new Date().toISOString(),
    ghelperRoot: relative(REPO_ROOT, G_HELPER_ROOT),
    windows,
    totals: totals as FullManifest["totals"],
  };

  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log(
    `Extracted ${manifest.totals.all} named controls from ${windows.length} windows ` +
      `-> ${relative(REPO_ROOT, OUTPUT)}`
  );
  for (const w of windows) {
    console.log(`  ${w.id.padEnd(22)}${w.elements.length.toString().padStart(4)} controls`);
  }
}

main();
